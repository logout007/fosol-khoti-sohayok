// Runs against the database in .env.local. Creates and removes its own claim and users.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const opts = { auth: { persistSession: false } };
const admin = createClient(url, key, opts);
const officer = createClient(url, anon, opts);
const stranger = createClient(url, anon, opts);
const users = [];
let id;

async function signIn(client, role) {
  const email = `test-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: role ? { role } : {} });
  assert.ifError(error);
  users.push(data.user.id);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
}

const claim = async () => (await admin.from("claims").select("*").eq("id", id).single()).data;
/** Returns the error message, or null on success. */
async function act(action, { note = null, data = {}, client = officer, version } = {}) {
  const { error } = await client.rpc("record_action", {
    p_claim: id, p_version: version ?? (await claim()).version, p_action: action, p_note: note, p_data: data,
  });
  return error?.message ?? null;
}
const survey = { visited_on: "2026-12-01", affected_area_ha: 0.4006, loss_pct: 50, assessor_present: true, farmer_present: true };

before(async () => {
  await signIn(officer, "officer");
  await signIn(stranger);
  const { data, error } = await admin.from("claims").insert({
    claim_no: `T-${crypto.randomUUID()}`, farmer_name: "পরীক্ষা", guardian_name: "-", mobile: "0", village: "-", gram_panchayat: "-", mouza: "-",
    dag_no: "1", policy_no: "T", crop: "আমন ধান", insured_area_ha: 0.4, sum_insured: 32000, peril: "hailstorm",
    event_at: new Date().toISOString(), reported_at: new Date().toISOString(), channel: "office",
  }).select().single();
  assert.ifError(error);
  id = data.id;
});

after(async () => {
  await admin.from("claims").delete().eq("id", id);
  for (const u of users) await admin.auth.admin.deleteUser(u);
});

test("a signed-in user without the officer role sees and changes nothing", async () => {
  assert.deepEqual((await stranger.from("claims").select("id")).data, []);
  assert.deepEqual((await stranger.from("events").select("id")).data, []);
  assert.equal(await act("forward", { client: stranger }), "forbidden");
  assert.ok((await stranger.rpc("log_ai", { p_claim: id, p_task: "letter", p_data: {} })).error);
  assert.ok((await stranger.storage.from("claims").upload(`${id}/x.jpg`, new Blob(["x"], { type: "image/jpeg" }))).error);
});

test("an officer cannot bypass the workflow or rewrite history", async () => {
  assert.ok((await officer.from("claims").update({ status: "approved" }).eq("id", id)).error);
  assert.ok((await officer.from("events").insert({ claim_id: id, actor_name: "x", action: "approve", step: 4 })).error);
  assert.ok((await officer.from("events").delete().eq("claim_id", id)).error);
  assert.equal(await act("approve", { data: { letter: "x" } }), "bad_transition");
});

test("the full path, with its guards", async () => {
  assert.equal(await act("verify"), "not_forwarded");
  assert.equal(await act("forward"), null);
  assert.equal(await act("verify", { version: 1 }), "conflict");
  assert.equal(await act("verify", { data: { docs: [], note: "" } }), null);
  assert.equal(await act("survey", { data: survey }), "no_assessor");
  assert.notEqual(await act("assessor", { data: { name: "ক", appointed_on: "" } }), null);
  assert.equal(await act("assessor", { data: { name: "ক", appointed_on: "2026-12-01" } }), null);
  assert.equal(await act("survey", { data: { ...survey, farmer_present: false } }), "not_joint");
  assert.equal(await act("survey", { data: { ...survey, affected_area_ha: 0.5 } }), "bad_input");
  assert.equal(await act("survey", { data: { ...survey, visited_on: "2026-11-30" } }), "bad_input");
  assert.equal(await act("survey", { data: survey }), null);
  assert.equal((await claim()).survey.affected_area_ha, 0.4);
  assert.equal(await act("back"), "note_required");
  assert.equal(await act("back", { note: "ভুল" }), null);
  assert.equal(await act("survey", { data: survey }), null);
  assert.equal(await act("assess"), null);
  assert.equal((await claim()).assessment.estimate, 16000);
  assert.equal(await act("return"), "note_required");
  assert.equal(await act("return", { note: "নথি দিন" }), null);
  assert.equal(await act("approve", { data: { letter: "x" } }), "bad_transition");
  assert.equal(await act("resume", { note: "পেয়েছি" }), null);
  assert.equal(await act("reject", { data: { letter: "x" } }), "note_required");
  assert.equal(await act("approve", { data: { letter: " " } }), "letter_required");
  assert.equal(await act("approve", { data: { letter: "চিঠি" } }), null);
  assert.equal(await act("reject", { note: "x", data: { letter: "x" } }), "bad_transition");
  const { data } = await officer.from("events").select("action").eq("claim_id", id).order("id");
  assert.deepEqual(data.map((e) => e.action), ["forward", "verify", "assessor", "survey", "back", "survey", "assess", "return", "resume", "approve"]);
});

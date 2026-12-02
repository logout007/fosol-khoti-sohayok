// Creates the demo officer and resets the claims to a fixed set of FICTIONAL cases.
// Deletes every existing claim and its history: never run against real data.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DEMO_EMAIL: email, DEMO_PASSWORD: password } = process.env;
if (!url || !key || !email || !password) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_EMAIL and DEMO_PASSWORD in .env.local");
if (!process.argv.includes("--reset")) throw new Error("This deletes all claims. Run: npm run seed -- --reset");

const sb = createClient(url, key, { auth: { persistSession: false } });
const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
const day = (daysAgo) => new Date(Date.now() - daysAgo * 86400e3 + 5.5 * 3600e3).toISOString().slice(0, 10);
const OFFICER = "ব্লক কৃষি আধিকারিক (ডেমো)";

const users = must(await sb.auth.admin.listUsers()).users;
const user = { email, password, email_confirm: true, user_metadata: { name: OFFICER }, app_metadata: { role: "officer" } };
const existing = users.find((u) => u.email === email);
must(existing ? await sb.auth.admin.updateUserById(existing.id, user) : await sb.auth.admin.createUser(user));

const survey = (area, loss, stage, notes, visited) => ({
  visited_on: visited, affected_area_ha: area, loss_pct: loss, crop_stage: stage, notes,
  assessor_present: true, farmer_present: true, photos: [],
});
const docs = ["identity", "land", "policy", "bank", "photo"];
const LETTER_OK = "আপনার জমিতে যৌথ পরিদর্শনে শিলাবৃষ্টিতে ফসলের ক্ষতি নিশ্চিত হয়েছে। আপনার দাবি মেটানোর জন্য বিমা সংস্থাকে সুপারিশ করা হল। চূড়ান্ত অঙ্ক ও টাকা দেওয়ার দায়িত্ব বিমা সংস্থার।";
const LETTER_NO = "আপনার আবেদনের ফসলটি কাটার পরে ক্ষতি হয়েছে বলে পরিদর্শনে জানা গেছে, তাই এটি এই ধরনের দাবির মধ্যে পড়ে না। কোনো প্রশ্ন থাকলে ব্লক কৃষি অফিসে যোগাযোগ করুন।";

const base = (n, farmer_name, guardian_name, village, dag_no, crop, insured_area_ha, per_ha, o) => ({
  claim_no: `FK-${n}`, farmer_name, guardian_name, mobile: `900000${n}`, village, gram_panchayat: "শালবেড়িয়া", mouza: village,
  dag_no, policy_no: `WB-K26-10${n}`, crop, insured_area_ha, sum_insured: Math.round(insured_area_ha * per_ha),
  peril: "hailstorm", ...o,
});

// Sum insured per hectare below is illustrative, not West Bengal's notified scale of finance.
const claims = [
  base(4417, "রহিমা বিবি", "আব্দুল করিম", "শিমুলডাঙা", "৪১২", "আমন ধান", 0.5, 80000, { event_at: ago(80), reported_at: ago(44), channel: "office", form: "form-1.jpg" }),
  base(4502, "তপন মাহাতো", "ভজহরি মাহাতো", "কাঁটাবনি", "১১৭", "আমন ধান", 0.4, 80000, { event_at: ago(90), reported_at: ago(60), channel: "office", form: "form-2.jpg" }),
  base(4518, "সুমিত্রা সরেন", "লক্ষ্মণ সরেন", "পলাশবনি", "৮৯", "সরষে", 0.27, 60000, { event_at: ago(70), reported_at: ago(40), channel: "app" }),
  base(4523, "নিমাই ঘোষ", "হরিপদ ঘোষ", "শিমুলডাঙা", "২০৩", "আলু", 0.6, 150000, { event_at: ago(120), reported_at: ago(30), channel: "helpline" }),
  base(4389, "আনোয়ার হোসেন", "মফিজুদ্দিন হোসেন", "বকুলতলা", "৫৬", "আমন ধান", 0.8, 80000, { event_at: ago(240), reported_at: ago(220), channel: "app", step: 2, assessor_name: "সৌমেন পাল", assessor_appointed_on: day(9) }),
  base(4466, "মালতী হাঁসদা", "বুধন হাঁসদা", "পলাশবনি", "৩১", "আমন ধান", 0.33, 80000, { event_at: ago(130), reported_at: ago(110), channel: "helpline", step: 2, assessor_name: "সৌমেন পাল", assessor_appointed_on: day(3) }),
  base(4371, "গোপাল বাউরি", "নিতাই বাউরি", "কাঁটাবনি", "১৪৪", "আমন ধান", 0.54, 80000, { event_at: ago(230), reported_at: ago(200), channel: "app", step: 3, assessor_name: "দেবাশিস রায়", assessor_appointed_on: day(7), survey: survey(0.4, 65, "পাকা ধান, কাটার আগে", "উত্তর দিকের অংশে শিষ ঝরে গেছে। জমিতে জল নেই। পশ্চিমের আলে আলু লাগানো আছে।", day(2)) }),
  base(4352, "ফতেমা খাতুন", "শেখ রফিক", "বকুলতলা", "৭৭", "সরষে", 0.4, 60000, { event_at: ago(260), reported_at: ago(230), channel: "app", step: 4, assessor_name: "দেবাশিস রায়", assessor_appointed_on: day(8), survey: survey(0.4, 55, "ফুল অবস্থা", "ফুল ও কচি শুঁটি ঝরে গেছে।", day(3)), assessment: { affected_area_ha: 0.4, loss_pct: 55, estimate: 13200 } }),
  base(4340, "শিবু মুর্মু", "চুনারাম মুর্মু", "পলাশবনি", "১৯", "আমন ধান", 0.2, 80000, { event_at: ago(200), reported_at: ago(180), channel: "app", status: "returned", decision: { note: "জমির পরচা ও বিমার রসিদ জমা দিন।" } }),
  base(4301, "কমলা মণ্ডল", "বিশ্বনাথ মণ্ডল", "শিমুলডাঙা", "৩৩৮", "আলু", 0.3, 150000, { event_at: ago(400), reported_at: ago(380), channel: "app", step: 4, status: "approved", assessor_name: "সৌমেন পাল", assessor_appointed_on: day(14), survey: survey(0.25, 70, "গাছ বাড়ছে", "পাতা ও কাণ্ড ভেঙে গেছে।", day(10)), assessment: { affected_area_ha: 0.25, loss_pct: 70, estimate: 26250 }, decision: { note: null, letter: LETTER_OK } }),
  base(4296, "রবি কর্মকার", "মদন কর্মকার", "বকুলতলা", "৬২", "আমন ধান", 0.45, 80000, { event_at: ago(410), reported_at: ago(390), channel: "helpline", step: 2, status: "rejected", assessor_name: "সৌমেন পাল", assessor_appointed_on: day(14), decision: { note: "ধান কাটার পরে ক্ষতি", letter: LETTER_NO } }),
];

must(await sb.from("claims").delete().not("id", "is", null));

for (const { form, ...c } of claims) {
  // Claims past step 1 have been verified, so they carry an intake record.
  const intake = (c.step ?? 1) > 1 ? { docs, note: "" } : null;
  const row = must(await sb.from("claims").insert({ ...c, intake }).select().single());
  if (form) {
    const path = `${row.id}/form.jpg`;
    must(await sb.storage.from("claims").upload(path, await readFile(new URL(`./forms/${form}`, import.meta.url)), { contentType: "image/jpeg" }));
    must(await sb.from("claims").update({ form_path: path }).eq("id", row.id));
  }
  const t = Date.parse(row.reported_at);
  const events = [["created", 1, null, {}, t]];
  if (intake) events.push(["verify", 1, null, intake, t + 5 * 3600e3]);
  if (row.assessor_name) events.push(["assessor", 2, null, { name: row.assessor_name, appointed_on: row.assessor_appointed_on }, t + 20 * 3600e3]);
  if (row.survey) events.push(["survey", 2, null, row.survey, Date.parse(`${row.survey.visited_on}T09:00:00Z`)]);
  if (row.assessment) events.push(["assess", 3, null, row.assessment, Date.parse(`${row.survey.visited_on}T11:00:00Z`)]);
  const last = { returned: "return", approved: "approve", rejected: "reject" }[row.status];
  if (last) events.push([last, row.step, row.decision.note, row.decision, row.survey ? Date.parse(`${row.survey.visited_on}T12:00:00Z`) : t + 30 * 3600e3]);
  must(await sb.from("events").insert(events.map(([action, step, note, data, at]) => ({
    claim_id: row.id, actor_name: action === "created" ? "পোর্টাল" : OFFICER, action, step, note, data, created_at: new Date(Math.min(at, Date.now())).toISOString(),
  }))));
}
console.log(`Seeded ${claims.length} fictional claims and officer ${email}`);

"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getText } from "@/lib/lang";
import { db, requireOfficer } from "@/lib/supabase";
import { parseNumber, toHectare, UNITS, type Unit } from "@/lib/rules";
import { TEXT } from "@/lib/text";

export type Result = { error?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim().slice(0, 4000);
const bool = (f: FormData, k: string) => f.get(k) === "on";

export async function setLang(f: FormData) {
  const lang = f.get("lang") === "en" ? "en" : "bn";
  (await cookies()).set("lang", lang, { maxAge: 365 * 86400, httpOnly: true, sameSite: "lax" });
}

export async function signIn(_: Result & { email?: string }, f: FormData): Promise<Result & { email?: string }> {
  const sb = await db();
  const { ERROR } = await getText();
  const { data, error } = await sb.auth.signInWithPassword({ email: str(f, "email"), password: String(f.get("password") ?? "") });
  if (error) return { error: ERROR.login_failed, email: str(f, "email") };
  if (data.user.app_metadata.role !== "officer") {
    await sb.auth.signOut();
    return { error: ERROR.not_officer };
  }
  redirect("/");
}

export async function signOut() {
  await (await db()).auth.signOut();
  redirect("/login");
}

const ACTIONS = ["forward", "verify", "assessor", "survey", "assess", "back", "return", "resume", "approve", "reject"];

function payload(action: string, f: FormData): Record<string, unknown> | null {
  if (action === "verify") return { docs: f.getAll("docs").map(String).filter((d) => d in TEXT.bn.DOCS), note: str(f, "intake_note") };
  if (action === "assessor") return { name: str(f, "name"), appointed_on: str(f, "appointed_on") };
  if (action === "approve" || action === "reject") return { letter: str(f, "letter"), ai_edited: f.get("ai_edited") };
  if (action !== "survey") return {};
  const unit = str(f, "area_unit") as Unit;
  const area = parseNumber(str(f, "area_value"));
  const loss = parseNumber(str(f, "loss_pct"));
  if (!(unit in UNITS) || Number.isNaN(area) || Number.isNaN(loss)) return null;
  return {
    visited_on: str(f, "visited_on"),
    affected_area_ha: toHectare(area, unit),
    loss_pct: loss,
    crop_stage: str(f, "crop_stage"),
    notes: str(f, "notes"),
    assessor_present: bool(f, "assessor_present"),
    farmer_present: bool(f, "farmer_present"),
    photos: f.getAll("photos").map(String).slice(0, 4),
  };
}

export async function act(id: string, version: number, f: FormData): Promise<Result> {
  const { sb } = await requireOfficer();
  const { ERROR } = await getText();
  const action = str(f, "action");
  if (!ACTIONS.includes(action)) return { error: ERROR.bad_transition };
  const data = payload(action, f);
  if (!data || (Array.isArray(data.photos) && data.photos.some((p) => !String(p).startsWith(`${id}/`)))) return { error: ERROR.bad_input };
  const { error } = await sb.rpc("record_action", {
    p_claim: id, p_version: version, p_action: action, p_note: str(f, "note"), p_data: data,
  });
  if (error) {
    if (!ERROR[error.message]) console.error("record_action", action, error.message);
    return { error: ERROR[error.message] ?? ERROR.save_failed };
  }
  revalidatePath("/");
  revalidatePath(`/claims/${id}`);
  return {};
}

export async function uploadPhoto(id: string, f: FormData): Promise<Result & { path?: string }> {
  const { sb } = await requireOfficer();
  const { ERROR } = await getText();
  const file = f.get("photo");
  if (!/^[0-9a-f-]{36}$/.test(id) || !(file instanceof File) || file.type !== "image/jpeg") return { error: ERROR.photo_bad };
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from("claims").upload(path, file, { contentType: "image/jpeg" });
  if (error) console.error("upload", error.message);
  return error ? { error: ERROR.photo_failed } : { path };
}

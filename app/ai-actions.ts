"use server";

import { refresh } from "next/cache";
import { getText } from "@/lib/lang";
import { requireOfficer } from "@/lib/supabase";
import { generate, type Part } from "@/lib/gemini";
import { isLateReport, mismatches, type Claim, type FormReading, type Unit } from "@/lib/rules";
import { TEXT } from "@/lib/text";

type Ai<T> = { ok: true; value: T } | { ok: false; error: string };
type Db = Awaited<ReturnType<typeof requireOfficer>>["sb"];

const { CHANNEL, DOCS, PERIL } = TEXT.bn;
const STRING = { type: "STRING" };
const NSTRING = { type: "STRING", nullable: true };
const NNUMBER = { type: "NUMBER", nullable: true };
const NBOOL = { type: "BOOLEAN", nullable: true };
const UNIT = { type: "STRING", nullable: true, enum: ["bigha", "decimal", "acre", "hectare"] };
const list = (items: object) => ({ type: "ARRAY", items });
const obj = (properties: Record<string, object>) => ({ type: "OBJECT", properties, required: Object.keys(properties) });

/** Claim facts for prompts. Deliberately no name, phone, village, plot or policy number. */
function facts(c: Claim) {
  return JSON.stringify({
    crop: c.crop,
    peril: PERIL[c.peril],
    event_at: c.event_at,
    reported_at: c.reported_at,
    reported_late: isLateReport(c),
    channel: CHANNEL[c.channel],
    insured_area_ha: c.insured_area_ha,
    documents_checked: c.intake?.docs.map((d) => DOCS[d]),
    intake_note: c.intake?.note,
    survey: c.survey && { ...c.survey, photos: c.survey.photos.length },
  });
}

async function file(sb: Db, path: string): Promise<Part> {
  const { data, error } = await sb.storage.from("claims").download(path);
  if (error) throw new Error(error.message);
  return { inlineData: { mimeType: path.endsWith(".png") ? "image/png" : "image/jpeg", data: Buffer.from(await data.arrayBuffer()).toString("base64") } };
}

/**
 * Loads the claim as the signed-in officer, runs the task, logs the output, hides failures behind one message.
 * `language` is for help the officer reads. Anything the farmer reads stays Bengali.
 */
async function run<T extends object>(id: string, task: string, work: (c: Claim, sb: Db, language: string) => Promise<T>): Promise<Ai<T>> {
  const { sb } = await requireOfficer();
  const { lang, ERROR } = await getText();
  try {
    const { data: claim, error } = await sb.from("claims").select("*").eq("id", id).single<Claim>();
    if (error) throw new Error(error.message);
    const value = await work(claim, sb, lang === "en" ? "Write your answer in plain English only, even though the facts are in Bengali." : "Write your answer in Bengali.");
    const { error: logError } = await sb.rpc("log_ai", { p_claim: id, p_task: task, p_data: value });
    if (logError) throw new Error(`log_ai: ${logError.message}`);
    refresh();
    return { ok: true, value };
  } catch (e) {
    console.error("ai", task, e instanceof Error ? e.message : e);
    return { ok: false, error: ERROR.ai_down };
  }
}

export async function readForm(id: string) {
  return run(id, "read_form", async (c, sb, language) => {
    if (!c.form_path) throw new Error("no form");
    const read = await generate<FormReading & { unclear: string[] }>(
      [
        await file(sb, c.form_path),
        { text: `This is a handwritten Bengali crop-loss application. Copy each field exactly as written, in its own script; do not correct or translate it. event_date as YYYY-MM-DD. In \`unclear\`, list the fields that are blank or that you cannot read with confidence, including a missing signature. For \`unclear\` only: ${language}` },
      ],
      obj({ farmer_name: NSTRING, policy_no: NSTRING, dag_no: NSTRING, crop: NSTRING, area_value: NNUMBER, area_unit: UNIT, event_date: NSTRING, unclear: list(STRING) }),
    );
    return { ...read, mismatches: mismatches(read, c) };
  });
}

export async function missingMessage(id: string, missing: string[]) {
  const names = missing.filter((d) => d in DOCS).map((d) => DOCS[d]);
  return run(id, "missing_message", (c) =>
    generate<{ text: string }>(
      [{ text: `Write in Bengali a short, respectful message the officer can read out on the phone or send to the farmer (no names, no placeholders, under 60 words). Ask for these documents: ${JSON.stringify(names)}. Claim facts: ${facts(c)}` }],
      obj({ text: STRING }),
    ),
  );
}

export async function surveyBrief(id: string) {
  return run(id, "survey_brief", (c, _sb, language) =>
    generate<{ items: string[] }>(
      [{ text: `List 4 to 6 short, concrete things to look at or measure in the field during the joint survey of this claim, specific to this crop, this peril and any gaps in the file. Claim facts: ${facts(c)}\n${language}` }],
      obj({ items: list(STRING) }),
    ),
  );
}

export type VoiceNote = {
  transcript: string;
  area_value: number | null;
  area_unit: Unit | null;
  loss_pct: number | null;
  crop_stage: string | null;
  observations: string | null;
  assessor_present: boolean | null;
  farmer_present: boolean | null;
};

export async function voiceNote(id: string, f: FormData) {
  const audio = f.get("audio");
  return run(id, "voice_note", async () => {
    if (!(audio instanceof File) || !audio.type.startsWith("audio/") || audio.size > 3_500_000) throw new Error("bad audio");
    return generate<VoiceNote>(
      [
        { inlineData: { mimeType: audio.type.split(";")[0], data: Buffer.from(await audio.arrayBuffer()).toString("base64") } },
        { text: "The officer dictated field-survey findings in Bengali or English. Transcribe it in the language spoken, then fill only the fields the officer actually said, in that language. Bengali speech must be written in Bengali script everywhere, never in Latin or Devanagari letters. Never estimate the loss or the area yourself; null if not said. শতক/ডেসিমেল = decimal. crop_stage is the growth stage; observations is everything else, tidied." },
      ],
      obj({ transcript: STRING, area_value: NNUMBER, area_unit: UNIT, loss_pct: NNUMBER, crop_stage: NSTRING, observations: NSTRING, assessor_present: NBOOL, farmer_present: NBOOL }),
    );
  });
}

export async function contradictions(id: string) {
  return run(id, "contradictions", async (c, sb, language) => {
    const photos = await Promise.all((c.survey?.photos ?? []).map((p) => file(sb, p)));
    return generate<{ items: string[] }>(
      [...photos, { text: `Point out contradictions between the application, the survey entries and the attached field photos (if any): for example a photo showing another crop, dates out of order, notes that do not fit the recorded loss or area. First compare crop_stage with every sentence of the notes: a crop recorded as standing but described as cut is a contradiction. One sentence each, naming the two sources. Do not suggest a figure or a decision. Return an empty list if there are none. Claim facts: ${facts(c)}\n${language}` }],
      obj({ items: list(STRING) }),
    );
  });
}

export async function draftLetter(id: string, decision: "approve" | "reject", reason: string) {
  return run(id, "letter", (c) =>
    generate<{ text: string }>(
      [{ text: `The officer has decided to ${decision === "approve" ? "recommend this claim to the insurance company (the company makes the payment)" : "reject this claim"}. Draft the explanatory paragraph of the letter to the farmer, 3 to 5 sentences, in clear Bengali an ordinary farmer understands. Do not include names, numbers of any kind, or amounts of money; they are printed separately. For a rejection, state the officer's reason faithfully and say the farmer may contact the block agriculture office. Officer's reason: ${JSON.stringify(reason.slice(0, 1000))}. Claim facts: ${facts(c)}` }],
      obj({ text: STRING }),
    ),
  );
}

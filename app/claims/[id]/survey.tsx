"use client";

import { useEffect, useRef, useState } from "react";
import { uploadPhoto } from "@/app/actions";
import { surveyBrief, voiceNote } from "@/app/ai-actions";
import { estimate, parseNumber, toHectare, UNITS, type Unit } from "@/lib/rules";
import { useText } from "@/app/lang";
import { AiBox, List, today, useAct, useAi, type Props, type Value } from "./shared";

const MAX_SECONDS = 90;

export function SurveyStep({ claim }: Props) {
  const { t, STEPS } = useText();
  const assessor = useAct(claim);
  if (claim.assessor_appointed_on) return <SurveyForm claim={claim} appointed={claim.assessor_appointed_on} />;
  return (
    <section>
      <h2>{STEPS[1]}</h2>
      <form onSubmit={assessor.submit} className="call">
        <p>{t("বিমা সংস্থা ৪৮ ঘণ্টার মধ্যে মূল্যায়নকারী নিয়োগ করে। নিয়োগ হলে এখানে লিখুন। তার পর ১০ দিনের মধ্যে পরিদর্শন শেষ করতে হবে।", "The insurer appoints an assessor within 48 hours. Record it here; the survey is then due within 10 days.")}</p>
        <div className="field">
          <label htmlFor="name">{t("মূল্যায়নকারীর নাম", "Assessor's name")}</label>
          <input id="name" name="name" required autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="appointed_on">{t("নিয়োগের তারিখ", "Appointed on")}</label>
          <input id="appointed_on" name="appointed_on" type="date" max={today()} required />
        </div>
        <p role="alert" className="error">{assessor.error}</p>
        <button className="primary" name="action" value="assessor" disabled={assessor.pending}>{t("নিয়োগ নথিভুক্ত করুন", "Record appointment")}</button>
      </form>
    </section>
  );
}

function SurveyForm({ claim, appointed }: { claim: Props["claim"]; appointed: string }) {
  const { t, num, rupees, digits, UNIT, STEPS, ERROR } = useText();
  const key = `survey:${claim.id}`;
  const photoKey = `photos:${claim.id}`;
  const form = useRef<HTMLFormElement>(null);
  const { pending, error, submit } = useAct(claim, () => {
    localStorage.removeItem(key);
    localStorage.removeItem(photoKey);
  });
  const brief = useAi<{ items: string[] }>();
  const voice = useAi<Value<typeof voiceNote>>();
  const recorder = useRecorder();
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState("");

  const set = (name: string, value: string | boolean) => {
    const el = form.current?.elements.namedItem(name);
    if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = value === true;
    else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.value = String(value);
  };

  const refresh = () => {
    if (!form.current) return;
    const data = new FormData(form.current);
    const entered = toHectare(parseNumber(String(data.get("area_value"))), String(data.get("area_unit")) as Unit);
    // Same 1% rounding allowance as record_action in the database.
    const area = entered <= claim.insured_area_ha * 1.01 ? Math.min(entered, claim.insured_area_ha) : entered;
    const loss = parseNumber(String(data.get("loss_pct")));
    if (Number.isNaN(area) || Number.isNaN(loss)) setPreview("");
    else if (area > claim.insured_area_ha) setPreview(t(`${num(area)} হেক্টর, যা বিমাকৃত ${num(claim.insured_area_ha)} হেক্টরের বেশি।`, `${num(area)} ha, more than the insured ${num(claim.insured_area_ha)} ha.`));
    else setPreview(`${num(area)} ${t("হেক্টর। আনুমানিক দাবি", "ha. Estimated claim")} ${rupees(estimate(claim.sum_insured, claim.insured_area_ha, area, loss))}`);
    return data;
  };
  const save = () => {
    const data = refresh();
    if (data) localStorage.setItem(key, JSON.stringify([...data].filter(([k]) => k !== "photos")));
  };

  // A field visit often loses signal: restore what was typed on this phone, else the last saved survey.
  useEffect(() => {
    const s = claim.survey;
    if (s) {
      set("visited_on", s.visited_on);
      set("area_value", digits(s.affected_area_ha));
      set("area_unit", "hectare");
      set("loss_pct", digits(s.loss_pct));
      set("crop_stage", s.crop_stage);
      set("notes", s.notes);
    }
    let savedPhotos = s?.photos ?? [];
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as [string, string][];
      saved.forEach(([k, v]) => set(k, v === "on" ? true : v));
      savedPhotos = JSON.parse(localStorage.getItem(photoKey) ?? "null") ?? savedPhotos;
    } catch {
      localStorage.removeItem(key);
      localStorage.removeItem(photoKey);
    }
    setPhotos(savedPhotos);
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore once per claim
  }, [claim.id]);

  const addPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setPhotoError("");
    try {
      const f = new FormData();
      f.set("photo", await shrink(file), "photo.jpg");
      const r = await uploadPhoto(claim.id, f);
      if (r.path) {
        const next = [...photos, r.path];
        setPhotos(next);
        localStorage.setItem(photoKey, JSON.stringify(next));
      } else setPhotoError(r.error ?? ERROR.offline);
    } catch {
      setPhotoError(ERROR.offline);
    }
    setUploading(false);
  };

  const fill = (v: Value<typeof voiceNote>) => {
    if (v.area_value != null) set("area_value", digits(v.area_value));
    if (v.area_unit) set("area_unit", v.area_unit);
    if (v.loss_pct != null) set("loss_pct", digits(v.loss_pct));
    if (v.crop_stage) set("crop_stage", v.crop_stage);
    if (v.observations) set("notes", v.observations);
    if (v.assessor_present != null) set("assessor_present", v.assessor_present);
    if (v.farmer_present != null) set("farmer_present", v.farmer_present);
    save();
  };
  const toggleRecording = async () => {
    const wav = await recorder.toggle();
    if (!wav) return;
    const f = new FormData();
    f.set("audio", wav, "note.wav");
    voice.run(() => voiceNote(claim.id, f), fill);
  };

  return (
    <section>
      <h2>{STEPS[1]}</h2>
      <AiBox title={t("মাঠে কী দেখবেন", "What to check in the field")} button={t("AI তালিকা দিন", "Get an AI checklist")} ai={brief} onClick={() => brief.run(() => surveyBrief(claim.id))}>
        {brief.value && <List items={brief.value.items} />}
      </AiBox>
      <AiBox
        title={t("মুখে বলুন, ফর্ম ভরে যাবে", "Speak, and the form fills in")}
        button={recorder.recording ? t("থামান ও ফর্ম ভরুন", "Stop and fill the form") : t("বলা শুরু করুন", "Start speaking")}
        ai={{ pending: voice.pending, error: recorder.error || voice.error }}
        onClick={toggleRecording}
      >
        {recorder.recording && <p>{t("শুনছি… জমির পরিমাণ, ক্ষতির হার, ফসলের অবস্থা ও কারা উপস্থিত বলুন। (সর্বোচ্চ ৯০ সেকেন্ড)", "Listening… say the area, the loss, the crop condition and who is present. (up to 90 seconds)")}</p>}
        {voice.value && !recorder.recording && <p>{t("যা শোনা গেছে:", "Heard:")} “{voice.value.transcript}” {t("নিচের প্রতিটি ঘর মিলিয়ে নিন।", "Check every field below.")}</p>}
      </AiBox>

      <form ref={form} onSubmit={submit} onInput={save}>
        <div className="field">
          <label htmlFor="visited_on">{t("পরিদর্শনের তারিখ", "Surveyed on")}</label>
          <input id="visited_on" name="visited_on" type="date" min={appointed} max={today()} required />
        </div>
        <div className="pair">
          <div className="field">
            <label htmlFor="area_value">{t("ক্ষতিগ্রস্ত জমি", "Affected area")}</label>
            <input id="area_value" name="area_value" inputMode="decimal" autoComplete="off" required />
          </div>
          <div className="field">
            <label htmlFor="area_unit">{t("একক", "Unit")}</label>
            <select id="area_unit" name="area_unit">
              {(Object.keys(UNITS) as Unit[]).map((u) => <option key={u} value={u}>{UNIT[u]}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="loss_pct">{t("ক্ষতির হার (১০০-এর মধ্যে কত)", "Loss (out of 100)")}</label>
          <input id="loss_pct" name="loss_pct" inputMode="decimal" autoComplete="off" required />
        </div>
        <p role="status" className="hint">{preview}</p>
        <div className="field">
          <label htmlFor="crop_stage">{t("ফসলের অবস্থা", "Crop condition")}</label>
          <input id="crop_stage" name="crop_stage" autoComplete="off" required />
        </div>
        <div className="field">
          <label htmlFor="notes">{t("পর্যবেক্ষণ", "Observations")}</label>
          <textarea id="notes" name="notes" rows={4} />
        </div>
        <fieldset>
          <legend>{t("কারা উপস্থিত ছিলেন", "Who was present")}</legend>
          <label className="check"><input type="checkbox" name="assessor_present" required /> {t("বিমা সংস্থার মূল্যায়নকারী", "Insurer's assessor")} ({claim.assessor_name})</label>
          <label className="check"><input type="checkbox" name="farmer_present" required /> {t("কৃষক", "Farmer")} ({claim.farmer_name})</label>
        </fieldset>
        <div className="field">
          <label htmlFor="photo">{t("মাঠের ছবি (সর্বোচ্চ ৪টি)", "Field photos (up to 4)")}</label>
          <input
            id="photo"
            type="file"
            accept="image/*"
            capture="environment"
            disabled={uploading || photos.length >= 4}
            onChange={(e) => {
              void addPhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <p role="status" className="hint">{uploading ? t("ছবি আপলোড হচ্ছে…", "Uploading photo…") : photos.length ? t(`${num(photos.length)}টি ছবি যোগ হয়েছে`, `${photos.length} photo(s) added`) : ""}</p>
          {photos.map((p) => <input key={p} type="hidden" name="photos" value={p} />)}
        </div>
        <p role="alert" className="error">{error || photoError}</p>
        <button className="primary" name="action" value="survey" disabled={pending || uploading}>{t("পরিদর্শন শেষ, মূল্যায়নে যান", "Survey done, go to assessment")}</button>
      </form>
    </section>
  );
}

/** Shrinks to 1600px before upload, for slow rural networks. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("encode"))), "image/jpeg", 0.8));
}

function useRecorder() {
  const { t } = useText();
  const media = useRef<MediaRecorder>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");

  /** First call starts; second call stops and resolves to a WAV blob. */
  const toggle = async (): Promise<Blob | null> => {
    const active = media.current;
    if (active) {
      const chunks: Blob[] = [];
      active.addEventListener("dataavailable", (e) => chunks.push(e.data));
      const stopped = new Promise((r) => active.addEventListener("stop", r, { once: true }));
      if (active.state === "recording") active.stop();
      await stopped;
      active.stream.getTracks().forEach((t) => t.stop());
      media.current = null;
      setRecording(false);
      try {
        return await toWav(new Blob(chunks));
      } catch {
        setError(t("রেকর্ডিং পড়া যায়নি। আবার বলুন বা হাতে লিখুন।", "The recording could not be read. Speak again or type it."));
        return null;
      }
    }
    try {
      setError("");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      media.current = new MediaRecorder(stream);
      media.current.start();
      setRecording(true);
    } catch {
      setError(t("মাইক ব্যবহারের অনুমতি নেই। হাতে লিখে চালিয়ে যান।", "Microphone not allowed. Type it instead."));
    }
    return null;
  };
  useEffect(() => () => media.current?.stream.getTracks().forEach((t) => t.stop()), []);
  return { recording, error, toggle };
}

/** Gemini does not list WebM audio as supported, so send 16 kHz mono WAV, cut to MAX_SECONDS. */
async function toWav(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(Math.min(decoded.duration, MAX_SECONDS) * rate), rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([view], { type: "audio/wav" });
}

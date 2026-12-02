import { latinDigits, type Claim, type Deadline, type Unit } from "./rules";

export type Lang = "bn" | "en";
type Labels = Record<string, string>;

type Dictionary = {
  STEPS: string[];
  PERIL: Record<Claim["peril"], string>;
  CHANNEL: Record<Claim["channel"], string>;
  STATUS: Record<Claim["status"], string>;
  DOCS: Labels;
  UNIT: Record<Unit, string>;
  DEADLINE: Record<Deadline["kind"], string>;
  ACTION: Labels;
  FIELD: Labels;
  ERROR: Labels;
};

const bn: Dictionary = {
  STEPS: ["আবেদন যাচাই", "যৌথ পরিদর্শন", "ক্ষতি মূল্যায়ন", "সিদ্ধান্ত"],
  PERIL: { hailstorm: "শিলাবৃষ্টি", inundation: "জলমগ্নতা", cloudburst: "মেঘভাঙা বৃষ্টি", landslide: "ভূমিধস", lightning_fire: "বজ্রপাতে আগুন" },
  CHANNEL: { app: "ফসল বিমা অ্যাপ", helpline: "হেল্পলাইন ১৪৪৪৭", office: "কৃষি অফিসে" },
  STATUS: { open: "চলমান", returned: "ফেরত পাঠানো", approved: "অনুমোদিত", rejected: "বাতিল" },
  DOCS: { identity: "পরিচয়পত্র", land: "জমির নথি (খতিয়ান/পরচা)", policy: "বিমার রসিদ", bank: "ব্যাঙ্ক পাসবইয়ের প্রথম পাতা", photo: "ক্ষতির ছবি" },
  UNIT: { bigha: "বিঘা", decimal: "শতক", acre: "একর", hectare: "হেক্টর" },
  DEADLINE: { forward: "বিমা সংস্থায় পাঠাতে", assessor: "মূল্যায়নকারী নিয়োগে", survey: "যৌথ পরিদর্শনে", decision: "রিপোর্ট ও সিদ্ধান্তে" },
  ACTION: {
    created: "আবেদন নথিভুক্ত",
    forward: "বিমা সংস্থায় পাঠানো হয়েছে",
    verify: "আবেদন যাচাই সম্পন্ন",
    assessor: "মূল্যায়নকারী নিয়োগ নথিভুক্ত",
    survey: "যৌথ পরিদর্শন সম্পন্ন",
    assess: "ক্ষতির হিসাব নিশ্চিত",
    back: "আগের ধাপে ফেরানো হয়েছে",
    return: "তথ্যের জন্য ফেরত",
    resume: "আবার চালু",
    approve: "অনুমোদন: বিমা সংস্থাকে সুপারিশ",
    reject: "বাতিল",
    "ai:read_form": "AI ফর্ম পড়েছে",
    "ai:missing_message": "AI বার্তার খসড়া",
    "ai:survey_brief": "AI পরিদর্শন তালিকা",
    "ai:voice_note": "AI কথা থেকে তথ্য",
    "ai:contradictions": "AI অসঙ্গতি পরীক্ষা",
    "ai:letter": "AI চিঠির খসড়া",
  },
  FIELD: {
    farmer_name: "কৃষকের নাম",
    policy_no: "বিমা আবেদন নম্বর",
    dag_no: "দাগ নম্বর",
    crop: "ফসল",
    insured_area_ha: "বিমাকৃত জমি (হেক্টর)",
    event_date: "ঘটনার তারিখ",
    docs: "মিলিয়ে দেখা নথি",
    note: "মন্তব্য",
    name: "নাম",
    appointed_on: "নিয়োগের তারিখ",
    visited_on: "পরিদর্শনের তারিখ",
    affected_area_ha: "ক্ষতিগ্রস্ত জমি (হেক্টর)",
    loss_pct: "ক্ষতির হার (%)",
    crop_stage: "ফসলের অবস্থা",
    notes: "পর্যবেক্ষণ",
    estimate: "আনুমানিক দাবি (টাকা)",
    letter: "চিঠি",
    transcript: "কথার লিপি",
    observations: "পর্যবেক্ষণ",
    area_value: "জমির পরিমাণ",
    area_unit: "একক",
    text: "লেখা",
    items: "তালিকা",
    unclear: "অস্পষ্ট অংশ",
  },
  ERROR: {
    conflict: "এই আবেদনটি ইতিমধ্যে বদলে গেছে। পাতাটি আবার খুলে দেখুন।",
    forbidden: "এই কাজের অনুমতি নেই। আবার লগ ইন করুন।",
    note_required: "কারণ লিখুন।",
    not_forwarded: "আগে বিমা সংস্থায় পাঠান, তারপর যাচাই শেষ করুন।",
    no_assessor: "আগে মূল্যায়নকারীর নাম ও নিয়োগের তারিখ লিখুন।",
    not_joint: "যৌথ পরিদর্শনে মূল্যায়নকারী ও কৃষক দুজনের উপস্থিতি দরকার।",
    bad_input: "তথ্য ঠিক নেই। জমি, ক্ষতির হার ও তারিখ আবার দেখুন।",
    letter_required: "চিঠি খালি রাখা যাবে না।",
    bad_transition: "এই অবস্থায় কাজটি করা যাবে না। পাতাটি আবার খুলে দেখুন।",
    save_failed: "সংরক্ষণ হয়নি। আবার চেষ্টা করুন।",
    login_failed: "ইমেল বা পাসওয়ার্ড মেলেনি। আবার চেষ্টা করুন।",
    not_officer: "এই অ্যাকাউন্টের কৃষি আধিকারিকের অনুমতি নেই।",
    photo_bad: "ছবিটি নেওয়া যায়নি।",
    photo_failed: "ছবি আপলোড হয়নি। আবার চেষ্টা করুন।",
    ai_down: "AI এখন সাহায্য করতে পারছে না। নিজে পূরণ করে কাজ চালিয়ে যান।",
    offline: "সংযোগ নেই বা সার্ভার সাড়া দিচ্ছে না। লেখা মুছে যায়নি, আবার চেষ্টা করুন।",
  },
};

const en: Dictionary = {
  STEPS: ["Verify claim", "Joint survey", "Assess loss", "Decide"],
  PERIL: { hailstorm: "Hailstorm", inundation: "Inundation", cloudburst: "Cloudburst", landslide: "Landslide", lightning_fire: "Lightning fire" },
  CHANNEL: { app: "Crop Insurance App", helpline: "Helpline 14447", office: "Agriculture office" },
  STATUS: { open: "In progress", returned: "Returned", approved: "Approved", rejected: "Rejected" },
  DOCS: { identity: "Identity proof", land: "Land record (khatian/parcha)", policy: "Insurance receipt", bank: "Bank passbook, first page", photo: "Photo of the damage" },
  UNIT: { bigha: "bigha", decimal: "decimal", acre: "acre", hectare: "hectare" },
  DEADLINE: { forward: "Forward to insurer", assessor: "Assessor appointment", survey: "Joint survey", decision: "Report and decision" },
  ACTION: {
    created: "Claim recorded",
    forward: "Forwarded to insurer",
    verify: "Verification completed",
    assessor: "Assessor appointment recorded",
    survey: "Joint survey completed",
    assess: "Loss figures confirmed",
    back: "Sent back one step",
    return: "Returned for information",
    resume: "Resumed",
    approve: "Approved: recommended to insurer",
    reject: "Rejected",
    "ai:read_form": "AI read the form",
    "ai:missing_message": "AI drafted a message",
    "ai:survey_brief": "AI survey checklist",
    "ai:voice_note": "AI filled from speech",
    "ai:contradictions": "AI contradiction check",
    "ai:letter": "AI drafted the letter",
  },
  FIELD: {
    farmer_name: "Farmer's name",
    policy_no: "Insurance application no.",
    dag_no: "Plot (dag) no.",
    crop: "Crop",
    insured_area_ha: "Insured area (ha)",
    event_date: "Date of event",
    docs: "Documents checked",
    note: "Note",
    name: "Name",
    appointed_on: "Appointed on",
    visited_on: "Surveyed on",
    affected_area_ha: "Affected area (ha)",
    loss_pct: "Loss (%)",
    crop_stage: "Crop condition",
    notes: "Observations",
    estimate: "Estimated claim (₹)",
    letter: "Letter",
    transcript: "Transcript",
    observations: "Observations",
    area_value: "Area",
    area_unit: "Unit",
    text: "Text",
    items: "List",
    unclear: "Unclear",
  },
  ERROR: {
    conflict: "This claim has changed since you opened it. Reload the page.",
    forbidden: "You do not have permission for this. Log in again.",
    note_required: "Write the reason.",
    not_forwarded: "Forward it to the insurer first, then finish verification.",
    no_assessor: "First enter the assessor's name and appointment date.",
    not_joint: "A joint survey needs both the assessor and the farmer present.",
    bad_input: "Something is not right. Check the area, loss and date again.",
    letter_required: "The letter cannot be empty.",
    bad_transition: "This cannot be done at this stage. Reload the page.",
    save_failed: "Not saved. Try again.",
    login_failed: "Email or password did not match. Try again.",
    not_officer: "This account does not have officer access.",
    photo_bad: "That photo could not be used.",
    photo_failed: "Photo not uploaded. Try again.",
    ai_down: "AI cannot help right now. Fill it in yourself and carry on.",
    offline: "No connection, or the server is not responding. Nothing you typed is lost; try again.",
  },
};

// Records hold crop names in Bengali. Names not listed here are shown as recorded.
const CROP_EN: Labels = { "আমন ধান": "Aman paddy", "সরষে": "Mustard", "আলু": "Potato" };

function make(lang: Lang, dictionary: Dictionary) {
  const isBn = lang === "bn";
  const locale = isBn ? "bn-IN" : "en-IN";
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const dateFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const timeFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const num = (v: number) => n.format(v);
  return {
    ...dictionary,
    lang,
    /** Picks the wording for the current language. */
    t: (b: string, e: string) => (isBn ? b : e),
    cropName: (s: string) => (isBn ? s : (CROP_EN[s] ?? s)),
    num,
    rupees: (v: number) => `₹${n.format(Math.round(v))}`,
    /** Digits in the current script, without grouping: phone numbers, years, identifiers. */
    digits: (s: string | number) => (isBn ? String(s).replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d))) : latinDigits(String(s))),
    date: (s: string) => dateFmt.format(new Date(s)),
    dateTime: (s: string) => timeFmt.format(new Date(s)),
    deadlineText(d: Deadline, now: number): string {
      const hours = (d.due.getTime() - now) / 3600e3;
      const abs = Math.abs(hours);
      const label = dictionary.DEADLINE[d.kind];
      const whole = Math.floor(abs < 48 ? abs : abs / 24);
      if (isBn) {
        const span = abs < 1 ? "১ ঘণ্টারও কম" : `${num(whole)} ${abs < 48 ? "ঘণ্টা" : "দিন"}`;
        return `${label} ${span} ${hours < 0 ? "দেরি" : "বাকি"}`;
      }
      const span = abs < 1 ? "under 1 hour" : `${whole} ${abs < 48 ? "hour" : "day"}${whole === 1 ? "" : "s"}`;
      return `${label}: ${span} ${hours < 0 ? "overdue" : "left"}`;
    },
  };
}

export const TEXT = { bn: make("bn", bn), en: make("en", en) };

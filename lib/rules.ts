// Plain rules. Nothing in this file is decided by AI.

const HOUR = 3600e3;
const DAY = 24 * HOUR;

export type Claim = {
  id: string;
  claim_no: string;
  farmer_name: string;
  guardian_name: string;
  mobile: string;
  village: string;
  gram_panchayat: string;
  mouza: string;
  dag_no: string;
  policy_no: string;
  crop: string;
  insured_area_ha: number;
  sum_insured: number;
  peril: "hailstorm" | "inundation" | "cloudburst" | "landslide" | "lightning_fire";
  event_at: string;
  reported_at: string;
  channel: "app" | "helpline" | "office";
  form_path: string | null;
  forwarded_at: string | null;
  assessor_name: string | null;
  assessor_appointed_on: string | null;
  step: 1 | 2 | 3 | 4;
  status: "open" | "returned" | "approved" | "rejected";
  intake: { docs: string[]; note: string } | null;
  survey: Survey | null;
  assessment: { affected_area_ha: number; loss_pct: number; estimate: number } | null;
  decision: { note: string | null; letter?: string } | null;
  version: number;
};

export type Survey = {
  visited_on: string;
  affected_area_ha: number;
  loss_pct: number;
  crop_stage: string;
  notes: string;
  assessor_present: boolean;
  farmer_present: boolean;
  photos: string[];
};

export type ClaimEvent = {
  id: number;
  actor_name: string;
  action: string;
  step: number;
  note: string | null;
  data: Record<string, unknown>;
  created_at: string;
};

export type Deadline = { kind: "forward" | "assessor" | "survey" | "decision"; due: Date };

/** PMFBY 2023 localized-calamity limits: 48h to forward, 48h to appoint, 10 days to assess. */
export function nextDeadline(c: Claim): Deadline | null {
  if (c.status !== "open") return null;
  const reported = Date.parse(c.reported_at);
  if (c.channel === "office" && !c.forwarded_at) return { kind: "forward", due: new Date(reported + 2 * DAY) };
  if (!c.assessor_appointed_on) {
    const from = c.forwarded_at ? Date.parse(c.forwarded_at) : reported;
    return { kind: "assessor", due: new Date(from + 2 * DAY) };
  }
  const endOfDay = Date.parse(`${c.assessor_appointed_on}T23:59:59+05:30`);
  return { kind: c.step <= 2 ? "survey" : "decision", due: new Date(endOfDay + 10 * DAY) };
}

export type Urgency = "overdue" | "soon" | "normal" | "none";

export function urgency(c: Claim, now: number): Urgency {
  const d = nextDeadline(c);
  if (!d) return "none";
  const left = d.due.getTime() - now;
  return left < 0 ? "overdue" : left < DAY ? "soon" : "normal";
}

/** Open claims by deadline, then returned ones, then closed ones. */
export function byPriority(a: Claim, b: Claim): number {
  const rank = (c: Claim) => (c.status === "open" ? 0 : c.status === "returned" ? 1 : 2);
  return (
    rank(a) - rank(b) ||
    (nextDeadline(a)?.due.getTime() ?? 0) - (nextDeadline(b)?.due.getTime() ?? 0) ||
    Date.parse(b.reported_at) - Date.parse(a.reported_at)
  );
}

/** The farmer must report within 72 hours of the event. Flagged to the officer, never auto-rejected. */
export function isLateReport(c: Claim): boolean {
  return Date.parse(c.reported_at) - Date.parse(c.event_at) > 72 * HOUR;
}

export function estimate(sumInsured: number, insuredHa: number, affectedHa: number, lossPct: number): number {
  return Math.round(((sumInsured * affectedHa) / insuredHa) * (lossPct / 100));
}

/** West Bengal: 1 bigha = 33 decimal (shatak); 1 hectare = 247.105 decimal. */
export const UNITS = { bigha: 33 / 247.105, decimal: 1 / 247.105, acre: 100 / 247.105, hectare: 1 } as const;
export type Unit = keyof typeof UNITS;

export function toHectare(value: number, unit: Unit): number {
  return Math.round(value * UNITS[unit] * 10000) / 10000;
}

export function latinDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

/** Accepts Bengali or Latin digits. Returns NaN for anything that is not a plain number. */
export function parseNumber(s: string): number {
  const t = latinDigits(s).replace(/,/g, "").trim();
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export type FormReading = {
  farmer_name: string | null;
  policy_no: string | null;
  dag_no: string | null;
  crop: string | null;
  area_value: number | null;
  area_unit: Unit | null;
  event_date: string | null;
};

const norm = (s: string) => latinDigits(s.normalize("NFC")).toLowerCase().replace(/[\s\-/.,।]/g, "");

/** AI reads the paper; this comparison decides what counts as a mismatch. */
export function mismatches(f: FormReading, c: Claim): { field: string; form: string; record: string }[] {
  const out: { field: string; form: string; record: string }[] = [];
  for (const field of ["farmer_name", "policy_no", "dag_no", "crop"] as const) {
    const read = f[field];
    if (read && norm(read) !== norm(c[field])) out.push({ field, form: read, record: c[field] });
  }
  if (f.area_value != null && f.area_unit) {
    const ha = toHectare(f.area_value, f.area_unit);
    if (Math.abs(ha - c.insured_area_ha) > c.insured_area_ha * 0.05)
      out.push({ field: "insured_area_ha", form: String(ha), record: String(c.insured_area_ha) });
  }
  if (f.event_date) {
    const recorded = new Date(Date.parse(c.event_at) + 5.5 * HOUR).toISOString().slice(0, 10);
    if (f.event_date !== recorded) out.push({ field: "event_date", form: f.event_date, record: recorded });
  }
  return out;
}

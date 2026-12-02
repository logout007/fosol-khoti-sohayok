import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getText } from "@/lib/lang";
import { requireOfficer } from "@/lib/supabase";
import { isLateReport, nextDeadline, urgency, type Claim, type ClaimEvent } from "@/lib/rules";
import { Work } from "./work";

// AI calls run inside this route's server actions.
export const maxDuration = 60;

async function Details({ event }: { event: ClaimEvent }) {
  const { t, num, digits, DOCS, UNIT, FIELD } = await getText();
  const show = (key: string, v: unknown): string => {
    if (key === "docs") return (v as string[]).map((d) => DOCS[d] ?? d).join(", ");
    if (key === "area_unit") return UNIT[v as keyof typeof UNIT] ?? String(v);
    if (key === "visited_on" || key === "appointed_on" || key === "event_date") return digits(String(v));
    if (typeof v === "number") return num(v);
    if (Array.isArray(v)) return v.join("; ");
    return String(v);
  };
  const rows = Object.entries(event.data).filter(([k, v]) => k in FIELD && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0));
  if (rows.length === 0) return null;
  return (
    <details>
      <summary>{t("বিস্তারিত", "Details")}</summary>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}><dt>{FIELD[k]}</dt><dd>{show(k, v)}</dd></div>
        ))}
      </dl>
    </details>
  );
}

export default async function ClaimPage({ params }: PageProps<"/claims/[id]">) {
  await connection();
  const { id } = await params;
  const { sb } = await requireOfficer();
  const { t, num, cropName, rupees, digits, date, dateTime, deadlineText, ACTION, CHANNEL, PERIL, STATUS, STEPS } = await getText();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [{ data: claim, error }, { data: events, error: eventsError }] = await Promise.all([
    sb.from("claims").select("*").eq("id", id).maybeSingle<Claim>(),
    sb.from("events").select("*").eq("claim_id", id).order("id", { ascending: false }).returns<ClaimEvent[]>(),
  ]);
  if (error || eventsError) throw new Error(error?.message ?? eventsError?.message);
  if (!claim) notFound();

  const paths = [claim.form_path, ...(claim.survey?.photos ?? [])].filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await sb.storage.from("claims").createSignedUrls(paths, 3600) : { data: [] };
  const url = (p: string | null) => signed?.find((s) => s.path === p)?.signedUrl ?? null;
  const formUrl = url(claim.form_path);
  const photoUrls = (claim.survey?.photos ?? []).map(url).filter((u): u is string => !!u);

  const now = new Date().getTime();
  const deadline = nextDeadline(claim);
  return (
    <main className="claim">
      <Link href="/" className="back-link">← {t("সব আবেদন", "All claims")}</Link>
      <header>
        <h1>{claim.farmer_name}</h1>
        <p className="sub">{cropName(claim.crop)}, {PERIL[claim.peril]}, {t("আবেদন", "claim")} {claim.claim_no}</p>
        {deadline ? (
          <p className={`deadline ${urgency(claim, now)}`}>{deadlineText(deadline, now)}</p>
        ) : (
          <p className={`deadline ${claim.status}`}>{STATUS[claim.status]}</p>
        )}
      </header>

      <nav aria-label={t("কাজের ধাপ", "Steps")}>
        <ol className="steps">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = n < claim.step || claim.status === "approved";
            const current = n === claim.step && claim.status !== "approved";
            return (
              <li key={label} className={done ? "done" : current ? "current" : ""} aria-current={current ? "step" : undefined}>
                <span className="n">{done ? "✓" : num(n)}</span> {label}
              </li>
            );
          })}
        </ol>
      </nav>

      {isLateReport(claim) && (
        <p className="warn">
          {t(
            "ঘটনার ৭২ ঘণ্টা পরে জানানো হয়েছে। কারণ জেনে আপনিই সিদ্ধান্ত নিন; এর জন্য আবেদন নিজে থেকে বাতিল হয় না।",
            "Reported more than 72 hours after the event. Find out why and decide yourself; the claim is not rejected automatically.",
          )}
        </p>
      )}

      <div className="columns">
        <Work key={`${claim.step}-${claim.status}`} claim={claim} formUrl={formUrl} photoUrls={photoUrls} />

        <aside>
          <section>
            <h2>{t("আবেদনের তথ্য", "Claim details")}</h2>
            <dl>
              <div><dt>{t("পিতা/স্বামী", "Father/husband")}</dt><dd>{claim.guardian_name}</dd></div>
              <div><dt>{t("গ্রাম", "Village")}</dt><dd>{claim.village}, {claim.gram_panchayat} {t("গ্রাম পঞ্চায়েত", "gram panchayat")}</dd></div>
              <div><dt>{t("মৌজা ও দাগ", "Mouza and plot")}</dt><dd>{claim.mouza}, {t("দাগ", "dag")} {digits(claim.dag_no)}</dd></div>
              <div><dt>{t("মোবাইল", "Mobile")}</dt><dd><a href={`tel:${claim.mobile}`}>{digits(claim.mobile)}</a></dd></div>
              <div><dt>{t("বিমা আবেদন নম্বর", "Insurance application")}</dt><dd>{claim.policy_no}</dd></div>
              <div><dt>{t("বিমাকৃত জমি", "Insured area")}</dt><dd>{num(claim.insured_area_ha)} {t("হেক্টর", "ha")}</dd></div>
              <div><dt>{t("বিমার অঙ্ক", "Sum insured")}</dt><dd>{rupees(claim.sum_insured)}</dd></div>
              <div><dt>{t("ঘটনা", "Event")}</dt><dd>{dateTime(claim.event_at)}</dd></div>
              <div><dt>{t("জানানো", "Reported")}</dt><dd>{dateTime(claim.reported_at)}, {CHANNEL[claim.channel]}</dd></div>
              {claim.forwarded_at && <div><dt>{t("বিমা সংস্থায় পাঠানো", "Forwarded to insurer")}</dt><dd>{dateTime(claim.forwarded_at)}</dd></div>}
              {claim.assessor_name && claim.assessor_appointed_on && (
                <div><dt>{t("মূল্যায়নকারী", "Assessor")}</dt><dd>{claim.assessor_name}, {date(claim.assessor_appointed_on)}</dd></div>
              )}
            </dl>
          </section>

          <section>
            <h2>{t("ইতিহাস", "History")}</h2>
            <ol className="history">
              {events?.map((e) => (
                <li key={e.id} className={e.action.startsWith("ai:") ? "ai" : ""}>
                  <strong>{ACTION[e.action] ?? e.action}</strong>
                  <span className="meta">{dateTime(e.created_at)}, {e.actor_name}</span>
                  {e.note && <p>{e.note}</p>}
                  {e.data.ai_edited === "yes" && <p className="meta">{t("AI খসড়া কর্মী বদলে নিয়েছেন", "Officer edited the AI draft")}</p>}
                  <Details event={e} />
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
}

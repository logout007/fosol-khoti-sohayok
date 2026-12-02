import Link from "next/link";
import { connection } from "next/server";
import { getText } from "@/lib/lang";
import { requireOfficer } from "@/lib/supabase";
import { byPriority, isLateReport, nextDeadline, urgency, type Claim } from "@/lib/rules";
import { signOut } from "./actions";

const FILTERS = ["urgent", "open", "returned", "done"] as const;
type Filter = (typeof FILTERS)[number];

export default async function Overview({ searchParams }: PageProps<"/">) {
  await connection();
  const { sb, name } = await requireOfficer();
  const { t, num, cropName, deadlineText, PERIL, STATUS, STEPS } = await getText();
  const { data, error } = await sb.from("claims").select("*").returns<Claim[]>();
  if (error) throw new Error(error.message);
  const now = new Date().getTime();
  const claims = data.sort(byPriority);

  const groups: Record<Filter, Claim[]> = {
    urgent: claims.filter((c) => ["overdue", "soon"].includes(urgency(c, now))),
    open: claims.filter((c) => c.status === "open"),
    returned: claims.filter((c) => c.status === "returned"),
    done: claims.filter((c) => c.status === "approved" || c.status === "rejected"),
  };
  const label: Record<Filter, string> = {
    urgent: t("আগে দেখুন", "Needs attention"),
    open: t("চলমান", "In progress"),
    returned: t("ফেরত পাঠানো", "Returned"),
    done: t("নিষ্পত্তি", "Closed"),
  };
  const { f } = await searchParams;
  const active = FILTERS.find((k) => k === f) ?? (groups.urgent.length ? "urgent" : "open");
  const overdue = groups.urgent.filter((c) => urgency(c, now) === "overdue").length;
  const soon = groups.urgent.length - overdue;

  return (
    <main className="overview">
      <header className="top">
        <div>
          <h1>{t("আজকের কাজ", "Today's work")}</h1>
          <p>{name}</p>
        </div>
        <form action={signOut}><button>{t("লগ আউট", "Log out")}</button></form>
      </header>
      <p className="summary">
        {overdue ? t(`${num(overdue)}টি আবেদনের সময়সীমা পেরিয়েছে।`, `${overdue} past deadline.`) : t("কোনো সময়সীমা পেরোয়নি।", "None past deadline.")}{" "}
        {t(`আরও ${num(soon)}টির সময় ২৪ ঘণ্টার মধ্যে শেষ হবে।`, `${soon} more due within 24 hours.`)}
      </p>
      <nav aria-label={t("আবেদনের ভাগ", "Claim groups")} className="tabs">
        {FILTERS.map((k) => (
          <Link key={k} href={`/?f=${k}`} aria-current={k === active ? "page" : undefined}>
            {label[k]} <span>{num(groups[k].length)}</span>
          </Link>
        ))}
      </nav>
      <ul className="cards">
        {groups[active].map((c) => {
          const d = nextDeadline(c);
          return (
            <li key={c.id}>
              <Link href={`/claims/${c.id}`}>
                <span className={`deadline ${d ? urgency(c, now) : c.status}`}>{d ? deadlineText(d, now) : STATUS[c.status]}</span>
                <strong>{c.farmer_name}</strong>
                <span>{cropName(c.crop)}, {PERIL[c.peril]}</span>
                <span className="meta">{c.village}, {t("আবেদন", "claim")} {c.claim_no}</span>
                {isLateReport(c) && c.status === "open" && <span className="meta">{t("৭২ ঘণ্টা পরে জানানো", "Reported after 72 hours")}</span>}
                {c.status === "open" && <span className="stage">{t(`ধাপ ${num(c.step)}/৪`, `Step ${c.step}/4`)}: {STEPS[c.step - 1]}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {groups[active].length === 0 && <p className="empty">{t("এই ভাগে এখন কোনো আবেদন নেই।", "No claims in this group.")}</p>}
    </main>
  );
}

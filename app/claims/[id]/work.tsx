"use client";

import { useState } from "react";
import { contradictions, draftLetter, missingMessage, readForm } from "@/app/ai-actions";
import { useText } from "@/app/lang";
import type { Claim } from "@/lib/rules";
import { TEXT } from "@/lib/text";
import { AiBox, List, useAct, useAi, type Props, type Value } from "./shared";
import { SurveyStep } from "./survey";

export function Work(props: Props) {
  const { claim } = props;
  const { t } = useText();
  if (claim.status !== "open") return <div className="work"><Closed claim={claim} /></div>;
  return (
    <div className="work">
      {claim.step === 1 && <Verify {...props} />}
      {claim.step === 2 && <SurveyStep {...props} />}
      {claim.step === 3 && <Assess {...props} />}
      {claim.step === 4 && <Decide claim={claim} choices={["approve", "reject", "return"]} />}
      {claim.step < 4 && (
        <details className="other">
          <summary>{t("ফেরত পাঠান বা বাতিল করুন", "Return or reject")}</summary>
          <Decide claim={claim} choices={["return", "reject"]} />
        </details>
      )}
      {claim.step > 1 && <Back claim={claim} />}
    </div>
  );
}

function Verify({ claim, formUrl }: Props) {
  const { t, num, digits, DOCS, FIELD, STEPS } = useText();
  const { pending, error, submit } = useAct(claim);
  const read = useAi<Value<typeof readForm>>();
  const message = useAi<{ text: string }>();
  const [docs, setDocs] = useState<string[]>(claim.intake?.docs ?? []);
  const missing = Object.keys(DOCS).filter((d) => !docs.includes(d));
  const mustForward = claim.channel === "office" && !claim.forwarded_at;
  return (
    <section>
      <h2>{STEPS[0]}</h2>
      {formUrl ? (
        <>
          <a href={formUrl} target="_blank" rel="noreferrer" className="form-image">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, expires hourly */}
            <img src={formUrl} alt={t("হাতে লেখা আবেদনপত্র, বড় করে দেখতে খুলুন", "Handwritten application, open to enlarge")} />
          </a>
          <AiBox title={t("ফর্ম মিলিয়ে দেখা", "Compare the form")} button={t("AI দিয়ে ফর্ম পড়ুন", "Read the form with AI")} ai={read} onClick={() => read.run(() => readForm(claim.id))}>
            {read.value && (
              <>
                {read.value.mismatches.length === 0 ? (
                  <p>{t("ফর্মের পড়া তথ্য নথির সঙ্গে মিলেছে।", "What was read from the form matches the record.")}</p>
                ) : (
                  <table>
                    <caption>{t("যা মেলেনি", "Does not match")}</caption>
                    <thead><tr><th scope="col">{t("তথ্য", "Field")}</th><th scope="col">{t("ফর্মে", "On form")}</th><th scope="col">{t("নথিতে", "On record")}</th></tr></thead>
                    <tbody>
                      {read.value.mismatches.map((m) => (
                        <tr key={m.field}><th scope="row">{FIELD[m.field]}</th><td>{digits(m.form)}</td><td>{digits(m.record)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {read.value.unclear.length > 0 && <><p>{t("ফাঁকা বা অস্পষ্ট:", "Blank or unclear:")}</p><List items={read.value.unclear} /></>}
              </>
            )}
          </AiBox>
        </>
      ) : (
        <p>{t("এই আবেদনে ফর্মের ছবি নেই। ফোনে বা অ্যাপে জানানো তথ্য নথিতে দেখুন।", "This claim has no form photo. See what was reported by phone or app in the claim details.")}</p>
      )}

      {mustForward && (
        <form onSubmit={submit} className="call">
          <p>{t("কৃষকের খবর ৪৮ ঘণ্টার মধ্যে বিমা সংস্থায় পাঠাতে হবে। সংস্থার পোর্টালে পাঠানোর পর এখানে জানান।", "The farmer's report must reach the insurer within 48 hours. Send it on the insurer's portal, then record it here.")}</p>
          <button className="primary" name="action" value="forward" disabled={pending}>{t("বিমা সংস্থায় পাঠিয়েছি", "I have forwarded it")}</button>
        </form>
      )}

      <form onSubmit={submit}>
        <fieldset>
          <legend>{t("যে নথি নিজে মিলিয়ে দেখেছেন", "Documents you have checked yourself")}</legend>
          {Object.entries(DOCS).map(([k, label]) => (
            <label key={k} className="check">
              <input type="checkbox" name="docs" value={k} checked={docs.includes(k)} onChange={(e) => setDocs(e.target.checked ? [...docs, k] : docs.filter((d) => d !== k))} />
              {label}
            </label>
          ))}
        </fieldset>
        {missing.length > 0 && (
          <AiBox
            title={t(`বাকি নথি: ${num(missing.length)}টি`, `Documents missing: ${missing.length}`)}
            button={t("AI দিয়ে কৃষককে বার্তা লিখুন", "Draft a message to the farmer (Bengali)")}
            ai={message}
            onClick={() => message.run(() => missingMessage(claim.id, missing))}
          >
            {message.value && (
              <>
                <p lang="bn">{message.value.text}</p>
                <a className="button" href={`sms:${claim.mobile}?body=${encodeURIComponent(message.value.text)}`}>{t("SMS-এ খুলুন", "Open in SMS")}</a>
              </>
            )}
          </AiBox>
        )}
        <div className="field">
          <label htmlFor="intake_note">{t("মন্তব্য", "Note")}</label>
          <textarea id="intake_note" name="intake_note" rows={2} defaultValue={claim.intake?.note} />
        </div>
        <p role="alert" className="error">{error}</p>
        <button className="primary" name="action" value="verify" disabled={pending}>{t("যাচাই শেষ, পরিদর্শনে যান", "Verified, go to survey")}</button>
      </form>
    </section>
  );
}

function Assess({ claim, photoUrls }: Props) {
  const { t, num, rupees, digits, FIELD, STEPS } = useText();
  const { pending, error, submit } = useAct(claim);
  const check = useAi<{ items: string[] }>();
  const s = claim.survey!;
  return (
    <section>
      <h2>{STEPS[2]}</h2>
      <dl>
        <div><dt>{FIELD.visited_on}</dt><dd>{digits(s.visited_on)}</dd></div>
        <div><dt>{FIELD.affected_area_ha}</dt><dd>{num(s.affected_area_ha)} / {num(claim.insured_area_ha)}</dd></div>
        <div><dt>{FIELD.loss_pct}</dt><dd>{num(s.loss_pct)}</dd></div>
        <div><dt>{FIELD.crop_stage}</dt><dd>{s.crop_stage}</dd></div>
        {s.notes && <div><dt>{FIELD.notes}</dt><dd>{s.notes}</dd></div>}
      </dl>
      {photoUrls.length > 0 && (
        <div className="photos">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed URLs, expire hourly */}
          {photoUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`${t("মাঠের ছবি", "Field photo")} ${num(i + 1)}`} /></a>)}
        </div>
      )}
      <AiBox title={t("অসঙ্গতি আছে কি না", "Contradictions")} button={t("AI দিয়ে মিলিয়ে দেখুন", "Check with AI")} ai={check} onClick={() => check.run(() => contradictions(claim.id))}>
        {check.value && (check.value.items.length ? <List items={check.value.items} /> : <p>{t("কোনো অসঙ্গতি চোখে পড়েনি। তবু নিজে মিলিয়ে নিন।", "None found. Still check for yourself.")}</p>)}
      </AiBox>
      <p className="formula">
        {rupees(claim.sum_insured)} × ({num(s.affected_area_ha)} ÷ {num(claim.insured_area_ha)}) × {num(s.loss_pct)}%
        <strong>{rupees((((claim.sum_insured * s.affected_area_ha) / claim.insured_area_ha) * s.loss_pct) / 100)}</strong>
        <span className="hint">{t("আনুমানিক দাবি। চূড়ান্ত অঙ্ক ও টাকা দেওয়া বিমা সংস্থার কাজ।", "Estimated claim. The insurer sets the final figure and pays.")}</span>
      </p>
      <form onSubmit={submit}>
        <p role="alert" className="error">{error}</p>
        <button className="primary" name="action" value="assess" disabled={pending}>{t("হিসাব ঠিক আছে, সিদ্ধান্তে যান", "Figures are right, go to decision")}</button>
      </form>
    </section>
  );
}

type Choice = "approve" | "reject" | "return";

function Decide({ claim, choices }: { claim: Claim; choices: Choice[] }) {
  const { t, num, rupees, STEPS } = useText();
  const { pending, error, submit } = useAct(claim);
  const draft = useAi<{ text: string }>();
  const [choice, setChoice] = useState<Choice>();
  const [note, setNote] = useState("");
  const [letter, setLetter] = useState("");
  const label = {
    approve: { name: t("অনুমোদন", "Approve"), help: t("বিমা সংস্থাকে দাবি মেটানোর সুপারিশ যাবে", "Recommends the claim to the insurer"), submit: t("অনুমোদন চূড়ান্ত করুন", "Confirm approval"), note: t("মন্তব্য (ইচ্ছা হলে)", "Note (optional)") },
    reject: { name: t("বাতিল", "Reject"), help: t("কারণ জানিয়ে আবেদন বন্ধ হবে", "Closes the claim with a reason"), submit: t("বাতিল চূড়ান্ত করুন", "Confirm rejection"), note: t("বাতিলের কারণ", "Reason for rejection") },
    return: { name: t("ফেরত", "Return"), help: t("কৃষকের কাছে বাকি তথ্য চাওয়া হবে", "Asks the farmer for what is missing"), submit: t("ফেরত পাঠান", "Return the claim"), note: t("কী তথ্য দরকার", "What is needed") },
  };
  const needsLetter = choice === "approve" || choice === "reject";
  return (
    <section>
      <h2>{claim.step === 4 ? STEPS[3] : t("ফেরত বা বাতিল", "Return or reject")}</h2>
      {claim.step === 4 && claim.assessment && (
        <p className="formula">
          <strong>{rupees(claim.assessment.estimate)}</strong>
          <span className="hint">{t("আনুমানিক দাবি, ক্ষতির হার", "Estimated claim, loss")} {num(claim.assessment.loss_pct)}%</span>
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset className="choices">
          <legend>{t("আপনার সিদ্ধান্ত", "Your decision")}</legend>
          {choices.map((c) => (
            <label key={c} className="check">
              <input
                type="radio"
                name="choice"
                value={c}
                required
                onChange={() => {
                  setChoice(c);
                  setLetter("");
                  draft.clear();
                }}
              />
              <span>{label[c].name}<span className="hint">{label[c].help}</span></span>
            </label>
          ))}
        </fieldset>
        {choice && (
          <div className="field">
            <label htmlFor="note">{label[choice].note}</label>
            <textarea id="note" name="note" rows={3} required={choice !== "approve"} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        )}
        {needsLetter && (
          <>
            <AiBox title={t("কৃষককে চিঠি", "Letter to the farmer (Bengali)")} button={t("AI দিয়ে খসড়া লিখুন", "Draft with AI")} ai={draft} onClick={() => draft.run(() => draftLetter(claim.id, choice, note), (v) => setLetter(v.text))} />
            <div className="field">
              <label htmlFor="letter">{t("চিঠির বয়ান (নাম, নম্বর ও টাকার অঙ্ক নিজে থেকে বসবে)", "Letter text (name, number and amount are added automatically)")}</label>
              <textarea id="letter" name="letter" rows={7} required value={letter} onChange={(e) => setLetter(e.target.value)} />
            </div>
            {draft.value && <input type="hidden" name="ai_edited" value={draft.value.text.trim() === letter.trim() ? "no" : "yes"} />}
          </>
        )}
        {choice && (
          <>
            <label className="check"><input type="checkbox" required /> {t("আমি নিজে সব পড়ে যাচাই করেছি", "I have read and checked everything myself")}</label>
            <p role="alert" className="error">{error}</p>
            <button className={choice === "reject" ? "danger" : "primary"} name="action" value={choice} disabled={pending}>{label[choice].submit}</button>
          </>
        )}
      </form>
    </section>
  );
}

function Back({ claim }: { claim: Claim }) {
  const { t } = useText();
  const { pending, error, submit } = useAct(claim);
  return (
    <details className="other">
      <summary>{t("আগের ধাপে ফিরে সংশোধন করুন", "Go back one step to correct")}</summary>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="back_note">{t("কী সংশোধন দরকার", "What needs correcting")}</label>
          <textarea id="back_note" name="note" rows={2} required />
        </div>
        <p role="alert" className="error">{error}</p>
        <button name="action" value="back" disabled={pending}>{t("আগের ধাপে ফিরুন", "Go back")}</button>
      </form>
    </details>
  );
}

function Closed({ claim }: { claim: Claim }) {
  const { t, STATUS } = useText();
  const { pending, error, submit } = useAct(claim);
  if (claim.status === "returned")
    return (
      <section>
        <h2>{t("তথ্যের অপেক্ষায়", "Waiting for information")}</h2>
        <p>{t("যা চাওয়া হয়েছে:", "Asked for:")} {claim.decision?.note}</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="note">{t("কৃষক কী জমা দিয়েছেন", "What the farmer submitted")}</label>
            <textarea id="note" name="note" rows={2} required />
          </div>
          <p role="alert" className="error">{error}</p>
          <button className="primary" name="action" value="resume" disabled={pending}>{t("আবার কাজ শুরু করুন", "Resume work")}</button>
        </form>
      </section>
    );
  // The farmer reads this letter, so it is Bengali in both interface languages.
  const bn = TEXT.bn;
  return (
    <section>
      <h2>{STATUS[claim.status]}</h2>
      <article className="letter" lang="bn">
        <p>প্রাপক: {claim.farmer_name}, {claim.village}</p>
        <p>বিষয়: আবেদন {claim.claim_no}, {claim.crop}</p>
        {claim.status === "approved" && claim.assessment && <p>সুপারিশকৃত আনুমানিক দাবি: {bn.rupees(claim.assessment.estimate)} (চূড়ান্ত অঙ্ক বিমা সংস্থা স্থির করবে)</p>}
        {claim.decision?.letter?.split("\n").map((line, i) => <p key={i}>{line}</p>)}
        <p>ব্লক কৃষি আধিকারিক</p>
      </article>
      <button type="button" onClick={() => window.print()}>{t("চিঠি ছাপুন", "Print letter")}</button>
    </section>
  );
}

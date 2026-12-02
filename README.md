# ফসল ক্ষতি সহায়ক (Crop Loss Assistant)

A Bengali, mobile-first tool for the **block agriculture officer in West Bengal** who handles
crop-loss claims under the Pradhan Mantri Fasal Bima Yojana (PMFBY).

- **Live:** https://fosol-khoti-sohayok.vercel.app
- **Login:** sent by email with the submission
- All farmers, plots and claims in the demo are fictional.

## The problem

West Bengal rejoined PMFBY in Kharif 2026, so for many farmers this is the first season under its
rules. After hailstorms in November 2026 the state told district agriculture officers to make sure
eligible claims are settled ([The Wall, 21 Nov](https://www.thewall.in/west-bengal/how-to-claim-crop-insurance-storm-rain-damage-farmers-deadline/tid/210027),
[PTI, 23 Nov](https://www.cnbctv18.com/india/bengal-govt-asks-officials-to-expedite-crop-insurance-claims-in-hailstorm-hit-areas-20039361.htm)).

Each claim runs on clocks. The [2023 operational guidelines](https://pmfby.amnex.co.in/pmfby/pdf/operational_guidelines_pmfby.pdf) set these for
localized calamities:

| Clock | Limit |
|---|---|
| Farmer reports the loss | 72 hours from the event |
| A report made to a government office reaches the insurer | 48 hours |
| Insurer appoints a loss assessor | 48 hours from the report |
| Joint survey and assessment | 10 days from that appointment |

**Who it affects:** the officer, who tracks many clocks across paper forms, phone reports and field
visits; and the farmer, for whom a missed clock or a wrong plot number can mean no payment.

## What it does

| Step | The officer | AI helps by | Never left to AI |
|---|---|---|---|
| 1. আবেদন যাচাই (verify) | checks form and documents, records forwarding to the insurer | reading the handwritten form; drafting a message for missing documents | deciding what counts as a mismatch (code compares) |
| 2. যৌথ পরিদর্শন (joint survey) | records area, loss %, photos, who attended | suggesting what to check; turning a spoken Bengali note into form fields | the loss % (only what the officer said is filled in) |
| 3. ক্ষতি মূল্যায়ন (assess) | checks and confirms the figures | pointing out contradictions between notes, dates and photos | the estimate (a fixed formula) |
| 4. সিদ্ধান্ত (decide) | approves, rejects or returns | drafting the letter's explanation | the decision, names, numbers and amounts |

- **Overview (আজকের কাজ):** claims sorted by the next legal deadline, overdue first.
- **Return or reject** from any step, always with a reason. **Approve** only at step 4. A returned
  claim resumes where it stopped. Any step can be sent back for correction.
- **History:** every action, with the officer's name, time and reason, and every AI output.
- **"Approve" means recommend.** The insurer sets the final figure and pays. The screens say so.
- **বাংলা / English switch** on every screen. Bengali is the default. Letters and SMS texts to the farmer are
  Bengali in both modes; names, notes and other recorded text are shown as written.
- **For the field:** Bengali digits accepted everywhere, area in bigha, shatak, acre or hectare,
  dictation, photos shrunk before upload, and survey drafts kept on the phone if the signal drops.

## Where AI helps, and why there

AI is used where the work is **reading, listening or writing**: handwriting, speech, comparing several
sources, plain-language letters. It is kept out of anything with one right answer (deadlines, unit
conversion, the estimate) or that affects someone's rights (loss %, decision).

- Suggestions sit in **dashed boxes**; the record is solid. Nothing from AI is saved until the officer submits it.
- If AI is down or wrong, every step still works by hand.
- Prompts carry no name, phone, village, plot or policy number. The exceptions are what the officer
  chooses to send: the form photo, field photos, the voice note and anything typed into notes or reasons.
- AI can write to the history log but has no path to change a claim.

Before real use, move from Gemini's free tier to a paid or government-hosted model, because free-tier
content may be used to improve the provider's products.

## Measuring impact

Run it in two blocks for one season beside two similar blocks on the present process, after recording
a two-week baseline in all four.

| Question | Measure | Target to test |
|---|---|---|
| Are clocks met? | share of office reports forwarded within 48h; share surveyed within 10 days | +20 points over comparison blocks |
| Is it faster? | median report-to-decision time; officer minutes per claim (timed on 20 claims) | −30% |
| Fewer repeat trips? | share of claims returned, and returned twice | −25% |
| Is AI useful? | share of AI letters used unchanged; voice fields the officer corrected; form mismatches confirmed | below 50% useful: remove that feature |
| Is it fair? | rejection and return rates by village, holding size and reporting channel | no widening gap |

The targets are hypotheses, not results. The history table already holds most of this, for example:

```sql
-- office reports forwarded in time
select count(*) filter (where e.created_at <= c.reported_at + interval '48 hours') as on_time, count(*) as total
from events e join claims c on c.id = e.claim_id where e.action = 'forward';

-- AI letters sent unchanged
select count(*) filter (where data->>'ai_edited' = 'no') as unchanged,
       count(*) filter (where data->>'ai_edited' is not null) as with_ai
from events where action in ('approve', 'reject');
```

**Why it should work:** it attacks delays the officer controls (what to do next, missing papers found
late, retyping field notes, writing letters) and asks for no new data beyond what the process needs.

## Main technical decisions

- **One Postgres function, `record_action`, is the only way to change a claim.** It checks the move and
  writes the claim and its history row in one transaction. Officers have no update or delete rights, so
  neither a bug in the UI nor a crafted request can skip a step or rewrite history.
- **Version check** on every action, so two open tabs cannot overwrite each other.
- **Role in `app_metadata`**, checked by row-level security: an open sign-up gives no access.
- **Rules as plain functions** in [`lib/rules.ts`](lib/rules.ts), with tests.
- **Next.js server actions, no API layer, no UI library.** Plain CSS and native controls, for slow phones.
- **Gemini through one `fetch`** in [`lib/gemini.ts`](lib/gemini.ts), with response schemas, a timeout and fallback models.

Design notes: [docs/superpowers/specs](docs/superpowers/specs/2026-12-02-crop-loss-design.md).

## Run it locally

Needs Node 22.18+ and Docker.

```sh
npm install
npx supabase start          # database, auth and storage; applies supabase/migrations
cp .env.example .env.local  # fill from `npx supabase status -o env`, plus a Gemini key
npm run seed -- --reset     # demo officer and 11 fictional claims (deletes existing claims)
npm run dev
npm test                    # rules
npm run test:db             # workflow and permissions, against the database in .env.local
```

## Deploy

1. Supabase: create a project, then `npx supabase link` and `npx supabase db push --remote`. Turn off public sign-up.
2. Put that project's URL and keys in `.env.local`, then run `npm run seed -- --reset`.
3. Vercel: import the repository and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
   `GEMINI_API_KEY`. Do **not** add the service role key; only the seed script uses it.

## Limits

- Built from published rules and news reports. How block offices divide this work day to day was not
  confirmed with an officer. That is the first thing to check.
- The guidelines were read as search excerpts, not the whole document.
- Sum insured in the demo is illustrative, not West Bengal's notified figures.
- Widespread losses (over 25% of an insurance unit) follow a different, sample-based method and are out of scope.
- AI checked by hand on a few fictional cases, not evaluated at scale. It caught the planted mismatches, the missing
  signature and the contradiction, and filled the form correctly from clear synthetic speech. It misread a handwritten
  ৭ as ৯ and got figures wrong from a poor-quality voice, which is why the officer confirms every field.
- Gemini's free tier is sometimes overloaded. The app tries three models, then asks the officer to carry on by hand.
- One block: every officer sees every claim. No SMS gateway, insurer login, or full offline mode.

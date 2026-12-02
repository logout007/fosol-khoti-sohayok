# ফসল ক্ষতি সহায়ক: design

**Intent.** Kenpath assessment, due 6 December 2026. A Bengali, mobile-first tool for the
block agriculture officer in West Bengal who handles PMFBY localized-calamity claims
(hailstorm, inundation and so on). The state rejoined PMFBY in Kharif 2026, so for many
farmers this is the first season of these rules.

**Goals.** Overview by urgency; four steps; AI help at each step; officer makes every
decision; full history; deployed, with login; clear README.

**Non-goals.** Insurer and farmer logins, widespread-loss sampling (over 25% of insured
area), SMS sending, full offline mode.

**Anti-goals.** AI choosing a loss percentage, an amount or a decision. A step that cannot be
completed when AI is down. A half-finished flow.

## Approaches
- **A, chosen: one login for the block agriculture officer.** Cleanest end-to-end flow; the
  guidelines name this officer as joint assessor.
- B: village worker surveys, block officer decides. Closer to a division of labour, but adds a
  second role and handoffs.
- C: B plus insurer and farmer logins. Too much for four days.

## Workflow
| Step | Officer | AI |
|---|---|---|
| 1 আবেদন যাচাই | check details and documents; forward to the insurer | read the form photo; code flags mismatches; draft a message for missing items |
| 2 যৌথ পরিদর্শন | record area, loss %, attendance, photos | suggest what to check; turn a spoken note into form fields |
| 3 ক্ষতি মূল্যায়ন | confirm figures | point out contradictions between sources |
| 4 সিদ্ধান্ত | approve (recommend to insurer), reject or return | draft the letter's explanation |

Rules in code and database: deadlines (72h report, 48h forward, 48h assessor, 10 days survey)
and the estimate (sum insured × affected / insured area × loss %). Transitions run in one
Postgres function that writes the claim and the history row together.

## Constraints
Next.js on Vercel, Supabase (auth, Postgres, storage), Gemini. Fictional seed data only.
AI prompts carry no name, phone or account number; the form photo is the one exception.

## Open facts
West Bengal's notified sum insured per crop, and how block offices divide the work day to day.

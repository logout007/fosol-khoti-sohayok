import { test } from "node:test";
import assert from "node:assert/strict";
import { byPriority, estimate, isLateReport, mismatches, nextDeadline, parseNumber, toHectare, urgency, type Claim } from "./rules.ts";

const claim = (o: Partial<Claim> = {}): Claim => ({
  id: "1", claim_no: "T-1", farmer_name: "রহিমা বিবি", guardian_name: "", mobile: "", village: "", gram_panchayat: "",
  mouza: "", dag_no: "৪১২", policy_no: "WB-26-0001", crop: "আমন ধান", insured_area_ha: 0.5, sum_insured: 40000,
  peril: "hailstorm", event_at: "2026-11-28T10:00:00Z", reported_at: "2026-11-29T10:00:00Z", channel: "app",
  form_path: null, forwarded_at: null, assessor_name: null, assessor_appointed_on: null, step: 1, status: "open",
  intake: null, survey: null, assessment: null, decision: null, version: 1, ...o,
});

test("deadline follows the stage of the claim", () => {
  const office = nextDeadline(claim({ channel: "office" }));
  assert.equal(office?.kind, "forward");
  assert.equal(office?.due.toISOString(), "2026-12-01T10:00:00.000Z");
  const forwarded = nextDeadline(claim({ channel: "office", forwarded_at: "2026-11-30T10:00:00Z" }));
  assert.equal(forwarded?.kind, "assessor");
  assert.equal(forwarded?.due.toISOString(), "2026-12-02T10:00:00.000Z");
  const survey = nextDeadline(claim({ step: 2, assessor_appointed_on: "2026-12-01" }));
  assert.equal(survey?.kind, "survey");
  assert.equal(survey?.due.toISOString(), "2026-12-11T18:29:59.000Z");
  assert.equal(nextDeadline(claim({ status: "returned" })), null);
});

test("urgency and ordering", () => {
  const now = Date.parse("2026-12-01T11:00:00Z");
  assert.equal(urgency(claim({ channel: "office" }), now), "overdue");
  assert.equal(urgency(claim({ reported_at: "2026-11-30T10:00:00Z" }), now), "soon");
  const late = claim({ id: "late" }), later = claim({ id: "later", reported_at: "2026-12-01T10:00:00Z" });
  const back = claim({ id: "back", status: "returned" }), done = claim({ id: "done", status: "approved" });
  assert.deepEqual([done, back, later, late].sort(byPriority).map((c) => c.id), ["late", "later", "back", "done"]);
});

test("72 hour report limit", () => {
  assert.equal(isLateReport(claim({ reported_at: "2026-12-01T10:00:00Z" })), false);
  assert.equal(isLateReport(claim({ reported_at: "2026-12-01T10:00:01Z" })), true);
});

test("numbers and units", () => {
  assert.equal(parseNumber("১,২৫০.৫"), 1250.5);
  assert.ok(Number.isNaN(parseNumber("প্রায় ২")));
  assert.ok(Number.isNaN(parseNumber("")));
  assert.equal(toHectare(1, "bigha"), 0.1335);
  assert.equal(estimate(40000, 0.5, 0.25, 60), 12000);
});

test("form comparison ignores digit script and spacing, catches real differences", () => {
  const same = { farmer_name: "রহিমা  বিবি", policy_no: "wb260001", dag_no: "412", crop: "আমন ধান", area_value: 3.75, area_unit: "bigha" as const, event_date: "2026-11-28" };
  assert.deepEqual(mismatches(same, claim()), []);
  const bad = mismatches({ ...same, dag_no: "৪২১", area_value: 5 }, claim());
  assert.deepEqual(bad.map((m) => m.field), ["dag_no", "insured_area_ha"]);
});

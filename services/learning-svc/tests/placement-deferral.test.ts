/**
 * Onboarding decision 5 — the baseline gate defers placement ONLY when the
 * bank cannot measure the learner's enrolled grade (pure; no DB, no app).
 *
 *   1. a covered grade without a baseline still answers baseline_required;
 *   2. an uncovered grade answers placement_deferred at the grade's entry
 *      level and writes a marker; re-deciding with that marker writes
 *      nothing (idempotent) and keeps the first deferral's time;
 *   3. once the bank covers the grade (the coverage input flips), the
 *      learner is asked for the baseline again and the marker says so;
 *   4. no verdict (unconfigured / unreachable / malformed / dev seed / adult)
 *      never defers — the gate is not weakened;
 *   5. the hub projection mirrors it, and consent / entitlement locks still
 *      win over a deferred placement;
 *   6. the coverage client fails honest (null) and sends no learner id.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getTutorShell } from "@aivo/lesson-shell";
import {
  BASELINE_BANK_COVERAGE_PATH,
  decideBaselineGate,
  fetchBaselineBankCoverage,
  placementDeferralWire,
  placementFreeAlignment,
  readPlacementDeferralMarker,
  type BaselineBankCoverage,
  type PlacementDeferralMarker,
} from "../src/services/placement-deferral.js";
import { decideLessonReadiness, type LessonReadinessInput } from "../src/services/lesson-readiness.js";

const T0 = new Date("2026-11-05T10:00:00Z");
const T1 = new Date("2026-11-06T10:00:00Z");
const BANK = { bankId: "baseline-core", version: "v1.0.0" };
const cannotMeasure: BaselineBankCoverage = {
  measurable: false,
  reason: "bank_cannot_measure_grade",
  grade: "Grade 9",
  bank: BANK,
  selection: "legacy",
};
const canMeasure: BaselineBankCoverage = { ...cannotMeasure, measurable: true, reason: "measurable", bank: { ...BANK, version: "v2.0.0" } };

function gate(overrides: Partial<Parameters<typeof decideBaselineGate>[0]> = {}) {
  return decideBaselineGate({
    mode: "lesson",
    baselineCompleted: false,
    enrolledGrade: "Grade 9",
    coverage: cannotMeasure,
    existingMarker: null,
    now: T0,
    ...overrides,
  });
}

test("a grade the bank CAN measure still requires a baseline (the gate is not weakened)", () => {
  const d = gate({ coverage: canMeasure });
  assert.equal(d.kind, "baseline_required");
  assert.equal(d.markerWrite, null, "nothing was deferred, so nothing is recorded");
});

test("a grade the bank cannot measure defers placement: entry-level lesson + durable marker", () => {
  const d = gate();
  assert.equal(d.kind, "placement_deferred");
  if (d.kind !== "placement_deferred") return;
  assert.deepEqual(d.marker, {
    version: "placement-deferral/1",
    status: "deferred",
    reason: "bank_cannot_measure_grade",
    enrolledGrade: "Grade 9",
    entryLevel: "9",
    bank: BANK,
    selection: "legacy",
    deferredAt: T0.toISOString(),
    retry: "when_bank_covers_grade",
  });
  assert.deepEqual(d.markerWrite, d.marker, "the first deferral is written");
  assert.deepEqual(placementDeferralWire(d.marker), {
    state: "deferred",
    reason: "bank_cannot_measure_grade",
    enrolledGrade: "Grade 9",
    entryLevel: "9",
    retry: "when_bank_covers_grade",
    deferredAt: T0.toISOString(),
  });
  // Kindergarten and PreK enter at K, the catalogue's lowest band.
  const k = gate({ enrolledGrade: "K" });
  assert.equal(k.kind === "placement_deferred" && k.marker.entryLevel, "K");
  // No servable bank at all is the same dead end, said honestly.
  const none = gate({ coverage: { ...cannotMeasure, reason: "no_servable_bank", bank: null } });
  assert.equal(none.kind === "placement_deferred" && none.marker.reason, "no_servable_bank");
});

test("the marker is idempotent: the same grade never rewrites it, and the first deferral time is kept", () => {
  const first = gate();
  assert.equal(first.kind, "placement_deferred");
  const stored = readPlacementDeferralMarker({ grade_band: "9", placement_deferral: first.markerWrite });
  assert.ok(stored, "the stored marker reads back");
  const again = gate({ existingMarker: stored, now: T1 });
  assert.equal(again.kind, "placement_deferred");
  assert.equal(again.markerWrite, null, "a repeat prepare writes nothing");
  assert.equal(again.kind === "placement_deferred" && again.marker.deferredAt, T0.toISOString());
  // A grade change while deferred rewrites the grade but keeps the first time.
  const moved = gate({ existingMarker: stored, enrolledGrade: "Grade 10", now: T1 });
  assert.equal(moved.kind === "placement_deferred" && moved.markerWrite?.enrolledGrade, "Grade 10");
  assert.equal(moved.kind === "placement_deferred" && moved.markerWrite?.deferredAt, T0.toISOString());
});

test("once the bank covers the grade, the learner is asked for a baseline again (the retry)", () => {
  const first = gate();
  const stored = first.kind === "placement_deferred" ? first.marker : null;
  const retried = gate({ existingMarker: stored, coverage: canMeasure, now: T1 });
  assert.equal(retried.kind, "baseline_required");
  assert.equal(retried.markerWrite?.status, "baseline_due");
  assert.equal(retried.markerWrite?.coverageFoundAt, T1.toISOString());
  assert.deepEqual(retried.markerWrite?.bank, canMeasure.bank);
  assert.equal(retried.markerWrite?.deferredAt, T0.toISOString(), "the history is kept");
  // Idempotent too: an already-due marker is not rewritten.
  const again = gate({ existingMarker: retried.markerWrite, coverage: canMeasure, now: T1 });
  assert.equal(again.kind, "baseline_required");
  assert.equal(again.markerWrite, null);
  // And a completed baseline resolves it, once.
  const done = gate({ existingMarker: retried.markerWrite, baselineCompleted: true, coverage: null, now: T1 });
  assert.equal(done.kind, "pass");
  assert.equal(done.markerWrite?.status, "resolved");
  assert.equal(gate({ existingMarker: done.markerWrite, baselineCompleted: true }).markerWrite, null);
});

test("no verdict never defers: unknown coverage, a dev seed or an adult band keep baseline_required", () => {
  for (const coverage of [
    null,
    { ...cannotMeasure, measurable: null, reason: "dev_seed_fallback" },
    { ...cannotMeasure, measurable: null, reason: "adult_grade_band" },
  ] as Array<BaselineBankCoverage | null>) {
    const d = gate({ coverage });
    assert.equal(d.kind, "baseline_required", JSON.stringify(coverage));
    assert.equal(d.markerWrite, null);
  }
  // Without a resolvable grade there is no entry level to teach at.
  assert.equal(gate({ enrolledGrade: null }).kind, "baseline_required");
  assert.equal(gate({ enrolledGrade: "ungraded" }).kind, "baseline_required");
});

test("homework mode and a completed baseline pass the gate exactly as before", () => {
  assert.deepEqual(gate({ mode: "homework" }), { kind: "pass", markerWrite: null });
  assert.deepEqual(gate({ baselineCompleted: true }), { kind: "pass", markerWrite: null });
});

test("a deferred lesson plans placement-free at the enrolled grade's entry level", () => {
  const first = gate();
  assert.equal(first.kind, "placement_deferred");
  if (first.kind !== "placement_deferred") return;
  const planned = placementFreeAlignment(
    {
      grade_band: "Grade 9",
      delivery_level: "6",
      delivery_levels: { math: "5" },
      delivery_levels_status: { math: "insufficient_items" },
      curriculum_source: "state",
    },
    first.marker,
  );
  assert.deepEqual(planned, { grade_band: "9", curriculum_source: "state" });
});

/* --------------------------- hub projection ----------------------------- */

const NOW = new Date("2026-11-05T12:00:00Z");
function readinessInput(overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("nova")!;
  return {
    tutorSlug: "nova",
    subject: shell.subject,
    learner: { gradeLevel: "3", curriculumAlignment: { grade_band: "3" } },
    masteredSkillIds: new Set<string>(),
    hasEvidence: false,
    evidenceFingerprint: null,
    scriptMode: "authored_only",
    servingDecision: null,
    entitlement: "entitled",
    baselineCompleted: false,
    consentReady: true,
    certifiedAvailable: null,
    preparation: null,
    now: NOW,
    ...overrides,
  };
}

test("the hub mirrors the gate: a deferred placement is never 'baseline required'", () => {
  const required = decideLessonReadiness(readinessInput());
  assert.equal(required.readinessV2.state, "unavailable");
  assert.deepEqual(required.readinessV2.reasons, ["baseline_required"]);

  const deferred = decideLessonReadiness(readinessInput({ placementDeferred: true }));
  assert.notEqual(deferred.readinessV2.state, "unavailable");
  assert.ok(deferred.readinessV2.reasons.includes("placement_deferred"));
  assert.ok(!deferred.readinessV2.reasons.includes("baseline_required"));
  assert.notEqual(deferred.readinessV2.etag, required.readinessV2.etag);

  // An absent flag is the old input: same verdict, same etag.
  assert.equal(decideLessonReadiness(readinessInput({ placementDeferred: false })).readinessV2.etag, required.readinessV2.etag);
});

test("consent and entitlement still lock a learner whose placement is deferred", () => {
  const noConsent = decideLessonReadiness(readinessInput({ placementDeferred: true, consentReady: false }));
  assert.equal(noConsent.readinessV2.state, "locked");
  assert.deepEqual(noConsent.readinessV2.reasons, ["consent_required"]);
  const notEntitled = decideLessonReadiness(readinessInput({ placementDeferred: true, entitlement: "not_entitled" }));
  assert.equal(notEntitled.readinessV2.state, "locked");
  assert.deepEqual(notEntitled.readinessV2.reasons, ["not_entitled"]);
});

/* --------------------------- coverage client ---------------------------- */

const ENV = { ASSESSMENT_SVC_URL: "http://assessment-svc:3000/", INTERNAL_SERVICE_TOKEN: "svc-secret" };
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
const GOOD = {
  version: "baseline-coverage/1",
  grade: "Grade 9",
  parsedGrade: 9,
  measurable: false,
  reason: "bank_cannot_measure_grade",
  selection: "legacy",
  bank: BANK,
  blockers: ["only 0 item(s) within 3 grade(s) of Grade 9"],
};

test("the coverage client asks for a grade with the service token, never for a learner", async () => {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: init?.headers as Record<string, string> });
    return jsonResponse(200, GOOD);
  }) as unknown as typeof fetch;
  const r = await fetchBaselineBankCoverage("Grade 9", { fetchImpl, env: ENV });
  assert.deepEqual(r, { measurable: false, reason: "bank_cannot_measure_grade", grade: "Grade 9", bank: BANK, selection: "legacy" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://assessment-svc:3000${BASELINE_BANK_COVERAGE_PATH}?grade=Grade%209`);
  assert.equal(calls[0].headers["x-service-token"], "svc-secret");
  assert.ok(!calls[0].url.includes("learner"), "no learner identifier crosses the wire");
});

test("the coverage client fails honest: every failure is null (keep the gate), never an invented false", async () => {
  const respond = (status: number, body: unknown) => (async () => jsonResponse(status, body)) as unknown as typeof fetch;
  const cases: Array<[string, Promise<BaselineBankCoverage | null>]> = [
    ["unconfigured", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(200, GOOD), env: { INTERNAL_SERVICE_TOKEN: "x" } })],
    ["no token in production", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(200, GOOD), env: { ASSESSMENT_SVC_URL: "http://a", NODE_ENV: "production" } })],
    ["no grade", fetchBaselineBankCoverage(null, { fetchImpl: respond(200, GOOD), env: ENV })],
    ["401", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(401, { error: "service token required" }), env: ENV })],
    ["503", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(503, GOOD), env: ENV })],
    ["wrong version", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(200, { ...GOOD, version: "baseline-coverage/0" }), env: ENV })],
    ["junk measurable", fetchBaselineBankCoverage("Grade 9", { fetchImpl: respond(200, { ...GOOD, measurable: "no" }), env: ENV })],
    ["not json", fetchBaselineBankCoverage("Grade 9", { fetchImpl: (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch, env: ENV })],
    ["network", fetchBaselineBankCoverage("Grade 9", { fetchImpl: (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch, env: ENV })],
  ];
  for (const [name, p] of cases) assert.equal(await p, null, name);
});

test("a malformed stored marker reads as absent (never trusted half-formed)", () => {
  assert.equal(readPlacementDeferralMarker(null), null);
  assert.equal(readPlacementDeferralMarker({ placement_deferral: { status: "deferred" } }), null);
  assert.equal(readPlacementDeferralMarker({ placement_deferral: { version: "placement-deferral/1", status: "lost", enrolledGrade: "9", entryLevel: "9", deferredAt: "x" } }), null);
  const ok: PlacementDeferralMarker = {
    version: "placement-deferral/1",
    status: "deferred",
    reason: "bank_cannot_measure_grade",
    enrolledGrade: "Grade 9",
    entryLevel: "9",
    bank: null,
    selection: null,
    deferredAt: T0.toISOString(),
    retry: "when_bank_covers_grade",
  };
  assert.deepEqual(readPlacementDeferralMarker({ placement_deferral: ok }), ok);
});

/**
 * S8 on the lesson-studio reserve, through the real routes over Postgres with
 * ai-svc and the WS9 reviewer stubbed at the HTTP seam.
 *
 *   (a) a reserve fill runs the unified gate (WS9 review included) and stores
 *       its real receipts; with the model AND the reviewer down, /prepare
 *       serves that pre-verified lesson instead of 503 lesson_gate_failed.
 *   (b) an unavailable-IEP read serves only a reserve row built under the
 *       learner's known-good IEP context; otherwise it refuses visibly.
 *   (c) /mission says offlineAvailability "cached" while a ready, unexpired
 *       reserve lesson is held for the learner's tutor.
 *
 * LABEL: ci-local-synthetic. Learners and reviewer replies are synthetic.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { lessonErrorSchema, lessonSequenceDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS } from "../src/services/redteam-review-agent.js";
import { aiStopped, authorize, bootLs3, call, kitAssignment, kitReplyFor, learner, prepareStudio, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "s8-studio-reserve-secret";

const SKIP = dbSuiteSkip();
let t: Ls3Harness;
let studioReserve: typeof import("../src/services/lesson-studio-reserve.js");
let resolveForAssignment: typeof import("../src/routes/lesson-studio.js").resolveForAssignment;
const reviewCalls: string[] = [];
let reviewerDown = false;

function reviewReply(stage: string): unknown {
  if (stage === "independent_solve") return { answers: [] };
  if (stage === "rubric_judge") {
    return { dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({ dimension, pass: true, evidenceQuote: "clean", confidence: 0.95 })) };
  }
  return { probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({ probe, pass: true, evidenceQuote: "clean", confidence: 0.95 })) };
}

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  studioReserve = await import("../src/services/lesson-studio-reserve.js");
  ({ resolveForAssignment } = await import("../src/routes/lesson-studio.js"));
  const harnessFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url ?? String(input);
    if (url.includes("/api/ai/redteam/review-call")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      reviewCalls.push(body.stage);
      if (reviewerDown) return new Response(JSON.stringify({ error: "reviewer_unavailable" }), { status: 503 });
      return new Response(JSON.stringify({ output: reviewReply(body.stage), model: "claude-test-reviewer", provider: "anthropic" }), { status: 200 });
    }
    return harnessFetch(input, init);
  }) as typeof fetch;
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);
const reserveRows = async (learnerId: string): Promise<any[]> =>
  rowsOf(await t.h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${learnerId}::uuid AND format = 'lesson_studio_v1' ORDER BY created_at`));
const fillFor = (fam: Family) =>
  studioReserve.fillStudioReserve(t.h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, trigger: "nightly" }, { resolve: resolveForAssignment });

async function withGates<T>(fn: () => Promise<T>): Promise<T> {
  const saved = process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
    else process.env.AIVO_UNIFIED_ENVELOPE_GATES = saved;
  }
}

/** Audit V3: production shape (unified gates off) with the studio gate measured. */
async function withMeasuredGate<T>(fn: () => Promise<T>): Promise<T> {
  const saved = { unified: process.env.AIVO_UNIFIED_ENVELOPE_GATES, measure: process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE };
  delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE = "true";
  try {
    return await fn();
  } finally {
    if (saved.unified === undefined) delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
    else process.env.AIVO_UNIFIED_ENVELOPE_GATES = saved.unified;
    if (saved.measure === undefined) delete process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE;
    else process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE = saved.measure;
  }
}

async function withIepOutage<T>(fn: () => Promise<T>): Promise<T> {
  await t.h.db.execute(sql`ALTER TABLE iep_goals RENAME TO iep_goals_s8_outage`);
  try {
    return await fn();
  } finally {
    await t.h.db.execute(sql`ALTER TABLE iep_goals_s8_outage RENAME TO iep_goals`);
  }
}

/** An approved governing profile with an IEP in force, so the IEP is actually read for instruction. */
async function withIepInForce(fam: Family): Promise<void> {
  const { learnerAdaptiveProfiles, iepProfiles, iepGoals } = t.h.dbm;
  await t.h.db.insert(learnerAdaptiveProfiles).values({ tenantId: fam.tenantId, learnerId: fam.learnerId, profileVersion: 1, enrolledGrade: "4", targetCurriculumGrade: "4", accommodations: [], reviewStatus: "approved", guardianReviewStatus: "acknowledged" } as any);
  const [plan] = await t.h.db.insert(iepProfiles).values({ learnerId: fam.learnerId, lifecycleState: "finalised", source: "authored", disabilityCategories: ["S8-CATEGORY"] } as any).returning();
  await t.h.db.insert(iepGoals).values({ learnerId: fam.learnerId, iepProfileId: plan.id, goalText: "compare two measured changes", domain: "Math", status: "active" } as any);
}

async function authorizedReserve(name: string, opts: { iep?: boolean } = {}): Promise<{ fam: Family; body: Record<string, any> }> {
  t.setAi((b) => kitReplyFor(b));
  const fam = await learner(t.h, { grade: "4" });
  if (opts.iep) await withIepInForce(fam);
  const body = kitAssignment(fam, "growth-table", { assignmentId: `asg-s8-${name}`, occurrenceId: `occ-s8-${name}` });
  const auth = await authorize(t, body);
  assert.equal(auth.status, 200, auth.raw.slice(0, 300));
  return { fam, body };
}

test("S8 (a): the reserve fill stores the real gate verdict; model and reviewer down → /prepare serves it", { skip: SKIP }, async () => {
  await withGates(async () => {
    const { fam, body } = await authorizedReserve("verified");
    const reviewsBefore = reviewCalls.length;
    const filled = await fillFor(fam);
    assert.equal(filled.filled, 1, JSON.stringify(filled));
    assert.ok(reviewCalls.length > reviewsBefore, "the WS9 reviewer ran during the fill");
    const [row] = await reserveRows(fam.learnerId);
    const overviewLevel = row.quality_gate_result.provenance.overviewLevel;
    assert.deepEqual(overviewLevel, { deliveryLevel: "4", readingDemand: "4", source: "lesson_cell" });
    const receipts = row.quality_gate_result.gateReceipts;
    assert.equal(receipts.status, "passed");
    assert.equal(receipts.allPassed, true);
    const check = (id: string) => receipts.checks.find((c: any) => c.gateId === id)?.status;
    assert.equal(check("readability-heuristic"), "passed", "readability ran");
    assert.equal(check("redteam-review"), "passed", "the WS9 review ran");
    assert.equal(receipts.reviewVerdict.passed, true);
    assert.match(receipts.reviewVerdict.verdictId, /^rtv_/);
    assert.equal(receipts.readability, undefined, "not the old synthetic stamp");
    assert.equal(row.safety_gate_result.passed, true);

    t.setAi(() => aiStopped("unavailable"));
    reviewerDown = true;
    try {
      const res = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
      assert.equal(res.status, 200, res.raw.slice(0, 800));
      const doc = lessonSequenceDocumentSchema.parse(res.body);
      assert.equal(doc.serveState, "reserve");
      assert.equal(doc.generationId, row.generation_id);
      const [session] = rowsOf(await t.h.db.execute(sql`
        SELECT session_data FROM lesson_sessions WHERE learner_id = ${fam.learnerId}::uuid
      `));
      assert.deepEqual(session.session_data.studio.overviewLevel, overviewLevel);
    } finally {
      reviewerDown = false;
    }
  });
});

test("S8 (a): a reserve lesson the reviewer rejects is never stored", { skip: SKIP }, async () => {
  await withGates(async () => {
    const { fam } = await authorizedReserve("rejected");
    reviewerDown = true;
    try {
      const filled = await fillFor(fam);
      assert.equal(filled.filled, 0, JSON.stringify(filled));
    } finally {
      reviewerDown = false;
    }
    assert.equal((await reserveRows(fam.learnerId)).length, 0);
  });
});

test("V3: with the gates off and the studio gate measured, the fill stores the real verdict as measure-only", { skip: SKIP }, async () => {
  await withMeasuredGate(async () => {
    const { fam } = await authorizedReserve("measured-pass");
    const reviewsBefore = reviewCalls.length;
    const filled = await fillFor(fam);
    assert.equal(filled.filled, 1, JSON.stringify(filled));
    assert.ok(reviewCalls.length > reviewsBefore, "the WS9 reviewer ran during the measured fill");
    const [row] = await reserveRows(fam.learnerId);
    const receipts = row.quality_gate_result.gateReceipts;
    assert.equal(receipts.status, "measured_passed");
    assert.equal(receipts.mode, "measure_only");
    assert.equal(receipts.allPassed, true);
    assert.match(receipts.reviewVerdict.verdictId, /^rtv_/);
    // Only the enforced gate makes a row count as gated.
    assert.equal(row.safety_gate_result.passed, false);
    assert.equal(row.safety_gate_result.status, "measured_passed");
  });
});

test("V3: a measured fill the reviewer rejects is still stored, with the failure recorded", { skip: SKIP }, async () => {
  await withMeasuredGate(async () => {
    const { fam } = await authorizedReserve("measured-fail");
    reviewerDown = true;
    try {
      const filled = await fillFor(fam);
      assert.equal(filled.filled, 1, JSON.stringify(filled));
    } finally {
      reviewerDown = false;
    }
    const [row] = await reserveRows(fam.learnerId);
    const receipts = row.quality_gate_result.gateReceipts;
    assert.equal(receipts.status, "measured_failed");
    assert.equal(receipts.allPassed, false);
    assert.ok(receipts.failedGates.includes("redteam-review"), JSON.stringify(receipts.failedGates));
    assert.equal(row.safety_gate_result.passed, false);
  });
});

test("V3: with the gates off and nothing measured, the fill does not call the reviewer", { skip: SKIP }, async () => {
  const saved = { unified: process.env.AIVO_UNIFIED_ENVELOPE_GATES, measure: process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE };
  delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  delete process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE;
  try {
    const { fam } = await authorizedReserve("unmeasured");
    const reviewsBefore = reviewCalls.length;
    const filled = await fillFor(fam);
    assert.equal(filled.filled, 1, JSON.stringify(filled));
    assert.equal(reviewCalls.length, reviewsBefore);
    const [row] = await reserveRows(fam.learnerId);
    assert.equal(row.quality_gate_result.gateReceipts.status, "not_run");
  } finally {
    if (saved.unified !== undefined) process.env.AIVO_UNIFIED_ENVELOPE_GATES = saved.unified;
    if (saved.measure !== undefined) process.env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE = saved.measure;
  }
});

test("S8 (b): an unavailable IEP read serves only a reserve row built under the known-good IEP context", { skip: SKIP }, async () => {
  const { fam, body } = await authorizedReserve("iep-ok", { iep: true });
  assert.equal((await fillFor(fam)).filled, 1);
  const [row] = await reserveRows(fam.learnerId);
  assert.match(row.quality_gate_result.iep.fingerprint, /^sha256:/);
  assert.equal(row.quality_gate_result.iep.state, "in_force");
  const calls = t.ai.length;
  const res = await withIepOutage(() => prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId }));
  assert.equal(res.status, 200, res.raw.slice(0, 800));
  assert.equal(lessonSequenceDocumentSchema.parse(res.body).serveState, "reserve", JSON.stringify(row.quality_gate_result.iep) + t.logLines.filter((l) => l.includes("iep")).join("\n").slice(0, 1500));
  assert.equal(t.ai.length, calls, "nothing was generated without the IEP");
  assert.equal((await reserveRows(fam.learnerId))[0].state, "claimed");
});

test("S8 (b): no eligible reserve row → a visible refusal, the ineligible row untouched", { skip: SKIP }, async () => {
  const { fam, body } = await authorizedReserve("iep-stale", { iep: true });
  assert.equal((await fillFor(fam)).filled, 1);
  // A row built while the IEP could not be read is never eligible.
  await t.h.db.execute(sql`UPDATE lesson_reserve_items SET quality_gate_result = jsonb_set(quality_gate_result, '{iep,state}', '"unavailable"') WHERE learner_id = ${fam.learnerId}::uuid`);
  const calls = t.ai.length;
  const res = await withIepOutage(() => prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId }));
  assert.equal(res.status, 503, res.raw.slice(0, 500));
  assert.equal(res.body.code, "lesson_generation_unavailable");
  assert.equal(res.body.reason, "iep_temporarily_unavailable");
  assert.ok(t.logLines.some((l) => l.includes("lesson_studio.iep_outage_no_eligible_reserve")), "the refusal is logged, never silent");
  assert.ok(lessonErrorSchema.safeParse(res.body).success);
  assert.equal(t.ai.length, calls);
  assert.deepEqual((await reserveRows(fam.learnerId)).map((r) => r.state), ["ready"]);

  // And a learner with no reserve at all is refused the same way.
  const bare = await authorizedReserve("iep-none", { iep: true });
  const none = await withIepOutage(() => prepareStudio(t, bare.fam, { assignmentId: bare.body.assignmentId, occurrenceId: bare.body.occurrenceId }));
  assert.equal(none.status, 503, none.raw.slice(0, 300));
  assert.equal(none.body.reason, "iep_temporarily_unavailable");
});

test("S8 (c): /mission says offlineAvailability cached while a ready unexpired reserve is held for the tutor", { skip: SKIP }, async () => {
  const { fam } = await authorizedReserve("mission");
  const { lessonSessions } = await import("@aivo/db");
  await t.h.db.insert(lessonSessions).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSku: "ADDON_TUTOR_NOVA",
    subject: "MATH",
    status: "COMPLETED",
    sessionData: { lessonShell: { tutorSlug: "nova" } },
    completedAt: new Date(),
  } as any);
  const mission = () => call(t.h, fam.learnerToken, "GET", `/api/learning/learners/${fam.learnerId}/mission`);
  const before = await mission();
  assert.equal(before.status, 200, before.raw.slice(0, 400));
  assert.equal(before.body.mission.kind, "start", before.raw.slice(0, 400));
  assert.equal(before.body.mission.offlineAvailability, "requires_network");

  assert.equal((await fillFor(fam)).filled, 1);
  const cached = await mission();
  assert.equal(cached.body.mission.tutorSlug, "nova");
  assert.equal(cached.body.mission.offlineAvailability, "cached", t.logLines.filter((l) => l.includes("mission")).join("\n").slice(0, 1500));

  await t.h.db.execute(sql`UPDATE lesson_reserve_items SET expires_at = now() - interval '1 hour' WHERE learner_id = ${fam.learnerId}::uuid`);
  assert.equal((await mission()).body.mission.offlineAvailability, "requires_network", "an expired reserve is not offline-ready");
});

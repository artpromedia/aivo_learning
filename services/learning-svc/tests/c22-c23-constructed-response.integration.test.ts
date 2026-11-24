/**
 * C22 (Grade 8 debugging test table) and C23 (Grade 10 revised plan)
 * through the REAL prepare and answer routes on migrated Postgres. DB-gated
 * like every learning-svc route suite (skips without DATABASE_URL, REQUIRED
 * under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Both lessons are reached the normal way: a pinned objective
 * (`objectiveGraphSkillId`) with the scored-lesson gate on. Version 2 of
 * each serves evidence forms on its independent check and transfer item;
 * version 1 (selections) stays registered.
 *
 * Cases the orders name, by test:
 *   a client without form capability ........ "a client that has not declared"
 *   correct, fresh unaided transfer ......... "correct work on the check"
 *   wrong but plausible, hinted revision .... "wrong but plausible"
 *   correct alternative ..................... "a correct alternative"
 *   outside the rubric kept for review ...... "kept for review"
 *   empty, singleton and ordinary cases ..... the C22 tests
 *   identifying the line alone .............. "the repair alone"
 *   remove a source, two resequencings,
 *     a plan using the lost source .......... the C23 tests
 *   replay of a session pinned to version 1 . "replay of a session"
 * Plus: no learner text reaches a log line; nothing server-held is on the
 * wire; an unreviewed version 2 is practice only and still keeps
 * outside-rubric work for review.
 *
 * The reviewers here are synthetic test fixtures in a disposable database.
 * They are not a review of either lesson. Synthetic identities and work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import {
  correctAnswerFor,
  evidenceFormToLearnerWork,
  getScoredLessonByKey,
  learnerWorkReceiptSchema,
  workEvidenceSchema,
  type EvidenceFormValue,
  type Step,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { scoredLessonReviewItem } from "../src/services/content-review/registry.js";
import { call, prepare, storedShell, seedFamily, sessionRow, type CallResult, type Family } from "./helpers/k12-7-harness.js";
import { answer, bootC17, sample, settleSamples, type C17Harness } from "./helpers/c17-harness.js";
import { acquireContentReviewLock, type ContentReviewLockHandle } from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const GATE = "AIVO_FEATURE_SCORED_LESSONS";
const KIND = "scored_lesson_forms";
const SAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), "../../../packages/lesson-shell/fixtures/c22-c23-work-evidence-samples.json");
const RENDERS_FORMS = { evidence_form: true };

interface Slice {
  key: string;
  tutor: "pixel" | "compass";
  grade: string;
  skillId: string;
  subjectKey: string;
  check: string;
  transfer: string;
  v1Check: string;
}
const DEBUG: Slice = { key: "pixel.debug-boundary-error", tutor: "pixel", grade: "8", skillId: "csta.2-AP-17", subjectKey: "coding", check: "db-table-heights", transfer: "db-table-loans", v1Check: "db-check-ticket" };
const PLAN: Slice = {
  key: "compass.replan-on-constraint", tutor: "compass", grade: "10", skillId: "aivo.executive-function.10.replan-on-constraint", subjectKey: "executive_function",
  check: "rc-plan-river", transfer: "rc-plan-video", v1Check: "rc-check-exhibit",
};
const SLICES = [DEBUG, PLAN];

type Values = Record<string, EvidenceFormValue>;
const text = (value: string): EvidenceFormValue => ({ kind: "text", value });
const table = (...rows: string[][]): EvidenceFormValue => ({ kind: "table", cells: rows });
const NONE = ["", ""];

/** Text a learner typed in this suite. None of it may reach a log line. */
const SECRET = {
  diagnostic: "Next I would trace the quoll-list by hand and print i before line 3.",
  tradeoff: "We will not have our own samples, so we rely on the county numbers, said the dunnart.",
  otherTradeoff: "The chart will look plainer, which the bandicoot minds, but it is on time.",
};

/* C22 responses: an empty, a one-value and an ordinary list. */
const HEIGHTS_MET: Values = { tests: table(["[]", "True", "True"], ["[4]", "True", "error"], ["[2, 5, 9]", "True", "error"]), repair: text("while i < len(heights) - 1:") };
const HEIGHTS_ALTERNATIVE: Values = {
  tests: table(["empty list", "true", "true"], ["7", "yes", "IndexError"], ["9 3", "False", "False"], ["[1, 1]", "T", "it stops with an error"]),
  repair: text("i = 1, then while i < len(heights): if heights[i - 1] > heights[i]: return False"),
};
/** Wrong but plausible: the observed column copies the rule in row 2. */
const HEIGHTS_COPIED_RULE: Values = { tests: table(["[]", "True", "True"], ["[4]", "True", "True"], ["[2, 5, 9]", "True", "error"]), repair: text("while i < len(heights) - 1:") };
const LOANS_MET: Values = { tests: table(["[]", "False", "False"], ["[20]", "True", "False"], ["[3, 30]", "True", "True"]), repair: text("i = 0") };

/* C23 responses: the lab kit is lost. */
const RIVER_BASE = { goal: text("Tell the town council whether the river is safe for the summer swim program."), affected: text("K, M"), tradeoff: text(SECRET.tradeoff) };
const RIVER_PLAN_A: Values = { ...RIVER_BASE, schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) };
const RIVER_PLAN_B: Values = { ...RIVER_BASE, affected: text("k and m and b"), schedule: table(["", "Q"], ["R", ""], ["I", "M"], ["B", ""], ["", "P"], NONE) };
const RIVER_LOST_SOURCE: Values = { ...RIVER_BASE, schedule: table(["Q", ""], ["K", "R"], ["M", "I"], ["B", ""], ["P", ""], NONE) };
const RIVER_SAME_DAY: Values = { ...RIVER_BASE, schedule: table(["Q", ""], ["R", ""], ["M", ""], ["B", "I"], ["P", ""], NONE) };
const RIVER_NEW_SOURCE: Values = { ...RIVER_BASE, schedule: table(["Q", ""], ["R", "Borrow the river club's test strips"], ["M", "I"], ["B", ""], ["P", ""], NONE) };
const VIDEO_MET: Values = {
  goal: text("Make a video asking students to bring cans to the food drive."),
  affected: text("T"),
  schedule: table(["G", ""], ["S", "B"], ["F", "M"], ["E", ""], NONE),
  tradeoff: text("We skip the test group, so we get no feedback before it is shown."),
};

let c: C17Harness;
let reviewLock: ContentReviewLockHandle | undefined;
let admin: string;
let adminUserId: string;
const saved: Record<string, string | undefined> = {};

async function clearReviews() {
  const { learningContentReviews, contentReviewAssignments, contentReviewers } = c.h.dbm;
  await c.h.db.delete(contentReviewAssignments).where(c.h.orm.eq(contentReviewAssignments.contentKind, KIND));
  await c.h.db.delete(learningContentReviews).where(c.h.orm.eq(learningContentReviews.contentKind, KIND));
  await c.h.db.delete(contentReviewers).where(c.h.orm.like(contentReviewers.reviewerId, "synthetic-c22-c23-%"));
}

/** Synthetic approvals of one version's current digest by both required groups, through the real review route. */
async function approve(slice: Slice, version: number) {
  const item = scoredLessonReviewItem(getScoredLessonByKey(slice.key, version)!);
  const subjectId = `synthetic-c22-c23-${randomUUID()}@test.local`;
  await c.h.db.insert(c.h.dbm.contentReviewers).values({
    reviewerId: subjectId, reviewerName: "Synthetic Reviewer", qualifications: ["curriculum_specialist"],
    qualificationDetail: "Synthetic test fixture; not a real reviewer", subjectKeys: [slice.subjectKey], registeredByUserId: adminUserId,
  } as any);
  const reviewers = [
    { id: subjectId, name: "Synthetic Reviewer", qualification: "curriculum_specialist", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
    { id: `synthetic-c22-c23-${randomUUID()}@test.local`, name: "Synthetic Reviewer", qualification: "sped_specialist", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
  ];
  for (const reviewer of reviewers) {
    const r = await call(c.h, admin, "POST", "/api/learning/content-reviews", {
      clientRequestId: `c22-c23-${randomUUID()}`, contentKind: KIND, contentKey: item.key, contentVersion: item.version, contentDigest: item.digest,
      reviewer, decision: "approved", reviewedAt: new Date().toISOString(),
    });
    assert.ok(r.status === 200 || r.status === 201, r.raw.slice(0, 300));
  }
}

const pinned = (slice: Slice, fam: Family, extra: Record<string, unknown> = {}) =>
  prepare(c.h, fam, { tutorSlug: slice.tutor, mode: "lesson", objectiveGraphSkillId: slice.skillId, ...extra });

async function current(sessionId: string): Promise<{ step: Step; shell: any }> {
  const shell = await storedShell(c.h, sessionId);
  return { step: shell.lesson.steps[shell.state.stepIndex] as Step, shell };
}

/** Answer correctly until the cursor reaches `stepId`. */
async function walkTo(fam: Family, sessionId: string, stepId: string): Promise<Step> {
  for (let guard = 0; guard < 40; guard++) {
    const { step, shell } = await current(sessionId);
    if (!step || shell.state.completedAt) assert.fail(`the lesson ended before ${stepId}`);
    if (step.id === stepId) return step;
    assert.equal(step.evidenceForm, undefined, `${step.id}: the walk answers selections only`);
    const r = await answer(c.h, fam.learnerToken, sessionId, step, { response: correctAnswerFor(step) ?? { acknowledged: true } });
    assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
  }
  assert.fail(`never reached ${stepId}`);
}

/** The draft revision the next submission on this step is based on. */
async function revisionOf(sessionId: string, stepId: string): Promise<number> {
  const state = (await storedShell(c.h, sessionId)).state;
  return Number(state.taskSupport?.drafts?.[stepId]?.revision ?? 0);
}

/** Submit form work on the current step through the real answer route. */
async function submit(fam: Family, sessionId: string, step: Step, values: Values, over: Record<string, unknown> = {}): Promise<CallResult> {
  const baseRevision = await revisionOf(sessionId, step.id);
  const work = { binding: { planVersion: 0 }, baseRevision, value: evidenceFormToLearnerWork(step.evidenceForm!, { values }, { stepId: step.id, responseMode: (over.responseMode as any) ?? "type" }) };
  const r = await answer(c.h, fam.learnerToken, sessionId, step, { work, ...over });
  assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 400)}`);
  assert.equal(learnerWorkReceiptSchema.safeParse(r.body.workReceipt).success, true, "the receipt is a valid learner-work receipt");
  if (r.body.workEvidence) assert.equal(workEvidenceSchema.safeParse(r.body.workEvidence).success, true, "workEvidence is a valid work-evidence block");
  return r;
}

/** A fresh learner on version 2, at its independent check. */
async function atCheck(slice: Slice, label: string) {
  const fam = await seedFamily(c.h, { grade: slice.grade, label });
  const prep = await pinned(slice, fam, { clientCapabilities: RENDERS_FORMS });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  assert.equal((await storedShell(c.h, sessionId)).templateId, `${slice.key}.v2`);
  const step = await walkTo(fam, sessionId, slice.check);
  return { fam, sessionId, step, prep };
}

const receiptOf = (r: CallResult) => ({ status: r.body.workReceipt?.status, reasonCode: r.body.workReceipt?.reasonCode ?? null });

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  for (const k of [GATE, "AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"]) saved[k] = process.env[k];
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  process.env[GATE] = "true";
  c = await bootC17();
  const [t] = await c.h.db.insert(c.h.dbm.tenants).values({ name: `c22-op-${randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
  const [u] = await c.h.db.insert(c.h.dbm.users).values({ tenantId: t.id, role: "PLATFORM_ADMIN", name: "Synthetic Operator", email: `c22-op-${randomUUID()}@test.local` } as any).returning();
  adminUserId = u.id;
  admin = await signJWT({ sub: u.id, tenantId: t.id, role: "PLATFORM_ADMIN" });
  await clearReviews();
});

after(async () => {
  if (SKIP) return;
  try {
    if (c) {
      settleSamples({
        path: SAMPLES,
        note: "Sample answer responses observed by learning-svc tests/c22-c23-constructed-response.integration.test.ts over Postgres (synthetic learners, synthetic reviewers, synthetic work). Session ids, attempt keys, digests and times are placeholders. Rewrite with UPDATE_WORK_EVIDENCE_SAMPLES=1.",
      });
      await clearReviews();
      await c.close();
    }
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  } finally {
    await reviewLock?.release();
  }
});

/* ---------------------------------- Serving --------------------------------- */

test("a client that has not declared evidence forms is served version 1; a client that has is served version 2 with nothing server-held on the wire", { skip: SKIP }, async () => {
  for (const slice of SLICES) {
    const old = await seedFamily(c.h, { grade: slice.grade, label: "c22-old-client" });
    const oldPrep = await pinned(slice, old);
    assert.equal(oldPrep.body.status, "ready", oldPrep.raw.slice(0, 300));
    assert.equal((await storedShell(c.h, oldPrep.body.sessionId)).templateId, `${slice.key}.v1`, "an old client is selected the version it can render");
    assert.ok(!JSON.stringify(oldPrep.body.lesson).includes('"evidenceForm"'), "no evidence form reaches a client that cannot render it");

    const fam = await seedFamily(c.h, { grade: slice.grade, label: "c22-form-client" });
    const prep = await pinned(slice, fam, { clientCapabilities: RENDERS_FORMS });
    assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
    const shell = await storedShell(c.h, prep.body.sessionId);
    assert.equal(shell.templateId, `${slice.key}.v2`);
    assert.equal(shell.objectiveBinding, "target");
    // No review on record: practice only, with the digest of version 2 on the receipt.
    assert.equal(shell.evidenceRole, "practice_only");
    const receipt = (await sessionRow(c.h, prep.body.sessionId)).qualityGateResult?.scoredLesson;
    assert.equal(receipt?.contentVersion, 2);
    assert.equal(receipt?.contentDigest, scoredLessonReviewItem(getScoredLessonByKey(slice.key, 2)!).digest);
    const wireCheck = (prep.body.lesson.steps as any[]).find((s) => s.id === slice.check);
    const stored = shell.lesson.steps.find((s: Step) => s.id === slice.check) as Step;
    assert.deepEqual(wireCheck.evidenceForm, stored.evidenceForm, "the form reaches the client as stored");
    assert.equal(wireCheck.evidenceForm.assistanceAllowed, false);
    const wire = JSON.stringify(prep.body);
    for (const held of ['"criteria"', '"accept"', '"statement"', '"reviewerNote"', '"correct":true', "REPORTED BY THE LEARNER"]) assert.ok(!wire.includes(held), `${held} is server-held`);
  }
});

test("an unreviewed version 2 is practice only: met work is unassessed, and work outside the rubric is still kept for review", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-unreviewed");
  const outside = await submit(fam, sessionId, step, { ...HEIGHTS_MET, repair: text(SECRET.diagnostic) });
  assert.equal(outside.body.result, "recorded");
  assert.deepEqual(receiptOf(outside), { status: "submitted", reasonCode: "outside_rubric_review" });
  sample("c22-unreviewed-outside-rubric", outside);
  const next = (await current(sessionId)).step;
  assert.equal(next.id, DEBUG.transfer);
  const met = await submit(fam, sessionId, next, LOANS_MET);
  assert.equal(met.body.result, "correct");
  assert.deepEqual(receiptOf(met), { status: "unassessed", reasonCode: "practice_only" });
});

/* --------------------------- With synthetic approvals ------------------------ */

test("synthetic approvals of both versions' digests (test fixtures, not a review)", { skip: SKIP }, async () => {
  await clearReviews();
  for (const slice of SLICES) for (const version of [1, 2]) await approve(slice, version);
  const fam = await seedFamily(c.h, { grade: DEBUG.grade, label: "c22-approved" });
  const prep = await pinned(DEBUG, fam, { clientCapabilities: RENDERS_FORMS });
  assert.equal((await storedShell(c.h, prep.body.sessionId)).evidenceRole, "graph");
});

test("C22 correct work on the check: an empty, a singleton and an ordinary case, then a fresh unaided transfer with a different defect, are independent", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-correct");
  const check = await submit(fam, sessionId, step, HEIGHTS_MET);
  assert.equal(check.body.result, "correct");
  assert.equal(check.body.masteryDelta, 12);
  assert.deepEqual(receiptOf(check), { status: "independent", reasonCode: null });
  assert.equal(check.body.workEvidence.rubricId, "pixel.debug-test-table@1");
  assert.deepEqual(check.body.workEvidence.criteria.map((x: any) => x.outcome), ["met", "met", "met", "met", "met"]);
  sample("c22-check-met-independent", check);
  const transfer = (await current(sessionId)).step;
  assert.equal(transfer.id, DEBUG.transfer);
  assert.notEqual(transfer.evidenceForm!.formId, step.evidenceForm!.formId, "the transfer is its own definition");
  const fresh = await submit(fam, sessionId, transfer, LOANS_MET, { inputMode: "aac", responseMode: "aac" });
  assert.equal(fresh.body.result, "correct");
  assert.deepEqual(receiptOf(fresh), { status: "independent", reasonCode: null });
  sample("c22-transfer-met-independent-aac", fresh);
});

test("C22 wrong but plausible: the observed column copies the rule; the cue names the row; the hinted revision after that cue is supported", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-wrong");
  const miss = await submit(fam, sessionId, step, HEIGHTS_COPIED_RULE);
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.advance, false);
  assert.deepEqual(receiptOf(miss), { status: "submitted", reasonCode: "criterion_not_met" });
  assert.equal(miss.body.workEvidence.feedback.criterionId, "observed-as-reported");
  assert.deepEqual(miss.body.workEvidence.feedback.target, { kind: "field", id: "tests" });
  assert.match(miss.body.workEvidence.feedback.cue, /row 2/);
  sample("c22-check-not-yet-row-cue", miss);
  const revised = await submit(fam, sessionId, step, HEIGHTS_MET);
  assert.equal(revised.body.result, "correct");
  // The criterion cue is a hint on the ladder: the revision is hinted, so it is supported with half credit.
  assert.equal(revised.body.masteryDelta, 6, "a revision after a cue earns the supported tier");
  assert.deepEqual(receiptOf(revised), { status: "supported", reasonCode: "hint_used" });
  sample("c22-check-revised-supported", revised);
});

test("C22 a correct alternative (other inputs, another repair strategy) is met; a hint-assisted correct answer is supported", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-alternative");
  const alt = await submit(fam, sessionId, step, HEIGHTS_ALTERNATIVE);
  assert.equal(alt.body.result, "correct");
  assert.deepEqual(receiptOf(alt), { status: "independent", reasonCode: null });
  sample("c22-check-alternative-met", alt);
  const transfer = (await current(sessionId)).step;
  const hinted = await submit(fam, sessionId, transfer, LOANS_MET, { hintsUsed: 1 });
  assert.equal(hinted.body.result, "correct");
  assert.deepEqual(receiptOf(hinted), { status: "supported", reasonCode: "hint_used" });
});

test("C22 the repair alone (identifying the line) is not a test design: the step holds, nothing is marked wrong", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-line-only");
  const alone = await submit(fam, sessionId, step, { repair: text("while i < len(heights) - 1:") });
  assert.equal(alone.body.result, "recorded");
  assert.equal(alone.body.advance, false);
  assert.equal(alone.body.masteryDelta ?? 0, 0);
  assert.deepEqual(receiptOf(alone), { status: "unassessed", reasonCode: "incomplete_response" });
  assert.equal(alone.body.workEvidence.feedback.criterionId, "test-inputs");
  sample("c22-check-line-only-incomplete", alone);
});

test("C22 kept for review: a next diagnostic step in words is submitted for review, never a miss", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(DEBUG, "c22-review");
  const kept = await submit(fam, sessionId, step, { ...HEIGHTS_MET, repair: text(SECRET.diagnostic) });
  assert.equal(kept.body.result, "recorded");
  assert.equal(kept.body.advance, true);
  assert.deepEqual(receiptOf(kept), { status: "submitted", reasonCode: "outside_rubric_review" });
  assert.equal(kept.body.workEvidence.feedback, null);
});

test("C23 remove one source: two different feasible resequencings that meet the deadline are both independent", { skip: SKIP }, async () => {
  for (const [name, plan] of [["a", RIVER_PLAN_A], ["b", RIVER_PLAN_B]] as const) {
    const { fam, sessionId, step } = await atCheck(PLAN, `c23-feasible-${name}`);
    const r = await submit(fam, sessionId, step, plan);
    assert.equal(r.body.result, "correct", name);
    assert.deepEqual(receiptOf(r), { status: "independent", reasonCode: null });
    assert.equal(r.body.workEvidence.rubricId, "compass.replan-schedule@1");
    sample(`c23-check-feasible-${name}-independent`, r);
  }
});

test("C23 a plan that still uses the lost source is not yet, pointed at the schedule; the hinted revision is supported", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(PLAN, "c23-lost-source");
  const miss = await submit(fam, sessionId, step, RIVER_LOST_SOURCE);
  assert.equal(miss.body.result, "incorrect");
  assert.deepEqual(receiptOf(miss), { status: "submitted", reasonCode: "criterion_not_met" });
  assert.equal(miss.body.workEvidence.feedback.criterionId, "lost-source-unused");
  assert.deepEqual(miss.body.workEvidence.feedback.target, { kind: "field", id: "schedule" });
  sample("c23-check-lost-source-not-yet", miss);
  const revised = await submit(fam, sessionId, step, RIVER_PLAN_A);
  assert.equal(revised.body.result, "correct");
  assert.deepEqual(receiptOf(revised), { status: "supported", reasonCode: "hint_used" });
});

test("C23 wrong but plausible: a task on the same day as one it needs is pointed at that day", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(PLAN, "c23-same-day");
  const miss = await submit(fam, sessionId, step, RIVER_SAME_DAY);
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.workEvidence.feedback.criterionId, "dependencies");
  assert.match(miss.body.workEvidence.feedback.cue, /Day 4/);
  sample("c23-check-dependency-day-cue", miss);
});

test("C23 kept for review: an uncertain but possibly valid alternative (a new source, a trade-off in other words)", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(PLAN, "c23-review");
  const kept = await submit(fam, sessionId, step, RIVER_NEW_SOURCE);
  assert.equal(kept.body.result, "recorded");
  assert.deepEqual(receiptOf(kept), { status: "submitted", reasonCode: "outside_rubric_review" });
  sample("c23-check-new-source-review", kept);
  const transfer = (await current(sessionId)).step;
  assert.equal(transfer.id, PLAN.transfer);
  const other = await submit(fam, sessionId, transfer, { ...VIDEO_MET, tradeoff: text(SECRET.otherTradeoff) });
  assert.deepEqual(receiptOf(other), { status: "submitted", reasonCode: "outside_rubric_review" });
});

test("C23 the fresh transfer has a different constraint (an earlier deadline); fresh unaided work there is independent", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(PLAN, "c23-transfer");
  await submit(fam, sessionId, step, RIVER_PLAN_A);
  const transfer = (await current(sessionId)).step;
  assert.equal(transfer.id, PLAN.transfer);
  const fresh = await submit(fam, sessionId, transfer, VIDEO_MET);
  assert.equal(fresh.body.result, "correct");
  assert.deepEqual(receiptOf(fresh), { status: "independent", reasonCode: null });
  assert.equal(fresh.body.workEvidence.rubricId, "compass.replan-schedule.transfer@1");
  sample("c23-transfer-met-independent", fresh);
});

test("a choice or a tap alone never answers a form (an old client resumed onto version 2)", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(PLAN, "c23-tap");
  const tap = await answer(c.h, fam.learnerToken, sessionId, step, { response: { choiceIndex: 0 } });
  assert.equal(tap.status, 200, tap.raw.slice(0, 300));
  assert.equal(tap.body.result, "recorded");
  assert.equal(tap.body.advance, false);
  assert.deepEqual(receiptOf(tap), { status: "unassessed", reasonCode: "form_response_required" });
});

test("replay of a session pinned to version 1: resumed by a client that renders forms, it is still version 1 and scores its selections as before", { skip: SKIP }, async () => {
  for (const slice of SLICES) {
    const fam = await seedFamily(c.h, { grade: slice.grade, label: "c22-replay" });
    const first = await pinned(slice, fam);
    const sessionId = first.body.sessionId as string;
    assert.equal((await storedShell(c.h, sessionId)).templateId, `${slice.key}.v1`);
    const resumed = await prepare(c.h, fam, { tutorSlug: slice.tutor, mode: "lesson", resumeSessionId: sessionId, clientCapabilities: RENDERS_FORMS });
    assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
    assert.equal(resumed.body.sessionId, sessionId);
    assert.deepEqual((resumed.body.lesson.steps as { id: string }[]).map((s) => s.id), (first.body.lesson.steps as { id: string }[]).map((s) => s.id));
    const check = await walkTo(fam, sessionId, slice.v1Check);
    assert.equal(check.evidenceForm, undefined);
    const r = await answer(c.h, fam.learnerToken, sessionId, check, { response: correctAnswerFor(check) });
    assert.equal(r.status, 200, r.raw.slice(0, 300));
    assert.equal(r.body.result, "correct");
    assert.equal(r.body.masteryDelta, 12);
    assert.deepEqual(receiptOf(r), { status: "independent", reasonCode: null });
    assert.equal(r.body.workEvidence ?? null, null, "a version 1 selection is not read by the evidence adapter");
    sample(`replay-v1-${slice.tutor}-check`, r);
  }
});

test("no learner text from this suite reaches a log line", { skip: SKIP }, async () => {
  const logs = c.logLines.join("\n");
  for (const secret of Object.values(SECRET)) assert.ok(!logs.includes(secret), "learner text stays out of logs");
  for (const word of ["quoll", "dunnart", "bandicoot"]) assert.ok(!logs.includes(word), `${word} stays out of logs`);
});

/**
 * C8 and C24 route-test harness: a C17 harness with the scored-lessons gate
 * on, a synthetic approval of one version 2 lesson's current digest (through
 * the review route, under the content-review lock), and the calls the two
 * suites share: a learner enrolled in a course through the roster, a
 * prepare from a form-capable client, a walk to a step, and a form
 * submission. Synthetic identities and synthetic work only. The approvals
 * are test fixtures in a disposable database, not a review of the content.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
import { scoredLessonReviewItem } from "../../src/services/content-review/registry.js";
import { call, prepare, seedFamily, storedShell, type CallResult, type Family } from "./k12-7-harness.js";
import { base, bootC17, key, type C17Harness } from "./c17-harness.js";
import { acquireContentReviewLock, type ContentReviewLockHandle } from "./content-review-lock.js";

const KIND = "scored_lesson_forms";

export interface Slice {
  key: string;
  skillId: string;
  grade: string;
  course: string;
  check: string;
  transfer: string;
}
export const CALC: Slice = { key: "nova.derivative-as-limit", skillId: "aivo.math.11.derivative-as-limit", grade: "11", course: "Calculus", check: "dl-check-parabola-work", transfer: "dl-transfer-cart-work" };
export const STAT: Slice = { key: "nova.two-sample-inference", skillId: "aivo.math.12.two-sample-inference", grade: "12", course: "AP Statistics", check: "ts-check-bike-lane-work", transfer: "ts-transfer-study-apps-work" };

/** The running harness of the suite that booted it. */
export let c: C17Harness;

async function clearReviews(slice: Slice) {
  const { learningContentReviews, contentReviewers } = c.h.dbm;
  await c.h.db.delete(learningContentReviews).where(c.h.orm.and(c.h.orm.eq(learningContentReviews.contentKind, KIND), c.h.orm.inArray(learningContentReviews.contentKey, [slice.key, `${slice.key}.v2`])));
  await c.h.db.delete(contentReviewers).where(c.h.orm.like(contentReviewers.reviewerId, `synthetic-c8c24-${slice.key}-%`));
}

/** Approve the current digest of the slice's version 2 through the review route, as a synthetic operator, with a synthetic subject reviewer and access specialist. */
async function approveVersion2(slice: Slice) {
  const [t] = await c.h.db.insert(c.h.dbm.tenants).values({ name: `c8c24-op-${randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
  const [u] = await c.h.db.insert(c.h.dbm.users).values({ tenantId: t.id, role: "PLATFORM_ADMIN", name: "Synthetic Operator", email: `c8c24-op-${randomUUID()}@test.local` } as any).returning();
  const admin = await signJWT({ sub: u.id, tenantId: t.id, role: "PLATFORM_ADMIN" });
  const item = scoredLessonReviewItem(getScoredLessonByKey(slice.key, 2)!);
  assert.equal(item.version, 2);
  const subjectId = `synthetic-c8c24-${slice.key}-${randomUUID()}@test.local`;
  await c.h.db.insert(c.h.dbm.contentReviewers).values({
    reviewerId: subjectId, reviewerName: "Synthetic Reviewer", qualifications: ["certified_teacher"],
    qualificationDetail: "Synthetic test fixture; not a real reviewer", subjectKeys: ["math"], registeredByUserId: u.id,
  } as any);
  const reviewers = [
    { id: subjectId, name: "Synthetic Reviewer", qualification: "certified_teacher", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
    { id: `synthetic-c8c24-${slice.key}-${randomUUID()}@test.local`, name: "Synthetic Reviewer", qualification: "sped_specialist", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
  ];
  for (const reviewer of reviewers) {
    // Version 2 is its own review item, keyed by its template id; version 1 keeps its own.
    const res = await call(c.h, admin, "POST", "/api/learning/content-reviews", {
      clientRequestId: `c8c24-${randomUUID()}`, contentKind: KIND, contentKey: item.key, contentVersion: item.version, contentDigest: item.digest,
      reviewer, decision: "approved", reviewedAt: new Date().toISOString(),
    });
    assert.ok(res.status === 200 || res.status === 201, res.raw.slice(0, 300));
  }
}

const ENV = ["AIVO_FEATURE_SCORED_LESSONS", "AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"] as const;

/** Boot for one slice: authored serving, the scored-lessons gate on, and the slice's version 2 approved by synthetic reviewers. Returns the teardown. */
export async function bootSlice(slice: Slice): Promise<() => Promise<void>> {
  const reviewLock: ContentReviewLockHandle = await acquireContentReviewLock();
  const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  process.env.AIVO_FEATURE_SCORED_LESSONS = "true";
  c = await bootC17();
  await clearReviews(slice);
  await approveVersion2(slice);
  return async () => {
    try {
      await clearReviews(slice);
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await c.close();
    } finally {
      await reviewLock.release();
    }
  };
}

/* --------------------------------- helpers -------------------------------- */

export async function learner(slice: Slice, course: string | null = slice.course): Promise<Family> {
  const fam = await seedFamily(c.h, { grade: slice.grade, label: "c8c24" });
  if (course) {
    const [school] = await c.h.db.insert(c.h.dbm.schools).values({ tenantId: fam.tenantId, name: `Synthetic School ${randomUUID().slice(0, 6)}` } as any).returning();
    const [room] = await c.h.db.insert(c.h.dbm.classrooms).values({ tenantId: fam.tenantId, schoolId: school.id, name: `${course} (synthetic)`, subject: course, gradeLevel: slice.grade } as any).returning();
    await c.h.db.insert(c.h.dbm.classroomEnrollments).values({ classroomId: room.id, learnerId: fam.learnerId } as any);
  }
  return fam;
}

export const FORM_CLIENT = { clientCapabilities: { evidence_form: true } };

/** Prepare the slice's objective. */
export async function start(slice: Slice, fam: Family, extra: Record<string, unknown> = FORM_CLIENT): Promise<{ res: CallResult; sessionId: string; shell: any }> {
  const res = await prepare(c.h, fam, { tutorSlug: "nova", mode: "lesson", objectiveGraphSkillId: slice.skillId, startFresh: true, ...extra });
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  assert.equal(res.body.status, "ready", res.raw.slice(0, 400));
  const sessionId = res.body.sessionId as string;
  return { res, sessionId, shell: await storedShell(c.h, sessionId) };
}

export async function current(sessionId: string): Promise<{ step: Step; shell: any }> {
  const shell = await storedShell(c.h, sessionId);
  return { step: shell.lesson.steps[shell.state.stepIndex] as Step, shell };
}

/** Answer correctly, as a learner, until the cursor is on `stepId`. */
export async function walkTo(fam: Family, sessionId: string, stepId: string): Promise<Step> {
  for (let guard = 0; guard < 30; guard++) {
    const { step, shell } = await current(sessionId);
    assert.ok(step && !shell.state.completedAt, `the lesson ended before ${stepId}`);
    if (step.id === stepId) return step;
    assert.equal(step.evidenceForm, undefined, `walkTo does not answer forms (${step.id})`);
    const res = await call(c.h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, {
      stepId: step.id, response: correctAnswerFor(step) ?? { acknowledged: true }, hintsUsed: 0, inputMode: "tap", clientEventId: key("walk"),
    });
    assert.equal(res.status, 200, `${step.id}: ${res.raw.slice(0, 300)}`);
  }
  assert.fail(`never reached ${stepId}`);
}

/** Submit a form response on the current step. */
export async function submit(fam: Family, sessionId: string, step: Step, values: Record<string, EvidenceFormValue>, over: { baseRevision?: number; inputMode?: string; hintsUsed?: number; clientEventId?: string } = {}): Promise<CallResult> {
  const shell = await storedShell(c.h, sessionId);
  const work = evidenceFormToLearnerWork(step.evidenceForm!, { values }, { stepId: step.id, responseMode: over.inputMode === "aac" ? "aac" : "type" });
  return call(c.h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: over.hintsUsed ?? 0,
    inputMode: over.inputMode ?? "type",
    clientEventId: over.clientEventId ?? key("form"),
    work: { binding: { planVersion: shell.state.adaptive?.planVersion ?? 0 }, baseRevision: over.baseRevision ?? 0, value: work },
  });
}

export function assertReceipt(res: CallResult, expected: { status: string; reasonCode: string | null; outcome: string; counts: boolean }) {
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  const receipt = learnerWorkReceiptSchema.parse(res.body.workReceipt);
  assert.deepEqual({ status: receipt.status, reasonCode: receipt.reasonCode, outcome: receipt.evidence?.outcome, counts: receipt.countsTowardMastery }, expected, res.raw.slice(0, 700));
  if (res.body.workEvidence) assert.equal(workEvidenceSchema.parse(res.body.workEvidence).outcome, expected.outcome);
  return receipt;
}

export const criteria = (res: CallResult) => Object.fromEntries((res.body.workEvidence.criteria as { id: string; outcome: string }[]).map((c) => [c.id, c.outcome]));
/** The learner-facing fields of an answer, scanned for anything server-held. */
export const learnerFacing = (res: CallResult): string => JSON.stringify({ feedback: res.body.feedback, revealHint: res.body.revealHint, workEvidence: res.body.workEvidence, workReceipt: { ...res.body.workReceipt, evidence: { ...res.body.workReceipt?.evidence, servedDigest: null } } });

export const num = (value: string): EvidenceFormValue => ({ kind: "number", value });
export const text = (value: string): EvidenceFormValue => ({ kind: "text", value });
export const table = (...rows: string[][]): EvidenceFormValue => ({ kind: "table", cells: rows });
export const interval = (lower: string, upper: string): EvidenceFormValue => ({ kind: "interval", lower, upper });

export async function atCheck(slice: Slice) {
  const fam = await learner(slice);
  const { sessionId, shell } = await start(slice, fam);
  assert.equal(shell.templateId, `${slice.key}.v2`);
  const step = await walkTo(fam, sessionId, slice.check);
  return { fam, sessionId, step };
}

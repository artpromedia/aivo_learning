/**
 * scored-lesson/v1 through the REAL prepare / answer / event / complete and
 * content-review routes on real Postgres. Synthetic learners, a synthetic
 * operator and synthetic reviewers only.
 *
 * The two lessons: Sage `ccss-ela.1.RF.4c` (grade 1) and Nova
 * `ccss-math.3.NF.A.3a` (grade 3).
 *
 *   - gate off (the committed default): the skill keeps its studio practice
 *     lesson and nothing about the serve changes;
 *   - gate on, no review on record: the scored lesson is served for its exact
 *     skill AS PRACTICE ONLY, with a receipt naming the digest and the
 *     reviewer groups still missing; nothing server-held is on the wire;
 *   - a review of another digest (an expired content version) never counts,
 *     and the review route refuses it;
 *   - approvals of the current digest by a registered subject reviewer AND an
 *     access specialist bind on a normal learner request: the same request is
 *     then served as graph evidence; one approval alone is not enough, and a
 *     later changes-requested decision returns the lesson to practice only;
 *   - the walk: nothing is scored before the model; a guided miss gets the
 *     reply written for that error and is guided practice; the reteach is a
 *     different model and a fresh item; the independent check on a fresh
 *     item, first try, is independent;
 *   - assisted answers are never independent: a shown answer, and audio that
 *     read the sentence, are guided practice; spoken directions are not;
 *   - a failed check returns on the reserve form, not on the failed item;
 *   - a break keeps the place, a resume restores the exact lesson, a replayed
 *     answer changes nothing, and a lesson just completed is not served again
 *     next;
 *   - normal entries: a teacher-assigned objective serves the lesson once
 *     the learner's prerequisites are met; with no evidence the planner
 *     selects a prerequisite on the path first, and an ordinary launch
 *     targets another skill.
 *
 *   - the signing command (`scripts/review/sign-scored-lesson-review.mjs`),
 *     run as a child process against this server: it reads status without
 *     changing anything; sends nothing on a dry run, on a wrong fingerprint
 *     or without the typed SIGN; records the decision through the review
 *     route as the signed-in reviewer (reviewer identity, migration 0451:
 *     each reviewer here is a synthetic test account bound to its registry
 *     entry, and an operator can no longer record a review for someone
 *     else); refuses an account that is not a registered reviewer for the
 *     role; and is refused for a caller who is not a platform admin.
 *
 * The reviewers here are test fixtures in a disposable database. They are
 * not a review of the lessons: no qualified person has read either one.
 *
 * Skipped when DATABASE_URL is unset (CI runs it in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { TUTOR_KEY_TO_SKU } from "@aivo/billing-entitlements";
import { correctAnswerFor, getScoredLessonByKey, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { scoredLessonReviewItem } from "../src/services/content-review/registry.js";
import { createReviewerAccount } from "./helpers/content-reviewers.js";
import {
  answerStep,
  bootHarness,
  call,
  complete,
  decisionRow,
  prepare,
  sanitize,
  seedCompletedEvidence,
  seedFamily,
  seedTeacher,
  sessionRow,
  shellEvents,
  storedShell,
  withEnv,
  type Family,
  type Harness,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const GATE = "AIVO_FEATURE_SCORED_LESSONS";
const KIND = "scored_lesson_forms";

interface Slice {
  key: string;
  tutor: "sage" | "nova";
  grade: string;
  skillId: string;
  subjectKey: string;
  templateId: string;
  studioPracticeId: string;
  guided: string;
  /** `practice` forms: scored practice that keeps its credit and is never independent evidence. */
  practice: string[];
  check: string;
  recheck: string;
}
const READING: Slice = {
  key: "sage.self-correct-with-context", tutor: "sage", grade: "1", skillId: "ccss-ela.1.RF.4c", subjectKey: "reading",
  templateId: "sage.self-correct-with-context.v1", studioPracticeId: "sage.studio-practice.phrase_reader.v1",
  guided: "sc-guided", practice: ["sc-prove"], check: "sc-check", recheck: "sc-recheck-bike",
};
const MATH: Slice = {
  key: "nova.equivalent-fractions", tutor: "nova", grade: "3", skillId: "ccss-math.3.NF.A.3a", subjectKey: "math",
  templateId: "nova.equivalent-fractions.v1", studioPracticeId: "nova.studio-practice.fraction_ops.v1",
  guided: "ef-guided", practice: ["ef-wholes", "ef-size"], check: "ef-check", recheck: "ef-recheck-half-on-eighths",
};
const SLICES = [READING, MATH];

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;
let admin: string;
let adminUserId: string;
let adminTenantId: string;
const saved: Record<string, string | undefined> = {};
const receipts: Record<string, unknown> = {};

/** The review item of a slice, exactly as the server computes it. */
const itemOf = (slice: Slice) => scoredLessonReviewItem(getScoredLessonByKey(slice.key)!);

/** Remove the review record (and, with `registry`, the suite's reviewer entries). */
async function clearReviews(registry = false) {
  const { learningContentReviews, contentReviewAssignments, contentReviewers } = h.dbm;
  await h.db.delete(contentReviewAssignments).where(h.orm.eq(contentReviewAssignments.contentKind, KIND));
  await h.db.delete(learningContentReviews).where(h.orm.eq(learningContentReviews.contentKind, KIND));
  if (registry) await h.db.delete(contentReviewers).where(h.orm.like(contentReviewers.reviewerId, "synthetic-scored-lesson-%"));
}

/**
 * A synthetic reviewer: a test account registered (by the synthetic operator)
 * with `qualifications`, for `subjects` (null: registered for no subject,
 * which the subject group does not count).
 */
async function reviewer(qualification: string | string[], subjects: string[] | null) {
  const quals = Array.isArray(qualification) ? qualification : [qualification];
  const who = await createReviewerAccount({
    db: h.db, dbm: h.dbm, signJWT, prefix: "synthetic-scored-lesson-", tenantId: adminTenantId, registeredByUserId: adminUserId, qualifications: quals, subjectKeys: subjects ?? [],
  });
  return { ...who, id: who.reviewerId, name: "Synthetic Reviewer", qualificationDetail: "Synthetic test fixture; not a real reviewer" };
}

/** Record a decision through the real review route, as the reviewer themselves (0451). */
async function record(slice: Slice, who: Awaited<ReturnType<typeof reviewer>>, decision: "approved" | "changes_requested", overrides: Record<string, unknown> = {}) {
  const item = itemOf(slice);
  return call(h, who.token, "POST", "/api/learning/content-reviews", {
    clientRequestId: `scored-lesson-test-${randomUUID()}`,
    contentKind: KIND, contentKey: item.key, contentVersion: item.version, contentDigest: item.digest,
    reviewer: { qualification: who.qualification }, decision, reviewedAt: new Date().toISOString(),
    ...(decision === "changes_requested" ? { notes: "Synthetic test fixture: changes requested" } : {}),
    ...overrides,
  });
}

const pinned = (slice: Slice, fam: Family, extra: Record<string, unknown> = {}) =>
  prepare(h, fam, { tutorSlug: slice.tutor, mode: "lesson", objectiveGraphSkillId: slice.skillId, ...extra });

async function current(sessionId: string): Promise<{ step: Step; shell: any }> {
  const shell = await storedShell(h, sessionId);
  return { step: shell.lesson.steps[shell.state.stepIndex] as Step, shell };
}

const right = (step: Step) => (correctAnswerFor(step) ?? { acknowledged: true }) as Record<string, unknown>;

/** Answer the current step; returns the step and the response body. */
async function answerCurrent(fam: Family, sessionId: string, response?: (step: Step) => unknown, extra: Record<string, unknown> = {}) {
  const { step } = await current(sessionId);
  const r = await answerStep(h, fam, sessionId, step, response ? response(step) : right(step), extra);
  assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
  return { step, body: r.body };
}

/** Answer correctly until the cursor reaches `untilStepId` (exclusive). */
async function walkTo(fam: Family, sessionId: string, untilStepId: string) {
  for (let guard = 0; guard < 40; guard++) {
    const { step, shell } = await current(sessionId);
    if (!step || shell.state.completedAt) assert.fail(`the lesson ended before ${untilStepId}`);
    if (step.id === untilStepId) return step;
    await answerCurrent(fam, sessionId);
  }
  assert.fail(`never reached ${untilStepId}`);
}

async function walkToEnd(fam: Family, sessionId: string) {
  const seen: { stepId: string; result: string; practice: string | null; masteryDelta: number }[] = [];
  for (let guard = 0; guard < 40; guard++) {
    const { step, shell } = await current(sessionId);
    if (!step || shell.state.completedAt) return seen;
    const { body } = await answerCurrent(fam, sessionId);
    seen.push({ stepId: step.id, result: body.result, practice: body.practice ?? null, masteryDelta: body.masteryDelta ?? 0 });
    if (body.completed) return seen;
  }
  assert.fail("the lesson did not finish");
}

const event = (fam: Family, sessionId: string, eventType: string, stepId: string | undefined, payload: Record<string, unknown> = {}) =>
  call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/event`, { eventType, ...(stepId ? { stepId } : {}), payload, clientEventId: `sl-${randomUUID()}` });

async function graphObservations(fam: Family, skillId: string) {
  const { masteryObservations } = h.dbm;
  return h.db.select().from(masteryObservations).where(h.orm.and(h.orm.eq(masteryObservations.learnerId, fam.learnerId), h.orm.eq(masteryObservations.skillId, skillId)));
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  for (const k of [GATE, "AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"]) saved[k] = process.env[k];
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  process.env[GATE] = "true";
  h = await bootHarness();
  const [t] = await h.db.insert(h.dbm.tenants).values({ name: `sl-op-${randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
  const [u] = await h.db.insert(h.dbm.users).values({ tenantId: t.id, role: "PLATFORM_ADMIN", name: "Synthetic Operator", email: `sl-op-${randomUUID()}@test.local` } as any).returning();
  adminUserId = u.id;
  adminTenantId = t.id;
  admin = await signJWT({ sub: u.id, tenantId: t.id, role: "PLATFORM_ADMIN" });
  await clearReviews(true);
});
after(async () => {
  if (SKIP) return;
  try {
    if (h) await clearReviews(true);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await h?.close();
  } finally {
    await reviewLock?.release();
  }
  if (process.env.SCORED_LESSONS_WRITE_RECEIPTS === "1") {
    const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/adaptive-learning/fixtures/scored-lessons");
    mkdirSync(dir, { recursive: true });
    for (const [name, observed] of Object.entries(receipts)) {
      writeFileSync(resolve(dir, `${name}.receipt.json`), `${JSON.stringify({
        receipt: name,
        evidenceClass: "ci-local-synthetic",
        statement: "Functional assertions observed by an automated test over synthetic rows on a local database. Not a learner outcome, not a measurement of learning, not an educator review, and not a device or browser run.",
        service: "learning-svc",
        producedBy: "services/learning-svc/tests/scored-lessons.integration.test.ts",
        client: "none (HTTP injected into the Fastify app; no browser or native client)",
        flags: { AIVO_LESSON_SCRIPT_MODE: "authored_only", AIVO_FEATURE_SCORED_LESSONS: "true unless the case says otherwise", AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "unset (record)" },
        observed: sanitize(observed),
      }, null, 2)}\n`);
    }
  }
});

test("gate off (the committed default): the skill keeps its studio practice lesson", { skip: SKIP }, async () => {
  await withEnv({ [GATE]: undefined }, async () => {
    for (const slice of SLICES) {
      const fam = await seedFamily(h, { grade: slice.grade, label: "sl-off" });
      const prep = await pinned(slice, fam);
      assert.equal(prep.body.status, "ready", `${slice.key}: ${prep.raw.slice(0, 300)}`);
      const shell = await storedShell(h, prep.body.sessionId);
      assert.equal(shell.templateId, slice.studioPracticeId);
      assert.equal(shell.evidenceRole, "practice_only");
      assert.equal((await sessionRow(h, prep.body.sessionId)).qualityGateResult?.scoredLesson, undefined);
      receipts[`gate-off-${slice.tutor}`] = { skillId: slice.skillId, enrolledGrade: slice.grade, entry: "pinned objective (objectiveGraphSkillId)", servedTemplate: shell.templateId, evidenceRole: shell.evidenceRole };
    }
  });
});

test("gate on, no review on record: served for its exact skill as practice only, with a receipt; nothing server-held on the wire", { skip: SKIP }, async () => {
  for (const slice of SLICES) {
    const fam = await seedFamily(h, { grade: slice.grade, label: "sl-pending" });
    const prep = await pinned(slice, fam);
    assert.equal(prep.body.status, "ready", `${slice.key}: ${prep.raw.slice(0, 300)}`);
    const shell = await storedShell(h, prep.body.sessionId);
    assert.equal(shell.templateId, slice.templateId);
    assert.equal(shell.objectiveBinding, "target");
    assert.deepEqual(shell.graphSkillIds, [slice.skillId]);
    assert.equal(shell.evidenceRole, "practice_only", "an unreviewed scored lesson records no graph evidence");
    assert.equal(prep.body.lessonGoal?.role, "target");
    const receipt = (await sessionRow(h, prep.body.sessionId)).qualityGateResult?.scoredLesson;
    const item = itemOf(slice);
    assert.equal(receipt?.key, slice.key);
    assert.equal(receipt?.contentDigest, item.digest);
    assert.equal(receipt?.contentVersion, item.version);
    assert.equal(receipt?.reviewStatus, "draft_pending_review");
    assert.equal(receipt?.heldReason, "review_pending");
    assert.deepEqual([...receipt.missingGroups].sort(), ["access_specialist", "subject_teacher"]);
    // The repository's own serving qualification is unchanged by this work:
    // no coverage cell is `supported`, so the serve is unqualified practice.
    assert.equal(prep.body.servingQualification?.status, "unqualified_practice");

    const wire = JSON.stringify(prep.body);
    const def = getScoredLessonByKey(slice.key)!;
    assert.ok(!wire.includes('"correct":true'), "no key on the wire");
    for (const step of prep.body.lesson.steps as any[]) {
      assert.equal(step.misconceptionReteach, undefined, `${step.id}: the reteach branch is server-held`);
      assert.equal(step.responseMisconceptions, undefined, `${step.id}: which wrong values show which misconception is server-held`);
      for (const choice of step.choices ?? []) assert.deepEqual(Object.keys(choice).filter((k) => k !== "t" && k !== "e"), [], `${step.id}: a choice carries a label and nothing else`);
    }
    for (const m of def.misconceptions) assert.ok(!wire.includes(m.id), `misconception id ${m.id} is not on the wire`);
    const replies = def.template.lesson.steps.flatMap((s) => [...(s.choices ?? []).map((c) => c.misconception?.feedback), ...(s.responseMisconceptions ?? []).map((m) => m.feedback)]).filter(Boolean) as string[];
    assert.ok(replies.length > 0);
    for (const reply of replies) assert.ok(!wire.includes(reply), "a reply to a wrong answer is not on the wire before the answer");
    assert.ok(!wire.includes(slice.recheck), "the reserve form is not on the wire");
    for (const delayed of def.reserve.delayed) assert.ok(!wire.includes(delayed.id), "the delayed form is not on the wire");
    receipts[`review-pending-${slice.tutor}`] = {
      skillId: slice.skillId, enrolledGrade: slice.grade, entry: "pinned objective (objectiveGraphSkillId)", servedTemplate: shell.templateId,
      objectiveBinding: shell.objectiveBinding, evidenceRole: shell.evidenceRole, lessonGoal: prep.body.lessonGoal, servingQualification: prep.body.servingQualification, scoredLesson: receipt,
      wireStepIds: (prep.body.lesson.steps as { id: string }[]).map((s) => s.id),
    };
  }
});

test("a review of another digest never counts, and the review route refuses it (expired content version)", { skip: SKIP }, async () => {
  const slice = READING;
  const item = itemOf(slice);
  const stale = "0".repeat(64);
  assert.notEqual(stale, item.digest);
  const subject = await reviewer("certified_teacher", [slice.subjectKey]);
  const access = await reviewer("sped_specialist", null);
  // The route refuses a decision bound to a digest that is not the current one.
  const refused = await record(slice, subject, "approved", { contentDigest: stale });
  assert.equal(refused.status, 409, refused.raw.slice(0, 300));
  const refusedCode = refused.body.error?.code ?? refused.body.code ?? refused.body.error;
  assert.equal(refusedCode, "review_digest_mismatch");
  // Rows that do exist for an earlier digest (a lesson edited after review) are ignored.
  for (const who of [subject, access]) {
    await h.db.insert(h.dbm.learningContentReviews).values({
      contentKind: KIND, contentKey: item.key, contentVersion: item.version, contentDigest: stale,
      reviewerId: who.id, reviewerName: who.name, reviewerQualification: who.qualification, qualificationDetail: who.qualificationDetail,
      decision: "approved", reviewedAt: new Date(), recordedByUserId: who.userId, reviewerUserId: who.userId, clientRequestId: `scored-lesson-test-${randomUUID()}`,
    } as any);
  }
  const fam = await seedFamily(h, { grade: slice.grade, label: "sl-stale" });
  const prep = await pinned(slice, fam);
  const shell = await storedShell(h, prep.body.sessionId);
  assert.equal(shell.templateId, slice.templateId);
  assert.equal(shell.evidenceRole, "practice_only");
  const receipt = (await sessionRow(h, prep.body.sessionId)).qualityGateResult?.scoredLesson;
  assert.equal(receipt.reviewStatus, "draft_pending_review");
  assert.deepEqual([...receipt.missingGroups].sort(), ["access_specialist", "subject_teacher"]);
  receipts["expired-content-version"] = { skillId: slice.skillId, staleDigestRefusedByRoute: refusedCode, evidenceRoleWithOnlyStaleApprovals: shell.evidenceRole, scoredLesson: receipt };
  await clearReviews();
});

test("walk while review is pending (reading): model first, misconception reply, guided practice, reteach with a fresh item, clean independent check, no graph evidence", { skip: SKIP }, async () => {
  const slice = READING;
  const fam = await seedFamily(h, { grade: slice.grade, label: "sl-walk" });
  const prep = await pinned(slice, fam);
  const sessionId = prep.body.sessionId as string;

  // Welcome, the unscored check-in ("I'm not sure. Show me") and the model earn nothing.
  for (const id of ["sc-welcome", "sc-checkin", "sc-model"]) {
    const { step, body } = await answerCurrent(fam, sessionId, (s) => (s.id === "sc-checkin" ? { choiceIndex: 2 } : right(s)));
    assert.equal(step.id, id);
    assert.equal(body.masteryDelta ?? 0, 0, `${id} earns nothing`);
    assert.notEqual(body.result, "incorrect");
  }

  // Guided: picking the miscue gets the reply written for keeping the miscue.
  const { step: guided } = await current(sessionId);
  assert.equal(guided.id, slice.guided);
  const miscueAt = guided.choices!.findIndex((c) => c.t === "sad");
  const miss = await answerStep(h, fam, sessionId, guided, { choiceIndex: miscueAt });
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.revealHint, guided.choices![miscueAt]!.misconception!.feedback);
  assert.ok(!/\bsand\b/.test(miss.body.revealHint), "the reply does not give the word away");
  assert.equal(miss.body.practice, "guided");
  const scaffold = (await shellEvents(h, sessionId)).find((e: any) => e.eventType === "scaffold_applied" && e.stepId === slice.guided);
  assert.deepEqual(scaffold?.payload, { kind: "misconception_reply", misconceptionId: "kept_the_miscue" });

  // Correct on the second try: still guided, and the reteach branch is inserted.
  const fix = await answerStep(h, fam, sessionId, guided, right(guided));
  assert.equal(fix.body.result, "correct");
  assert.equal(fix.body.practice, "guided");
  assert.equal(fix.body.masteryDelta, 0);
  const inserted = (fix.body.replacementSteps ?? []) as Step[];
  assert.deepEqual(inserted.slice(0, 2).map((s) => s.id), ["sc-guided~reteach-model", "sc-fresh-lamp~reteach-followup"]);
  assert.ok(!JSON.stringify(inserted).includes('"correct":true'), "inserted steps are keyless on the wire");
  for (const step of inserted as any[]) for (const choice of step.choices ?? []) assert.equal(choice.misconception, undefined);
  const afterFix = await storedShell(h, sessionId);
  assert.equal(afterFix.state.reteach?.entries?.[0]?.diagnosis, "misconception");
  assert.equal(afterFix.state.outcomes.find((o: any) => o.stepId === slice.guided)?.attempts, 2, "the first error is kept");

  const model = await answerCurrent(fam, sessionId);
  assert.equal(model.step.id, "sc-guided~reteach-model");
  const followUp = await answerCurrent(fam, sessionId);
  assert.equal(followUp.step.id, "sc-fresh-lamp~reteach-followup");
  assert.equal(followUp.body.practice, "guided", "a reteach follow-up is supported practice");

  const prove = await answerCurrent(fam, sessionId);
  assert.equal(prove.step.id, "sc-prove");
  assert.equal(prove.body.result, "correct");
  assert.equal(prove.body.masteryDelta, 8, "a practice form keeps the credit it earned");
  assert.equal(prove.body.practice, "guided", "a practice form is never independent evidence");
  assert.equal((await storedShell(h, sessionId)).state.outcomes.find((o: any) => o.stepId === "sc-prove")?.practiceReason, "scored_lesson_practice");

  // The independent check: a fresh sentence, first try, no hint, nothing shown.
  const check = await answerCurrent(fam, sessionId);
  assert.equal(check.step.id, slice.check);
  assert.equal(check.body.result, "correct");
  assert.equal(check.body.masteryDelta, 12);
  assert.equal(check.body.practice ?? null, null, "a first-try fresh check is not guided");

  const transfer = await answerCurrent(fam, sessionId);
  assert.equal(transfer.step.id, "sc-transfer");
  assert.equal(transfer.body.result, "correct");
  await walkToEnd(fam, sessionId);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));

  // Review is pending, so the session is practice only: the completion
  // writes nothing under the graph skill.
  assert.equal((await storedShell(h, sessionId)).evidenceRole, "practice_only");
  const pendingRow = await sessionRow(h, sessionId);
  assert.equal(pendingRow.status, "COMPLETED");
  const pendingMastery = (pendingRow.masteryAfter ?? {}) as Record<string, unknown>;
  assert.ok(!Object.keys(pendingMastery).some((key) => key.toLowerCase() === slice.skillId.toLowerCase()), `no graph evidence while review is pending (${JSON.stringify(pendingMastery)})`);
  assert.equal((await graphObservations(fam, slice.skillId)).length, 0);
  const final = await storedShell(h, sessionId);
  receipts["walk-review-pending-reading"] = {
    skillId: slice.skillId,
    outcomes: final.state.outcomes.map((o: any) => ({ stepId: o.stepId, result: o.result, attempts: o.attempts, practice: o.practice ?? null, practiceReason: o.practiceReason ?? null, masteryDelta: o.masteryDelta })),
    reteach: final.state.reteach,
    evidenceRole: final.evidenceRole,
    masteryAfterKeys: Object.keys(pendingMastery),
  };
});

test("approved content binds on a normal learner request; one approval is not enough; changes requested returns it to practice only", { skip: SKIP }, async () => {
  for (const slice of SLICES) {
    await clearReviews();
    const subject = await reviewer("certified_teacher", [slice.subjectKey]);
    const access = await reviewer("sped_specialist", null);

    // One group approved: still practice only, and the receipt names what is missing.
    const first = await record(slice, subject, "approved");
    assert.ok(first.status === 200 || first.status === 201, first.raw.slice(0, 300));
    const half = await seedFamily(h, { grade: slice.grade, label: "sl-half" });
    const halfPrep = await pinned(slice, half);
    assert.equal((await storedShell(h, halfPrep.body.sessionId)).evidenceRole, "practice_only");
    assert.deepEqual((await sessionRow(h, halfPrep.body.sessionId)).qualityGateResult.scoredLesson.missingGroups, ["access_specialist"]);

    // An approval from a subject teacher who is NOT registered for the subject does not satisfy the subject group.
    await clearReviews();
    const unregistered = await reviewer("certified_teacher", null);
    await record(slice, unregistered, "approved");
    await record(slice, access, "approved");
    const wrong = await seedFamily(h, { grade: slice.grade, label: "sl-unreg" });
    const wrongPrep = await pinned(slice, wrong);
    assert.equal((await storedShell(h, wrongPrep.body.sessionId)).evidenceRole, "practice_only");
    assert.deepEqual((await sessionRow(h, wrongPrep.body.sessionId)).qualityGateResult.scoredLesson.missingGroups, ["subject_teacher"]);

    // Both groups approved for the current digest: the same request is graph evidence.
    await clearReviews();
    const registered = await reviewer("curriculum_specialist", [slice.subjectKey]);
    await record(slice, registered, "approved");
    await record(slice, access, "approved");
    const fam = await seedFamily(h, { grade: slice.grade, label: "sl-approved" });
    const prep = await pinned(slice, fam);
    const sessionId = prep.body.sessionId as string;
    const shell = await storedShell(h, sessionId);
    assert.equal(shell.templateId, slice.templateId);
    assert.equal(shell.evidenceRole, "graph", `${slice.key}: an approved digest serves as graph evidence`);
    const receipt = (await sessionRow(h, sessionId)).qualityGateResult.scoredLesson;
    assert.equal(receipt.reviewStatus, "reviewed");
    assert.equal(receipt.heldReason, null);
    assert.deepEqual(receipt.missingGroups, []);

    // A clean walk: the independent check is first-try and unassisted.
    const seen = await walkToEnd(fam, sessionId);
    const check = seen.find((s) => s.stepId === slice.check)!;
    assert.equal(check.result, "correct");
    assert.equal(check.practice, null);
    assert.equal(check.masteryDelta, 12);
    assert.equal(seen.find((s) => s.stepId === slice.guided)!.practice, "guided");
    for (const stepId of slice.practice) {
      const practiced = seen.find((s) => s.stepId === stepId);
      assert.equal(practiced?.result, "correct", `${stepId} was served and answered`);
      assert.ok(practiced!.masteryDelta > 0, `${stepId} keeps the credit it earned`);
      assert.equal(practiced!.practice, "guided", `${stepId}: an approved lesson's practice form is never independent evidence`);
    }
    const done = await withEnv({ AIVO_MASTERY_MODEL_ENABLED: "true" }, () => complete(h, fam, sessionId));
    assert.equal(done.status, 200, done.raw.slice(0, 300));
    const { adaptiveEventOutbox } = h.dbm;
    const queued = await h.db.select().from(adaptiveEventOutbox).where(h.orm.and(h.orm.eq(adaptiveEventOutbox.aggregateId, sessionId), h.orm.eq(adaptiveEventOutbox.eventType, "learning.mastery_observations")));
    assert.equal(queued.length, 1, `${slice.key}: one observation batch for the completion`);
    const observed = (stepId: string) => (queued[0]!.payload as any).observations.find((o: any) => String(o.event_id).endsWith(`:step:${stepId}`));
    for (const stepId of slice.practice) assert.equal(observed(stepId)?.supported, true, `${stepId}: observed as supported practice`);
    assert.equal(observed(slice.check)?.supported, false, `${slice.check}: the independent check is the independent observation`);
    const row = await sessionRow(h, sessionId);
    assert.equal(row.status, "COMPLETED");
    const masteryAfter = (row.masteryAfter ?? {}) as Record<string, unknown>;
    assert.ok(slice.skillId in masteryAfter, `${slice.key}: an approved lesson records evidence under its graph skill (${JSON.stringify(masteryAfter)})`);
    assert.deepEqual(Object.keys(masteryAfter), [slice.skillId], "and under no other skill");
    receipts[`approved-binds-${slice.tutor}`] = {
      note: "Synthetic reviewer fixtures in a disposable database; no qualified person has reviewed this lesson.",
      skillId: slice.skillId, entry: "pinned objective (objectiveGraphSkillId)", servedTemplate: shell.templateId, evidenceRole: shell.evidenceRole, scoredLesson: receipt,
      walk: seen, masteryAfter,
    };

    // A later changes-requested decision on the same digest: practice only again.
    const objector = await reviewer("speech_language_pathologist", null);
    const objection = await record(slice, objector, "changes_requested");
    assert.ok(objection.status === 200 || objection.status === 201, objection.raw.slice(0, 300));
    const later = await seedFamily(h, { grade: slice.grade, label: "sl-changes" });
    const laterPrep = await pinned(slice, later);
    assert.equal((await storedShell(h, laterPrep.body.sessionId)).evidenceRole, "practice_only");
    const held = (await sessionRow(h, laterPrep.body.sessionId)).qualityGateResult.scoredLesson;
    assert.equal(held.heldReason, "changes_requested");
    assert.equal(held.changesRequested, true);
    // The session served while the lesson was approved keeps what it was served as.
    assert.equal((await storedShell(h, sessionId)).evidenceRole, "graph");
  }
  await clearReviews();
});

test("assisted answers are never independent: a shown answer and audio of the sentence are guided; spoken directions are not", { skip: SKIP }, async () => {
  const slice = READING;

  // (a) The answer was shown (the stuck ladder reaches show-me).
  const shown = await seedFamily(h, { grade: slice.grade, label: "sl-shown" });
  const s1 = (await pinned(slice, shown)).body.sessionId as string;
  const check1 = await walkTo(shown, s1, slice.check);
  let kind = "";
  for (let i = 0; i < 6 && kind !== "show_me"; i++) {
    const r = await event(shown, s1, "hint_requested", check1.id);
    assert.equal(r.status, 200, r.raw.slice(0, 300));
    kind = r.body.support?.kind ?? "";
  }
  assert.equal(kind, "show_me");
  const afterShown = await answerCurrent(shown, s1);
  assert.equal(afterShown.body.result, "correct");
  assert.equal(afterShown.body.practice, "guided");
  assert.equal(afterShown.body.masteryDelta, 3, "the shown tier is a quarter of the credit");
  const o1 = (await storedShell(h, s1)).state.outcomes.find((o: any) => o.stepId === slice.check);
  assert.equal(o1.practiceReason, "answer_exposed_by_support");

  // (b) Audio read the sentence on a directions-only step.
  const heard = await seedFamily(h, { grade: slice.grade, label: "sl-audio" });
  const s2 = (await pinned(slice, heard)).body.sessionId as string;
  const check2 = await walkTo(heard, s2, slice.check);
  assert.equal(check2.readAloudScope, "directions_only");
  const audio = await event(heard, s2, "read_aloud_requested", check2.id, { scope: "stimulus" });
  assert.equal(audio.status, 200, audio.raw.slice(0, 300));
  const ledger = (await storedShell(h, s2)).state.adaptive;
  assert.deepEqual(ledger.audioExposedItemIds, [slice.check]);
  assert.ok(!(ledger.exposedItemIds ?? []).includes(slice.check), "audio does not mark the answer as shown");
  const afterAudio = await answerCurrent(heard, s2);
  assert.equal(afterAudio.body.result, "correct");
  assert.equal(afterAudio.body.practice, "guided");
  const o2 = (await storedShell(h, s2)).state.outcomes.find((o: any) => o.stepId === slice.check);
  assert.equal(o2.practiceReason, "target_read_aloud");

  // (c) Spoken directions (and a client that sends no scope) leave the evidence alone.
  const directed = await seedFamily(h, { grade: slice.grade, label: "sl-directions" });
  const s3 = (await pinned(slice, directed)).body.sessionId as string;
  const check3 = await walkTo(directed, s3, slice.check);
  assert.equal((await event(directed, s3, "read_aloud_requested", check3.id, { scope: "directions" })).status, 200);
  assert.equal((await event(directed, s3, "read_aloud_requested", check3.id)).status, 200);
  const afterDirections = await answerCurrent(directed, s3);
  assert.equal(afterDirections.body.result, "correct");
  assert.equal(afterDirections.body.practice ?? null, null);
  assert.equal(afterDirections.body.masteryDelta, 12);

  // (d) On the model step the read-aloud is the teaching: audio there is never exposure.
  const modelled = await seedFamily(h, { grade: slice.grade, label: "sl-model-audio" });
  const s4 = (await pinned(slice, modelled)).body.sessionId as string;
  await walkTo(modelled, s4, "sc-model");
  await event(modelled, s4, "read_aloud_requested", "sc-model", { scope: "stimulus" });
  assert.deepEqual((await storedShell(h, s4)).state.adaptive?.audioExposedItemIds ?? [], []);

  receipts["assisted-answers-reading"] = {
    shownAnswer: { practice: afterShown.body.practice, practiceReason: o1.practiceReason, masteryDelta: afterShown.body.masteryDelta, creditBasis: afterShown.body.creditBasis ?? null },
    audioReadTheSentence: { practice: afterAudio.body.practice, practiceReason: o2.practiceReason, masteryDelta: afterAudio.body.masteryDelta },
    spokenDirectionsOnly: { practice: afterDirections.body.practice ?? null, masteryDelta: afterDirections.body.masteryDelta },
  };
});

test("a failed check returns on the reserve form, never on the failed item (reading and math)", { skip: SKIP }, async () => {
  for (const slice of SLICES) {
    const fam = await seedFamily(h, { grade: slice.grade, label: "sl-recheck" });
    const sessionId = (await pinned(slice, fam)).body.sessionId as string;
    const check = await walkTo(fam, sessionId, slice.check);
    const wrong = slice === READING ? { choiceIndex: check.choices!.findIndex((c) => !c.correct) } : { sceneResponse: { value: 3 } };
    const m1 = await answerStep(h, fam, sessionId, check, wrong);
    assert.equal(m1.body.result, "incorrect");
    assert.ok(m1.body.revealHint, "the first miss gets a reply");
    const m2 = await answerStep(h, fam, sessionId, check, wrong);
    assert.equal(m2.body.result, "support", "the second miss is solved together");
    const inserted = ((m2.body.replacementSteps ?? []) as Step[]).map((s) => s.id);
    const recheckId = `${slice.recheck}~recheck`;
    assert.ok(inserted.includes(recheckId), `${slice.key}: the return check is the reserve form (${inserted.join(", ")})`);
    assert.ok(!inserted.includes(`${slice.check}~recheck`), "the failed item is not re-asked as the check");
    const recheck = await walkTo(fam, sessionId, recheckId);
    assert.equal(recheck.isCheck, true);
    const passed = await answerCurrent(fam, sessionId);
    assert.equal(passed.body.result, "correct");
    assert.equal(passed.body.practice ?? null, null, "a fresh, unexposed return check is not guided");
    const shell = await storedShell(h, sessionId);
    const entry = shell.state.reteach.entries.find((e: any) => e.recheckStepId === recheckId);
    assert.equal(entry.passed, true);
    assert.equal(entry.practice ?? null, null);
    assert.ok(shell.state.adaptive.exposedItemIds.includes(slice.check), "the failed item is exposed (its key was shown)");
    assert.ok(!shell.state.adaptive.exposedItemIds.includes(slice.recheck));
    receipts[`failed-check-returns-on-reserve-form-${slice.tutor}`] = {
      skillId: slice.skillId, failedItem: slice.check, insertedSteps: inserted, returnCheck: recheckId,
      returnCheckResult: { result: passed.body.result, practice: passed.body.practice ?? null }, reteachLedger: shell.state.reteach,
    };
  }
});

test("math walk: each number-line error gets its own reply; the reteach is strips and a fresh pair; the fresh line is the check", { skip: SKIP }, async () => {
  const slice = MATH;
  const fam = await seedFamily(h, { grade: slice.grade, label: "sl-math" });
  const sessionId = (await pinned(slice, fam)).body.sessionId as string;
  const guided = await walkTo(fam, sessionId, slice.guided);
  assert.equal(guided.kind, "manipulate");
  const top = await answerStep(h, fam, sessionId, guided, { sceneResponse: { value: 1 } });
  assert.equal(top.body.result, "incorrect");
  assert.match(top.body.revealHint, /top number/);
  assert.equal(top.body.practice, "guided");
  const fixed = await answerStep(h, fam, sessionId, guided, { sceneResponse: { value: 2 } });
  assert.equal(fixed.body.result, "correct");
  assert.deepEqual(((fixed.body.replacementSteps ?? []) as Step[]).slice(0, 2).map((s) => s.id), ["ef-guided~reteach-model", "ef-fresh-strips~reteach-followup"]);
  const check = await walkTo(fam, sessionId, slice.check);
  assert.equal(check.scene?.bandActivity?.kind, "fracline");
  const bottom = await answerStep(h, fam, sessionId, check, { sceneResponse: { value: 4 } });
  assert.equal(bottom.body.result, "incorrect");
  assert.match(bottom.body.revealHint, /bottom number/);
  const scaffolds = (await shellEvents(h, sessionId)).filter((e: any) => e.eventType === "scaffold_applied").map((e: any) => e.payload);
  assert.deepEqual(scaffolds.map((p: any) => p.misconceptionId), ["took_the_top_number_of_hops", "took_the_bottom_number_of_hops"]);
  const second = await answerStep(h, fam, sessionId, check, { sceneResponse: { value: 6 } });
  assert.equal(second.body.result, "correct");
  assert.equal(second.body.masteryDelta, 6, "correct after a miss is half credit");
  // The wire scene shows the fraction to place and never the tick that answers it.
  const wire = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: slice.tutor, mode: "lesson", resumeSessionId: sessionId });
  const wireCheck = (wire.body.lesson.steps as any[]).find((s) => s.id === slice.check);
  assert.deepEqual(wireCheck.scene.bandActivity, { kind: "fracline", denominator: 8, numerator: 3, displayDenominator: 4 });
  assert.equal(wireCheck.scene.answer?.target, undefined, "the keyed tick is not on the wire");
  assert.ok(!JSON.stringify(wireCheck.scene).includes('"target":6'));
  receipts["walk-math-number-line"] = { skillId: slice.skillId, guidedMiss: { tick: 1, misconception: "took_the_top_number_of_hops" }, checkMiss: { tick: 4, misconception: "took_the_bottom_number_of_hops" }, checkSecondTry: { result: second.body.result, masteryDelta: second.body.masteryDelta }, wireBandActivity: wireCheck.scene.bandActivity };
});

test("a break keeps the place, a resume restores the exact lesson, a replayed answer changes nothing, and a lesson just done is not served next", { skip: SKIP }, async () => {
  const slice = READING;
  const fam = await seedFamily(h, { grade: slice.grade, label: "sl-pause" });
  const first = await pinned(slice, fam);
  const sessionId = first.body.sessionId as string;
  await walkTo(fam, sessionId, slice.guided);
  const before = await storedShell(h, sessionId);

  assert.equal((await event(fam, sessionId, "break_started", undefined)).status, 200);
  assert.equal((await event(fam, sessionId, "break_ended", undefined)).status, 200);
  const afterBreak = await storedShell(h, sessionId);
  assert.equal(afterBreak.state.stepIndex, before.state.stepIndex, "a break keeps the place");

  const resumed = await prepare(h, fam, { tutorSlug: slice.tutor, mode: "lesson", resumeSessionId: sessionId });
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.stepIndex, before.state.stepIndex);
  assert.deepEqual((resumed.body.lesson.steps as { id: string }[]).map((s) => s.id), (first.body.lesson.steps as { id: string }[]).map((s) => s.id));

  // The same attempt delivered twice: one verdict, no second credit.
  const guided = (await current(sessionId)).step;
  const clientEventId = `sl-replay-${randomUUID().slice(0, 8)}`;
  const once = await answerStep(h, fam, sessionId, guided, right(guided), { clientEventId });
  const twice = await answerStep(h, fam, sessionId, guided, right(guided), { clientEventId });
  assert.equal(once.body.replayed, false);
  assert.equal(twice.body.replayed, true);
  assert.equal(twice.body.result, once.body.result);
  assert.equal((await storedShell(h, sessionId)).state.outcomes.filter((o: any) => o.stepId === slice.guided).length, 1);

  await walkToEnd(fam, sessionId);
  assert.equal((await complete(h, fam, sessionId)).status, 200);
  const next = await pinned(slice, fam);
  assert.equal(next.body.status, "ready", next.raw.slice(0, 300));
  const nextShell = await storedShell(h, next.body.sessionId);
  assert.notEqual(nextShell.templateId, slice.templateId, "the lesson just completed is not served again next");
  receipts["pause-resume-replay-repeat"] = {
    stepIndexBeforeBreak: before.state.stepIndex, stepIndexAfterBreak: afterBreak.state.stepIndex, resumedSameSession: resumed.body.sessionId === sessionId,
    replay: { first: once.body.replayed, second: twice.body.replayed }, nextServeAfterCompletion: nextShell.templateId,
  };
});

test("normal entries: a teacher-assigned objective serves the lesson once its prerequisites are met; a learner with no evidence is taught toward it first", { skip: SKIP }, async () => {
  const assignment = {
    [READING.key]: { title: "Fix the word", subject: "Reading", standardCode: "RF.1.4c", objectiveText: "Notice when a word does not make sense, go back, and fix it" },
    [MATH.key]: { title: "Equal fractions", subject: "Math", standardCode: "3.NF.A.3a", objectiveText: "Show that two fractions are equal" },
  };
  const skillById = new Map(SEED_GRAPHS.flatMap((g) => g.skills).map((sk) => [sk.id, sk]));
  /** Every skill on the prerequisite path to `skillId`, nearest first. */
  const prerequisitesOf = (skillId: string): string[] => {
    const seen: string[] = [];
    const walk = (id: string) => {
      for (const pre of skillById.get(id)?.prerequisites ?? []) {
        if (!seen.includes(pre) && skillById.has(pre)) {
          seen.push(pre);
          walk(pre);
        }
      }
    };
    walk(skillId);
    return seen;
  };
  const assign = async (slice: Slice, fam: Family) => {
    const teacher = await seedTeacher(h, fam);
    const a = assignment[slice.key]!;
    const created = await call(h, teacher.teacherToken, "POST", "/api/learning/assignments", {
      title: a.title, subject: a.subject, learnerIds: [fam.learnerId],
      objectiveSnapshot: { standardCode: a.standardCode, skillIds: [slice.skillId], objectiveText: a.objectiveText, targetGrade: slice.grade },
    });
    assert.equal(created.status, 201, created.raw.slice(0, 300));
    const prep = await prepare(h, fam, { tutorSlug: slice.tutor, entrySource: "teacher_assigned", assignmentId: created.body.id, assignmentVersion: created.body.version });
    assert.equal(prep.body.status, "ready", `${slice.key}: ${prep.raw.slice(0, 300)}`);
    return { prep, shell: await storedShell(h, prep.body.sessionId), decision: await decisionRow(h, prep.body.sessionId) };
  };

  for (const slice of SLICES) {
    // (1) Ordinary launch, no objective named, no evidence: the planner's
    // generic walk targets another skill, so the scored lesson is not served.
    const fresh = await seedFamily(h, { grade: slice.grade, label: "sl-ordinary" });
    const ordinary = await prepare(h, fresh, { tutorSlug: slice.tutor, mode: "lesson" });
    assert.equal(ordinary.body.status, "ready", `${slice.key}: ${ordinary.raw.slice(0, 300)}`);
    const ordinaryShell = await storedShell(h, ordinary.body.sessionId);
    assert.notEqual(ordinaryShell.templateId, slice.templateId);

    // (2) Teacher-assigned, no evidence on the prerequisites: the planner
    // keeps the assigned objective as the goal and selects a prerequisite on
    // the path to it. No authored lesson teaches that prerequisite, so the
    // serve is honestly labelled unbound and the scored lesson is not served.
    const unmet = await assign(slice, await seedFamily(h, { grade: slice.grade, label: "sl-assigned-unmet" }));
    assert.equal(unmet.prep.body.entry?.objectiveBinding?.state, "unbound");
    assert.equal(unmet.prep.body.entry?.objectiveBinding?.reason, "no_lesson_for_objective");
    assert.deepEqual(unmet.prep.body.entry?.objectiveBinding?.matchedSkillIds, [slice.skillId]);
    assert.notEqual(unmet.decision.selectedSkillId, slice.skillId);
    assert.ok(prerequisitesOf(slice.skillId).includes(unmet.decision.selectedSkillId), `${slice.key}: the selected skill is on the prerequisite path (${unmet.decision.selectedSkillId})`);
    assert.notEqual(unmet.shell.templateId, slice.templateId);

    // (3) Teacher-assigned, prerequisites met (two fresh mastery-level
    // sessions on each skill of the path): the assigned objective is the
    // selected skill and its scored lesson is served, bound as the target.
    const met = await seedFamily(h, { grade: slice.grade, label: "sl-assigned-met" });
    const path = prerequisitesOf(slice.skillId);
    assert.ok(path.length > 0);
    const subject = slice.tutor === "sage" ? "reading" : "Math";
    const sku = (TUTOR_KEY_TO_SKU as Record<string, string>)[slice.tutor]!;
    await seedCompletedEvidence(h, met, { tutorSku: sku, subject, masteryAfter: Object.fromEntries(path.map((id) => [id, 85])), daysAgo: 3 });
    await seedCompletedEvidence(h, met, { tutorSku: sku, subject, masteryAfter: Object.fromEntries(path.map((id) => [id, 90])), daysAgo: 1 });
    const bound = await assign(slice, met);
    receipts[`normal-entry-${slice.tutor}`] = {
      skillId: slice.skillId, enrolledGrade: slice.grade,
      ordinaryLaunchNoEvidence: { entry: "ordinary launch, no objective named by the caller", servedTemplate: ordinaryShell.templateId, objectiveBinding: ordinaryShell.objectiveBinding, lessonGoal: ordinary.body.lessonGoal },
      teacherAssignedPrerequisitesNotMet: {
        entry: "teacher_assigned (POST /api/learning/assignments, then prepare with assignmentId and assignmentVersion)",
        entryObjectiveBinding: unmet.prep.body.entry?.objectiveBinding, plannerSelectedSkill: unmet.decision.selectedSkillId, plannerReasons: unmet.decision.selectionReasonCodes, servedTemplate: unmet.shell.templateId, servedRole: unmet.shell.servedRole,
      },
      teacherAssignedPrerequisitesMet: {
        priorEvidence: `two completed sessions (mastery 85, then 90) on the ${path.length} skills of the prerequisite path`,
        entryObjectiveBinding: bound.prep.body.entry?.objectiveBinding, plannerSelectedSkill: bound.decision.selectedSkillId, plannerReasons: bound.decision.selectionReasonCodes, servedTemplate: bound.shell.templateId, servedRole: bound.shell.servedRole, evidenceRole: bound.shell.evidenceRole,
        scoredLesson: (await sessionRow(h, bound.prep.body.sessionId)).qualityGateResult?.scoredLesson,
      },
    };
    assert.equal(bound.decision.selectedSkillId, slice.skillId, `${slice.key}: with the path met the assigned objective is selected (${JSON.stringify(bound.decision.selectionReasonCodes)})`);
    assert.equal(bound.shell.templateId, slice.templateId, `${slice.key}: the assigned objective serves its scored lesson`);
    assert.equal(bound.shell.servedRole, "target");
    assert.equal(bound.prep.body.entry?.objectiveBinding?.state, "bound");
    assert.equal(bound.shell.evidenceRole, "practice_only", "review is pending, so the assigned lesson is practice only");
  }
});

// ── The signing command ────────────────────────────────────────────────────

const SIGN_SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../scripts/review/sign-scored-lesson-review.mjs");
let listening: string | null = null;

/** The app on a real local port, so the command reaches it over HTTP as it would reach a deployment. */
async function baseUrl(): Promise<string> {
  if (!listening) {
    await h.app.listen({ port: 0, host: "127.0.0.1" });
    listening = `http://127.0.0.1:${(h.app.server.address() as { port: number }).port}`;
  }
  return listening;
}

/** Run the command with the given typed lines. Resolves with its exit code and everything it printed. */
async function sign(args: string[], lines: string[], token = admin): Promise<{ code: number | null; out: string }> {
  const url = await baseUrl();
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [SIGN_SCRIPT, ...args], { env: { ...process.env, AIVO_API_URL: url, AIVO_ADMIN_TOKEN: token }, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", fail);
    child.on("close", (code) => done({ code, out }));
    child.stdin.end(lines.length ? `${lines.join("\n")}\n` : "");
  });
}

const reviewRows = (slice: Slice) => h.db.select().from(h.dbm.learningContentReviews).where(h.orm.eq(h.dbm.learningContentReviews.contentKey, slice.key));
const today = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};
/**
 * What the signed-in reviewer types for one decision, in the order the
 * command asks. The qualification is asked only when the reviewer's
 * registration holds more than one the role takes; the date is typed twice.
 */
const typed = (slice: Slice, o: { role: 1 | 2; qualification?: string; decision: string; notes?: string; fingerprint?: string }) => [
  String(SLICES.indexOf(slice) + 1), String(o.role), ...(o.qualification ? [o.qualification] : []),
  o.decision, o.notes ?? "", "", today(), today(), o.fingerprint ?? itemOf(slice).digest.slice(0, 8),
];

test("the signing command reads status and sends nothing on a dry run, a wrong fingerprint, or without the typed SIGN", { skip: SKIP }, async () => {
  await clearReviews();
  const slice = READING;
  const access = await reviewer(["sped_specialist", "speech_language_pathologist"], null);

  const status = await sign(["--status"], []);
  assert.equal(status.code, 0, status.out);
  for (const sl of SLICES) assert.match(status.out, new RegExp(`${sl.key} v1  fingerprint ${itemOf(sl).digest.slice(0, 16)}…  pending \\(subject_teacher: not on record; access_specialist: not on record\\)`));
  assert.doesNotMatch(status.out, /DIFFERENT CONTENT/, "the committed packet and the served content carry the same digest");

  // Only a registered reviewer signs, as themselves: the operator's own account is not one.
  const operator = await sign(["--dry-run"], typed(slice, { role: 2, qualification: "sped_specialist", decision: "approved" }));
  assert.equal(operator.code, 1, operator.out);
  assert.match(operator.out, /not registered as a content reviewer/);
  assert.match(operator.out, /Nothing was sent/);
  // A reviewer not registered for the lesson's subject cannot sign the subject role.
  const teacher = await reviewer("certified_teacher", ["math"]);
  const offSubject = await sign(["--dry-run"], typed(slice, { role: 1, decision: "approved" }), teacher.token);
  assert.equal(offSubject.code, 1, offSubject.out);
  assert.match(offSubject.out, /not registered for reading/);

  // Dry run: every question answered, the request printed, nothing sent.
  const dry = await sign(["--dry-run"], typed(slice, { role: 2, qualification: "sped_specialist", decision: "approved" }), access.token);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /Dry run: nothing was sent/);
  assert.match(dry.out, new RegExp(`"contentDigest": "${itemOf(slice).digest}"`));
  assert.match(dry.out, new RegExp(`Signed in as Synthetic Reviewer <${access.id}>`));
  assert.doesNotMatch(dry.out, /"name":|"qualificationDetail":/, "the route takes the name and detail from the registry");

  // While signing, no fingerprint is printed before the check: it can only come from the reviewer's page.
  assert.doesNotMatch(dry.out.split("Fingerprint check")[0], new RegExp(itemOf(slice).digest.slice(0, 8)));

  // The fingerprint typed from the reviewer's page is not this version's: the command never reaches the send.
  const wrong = await sign([], [...typed(slice, { role: 2, qualification: "sped_specialist", decision: "approved", fingerprint: "00000000" }), "SIGN"], access.token);
  assert.equal(wrong.code, 1, wrong.out);
  assert.match(wrong.out, /that is not this version's fingerprint/);
  assert.match(wrong.out, /nothing was sent/);

  // Everything typed, then anything but SIGN.
  const declined = await sign([], [...typed(slice, { role: 2, qualification: "sped_specialist", decision: "approved" }), "yes"], access.token);
  assert.equal(declined.code, 0, declined.out);
  assert.match(declined.out, /Stopped\. Nothing was sent\./);

  // A qualification outside the role and a decision not typed in full are asked again, never guessed;
  // a date that does not match its confirmation is asked again from the start.
  const guessed = await sign(["--dry-run"], [
    "1", "2", "certified_teacher", "sped_specialist",
    "yes", "approved", "", "", today(), "2000-01-01", today(), today(), itemOf(slice).digest.slice(0, 8),
  ], access.token);
  assert.equal(guessed.code, 0, guessed.out);
  assert.match(guessed.out, /type one of: sped_specialist, speech_language_pathologist/);
  assert.match(guessed.out, /type approved or changes_requested/);
  assert.equal(guessed.out.match(/the two entries differ/g)?.length, 1);
  assert.match(guessed.out, new RegExp(`"id": "${access.id}"`));

  assert.equal((await reviewRows(slice)).length, 0, "no decision was recorded by any of these runs");
});

test("the signing command records the signed-in reviewer's decision through the review route; one approval per reviewer; a non-admin is refused", { skip: SKIP }, async () => {
  await clearReviews();
  const slice = MATH;
  const item = itemOf(slice);
  const subject = await reviewer("certified_teacher", [slice.subjectKey]);
  const access = await reviewer("speech_language_pathologist", null);

  // A caller who is not a platform admin cannot read the record, let alone sign.
  const teacher = await signJWT({ sub: adminUserId, tenantId: adminTenantId, role: "TEACHER" });
  const refused = await sign([], typed(slice, { role: 2, decision: "approved" }), teacher);
  assert.equal(refused.code, 1, refused.out);
  assert.match(refused.out, /platform admin/);
  assert.equal((await reviewRows(slice)).length, 0);

  // The subject reviewer, registered for the subject, signs as themselves.
  const first = await sign([], [...typed(slice, { role: 1, decision: "approved" }), "SIGN"], subject.token);
  assert.equal(first.code, 0, first.out);
  assert.match(first.out, /pending \(subject_teacher: approved; access_specialist: not on record\)/);
  assert.match(first.out, /Still needed: Special-education teacher or speech-language pathologist, from a different reviewer/);
  let rows = await reviewRows(slice);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].contentDigest, item.digest);
  assert.equal(rows[0].contentVersion, item.version);
  assert.equal(rows[0].reviewerId, subject.id);
  assert.equal(rows[0].decision, "approved");
  assert.equal(rows[0].recordedByUserId, subject.userId, "the record names the reviewer who signed it in");
  assert.equal(rows[0].reviewerUserId, subject.userId);

  // The same decision typed again the same day is the same record, not a second one.
  const again = await sign([], [...typed(slice, { role: 1, decision: "approved" }), "SIGN"], subject.token);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /with these exact answers, was already on record/);
  assert.equal((await reviewRows(slice)).length, 1);
  // A second, different approval by the same reviewer is refused: one approval per person per version.
  const twice = await sign([], [...typed(slice, { role: 1, decision: "approved", notes: "Synthetic test fixture: a second approval" }), "SIGN"], subject.token);
  assert.equal(twice.code, 1, twice.out);
  assert.match(twice.out, /reviewer_already_approved/);
  assert.equal((await reviewRows(slice)).length, 1);

  // The access specialist: both roles on record for the current digest.
  const done = await sign([], [...typed(slice, { role: 2, decision: "approved" }), "SIGN"], access.token);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /REVIEWED \(subject_teacher: approved; access_specialist: approved\)/);
  rows = await reviewRows(slice);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r: any) => r.contentDigest === item.digest && r.recordedByUserId === r.reviewerUserId));
  const derived = await call(h, admin, "GET", "/api/learning/content-reviews/items");
  assert.equal(derived.status, 200, derived.raw.slice(0, 300));
  const mineItem = derived.body.items.find((i: any) => i.kind === KIND && i.key === slice.key);
  assert.deepEqual(mineItem.review.approvals.map((a: any) => a.qualification).sort(), ["certified_teacher", "speech_language_pathologist"]);
  assert.ok(mineItem.latestDecisions.every((d: any) => d.identityVerified === true));

  // What the server then serves: the same request as in the route cases, now graph evidence.
  const fam = await seedFamily(h, { grade: slice.grade, label: "sl-signed" });
  const prep = await pinned(slice, fam);
  assert.equal((await storedShell(h, prep.body.sessionId)).evidenceRole, "graph");

  // The export: what is on record, without a reviewer's name or id. This server is on this
  // machine, so the record is marked local and the work order would not count it.
  const dir = mkdtempSync(join(tmpdir(), "scored-lesson-record-"));
  try {
    const out = join(dir, "record.json");
    const unnamed = await sign(["--export", "--out", out], []);
    assert.equal(unnamed.code, 1, unnamed.out);
    assert.match(unnamed.out, /name the environment/);
    assert.equal(existsSync(out), false);
    const exported = await sign(["--export", "--environment", "local-test", "--out", out], []);
    assert.equal(exported.code, 0, exported.out);
    const text = readFileSync(out, "utf8");
    const record = JSON.parse(text);
    assert.equal(record.kind, "aivo.k12-7.scored-lesson-review-record/1");
    assert.equal(record.source.environment, "local-test");
    assert.equal(record.source.class, "local");
    const mine = record.items.find((i: any) => i.key === slice.key);
    assert.deepEqual({ version: mine.version, digest: mine.digest, status: mine.status, satisfiedGroups: mine.satisfiedGroups, missingGroups: mine.missingGroups, changesRequested: mine.changesRequested }, {
      version: item.version, digest: item.digest, status: "reviewed", satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: 0,
    });
    assert.deepEqual(mine.approvals.map((a: any) => a.qualification).sort(), ["certified_teacher", "speech_language_pathologist"]);
    const other = record.items.find((i: any) => i.key === READING.key);
    assert.equal(other.status, "draft_pending_review");
    assert.deepEqual(other.missingGroups, ["subject_teacher", "access_specialist"]);
    assert.ok(!text.includes(subject.id) && !text.includes(access.id) && !text.includes("Synthetic Reviewer"), "no reviewer identity leaves the environment");
    assert.equal(existsSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/curriculum/k12-7/scored-lesson-review-record.json")), false, "the test never writes the committed record");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // A change request needs notes, and returns the lesson to practice only. The reviewer's token is
  // about to expire by the send: a fresh one is asked for (a refused one is asked for again), and
  // nothing typed is lost.
  const objector = await reviewer("sped_specialist", null);
  const expiring = await signJWT({ sub: objector.userId, tenantId: adminTenantId, role: "PLATFORM_ADMIN" }, "20s");
  const objectorChanges = typed(slice, { role: 2, decision: "changes_requested", notes: "Synthetic test fixture: changes requested" });
  const objection = await sign([], [...objectorChanges, "SIGN", teacher, objector.token], expiring);
  assert.equal(objection.code, 0, objection.out);
  assert.match(objection.out, /Your access token has expired or is about to/);
  assert.match(objection.out, /that token was not accepted \(403/);
  assert.match(objection.out, /1 change request open/);

  // The objector then approves, and later requests the same changes again. The repeat is a new decision
  // that supersedes the approval, never a replay of the first change request; a retry of it adds nothing.
  const withdrawn = await sign([], [...typed(slice, { role: 2, decision: "approved" }), "SIGN"], objector.token);
  assert.equal(withdrawn.code, 0, withdrawn.out);
  assert.match(withdrawn.out, /REVIEWED \(subject_teacher: approved; access_specialist: approved\)/);
  const rowsBefore = (await reviewRows(slice)).length;
  const objectsAgain = await sign([], [...objectorChanges, "SIGN"], objector.token);
  assert.equal(objectsAgain.code, 0, objectsAgain.out);
  assert.match(objectsAgain.out, /replaces +this reviewer's earlier decision on record \(approved/);
  assert.doesNotMatch(objectsAgain.out, /was already on record/);
  assert.match(objectsAgain.out, /1 change request open/);
  const retried = await sign([], [...objectorChanges, "SIGN"], objector.token);
  assert.equal(retried.code, 0, retried.out);
  assert.match(retried.out, /already this reviewer's latest/);
  assert.match(retried.out, /was already on record/);
  assert.match(retried.out, /1 change request open/);
  assert.equal((await reviewRows(slice)).length, rowsBefore + 1, "the repeated change request is one new record, and its retry adds none");
  const held = await pinned(slice, await seedFamily(h, { grade: slice.grade, label: "sl-signed-held" }));
  assert.equal((await storedShell(h, held.body.sessionId)).evidenceRole, "practice_only");
  await clearReviews();
});


/**
 * Lesson-video CC4 (LV1, S4): real prepare and offline routes over
 * PostgreSQL. The AI and assessment responses are synthetic fixtures.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import {
  authorize,
  bootLs3,
  call,
  growthAssignment,
  learner,
  prepareStudio,
  type Family,
  type Ls3Harness,
} from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
const TUTOR = "spark";
const assessmentUrl = process.env.ASSESSMENT_SVC_URL;
const refill = process.env.AIVO_LESSON_RESERVE_REFILL;
const shellRequests: Array<Record<string, unknown>> = [];
let bankMeasurable = true;
let t: Ls3Harness;

before(async () => {
  if (SKIP) return;
  process.env.ASSESSMENT_SVC_URL = "http://assessment-svc.test";
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  t = await bootLs3();
  const studioFetch = globalThis.fetch;
  globalThis.fetch = (async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url.includes("/api/assessments/baseline/internal/bank-coverage")) {
      return Response.json({
        version: "baseline-coverage/1",
        grade: "6",
        parsedGrade: null,
        measurable: bankMeasurable,
        reason: bankMeasurable ? "measurable" : "bank_cannot_measure_grade",
        selection: "legacy",
        bank: { bankId: "baseline-core", version: "v1.0.0" },
        blockers: [],
      });
    }
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (body.content_type === "LESSON_SHELL") {
        shellRequests.push(body);
        return Response.json({
          content: JSON.stringify(stubLessonForWireBody(body, { tutorSlug: TUTOR })),
          model: "stub-generation",
          quality_score: 0.95,
          quality_gate_passed: true,
          quality_gate_log: { gates: [] },
        });
      }
    }
    return studioFetch(request, init);
  }) as typeof fetch;
});

after(async () => {
  if (t) await t.close();
  if (assessmentUrl === undefined) delete process.env.ASSESSMENT_SVC_URL;
  else process.env.ASSESSMENT_SVC_URL = assessmentUrl;
  if (refill === undefined) delete process.env.AIVO_LESSON_RESERVE_REFILL;
  else process.env.AIVO_LESSON_RESERVE_REFILL = refill;
});

async function approvedProfile(fam: Family, level: string, version = 1) {
  const [row] = await t.h.db.insert(t.h.dbm.learnerAdaptiveProfiles).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    profileVersion: version,
    enrolledGrade: fam.grade,
    targetCurriculumGrade: fam.grade,
    accessProfile: { readingAccessLevel: "3" },
    cognitiveProfile: {},
    academicPlacements: { science: { currentInstructionalLevel: level } },
    reviewStatus: "approved",
    accommodations: [],
  }).returning();
  return row.id as string;
}

async function specimen(baselineCompleted = true) {
  const fam = await learner(t.h, { grade: "6", alignment: { delivery_levels: { science: "5" } } });
  if (!baselineCompleted) {
    const profiles = t.h.dbm.learnerProfiles;
    await t.h.db.delete(profiles).where(t.h.orm.eq(profiles.learnerId, fam.learnerId));
  }
  const revisionId = await approvedProfile(fam, "4");
  const assignment = growthAssignment(fam, "growth-table", { tutorSlug: TUTOR });
  assignment.plan = { ...assignment.plan, subject: "Science", subjectSlug: "science", targetGrade: "6" };
  const auth = await authorize(t, assignment);
  assert.equal(auth.status, 200, auth.raw);
  return { fam, revisionId, assignment };
}

const shellPrepare = (fam: Family) => call(t.h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
  learnerId: fam.learnerId,
  tutorSlug: TUTOR,
  acceptsStatuses: ["placement_deferred"],
});

async function storedShellDelivery(sessionId: string) {
  const plans = t.h.dbm.adaptiveLessonPlans;
  const [plan] = await t.h.db.select().from(plans).where(t.h.orm.eq(plans.lessonSessionId, sessionId));
  return plan?.instructionContract?.curriculum?.deliveryLevel;
}

const envelopes = (fam: Family) => call(t.h, fam.parentToken, "GET", `/api/learning/lesson-reserve/envelopes?learnerId=${fam.learnerId}&tutorSlug=${TUTOR}`);

test("Leo: Studio and the Lesson Shell generate science instruction at the same governed delivery level", { skip: SKIP }, async () => {
  const { fam, assignment } = await specimen();
  const shell = await shellPrepare(fam);
  assert.equal(shell.status, 200, shell.raw);
  assert.equal(shell.body.status, "ready", shell.raw.slice(0, 500));
  assert.equal(await storedShellDelivery(shell.body.sessionId), "4");

  const studio = await prepareStudio(t, fam, { assignmentId: assignment.assignmentId, occurrenceId: assignment.occurrenceId });
  assert.equal(studio.status, 200, studio.raw);
  const request = t.ai.at(-1)?.body;
  assert.equal(request?.delivery_level, "4", "Studio delivers at the placement instead of reading demand");
  assert.match(request?.studio_request.context.instructionalLevel, /^Grade 3 reading level, Grade 4 delivery level, Grade 6 objective$/);
  assert.equal(request?.grade_target, "6");
});

test("Both online lesson paths ask for the baseline when the bank can measure the enrolled grade", { skip: SKIP }, async () => {
  const { fam, assignment } = await specimen(false);
  const studioBefore = t.ai.length;
  const shellBefore = shellRequests.length;
  const shell = await shellPrepare(fam);
  assert.equal(shell.body.status, "baseline_required", shell.raw.slice(0, 500));
  const studio = await prepareStudio(t, fam, { assignmentId: assignment.assignmentId, occurrenceId: assignment.occurrenceId });
  assert.equal(studio.status, 503, studio.raw);
  assert.equal(studio.body.reason, "baseline_required");
  assert.equal(t.ai.length, studioBefore);
  assert.equal(shellRequests.length, shellBefore);
});

test("A placement deferral uses the entry grade in both paths despite an older governed band", { skip: SKIP }, async () => {
  const { fam, assignment } = await specimen(false);
  bankMeasurable = false;
  try {
    const studio = await prepareStudio(t, fam, { assignmentId: assignment.assignmentId, occurrenceId: assignment.occurrenceId });
    assert.equal(studio.status, 200, studio.raw);
    assert.equal(t.ai.at(-1)?.body.delivery_level, "6");
    const shell = await shellPrepare(fam);
    assert.equal(shell.status, 200, shell.raw);
    assert.equal(shell.body.status, "placement_deferred", shell.raw.slice(0, 500));
    assert.equal(await storedShellDelivery(shell.body.sessionId), "6");
    const [placed] = await t.h.db.select().from(t.h.dbm.learners).where(t.h.orm.eq(t.h.dbm.learners.id, fam.learnerId));
    assert.equal(placed.curriculumAlignment.placement_deferral.status, "deferred");
  } finally {
    bankMeasurable = true;
  }
});

test("Offline download withholds a legacy generation when either its exact level or profile pin falls behind", { skip: SKIP }, async () => {
  const { fam, revisionId } = await specimen();
  const groundingKey = `sha256:${randomUUID().replaceAll("-", "")}`;
  const script = { title: "A plant stem", steps: [] };
  const [source] = await t.h.db.insert(t.h.dbm.generatedLessonScripts).values({
    tutorSlug: TUTOR,
    subjectKey: "science",
    skillCode: "test-level-fixture",
    gradeTarget: "6",
    deliveryLevel: "4",
    groundingKey,
    template: script,
    status: "reserve",
  }).returning();
  const [reserve] = await t.h.db.insert(t.h.dbm.lessonReserveItems).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSlug: TUTOR,
    subject: "Science",
    objectiveId: "test-level-fixture",
    skillCode: "test-level-fixture",
    gradeTarget: "6",
    rubricVersion: "test-rubric",
    profileRevision: `rev:${revisionId}`,
    planDay: new Date().toISOString().slice(0, 10),
    generationId: source.id,
    contentHash: "sha256:test",
    promptVersion: "test-prompt",
    modelPolicyVersion: "test-policy",
    safetyPolicyVersion: "test-safety",
    groundingKey,
    qualityGateResult: { passed: true },
    safetyGateResult: { passed: true },
    groundingReceipt: { passed: true },
    activityPlan: { band: "upper_elementary" },
    script,
    expiresAt: new Date(Date.now() + 86_400_000),
  }).returning();

  const current = await envelopes(fam);
  assert.equal(current.status, 200, current.raw);
  assert.deepEqual(current.body.envelopes.map((envelope: any) => [envelope.reserveItemId, envelope.deliveryLevel]), [[reserve.id, "4"]]);

  const olderRevision = t.h.dbm.learnerAdaptiveProfiles;
  const updateLevel = async (level: string) => {
    await t.h.db.update(olderRevision).set({ academicPlacements: { science: { currentInstructionalLevel: level } } }).where(t.h.orm.eq(olderRevision.id, revisionId));
  };
  await updateLevel("5");
  assert.deepEqual((await envelopes(fam)).body.envelopes, [], "reject the old band even while the profile pin matches");
  await updateLevel("4");
  await approvedProfile(fam, "4", 2);
  assert.deepEqual((await envelopes(fam)).body.envelopes, [], "reject the old profile pin even while the band matches");
});

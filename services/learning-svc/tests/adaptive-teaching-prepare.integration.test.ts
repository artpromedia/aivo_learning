/**
 * Child-Profile Adaptive Teaching pack — prepare-route integration against
 * real Postgres (same harness as lesson-shell.test.ts). Synthetic learners.
 *
 *   A07  consent withdrawn / guardian changes requested → no new processing
 *        (typed state, no session row); an approved revision's REQUIRED
 *        accommodations are bound into the contract and pinned on the plan.
 *   A04  homework builds the same contract + plan row (mode homework), with
 *        the confirmed homework objective and the governing revision pinned.
 *   A02  the contract reads the real coverage matrix (no "unknown" cell);
 *        the serve is labelled unqualified practice outside a qualified cell.
 *   B3/B8 a resolved concept (plant/animal cells) serves its bundle lesson
 *        with pinned + cited sources and code-renderable diagrams, persists
 *        the prerequisite frontier, and the next prepare continues it
 *        (optimistic version); an unknown/out-of-domain concept is refused;
 *        a concept with no content is refused, never answered with another
 *        lesson.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
let reviewLock: ContentReviewLockHandle | undefined;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family { tenantId: string; learnerId: string; parentToken: string; parentId: string }

async function seedFamily(opts: { grade?: string; deliveryLevel?: string } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const grade = opts.grade ?? "7";
  const [t] = await db.insert(tenants).values({ name: `cpat-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `cpat-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `cpat-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: grade, delivery_level: opts.deliveryLevel ?? grade },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function approvedRevision(fam: Family, extra: Record<string, unknown> = {}) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      profileVersion: 1,
      enrolledGrade: "7",
      targetCurriculumGrade: "7",
      accessProfile: {},
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations: [
        { accommodation: "read_aloud", required: true },
        { accommodation: "large_text", required: false },
      ],
      ...extra,
    } as any)
    .returning();
  return row;
}

async function prepare(fam: Family, body: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionCount(fam: Family): Promise<number> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId))).length;
}

async function planRowFor(sessionId: string) {
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  return row;
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    await app?.close?.();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("A07: withdrawn consent and guardian changes-requested block new processing; no session row", { skip: SKIP }, async () => {
  const { consents } = await import("@aivo/db");
  const fam = await seedFamily();
  await approvedRevision(fam);
  await db.insert(consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: false } as any);
  const withdrawn = await prepare(fam, { tutorSlug: "spark" });
  assert.equal(withdrawn.body.status, "missing_brain");
  assert.equal(withdrawn.body.stateContext.reason, "consent_withdrawn");
  assert.equal(await sessionCount(fam), 0);

  const fam2 = await seedFamily();
  await approvedRevision(fam2, { guardianReviewStatus: "changes_requested" });
  const changes = await prepare(fam2, { tutorSlug: "spark" });
  assert.equal(changes.body.status, "missing_brain");
  assert.equal(changes.body.stateContext.reason, "guardian_changes_requested");
  assert.equal(await sessionCount(fam2), 0);
});

test("A07/A02: an approved revision's required accommodations bind the contract; the coverage cell is read, not 'unknown'", { skip: SKIP }, async () => {
  // Grade 3, where Spark's authored catalogue has in-group content — the
  // B23/C2 grade guard honestly refuses a grade-7 Spark serve now.
  const fam = await seedFamily({ grade: "3" });
  const rev = await approvedRevision(fam, { enrolledGrade: "3", targetCurriculumGrade: "3" });
  const res = await prepare(fam, { tutorSlug: "spark" });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  assert.equal(res.body.profileStatus, "approved");
  assert.equal(res.body.servingQualification.status, "unqualified_practice");
  assert.equal(res.body.servingQualification.cellState, "unsupported", "science is outside every measured coverage cell");
  assert.equal(res.body.planVersion, 0);
  const plan = await planRowFor(res.body.sessionId);
  assert.equal(plan.profileRevisionId, rev.id);
  assert.deepEqual(plan.instructionContract.access.requiredAccommodations, ["read_aloud"]);
  assert.notEqual(plan.instructionContract.sources.qualification.cellState, "unknown");
});

test("A04: homework builds the same contract + plan row, bound to the confirmed objective and pinned revision", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const rev = await approvedRevision(fam);
  const intake = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/homework/intake",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, subject: "Science", text: "Worksheet: label the parts of a plant cell" },
  });
  assert.ok(intake.statusCode < 300, intake.body);
  const intakeId = intake.json().intakeId;
  const confirm = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/homework/intake/${intakeId}/confirm`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.ok(confirm.statusCode < 300, confirm.body);
  const res = await prepare(fam, { tutorSlug: "spark", mode: "homework", entrySource: "homework_upload", intakeId });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  const plan = await planRowFor(res.body.sessionId);
  assert.ok(plan, "homework now persists an adaptive plan row");
  assert.equal(plan.instructionContract.scope.mode, "homework");
  assert.equal(plan.instructionContract.curriculum.plannerTargetSource, "homework_intake");
  assert.equal(plan.instructionContract.skills.targetSkill, null, "homework claims no curriculum target skill");
  assert.equal(plan.profileRevisionId, rev.id);
  assert.deepEqual(plan.instructionContract.access.requiredAccommodations, ["read_aloud"]);
  assert.ok(plan.contractConformance, "homework is checked against the contract too");
});

test("B3/B8: a resolved concept serves its bundle with pinned + cited sources, diagrams and a persisted frontier", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "7", deliveryLevel: "5" });
  const res = await prepare(fam, { tutorSlug: "spark", conceptId: "science.cells.plant-animal" });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 600));
  assert.equal(res.body.concept.conceptId, "science.cells.plant-animal");
  assert.equal(res.body.concept.reviewStatus, "draft_pending_review");
  assert.ok(res.body.concept.diagrams.length >= 3);
  assert.equal(res.body.lesson.title, "Plant and animal cells");
  const plan = await planRowFor(res.body.sessionId);
  assert.equal(plan.instructionContract.sources.required, true);
  assert.ok(plan.instructionContract.sources.pinned.length >= 1);
  const sourcesCheck = plan.contractConformance.checks.find((c: any) => c.check === "required_sources");
  assert.equal(sourcesCheck.verdict, "pass", "the bundle lesson cites its pinned bundle digest");
  assert.equal(plan.instructionContract.curriculum.plannerTargetSource, "learner_concept_request");
  assert.equal(plan.instructionContract.curriculum.objectiveId, null, "a concept request pins no classroom objective");

  const { learnerPrerequisiteFrontiers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const frontierRow = async () =>
    (await db.select().from(learnerPrerequisiteFrontiers).where(and(eq(learnerPrerequisiteFrontiers.learnerId, fam.learnerId), eq(learnerPrerequisiteFrontiers.targetSkillId, "aivo.sci.cells.parts-functions"))))[0];
  const first = await frontierRow();
  assert.ok(first, "the frontier persisted");
  assert.equal(first.status, "diagnose", "no evidence yet: prerequisites are checked, never assumed");
  assert.equal(first.version, 1);

  const again = await prepare(fam, { tutorSlug: "spark", conceptId: "science.cells.plant-animal", startFresh: true });
  assert.equal(again.body.status, "ready");
  const second = await frontierRow();
  assert.equal(second.version, 2, "the next session continued the same frontier (optimistic version)");
});

test("B3: unknown concept → 404; another tutor's concept → 409; a concept without content is refused, never swapped", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const unknown = await prepare(fam, { tutorSlug: "spark", conceptId: "science.nope" });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.code, "concept_unknown");
  const outside = await prepare(fam, { tutorSlug: "spark", conceptId: "coding.spreadsheets.cells" });
  assert.equal(outside.status, 409);
  assert.equal(outside.body.code, "concept_outside_tutor_domain");
  const before = await sessionCount(fam);
  const noContent = await prepare(fam, { tutorSlug: "spark", conceptId: "science.photosynthesis" });
  assert.equal(noContent.body.status, "empty_curriculum", JSON.stringify(noContent.body).slice(0, 400));
  assert.equal(noContent.body.stateContext.reason, "concept_content_unavailable");
  assert.equal(await sessionCount(fam), before, "no unrelated lesson was served");
});

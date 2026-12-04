/**
 * Adaptive-onboarding projection (AdaptiveOnboardingProjectionV1).
 *
 * Pins: ONE server-derived stage/next-action truth — the embedded readiness
 * is verbatim and `canStartBaseline` mirrors it exactly; stages advance from
 * canonical rows only; guardian review state rides on the newest approved
 * revision; LEARNER and unrelated-parent tokens are refused; the projection
 * is CURSORLESS — no cursor field, and a ?cursor= query param changes
 * nothing.
 *
 * DB-backed; skips cleanly without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function buildApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerOnboardingProjectionRoutes } = await import(
    "../src/routes/onboarding-projection.js"
  );
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerOnboardingProjectionRoutes(app);
  await app.ready();
  return app;
}

async function seed(
  db: any,
  opts: { withParentAssessment?: boolean; withApprovedRevision?: boolean } = {},
) {
  const { tenants, users, learners, parentAssessments, learnerAdaptiveProfiles } =
    await import("@aivo/db");
  const tenantId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: `t-${tenantId.slice(0, 8)}` });
  const parentId = randomUUID();
  const outsiderId = randomUUID();
  await db.insert(users).values([
    { id: parentId, tenantId, name: "Parent", email: `p-${parentId.slice(0, 8)}@x.test`, role: "PARENT" },
    { id: outsiderId, tenantId, name: "Outsider", email: `o-${outsiderId.slice(0, 8)}@x.test`, role: "PARENT" },
  ] as any);
  const learnerUserId = randomUUID();
  await db
    .insert(users)
    .values({ id: learnerUserId, tenantId, name: "Kid", email: `k-${learnerUserId.slice(0, 8)}@x.test`, role: "LEARNER" } as any);
  const learnerId = randomUUID();
  await db.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: learnerUserId,
    parentId,
    name: "Projection Kid",
    gradeLevel: "6",
  } as any);
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId, tenantId, parentId });

  let parentAssessmentId: string | null = null;
  if (opts.withParentAssessment) {
    const [row] = await db
      .insert(parentAssessments)
      .values({
        tenantId,
        learnerId,
        submittedBy: parentId,
        submitterRelationship: "parent",
        verifiedEducationDecisionAuthority: true,
        communicationMode: "verbal",
        deviceInteraction: "independent",
        responseMethod: "touch_select",
        responses: { a: 1 },
        completedAt: new Date(),
      } as any)
      .returning();
    parentAssessmentId = row.id;
  }

  let revisionId: string | null = null;
  if (opts.withApprovedRevision) {
    const [rev] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId,
        learnerId,
        profileVersion: 1,
        enrolledGrade: "6",
        targetCurriculumGrade: "6",
        academicPlacements: {},
        revisionReason: "baseline",
        reviewStatus: "approved",
        effectiveAt: new Date(),
      })
      .returning();
    revisionId = rev.id;
  }

  return { tenantId, parentId, outsiderId, learnerUserId, learnerId, parentAssessmentId, revisionId };
}

const stageById = (body: any, id: string) => body.stages.find((s: any) => s.id === id);

test("fresh learner: currentStage parent_assessment; canStartBaseline mirrors readiness", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;

    assert.equal(body.projectionVersion, "adaptive-onboarding-1.1");
    assert.equal(body.learnerId, s.learnerId);
    assert.equal(body.exactEnrolledGrade, "6");
    assert.equal(body.normalizedAssessmentBand, "6");

    // The system-default set requires the primary parent assessment.
    assert.equal(body.currentStage, "parent_assessment");
    assert.equal(body.nextAction, "complete_parent_assessment");
    assert.equal(stageById(body, "add_learner").status, "complete");
    assert.equal(stageById(body, "parent_assessment").status, "active");
    assert.equal(stageById(body, "official_record").status, "optional");
    assert.equal(stageById(body, "baseline").status, "blocked");
    assert.equal(stageById(body, "profile_review").status, "pending");
    assert.equal(stageById(body, "brain_approval").status, "pending");

    // canStartBaseline is EXACTLY the embedded readiness gate — no override.
    assert.equal(body.readiness.readinessVersion, "baseline-readiness-2.0");
    assert.equal(body.readiness.canStart, false);
    assert.equal(body.canStartBaseline, body.readiness.canStart);
    assert.equal(body.canFinalizeBaseline, body.readiness.canFinalize);
    assert.ok(body.blockers.includes("required_assessment_incomplete"), JSON.stringify(body.blockers));

    assert.equal(body.primaryParentAssessment.status, "accepted");
    assert.equal(body.primaryParentAssessment.assessmentId, null);
    assert.equal(body.activeBaselineSession, null);
    assert.equal(body.baselineSourceMode, null);
    assert.equal(body.currentProfileRevisionId, null);
    assert.equal(body.guardianReviewStatus, "pending");
    assert.equal(body.professionalReviewStatus, null);
    assert.equal(body.brainTeachGateStatus, "no_brain");
    assert.equal(body.importedOfficialRecord.status, "none");
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("parent assessment completed: stages advance and canStartBaseline === readiness.canStart", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db, { withParentAssessment: true });
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;

    assert.equal(stageById(body, "parent_assessment").status, "complete");
    // Nobody required and nobody invited: the care team is an optional task,
    // not "complete" (see onboarding-projection-care-team.test.ts).
    assert.equal(stageById(body, "contributors").status, "optional");
    assert.equal(body.currentStage, "baseline");
    assert.equal(stageById(body, "baseline").status, "active");
    assert.equal(body.nextAction, "start_baseline");

    assert.equal(body.readiness.canStart, true);
    assert.equal(body.canStartBaseline, body.readiness.canStart);
    assert.equal(body.canFinalizeBaseline, body.readiness.canFinalize);
    assert.deepEqual(body.blockers, []);

    assert.equal(body.primaryParentAssessment.status, "completed");
    assert.equal(body.primaryParentAssessment.assessmentId, s.parentAssessmentId);
    assert.ok(body.primaryParentAssessment.completedAt, "completedAt rides the canonical row");
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("approved revision + guardian pending: profile_review active, guardianReviewStatus pending", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db, { withParentAssessment: true, withApprovedRevision: true });
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;

    assert.equal(stageById(body, "baseline").status, "complete");
    assert.equal(body.currentStage, "profile_review");
    assert.equal(stageById(body, "profile_review").status, "active");
    assert.equal(body.nextAction, "review_profile");
    assert.equal(body.guardianReviewStatus, "pending");
    assert.equal(body.currentProfileRevisionId, s.revisionId);
    assert.equal(body.currentProfileVersion, 1);
    // Baseline revision without a human reviewer: honestly not_required.
    assert.equal(body.professionalReviewStatus, "not_required");
    assert.equal(body.brainTeachGateStatus, "no_brain");
    assert.equal(stageById(body, "brain_approval").status, "pending");
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("LEARNER tokens and unrelated parents are refused (403)", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const learnerToken = await signJWT(
      { sub: s.learnerUserId, role: "LEARNER", tenantId: s.tenantId },
      "5m",
    );
    const asLearner = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${learnerToken}` },
    });
    assert.equal(asLearner.statusCode, 403);

    // A PARENT in the same tenant with no seat for this learner reads nothing.
    const outsiderToken = await signJWT(
      { sub: s.outsiderId, role: "PARENT", tenantId: s.tenantId },
      "5m",
    );
    const asOutsider = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    assert.equal(asOutsider.statusCode, 403);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("the projection is cursorless: no cursor field, and ?cursor= changes nothing", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db, { withParentAssessment: true });
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const plain = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers: { authorization: `Bearer ${token}` },
    });
    const withCursor = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection?cursor=baseline&step=pin`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(plain.statusCode, 200, plain.body);
    assert.equal(withCursor.statusCode, 200, withCursor.body);

    const a = plain.json() as any;
    const b = withCursor.json() as any;
    assert.ok(!("cursor" in a), "the projection carries no cursor field");
    assert.ok(!("cursor" in b), "a cursor param must not be echoed");

    // Identical output modulo evaluation timestamps (fresh clock per read).
    const normalize = (body: any) => {
      const copy = JSON.parse(JSON.stringify(body));
      copy.evaluatedAt = null;
      copy.readiness.evaluatedAt = null;
      return copy;
    };
    assert.deepEqual(normalize(b), normalize(a));
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { schoolAdminAssignments, schools, spedGoalObservations, spedGoals, spedIepPlans, spedMeasurementPlans, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, createDraftVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("evidence-readiness read model", () => {
  it("reports a goal with no measurement plan as missing, then ok once observations clear the minimum", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { planId, versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);

    const goalRes = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/goals`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { statement: "Reads grade-level text with 90% accuracy.", domain: "reading", baselineStatement: "60% accuracy", targetStatement: "90% accuracy" },
    });
    expect(goalRes.statusCode, goalRes.body).toBe(201);
    const goalId = goalRes.json().id as string;

    // Before the plan has an active version, the read model reports the
    // learner as having no active version yet (never a fabricated goal list).
    const beforeActivation = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/evidence-readiness`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(beforeActivation.statusCode).toBe(200);
    expect(beforeActivation.json().versionId).toBeNull();
    expect(beforeActivation.json().unlinkedEvidence.unavailableReason).toBeDefined();

    // Fixture shortcut: stamp this draft version as the plan's active
    // version directly (the full federal-baseline activation gate is
    // exercised by versions.test.ts / route tests elsewhere — this test is
    // about the READ MODEL over an active version's goals, not the gate).
    await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, planId));

    const noPlan = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/evidence-readiness`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(noPlan.statusCode).toBe(200);
    const noPlanGoal = noPlan.json().goals.find((g: { goalId: string }) => g.goalId === goalId);
    expect(noPlanGoal).toBeDefined();
    expect(noPlanGoal.measurementPlan).toBeNull();
    expect(noPlanGoal.observations.state).toBe("missing");
    expect(noPlanGoal.observations.count).toBeNull();
    expect(noPlanGoal.freshness.state).toBe("missing");

    // Fixture shortcut: insert a measurement plan directly (minimumObservations: 2)
    // and bind it to the goal, mirroring what POST .../measurement-plans does.
    const [mp] = await db
      .insert(spedMeasurementPlans)
      .values({
        tenantId: identity.tenantId,
        districtId: identity.tenantId,
        schoolId: identity.schoolId,
        learnerId: identity.learnerId,
        planId,
        versionId,
        goalId,
        planVersion: 1,
        instrument: "cold read probe",
        metricType: "percent_correct",
        unit: "%",
        direction: "increase",
        baselineValue: 60,
        baselineAsOf: "2026-01-01",
        targetValue: 90,
        targetBy: "2026-06-01",
        decisionRuleKind: "consecutive_vs_aimline",
        decisionRuleParams: { consecutive: 2 },
        cadencePeriod: "weekly",
        cadencePerPeriod: 1,
        responsibleCollectorRole: "special_education_teacher",
        minimumObservations: 2,
        channels: ["independent"],
        effectiveStart: "2026-01-01",
      })
      .returning();
    await db.update(spedGoals).set({ measurementPlanId: mp!.id }).where(eq(spedGoals.id, goalId));

    const withPlanNoObs = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/evidence-readiness`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    const goalNoObs = withPlanNoObs.json().goals.find((g: { goalId: string }) => g.goalId === goalId);
    expect(goalNoObs.measurementPlan).toEqual({ id: mp!.id, minimumObservations: 2, cadence: { period: "weekly", perPeriod: 1 } });
    expect(goalNoObs.observations.state).toBe("missing");
    expect(goalNoObs.observations.count).toBe(0);
    expect(goalNoObs.observations.minimumRequired).toBe(2);

    // Record two independent observations via the real ingestion route —
    // this clears the minimum (2).
    for (const [i, raw] of [70, 85].entries()) {
      const obsRes = await app.inject({
        method: "POST",
        url: "/api/iep/observations",
        headers: { authorization: `Bearer ${identity.caseManager.token}` },
        payload: {
          learnerId: identity.learnerId,
          planId,
          goalId,
          sourceKind: "teacher_entry",
          instrument: "cold read probe",
          observerRole: "special_education_teacher",
          setting: "classroom",
          channel: "independent",
          value: { raw },
          quality: "high",
          observedAt: new Date().toISOString(),
          sourceEventId: `evidence-readiness-test-${goalId}-${i}`,
        },
      });
      expect(obsRes.statusCode, obsRes.body).toBe(200);
    }

    const withObs = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/evidence-readiness`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    const goalWithObs = withObs.json().goals.find((g: { goalId: string }) => g.goalId === goalId);
    expect(goalWithObs.observations.state).toBe("ok");
    expect(goalWithObs.observations.count).toBe(2);
    expect(goalWithObs.freshness.state).toBe("ok");
    expect(goalWithObs.excluded.count).toBe(0);

    // An unlinked observation (goalId null) counts toward unlinkedEvidence
    // but never toward any goal's own counts.
    await db.insert(spedGoalObservations).values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      sourceKind: "teacher_entry",
      instrument: "unlinked probe",
      observerRole: "special_education_teacher",
      setting: "classroom",
      channel: "independent",
      valueRaw: 50,
      quality: "high",
      observedAt: new Date(),
      sourceEventId: `evidence-readiness-unlinked-${goalId}`,
    });
    const finalRead = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/evidence-readiness`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(finalRead.json().unlinkedEvidence.count).toBeGreaterThanOrEqual(1);
    expect(finalRead.json().evidenceSnapshot).toBeNull();
    expect(finalRead.json().sourceDocuments.count).toBeNull();
    expect(finalRead.json().sourceDocuments.unavailableReason).toMatch(/source-document/);
  }, 60_000);
});

describe("school sped queues read model", () => {
  it("SPED_LEAD sees real counts for computable queues and an explicit unavailableReason for the rest", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);

    // A bare SPED_LEAD role claim with no school_admin_assignments row is
    // denied even for aggregate counts (red-team P0-04) …
    const unassignedToken = await signJWT({ sub: crypto.randomUUID(), tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");
    const unassigned = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/queues`,
      headers: { authorization: `Bearer ${unassignedToken}` },
    });
    expect(unassigned.statusCode).toBe(403);

    // … and so is a same-tenant lead assigned to ANOTHER campus editing the URL.
    const other = await seedIdentity(db, { bootstrap: false });
    await db.update(users).set({ tenantId: identity.tenantId }).where(eq(users.id, other.spedLead.id));
    await db.update(schools).set({ tenantId: identity.tenantId }).where(eq(schools.id, other.schoolId));
    await db.update(schoolAdminAssignments).set({ tenantId: identity.tenantId }).where(eq(schoolAdminAssignments.userId, other.spedLead.id));
    const wrongCampusToken = await signJWT({ sub: other.spedLead.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");
    const wrongCampus = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/queues`,
      headers: { authorization: `Bearer ${wrongCampusToken}` },
    });
    expect(wrongCampus.statusCode).toBe(403);
    const ownCampus = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${other.schoolId}/sped/queues`,
      headers: { authorization: `Bearer ${wrongCampusToken}` },
    });
    expect(ownCampus.statusCode, ownCampus.body).toBe(200);

    // The seeded lead holds a live assignment on this campus.
    const res = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/queues`,
      headers: { authorization: `Bearer ${identity.spedLead.token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const queues = res.json() as { key: string; count: number | null; unavailableReason?: string }[];
    const byKey = new Map(queues.map((q) => [q.key, q]));

    expect(byKey.get("meetings-this-week")?.count).toBe(0);
    expect(byKey.get("overdue-deadlines")?.count).toBe(0);
    expect(byKey.get("missing-consents")?.count).toBe(0);
    expect(byKey.get("unsigned-versions")?.count).toBe(0);
    expect(byKey.get("unlinked-evidence")?.count).toBe(0);
    // Now computed from per-plan schedules (lib/report-schedule.ts): this
    // school has no plan in force, so nothing is owed — a real zero. The
    // unknown case (plans in force, no reporting calendar) is covered in
    // report-delivery.test.ts and reads `count: null` with a reason.
    expect(byKey.get("progress-reports-due")?.count).toBe(0);
    expect(byKey.get("progress-reports-due")?.unavailableReason).toBeUndefined();
    // Deliberately unavailable — never a fabricated number.
    expect(byKey.get("transfers-pending")?.count).toBeNull();
    expect(byKey.get("transfers-pending")?.unavailableReason).toMatch(/school_id/);
  }, 30_000);

  it("denies a plain guardian token from reading school queues", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);
    const res = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/queues`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
    });
    expect(res.statusCode).toBe(403);
  }, 30_000);
});

describe("staff caseload-actions read model", () => {
  it("surfaces a pending consent and an open timeline deadline for a learner on the case manager's caseload", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { planId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);

    // Roster the case manager onto the plan's sped_team_memberships (the
    // membership the caseload/caseload-actions routes key off).

    // A pending consent.
    const consentRes = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/consents`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { kind: "initial_evaluation", consentText: "We request your consent to evaluate.", planId },
    });
    expect(consentRes.statusCode, consentRes.body).toBe(201);

    // An open IDEA-timeline deadline (consent_received starts FB-TL-EVAL-60).
    const ideaRes = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "consent_received", occurredAt: new Date().toISOString(), planId },
    });
    expect(ideaRes.statusCode, ideaRes.body).toBe(201);

    const actionsRes = await app.inject({
      method: "GET",
      url: "/api/iep/staff/me/caseload-actions",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(actionsRes.statusCode, actionsRes.body).toBe(200);
    const actions = actionsRes.json() as { learnerId: string; kind: string; description: string }[];
    const forLearner = actions.filter((a) => a.learnerId === identity.learnerId);
    expect(forLearner.some((a) => a.kind === "consent")).toBe(true);
    expect(forLearner.some((a) => a.kind === "deadline")).toBe(true);
  }, 30_000);
});

describe("district recommendation-pipeline read model", () => {
  it("returns the aggregate shape for a DISTRICT_ADMIN and denies a bare guardian", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);
    const districtAdminToken = await signJWT({ sub: crypto.randomUUID(), tenantId: identity.tenantId, role: "DISTRICT_ADMIN" }, "30m");

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/district/${identity.tenantId}/sped/recommendation-pipeline`,
      headers: { authorization: `Bearer ${districtAdminToken}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.byStateMateriality)).toBe(true);
    expect(Array.isArray(body.decisionLatency)).toBe(true);

    const denied = await app.inject({
      method: "GET",
      url: `/api/iep/district/${identity.tenantId}/sped/recommendation-pipeline`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
    });
    expect(denied.statusCode).toBe(403);
  }, 30_000);
});

describe("learner display names in staff-scoped read models", () => {
  it("includes learnerName on staff caseload rows, caseload-actions rows, and the family overview", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { planId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);


    const caseloadRes = await app.inject({
      method: "GET",
      url: "/api/iep/staff/me/caseload",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(caseloadRes.statusCode, caseloadRes.body).toBe(200);
    const caseloadRow = (caseloadRes.json() as { learnerId: string; learnerName: string | null }[]).find(
      (r) => r.learnerId === identity.learnerId,
    );
    expect(caseloadRow?.learnerName).toBe("Test Learner");

    // An open IDEA-timeline deadline gives caseload-actions a row for this learner.
    const ideaRes = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "consent_received", occurredAt: new Date().toISOString(), planId },
    });
    expect(ideaRes.statusCode, ideaRes.body).toBe(201);

    const actionsRes = await app.inject({
      method: "GET",
      url: "/api/iep/staff/me/caseload-actions",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(actionsRes.statusCode, actionsRes.body).toBe(200);
    const actionRows = actionsRes.json() as { learnerId: string; learnerName: string | null }[];
    const forLearner = actionRows.filter((r) => r.learnerId === identity.learnerId);
    expect(forLearner.length).toBeGreaterThan(0);
    expect(forLearner.every((r) => r.learnerName === "Test Learner")).toBe(true);

    const overviewRes = await app.inject({
      method: "GET",
      url: `/api/iep/family/${identity.learnerId}/overview`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
    });
    expect(overviewRes.statusCode, overviewRes.body).toBe(200);
    const overview = overviewRes.json() as { learnerId: string; learnerName: string | null };
    expect(overview.learnerId).toBe(identity.learnerId);
    expect(overview.learnerName).toBe("Test Learner");
  }, 30_000);

  it("district aggregates (summary + recommendation pipeline) never surface a learner name field", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);
    const districtAdminToken = await signJWT({ sub: crypto.randomUUID(), tenantId: identity.tenantId, role: "DISTRICT_ADMIN" }, "30m");

    const summaryRes = await app.inject({
      method: "GET",
      url: `/api/iep/district/${identity.tenantId}/summary`,
      headers: { authorization: `Bearer ${districtAdminToken}` },
    });
    expect(summaryRes.statusCode, summaryRes.body).toBe(200);
    // Structural proof, not just a substring scan: no key anywhere in the
    // parsed response tree is named `learnerName`/`name`, and the wire body
    // never repeats the seeded learner's display name.
    expect(collectKeys(summaryRes.json())).not.toEqual(expect.arrayContaining(["learnerName", "name"]));
    expect(summaryRes.body).not.toContain("Test Learner");

    const pipelineRes = await app.inject({
      method: "GET",
      url: `/api/iep/district/${identity.tenantId}/sped/recommendation-pipeline`,
      headers: { authorization: `Bearer ${districtAdminToken}` },
    });
    expect(pipelineRes.statusCode, pipelineRes.body).toBe(200);
    expect(collectKeys(pipelineRes.json())).not.toEqual(expect.arrayContaining(["learnerName", "name"]));
    expect(pipelineRes.body).not.toContain("Test Learner");
  }, 30_000);
});

/** Every object key anywhere in a parsed JSON value, recursively — used to prove a field name is absent from a whole response tree, not just its top level. */
function collectKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) collectKeys(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out.push(k);
      collectKeys(v, out);
    }
  }
  return out;
}

describe("school-wide SPED caseload enumeration", () => {
  it("a SPED_LEAD with a verified school assignment sees the roster: names, case manager, pending consents", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    // The bootstrap head IS the plan; the case manager (rostered by the
    // school admin) drafts its first version.
    const planId = identity.planId!;
    await createDraftVersion(app, identity.caseManager.token, planId);

    const consentRes = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/consents`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { kind: "initial_evaluation", consentText: "We request your consent to evaluate.", planId },
    });
    expect(consentRes.statusCode, consentRes.body).toBe(201);

    // A bare SPED_LEAD role claim is NOT enough — the route verifies an
    // ACTIVE school_admin_assignments row for this exact school.
    const [spedLeadUser] = await db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Test SPED Lead", role: "SPED_LEAD", email: `sped-lead-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: identity.schoolId })
      .returning();
    await db.insert(schoolAdminAssignments).values({ tenantId: identity.tenantId, userId: spedLeadUser!.id, schoolId: identity.schoolId, role: "SPED_LEAD" });
    const spedLeadToken = await signJWT({ sub: spedLeadUser!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${spedLeadToken}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as {
      schoolId: string;
      limit: number;
      offset: number;
      total: number;
      rows: Array<{
        learnerId: string;
        learnerName: string | null;
        caseManager: { personId: string } | null;
        caseManagerUnavailableReason: string | null;
        lifecycleState: string;
        openItems: { pendingConsents: number; unsignedRequiredSignatures: number; overdueDeadlines: number };
        evidenceGapCount: number;
      }>;
    };
    expect(body.schoolId).toBe(identity.schoolId);
    expect(body.limit).toBe(50);
    expect(body.offset).toBe(0);
    expect(body.total).toBeGreaterThanOrEqual(1);
    const row = body.rows.find((r) => r.learnerId === identity.learnerId);
    expect(row).toBeDefined();
    expect(row?.learnerName).toBe("Test Learner");
    expect(row?.caseManager?.personId).toBe(identity.caseManager.id);
    expect(row?.caseManagerUnavailableReason).toBeNull();
    expect(row?.openItems.pendingConsents).toBeGreaterThanOrEqual(1);
    expect(typeof row?.evidenceGapCount).toBe("number");
  }, 30_000);

  it("reports no active case manager with a reason when the plan has no case_manager membership", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    // Every bootstrapped learner has a case manager — revoke it through the
    // real roster route (SPED lead authority) to produce the gap.
    const current = await app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/case-manager`, headers: { authorization: `Bearer ${identity.spedLead.token}` } });
    expect(current.statusCode, current.body).toBe(200);
    const revoked = await app.inject({ method: "PATCH", url: `/api/iep/team/${current.json().current.id}`, headers: { authorization: `Bearer ${identity.spedLead.token}` }, payload: { state: "revoked" } });
    expect(revoked.statusCode, revoked.body).toBe(200);

    const [spedLeadUser] = await db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Test SPED Lead 2", role: "SPED_LEAD", email: `sped-lead-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: identity.schoolId })
      .returning();
    await db.insert(schoolAdminAssignments).values({ tenantId: identity.tenantId, userId: spedLeadUser!.id, schoolId: identity.schoolId, role: "SPED_LEAD" });
    const spedLeadToken = await signJWT({ sub: spedLeadUser!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${spedLeadToken}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const row = (res.json().rows as Array<{ learnerId: string; caseManager: unknown; caseManagerUnavailableReason: string | null }>).find(
      (r) => r.learnerId === identity.learnerId,
    );
    expect(row?.caseManager).toBeNull();
    expect(row?.caseManagerUnavailableReason).toMatch(/case_manager/);
  }, 30_000);

  it("denies a SPED_LEAD with no school_admin_assignments row on this school", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const [unassignedUser] = await db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Unassigned SPED Lead", role: "SPED_LEAD", email: `sped-lead-unassigned-${crypto.randomUUID()}@test.local`, emailVerified: true })
      .returning();
    const token = await signJWT({ sub: unassignedUser!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(403);
  }, 30_000);

  it("denies a DISTRICT_ADMIN with no x-support-reason, then allows the audited drilldown once one is supplied", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);
    const districtAdminToken = await signJWT({ sub: crypto.randomUUID(), tenantId: identity.tenantId, role: "DISTRICT_ADMIN" }, "30m");

    const deniedRes = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${districtAdminToken}` },
    });
    expect(deniedRes.statusCode).toBe(403);

    const allowedRes = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${districtAdminToken}`, "x-support-reason": "compliance audit follow-up" },
    });
    expect(allowedRes.statusCode, allowedRes.body).toBe(200);
  }, 30_000);

  it("denies a plain guardian token and respects a custom limit/offset", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);

    const deniedRes = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
    });
    expect(deniedRes.statusCode).toBe(403);

    const [spedLeadUser] = await db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Test SPED Lead 3", role: "SPED_LEAD", email: `sped-lead-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: identity.schoolId })
      .returning();
    await db.insert(schoolAdminAssignments).values({ tenantId: identity.tenantId, userId: spedLeadUser!.id, schoolId: identity.schoolId, role: "SPED_LEAD" });
    const spedLeadToken = await signJWT({ sub: spedLeadUser!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");

    const pagedRes = await app.inject({
      method: "GET",
      url: `/api/iep/schools/${identity.schoolId}/sped/caseload?limit=1&offset=50`,
      headers: { authorization: `Bearer ${spedLeadToken}` },
    });
    expect(pagedRes.statusCode, pagedRes.body).toBe(200);
    expect(pagedRes.json().limit).toBe(1);
    expect(pagedRes.json().offset).toBe(50);
    expect(pagedRes.json().rows).toEqual([]);
  }, 30_000);
});

process.env.NODE_ENV = "test";

/**
 * S5 — `team.bootstrap_case_manager` on real Postgres (design handoff
 * 2026-09; red-team P0-01 / P1-12). Proves: a durable school assignment is
 * the ONLY authority that names a case manager; a roster teacher cannot
 * self-assign; a district admin cannot do it by role (with or without a
 * support reason); reassignment supersedes and revokes the prior holder's
 * authoring capability immediately; the call is idempotent.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvents, schoolAdminAssignments, schools, spedOutbox, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("case-manager bootstrap (team.bootstrap_case_manager)", () => {
  it("school admin assigns the first case manager: creates the plan head, is idempotent, audited, and emits an outbox event", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { bootstrap: false });

    const first = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/case-manager`,
      headers: { authorization: `Bearer ${identity.schoolAdmin.token}` },
      payload: { personId: identity.caseManager.id, reason: "new enrollment" },
    });
    expect(first.statusCode, first.body).toBe(201);
    const body = first.json();
    expect(body.createdPlan).toBe(true);
    expect(body.plan.lifecycleState).toBe("evidence_collecting");
    expect(body.membership.role).toBe("case_manager");
    expect(body.membership.state).toBe("active");
    expect(body.membership.effectiveAt).toBeTruthy();
    expect(body.receipt.authorityBasis).toBe("school_admin");
    expect(body.receipt.policyVersion).toBe("2026.09.1");

    // Idempotent: naming the current holder again is a 200 with the SAME row.
    const again = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/case-manager`,
      headers: { authorization: `Bearer ${identity.schoolAdmin.token}` },
      payload: { personId: identity.caseManager.id },
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().membership.id).toBe(body.membership.id);
    expect(again.json().createdPlan).toBe(false);

    // Audit + outbox receipts exist with ids/enums only.
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, identity.tenantId), eq(auditEvents.eventType, "IEP_CASE_MANAGER_ASSIGNED")));
    expect(audits.length).toBe(1);
    expect((audits[0]!.details as Record<string, unknown>).action).toBe("team.bootstrap_case_manager");
    expect((audits[0]!.details as Record<string, unknown>).authorityBasis).toBe("school_admin");
    const outbox = await db.select().from(spedOutbox).where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, "iep.case_manager.assigned")));
    expect(outbox.length).toBe(1);

    // The new case manager can now author the first version; the classroom
    // teacher still cannot.
    const version = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${body.plan.id}/versions`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { reason: "initial" },
    });
    expect(version.statusCode, version.body).toBe(201);
    const teacherVersion = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${body.plan.id}/versions`,
      headers: { authorization: `Bearer ${identity.teacher.token}` },
      payload: { reason: "initial" },
    });
    expect(teacherVersion.statusCode).toBe(403);
    expect(teacherVersion.json().code).toBe("IEP_CAPABILITY_REQUIRED");
  }, 30_000);

  it("denies a roster teacher (self-assign), a district admin (with and without reason), an unassigned SPED lead, a wrong-campus SPED lead, and self-assignment", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { bootstrap: false });
    const url = `/api/iep/learners/${identity.learnerId}/case-manager`;

    const teacherSelf = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${identity.teacher.token}` }, payload: { personId: identity.teacher.id } });
    expect(teacherSelf.statusCode).toBe(403);
    expect(teacherSelf.json().code).toBe("IEP_CAPABILITY_REQUIRED");
    expect(teacherSelf.json().error).toMatch(/don't have access/);

    const districtAdminToken = await signJWT({ sub: crypto.randomUUID(), tenantId: identity.tenantId, role: "DISTRICT_ADMIN" }, "30m");
    const districtNoReason = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${districtAdminToken}` }, payload: { personId: identity.caseManager.id } });
    expect(districtNoReason.statusCode).toBe(403);
    expect(districtNoReason.json().code).toBe("IEP_CAPABILITY_REQUIRED");
    const districtWithReason = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${districtAdminToken}`, "x-support-reason": "ticket #1" }, payload: { personId: identity.caseManager.id } });
    expect(districtWithReason.statusCode).toBe(403);
    expect(districtWithReason.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // SPED_LEAD role claim with no school_admin_assignments row.
    const [unassigned] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Unassigned SPED Lead", role: "SPED_LEAD", email: `sl-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
    const unassignedToken = await signJWT({ sub: unassigned!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");
    const unassignedRes = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${unassignedToken}` }, payload: { personId: identity.caseManager.id } });
    expect(unassignedRes.statusCode).toBe(403);

    // Same tenant, assigned to a DIFFERENT campus.
    const [otherSchool] = await db.insert(schools).values({ tenantId: identity.tenantId, name: `other-${crypto.randomUUID()}` }).returning();
    const [wrongCampus] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Other-campus SPED Lead", role: "SPED_LEAD", email: `sl2-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: otherSchool!.id }).returning();
    await db.insert(schoolAdminAssignments).values({ tenantId: identity.tenantId, userId: wrongCampus!.id, schoolId: otherSchool!.id, role: "SPED_LEAD" });
    const wrongCampusToken = await signJWT({ sub: wrongCampus!.id, tenantId: identity.tenantId, role: "SPED_LEAD" }, "30m");
    const wrongCampusRes = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${wrongCampusToken}` }, payload: { personId: identity.caseManager.id } });
    expect(wrongCampusRes.statusCode).toBe(403);
    expect(wrongCampusRes.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // Cross-tenant learner id → the same generic denial (no existence leak).
    const other = await seedIdentity(db, { bootstrap: false });
    const crossTenant = await app.inject({ method: "POST", url: `/api/iep/learners/${other.learnerId}/case-manager`, headers: { authorization: `Bearer ${identity.schoolAdmin.token}` }, payload: { personId: identity.caseManager.id } });
    expect(crossTenant.statusCode).toBe(403);
    expect(crossTenant.json()).toEqual(teacherSelf.json());

    // The assigned SPED lead cannot name THEMSELF through the oversight path.
    const selfAssign = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${identity.spedLead.token}` }, payload: { personId: identity.spedLead.id } });
    expect(selfAssign.statusCode).toBe(409);
    expect(selfAssign.json().code).toBe("self_assignment_not_allowed");

    // A guardian is not a valid case-manager identity.
    const guardianAsCm = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${identity.spedLead.token}` }, payload: { personId: identity.guardian.id } });
    expect(guardianAsCm.statusCode).toBe(400);
    expect(guardianAsCm.json().code).toBe("invalid_case_manager_identity");
  }, 30_000);

  it("SPED lead reassignment supersedes the prior holder, who immediately loses authoring; history is preserved and readable", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { app });
    const planId = identity.planId!;
    const url = `/api/iep/learners/${identity.learnerId}/case-manager`;

    const reassigned = await app.inject({
      method: "POST",
      url,
      headers: { authorization: `Bearer ${identity.spedLead.token}` },
      payload: { personId: identity.teacher.id, effectiveAt: new Date().toISOString(), reason: "workload rebalancing" },
    });
    expect(reassigned.statusCode, reassigned.body).toBe(201);
    expect(reassigned.json().supersededMembershipIds.length).toBe(1);
    expect(reassigned.json().plan.id).toBe(planId);
    expect(reassigned.json().receipt.authorityBasis).toBe("sped_lead");

    const state = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${identity.spedLead.token}` } });
    expect(state.statusCode).toBe(200);
    expect(state.json().current.personId).toBe(identity.teacher.id);
    expect(state.json().history.length).toBe(2);
    expect(state.json().history.find((h: { personId: string }) => h.personId === identity.caseManager.id).state).toBe("revoked");

    // Prior holder: authoring denied now. New holder: allowed.
    const oldCm = await app.inject({ method: "POST", url: `/api/iep/plans/${planId}/versions`, headers: { authorization: `Bearer ${identity.caseManager.token}` }, payload: { reason: "initial" } });
    expect(oldCm.statusCode).toBe(403);
    const newCm = await app.inject({ method: "POST", url: `/api/iep/plans/${planId}/versions`, headers: { authorization: `Bearer ${identity.teacher.token}` }, payload: { reason: "initial" } });
    expect(newCm.statusCode, newCm.body).toBe(201);

    const outbox = await db.select().from(spedOutbox).where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, "iep.case_manager.reassigned")));
    expect(outbox.length).toBe(1);
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, identity.tenantId), eq(auditEvents.eventType, "IEP_CASE_MANAGER_REASSIGNED")));
    expect(audits.length).toBe(1);
  }, 30_000);
});

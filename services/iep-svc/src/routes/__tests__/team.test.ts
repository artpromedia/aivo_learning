process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("team roster routes (team.manage)", () => {
  it("the case manager rosters and revokes members; a classroom teacher and a guardian may not; case_manager rows come only from the bootstrap route", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db, { app });
    const planId = identity.planId!;

    // The bootstrap created the roster's first row: the case manager.
    const listed = await app.inject({ method: "GET", url: `/api/iep/plans/${planId}/team`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().some((m: { role: string; personId: string; state: string }) => m.role === "case_manager" && m.personId === identity.caseManager.id && m.state === "active")).toBe(true);

    // A classroom teacher on the roster (ACCEPTED grant, no membership) can
    // neither roster the team nor make themself case manager.
    const teacherAttempt = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.teacher.token}` },
      payload: { personId: identity.teacher.id, role: "case_manager", relationshipBasis: "self" },
    });
    expect(teacherAttempt.statusCode).toBe(403);
    expect(teacherAttempt.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // Even the case manager cannot mint a case_manager row through the
    // generic roster insert — that path is the school-scoped bootstrap.
    const cmMintsCm = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.teacher.id, role: "case_manager", relationshipBasis: "handoff" },
    });
    expect(cmMintsCm.statusCode).toBe(409);
    expect(cmMintsCm.json().code).toBe("use_case_manager_assignment");

    // A bare guardian may never roster the team.
    const guardianAttempt = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(guardianAttempt.statusCode).toBe(403);

    // The case manager rosters the provider.
    const providerMembership = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(providerMembership.statusCode, providerMembership.body).toBe(201);
    expect(providerMembership.json().state).toBe("active");
    const providerMembershipId = providerMembership.json().id as string;

    // ...and revokes it. Revoking twice is a 409, never a silent no-op.
    const revoked = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${providerMembershipId}`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { state: "revoked" },
    });
    expect(revoked.statusCode, revoked.body).toBe(200);
    expect(revoked.json().state).toBe("revoked");
    const revokedAgain = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${providerMembershipId}`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { state: "revoked" },
    });
    expect(revokedAgain.statusCode).toBe(409);
  }, 30_000);

  it("a SPED lead with a durable school assignment manages the roster; a rostered provider cannot revoke", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);
    const planId = identity.planId!;

    const created = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.spedLead.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(created.statusCode, created.body).toBe(201);
    const membershipId = created.json().id as string;

    // The provider holds only a therapist roster relationship plus this
    // team_member row — not case_manager / lead / admin authority.
    const denied = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${membershipId}`,
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: { state: "revoked" },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    const revokedByLead = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${membershipId}`,
      headers: { authorization: `Bearer ${identity.spedLead.token}` },
      payload: { state: "revoked" },
    });
    expect(revokedByLead.statusCode, revokedByLead.body).toBe(200);
  }, 30_000);
});

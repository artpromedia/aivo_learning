process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("team roster routes", () => {
  it("lets a plain staff relationship (teacher, not yet case_manager) bootstrap the FIRST team membership, then a stricter bar governs revoke", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const planRes = await app.inject({
      method: "POST",
      url: "/api/iep/plans",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { learnerId: identity.learnerId },
    });
    expect(planRes.statusCode).toBe(201);
    const planId = planRes.json().id as string;

    // caseManager only holds a base "teacher" (district_teacher grant)
    // relationship at this point — no sped_team_memberships row exists yet.
    const created = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        personId: identity.caseManager.id,
        role: "case_manager",
        relationshipBasis: "assigned case manager",
        canApprove: true,
        signatureRequired: true,
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const membership = created.json();
    expect(membership.state).toBe("active");
    expect(membership.role).toBe("case_manager");

    const listed = await app.inject({
      method: "GET",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().some((m: { id: string }) => m.id === membership.id)).toBe(true);

    // A bare guardian may never roster the team.
    const guardianAttempt = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(guardianAttempt.statusCode).toBe(403);

    // Roster a SECOND member (the provider) so revocation can be exercised
    // without removing the case manager's own authority mid-test — a
    // case_manager revoking their OWN last active membership legitimately
    // loses roster authority in the same call, which is correct but not
    // what this assertion is proving.
    const providerMembership = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(providerMembership.statusCode).toBe(201);
    const providerMembershipId = providerMembership.json().id as string;

    // Revocation requires the narrower case_manager/sped_lead/school_admin/
    // district_admin bar — the caseManager holds that sped_team_memberships
    // row (created above), so they may revoke SOMEONE ELSE'S membership.
    const revoked = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${providerMembershipId}`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { state: "revoked" },
    });
    expect(revoked.statusCode, revoked.body).toBe(200);
    expect(revoked.json().state).toBe("revoked");

    // Revoking an already-revoked row is a 409, never a silent no-op.
    const revokedAgain = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${providerMembershipId}`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { state: "revoked" },
    });
    expect(revokedAgain.statusCode).toBe(409);
  }, 30_000);

  it("denies a staff actor with no roster authority from revoking (provider without a case_manager/lead/admin relationship)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const planRes = await app.inject({
      method: "POST",
      url: "/api/iep/plans",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { learnerId: identity.learnerId },
    });
    const planId = planRes.json().id as string;

    const created = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(created.statusCode).toBe(201);
    const membershipId = created.json().id as string;

    // The provider holds ONLY a "service_provider"/"therapist" relationship
    // (via their district_therapist grant) — not case_manager/lead/admin.
    const denied = await app.inject({
      method: "PATCH",
      url: `/api/iep/team/${membershipId}`,
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: { state: "revoked" },
    });
    expect(denied.statusCode).toBe(403);
  }, 30_000);
});

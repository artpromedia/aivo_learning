process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("POST /api/iep/versions/:versionId/signatures — guardian-signing defect fix", () => {
  it("lets a bare guardian sign as parent_guardian (was a hard 403 before this fix); staff-role signing is unaffected", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { planId, versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);

    const versionBefore = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    const versionHash = versionBefore.json().contentHash as string;
    expect(versionHash).toBeTruthy();

    // THE FIX: a bare guardian relationship (learner.parentId) must be
    // accepted for a parent_guardian signer — never routed through
    // requireStaffOnLearner, which a guardian never satisfies.
    const guardianSigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: {
        signerRole: "parent_guardian",
        intent: "agreement",
        consentEstablishing: false,
        signedText: "I agree to this IEP as written.",
        signatureKind: "typed",
        typedName: "Test Guardian",
        versionHash,
      },
    });
    expect(guardianSigned.statusCode, guardianSigned.body).toBe(201);
    expect(guardianSigned.json().authorityBasis).toBe("verified guardian relationship");
    expect(guardianSigned.json().versionHash).toBe(versionHash);

    // A guardian attempting to sign under a STAFF role is still denied —
    // the fix narrows to the parent_guardian branch only.
    const guardianAsStaff = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "x", signatureKind: "typed", typedName: "x", versionHash },
    });
    expect(guardianAsStaff.statusCode).toBe(403);

    // Staff with NO matching active team membership is denied for lack of
    // signing AUTHORITY (not lack of staff relationship).
    const staffNoAuthority = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree.", signatureKind: "typed", typedName: "Test Case Manager", versionHash },
    });
    expect(staffNoAuthority.statusCode).toBe(403);
    expect(staffNoAuthority.json().code).toBe("no_signing_authority");

    // Roster the case manager onto the team (the real HTTP route, not SQL)
    // — then their case_manager signature succeeds, unaffected by the fix.
    const teamRes = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.caseManager.id, role: "case_manager", relationshipBasis: "assigned case manager", canApprove: true, signatureRequired: true },
    });
    expect(teamRes.statusCode).toBe(201);

    const staffSigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree as case manager.", signatureKind: "typed", typedName: "Test Case Manager", versionHash },
    });
    expect(staffSigned.statusCode, staffSigned.body).toBe(201);
    expect(staffSigned.json().authorityBasis).toBe("assigned case manager");

    // Stale hash is still a 409 for either signer kind.
    const stale = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { signerRole: "parent_guardian", intent: "agreement", signedText: "x", signatureKind: "typed", typedName: "x", versionHash: "stale-not-matching" },
    });
    expect(stale.statusCode).toBe(409);
  }, 30_000);
});

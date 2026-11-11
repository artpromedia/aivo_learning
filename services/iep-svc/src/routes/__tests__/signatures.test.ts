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

    // A classroom teacher (roster relationship, no team membership) never
    // reaches the signing-role check — the action policy refuses first.
    const teacherAttempt = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.teacher.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree.", signatureKind: "typed", typedName: "Test Teacher", versionHash },
    });
    expect(teacherAttempt.statusCode).toBe(403);
    expect(teacherAttempt.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // A NAMED team member (the provider, rostered by the case manager) who
    // holds no membership for the requested role is denied for lack of
    // signing AUTHORITY — a different, more specific refusal.
    const providerRoster = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { personId: identity.provider.id, role: "related_service_provider", relationshipBasis: "invited specialist" },
    });
    expect(providerRoster.statusCode, providerRoster.body).toBe(201);
    const staffNoAuthority = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree.", signatureKind: "typed", typedName: "Test Provider", versionHash },
    });
    expect(staffNoAuthority.statusCode).toBe(403);
    expect(staffNoAuthority.json().code).toBe("no_signing_authority");

    // The case manager's plan-specific membership (carried onto this plan
    // from the school-admin bootstrap) is the signing authority.

    const staffSigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree as case manager.", signatureKind: "typed", typedName: "Test Case Manager", versionHash },
    });
    expect(staffSigned.statusCode, staffSigned.body).toBe(201);
    expect(staffSigned.json().authorityBasis).toMatch(/carried_from_plan|assigned_by/);

    // Stale hash is still a 409 for either signer kind.
    const stale = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/signatures`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { signerRole: "parent_guardian", intent: "agreement", signedText: "x", signatureKind: "typed", typedName: "x", versionHash: "stale-not-matching" },
    });
    expect(stale.statusCode).toBe(409);
  }, 30_000);

  it("signing evidence is verified by the server: unverifiable methods are refused, a typed signature needs its typed name, and a caller's stepUpVerified claim is never stored as verification", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db, { app });
    const { versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);
    const version = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    const versionHash = version.json().contentHash as string;
    const sign = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: `/api/iep/versions/${versionId}/signatures`,
        headers: { authorization: `Bearer ${identity.caseManager.token}` },
        payload: { signerRole: "case_manager", intent: "agreement", signedText: "I agree as case manager.", versionHash, ...payload },
      });

    // A caller-supplied artifact / envelope id is not a signature this service can verify.
    for (const payload of [
      { signatureKind: "drawn", drawnSignatureDocumentId: crypto.randomUUID() },
      { signatureKind: "external_esign", externalEnvelopeId: "env-123" },
    ]) {
      const res = await sign(payload);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().code).toBe("signature_method_not_enabled");
    }
    const noName = await sign({ signatureKind: "typed" });
    expect(noName.statusCode, noName.body).toBe(400);
    expect(noName.json().code).toBe("signature_evidence_missing");
    const mixed = await sign({ signatureKind: "typed", typedName: "Test Case Manager", externalEnvelopeId: "env-123" });
    expect(mixed.statusCode, mixed.body).toBe(400);
    expect(mixed.json().code).toBe("signature_evidence_mismatch");

    const none = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/signatures`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(none.json()).toHaveLength(0);

    const signed = await sign({ signatureKind: "typed", typedName: "Test Case Manager", stepUpVerified: true });
    expect(signed.statusCode, signed.body).toBe(201);
    expect(signed.json().stepUpVerified).toBe(false);
    expect(signed.json().versionHash).toBe(versionHash);
  }, 30_000);
});

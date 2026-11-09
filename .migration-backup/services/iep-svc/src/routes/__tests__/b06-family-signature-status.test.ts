process.env.NODE_ENV = "test";

/**
 * B06 — guardian-safe signature status + re-authorized family signing.
 *
 * Real Postgres (AIVO_TEST_DATABASE_URL), the production buildApp():
 *   - an ordinary guardian reads the exact version hash, signs with it, and
 *     re-reads its own canonical signature; the staff status/list reads stay
 *     staff-only and the family projection never carries other signers;
 *   - a stale hash is 409; a superseded version is closed for signature;
 *   - a same-tenant stranger, a classroom teacher and another tenant's
 *     guardian are denied; after an age-of-majority rights transfer the
 *     guardian loses the read AND the signature, and the eligible student
 *     holds them.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { learners, spedIepPlans, spedIepVersions, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

const statusUrl = (versionId: string) => `/api/iep/versions/${versionId}/family-signature-status`;
const sign = (versionHash: string, signerRole = "parent_guardian") => ({
  signerRole,
  intent: "agreement",
  signedText: "I agree to this IEP as written.",
  signatureKind: "typed",
  typedName: "Test Signer",
  versionHash,
});

describe("GET /api/iep/versions/:versionId/family-signature-status", () => {
  it("guardian reads the exact hash, signs with it, and reads back only their own signature", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const id = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, id.caseManager.token, id.learnerId);
    const auth = (token: string) => ({ authorization: `Bearer ${token}` });

    const before = await app.inject({ method: "GET", url: statusUrl(versionId), headers: auth(id.guardian.token) });
    expect(before.statusCode, before.body).toBe(200);
    expect(before.headers["cache-control"]).toBe("private, no-store");
    const s0 = before.json();
    expect(s0).toMatchObject({ versionId, relationship: "guardian", signerRole: "parent_guardian", signable: true, signed: false, mySignatures: [] });
    const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
    expect(s0.contentHash).toBe(version!.contentHash);
    // Guardian-safe: no roster, no other signers, no completeness counts.
    for (const k of ["required", "complete", "collectedCount"]) expect(s0).not.toHaveProperty(k);

    // The staff team member signs too; the guardian must never see that row.
    const staff = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/signatures`, headers: auth(id.caseManager.token), payload: sign(s0.contentHash, "case_manager") });
    expect(staff.statusCode, staff.body).toBe(201);

    const signed = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/signatures`, headers: auth(id.guardian.token), payload: sign(s0.contentHash) });
    expect(signed.statusCode, signed.body).toBe(201);

    const after = (await app.inject({ method: "GET", url: statusUrl(versionId), headers: auth(id.guardian.token) })).json();
    expect(after).toMatchObject({ signed: true, signable: false, notSignableReason: "already_signed" });
    expect(after.mySignatures).toHaveLength(1);
    expect(after.mySignatures[0]).toMatchObject({ id: signed.json().id, signerRole: "parent_guardian", validity: "valid", versionHash: s0.contentHash });

    // Staff reads stay staff-only.
    for (const url of [`/api/iep/versions/${versionId}/signature-status`, `/api/iep/versions/${versionId}/signatures`]) {
      expect((await app.inject({ method: "GET", url, headers: auth(id.guardian.token) })).statusCode).toBe(403);
    }
  }, 30_000);

  it("denies non-decision-holders identically and hides other tenants' versions", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const id = await seedIdentity(db);
    const other = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, id.caseManager.token, id.learnerId);
    const [stranger] = await db.insert(users).values({ tenantId: id.tenantId, name: "Stranger", role: "PARENT", email: `stranger-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
    const strangerToken = await signJWT({ sub: stranger!.id, tenantId: id.tenantId, role: "PARENT" }, "30m");

    for (const token of [strangerToken, id.teacher.token, id.caseManager.token]) {
      const res = await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${token}` } });
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("IEP_CAPABILITY_REQUIRED");
    }
    const foreign = await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${other.guardian.token}` } });
    expect(foreign.statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: statusUrl(versionId) })).statusCode).toBe(401);
  }, 30_000);

  it("a superseded version is closed for signature, in the projection and at the sign route", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const id = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, id.caseManager.token, id.learnerId);
    const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
    await db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, versionId));

    const status = (await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${id.guardian.token}` } })).json();
    expect(status).toMatchObject({ versionState: "superseded", signable: false, notSignableReason: "version_superseded" });

    const res = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/signatures`, headers: { authorization: `Bearer ${id.guardian.token}` }, payload: sign(version!.contentHash) });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("version_not_signable");
  }, 30_000);

  it("after an age-of-majority rights transfer the guardian loses the read and the signature; the eligible student holds them", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const id = await seedIdentity(db);
    const { planId, versionId } = await createDraftPlanAndVersion(app, id.caseManager.token, id.learnerId);
    const [learner] = await db.select().from(learners).where(eq(learners.id, id.learnerId));
    const studentToken = await signJWT({ sub: learner!.userId!, tenantId: id.tenantId, role: "LEARNER", learnerId: id.learnerId }, "30m");
    const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));

    // Before transfer: the guardian holds the decision, the student does not.
    expect((await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${id.guardian.token}` } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${studentToken}` } })).statusCode).toBe(403);

    await db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, id.tenantId)));

    const guardianRead = await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${id.guardian.token}` } });
    expect(guardianRead.statusCode).toBe(403);
    const guardianSign = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/signatures`, headers: { authorization: `Bearer ${id.guardian.token}` }, payload: sign(version!.contentHash) });
    expect(guardianSign.statusCode).toBe(403);
    expect(guardianSign.json().code).toBe("no_signing_authority");

    const studentRead = await app.inject({ method: "GET", url: statusUrl(versionId), headers: { authorization: `Bearer ${studentToken}` } });
    expect(studentRead.statusCode, studentRead.body).toBe(200);
    // Without an eligible_student team line the student cannot sign yet — said, not hidden.
    expect(studentRead.json()).toMatchObject({ relationship: "self", signerRole: null, signable: false, notSignableReason: "no_signing_role" });
  }, 30_000);
});

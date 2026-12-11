import { and, eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { learners, spedIepPlans, spedIepVersions, spedOutbox, spedSignatures, spedTeamMemberships } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { __setStepUpVerifierForTests } from "../../lib/step-up.js";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null;
beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);
afterEach(() => __setStepUpVerifierForTests(null));

describe("IEP signature capture after external verification", () => {
  // Commit the competing write while identity verification is in flight.
  // No sleeps or mocked database. Each case uses its own learner and tenant.
  for (const [change, status, code] of [
    ["content edit", 409, "version_hash_mismatch"],
    ["supersession", 409, "version_not_signable"],
    ["rights transfer", 403, "no_signing_authority"],
    ["guardian removal", 403, "no_signing_authority"],
    ["team revocation", 403, "no_signing_authority"],
    ["unchanged", 201, null],
  ] as const) {
    it(`rechecks the signing decision after ${change}`, async (ctx) => {
      if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL is not set");
      const { db, app } = stack;
      const id = await seedIdentity(db);
      const planId = id.planId!;
      const versionId = await createDraftVersion(app, id.caseManager.token, planId);
      const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
      const staff = change === "team revocation";
      const signer = staff ? id.caseManager : id.guardian;
      let verified = false;
      __setStepUpVerifierForTests(async () => {
        switch (change) {
          case "content edit":
            await db.update(spedIepVersions).set({ contentHash: "a".repeat(64) }).where(eq(spedIepVersions.id, versionId));
            break;
          case "supersession":
            await db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, versionId));
            break;
          case "rights transfer":
            await db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(eq(spedIepPlans.id, planId));
            break;
          case "guardian removal":
            await db.update(learners).set({ parentId: id.teacher.id }).where(eq(learners.id, id.learnerId));
            break;
          case "team revocation":
            await db.update(spedTeamMemberships).set({ state: "revoked" }).where(and(
              eq(spedTeamMemberships.planId, planId),
              eq(spedTeamMemberships.personId, signer.id),
            ));
            break;
        }
        verified = true;
        return { status: "verified", jti: crypto.randomUUID() };
      });

      const response = await app.inject({
        method: "POST",
        url: `/api/iep/versions/${versionId}/signatures`,
        headers: { authorization: `Bearer ${signer.token}`, "x-step-up-token": "test-grant" },
        payload: {
          signerRole: staff ? "case_manager" : "parent_guardian",
          intent: "agreement",
          signedText: "I agree to this version.",
          signatureKind: "typed",
          typedName: "Test signer",
          versionHash: version!.contentHash,
        },
      });
      expect(verified).toBe(true);
      expect(response.statusCode, response.body).toBe(status);
      if (code) expect(response.json().code).toBe(code);
      const rows = await db.select().from(spedSignatures).where(eq(spedSignatures.versionId, versionId));
      const events = await db.select().from(spedOutbox).where(and(
        eq(spedOutbox.tenantId, id.tenantId),
        eq(spedOutbox.eventType, EVENTS.IEP_SIGNATURE_CAPTURED),
      ));
      expect(rows).toHaveLength(code ? 0 : 1);
      expect(events).toHaveLength(code ? 0 : 1);
      if (!code) expect(rows[0]).toMatchObject({ versionHash: version!.contentHash, stepUpVerified: true });
    }, 30_000);
  }
});

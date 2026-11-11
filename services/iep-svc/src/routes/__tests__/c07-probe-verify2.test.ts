/**
 * C07 verification round 2 — adversarial probes against the MOUNTED routes
 * on real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset).
 *
 *   R1. `linkedSignatureId` is a consent reference the DECISION route stores
 *       on `sped_consents`; it must resolve inside the consent's own tenant,
 *       learner, plan and version (the exact signature cited establishes
 *       consent for THIS record). A guardian's consent-establishing signature
 *       on a SIBLING's plan, and one on the learner's OTHER plan/version, must
 *       be refused (400), writing nothing.
 *   R2. Apply-time is check-and-act: a revoke that lands between the saga's
 *       chain check (`resolveChainContext`) and its apply transaction must not
 *       leave the recommendation `applied` on a `revoked` consent.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  learners,
  spedApplySagas,
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedMeetings,
  spedNotices,
  spedPriorWrittenNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  spedSignatures,
  spedTeamMemberships,
  users,
} from "@aivo/db";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { computeRequiredChain } from "../../domain/recommendations.js";
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function insertGuardianConsentSignature(
  s: TestStack,
  scope: { tenantId: string; schoolId: string; learnerId: string; planId: string; versionId: string; signerId: string },
): Promise<string> {
  const [version] = await s.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, scope.versionId));
  const [row] = await s.db
    .insert(spedSignatures)
    .values({
      tenantId: scope.tenantId,
      districtId: scope.tenantId,
      schoolId: scope.schoolId,
      learnerId: scope.learnerId,
      planId: scope.planId,
      versionId: scope.versionId,
      versionHash: version!.contentHash,
      signerPersonId: scope.signerId,
      signerRole: "parent_guardian",
      authorityBasis: "verified guardian relationship",
      intent: "consent",
      consentEstablishing: true,
      signedText: "I give my informed consent to the change described in this document.",
      signatureKind: "typed",
      typedName: "Test Guardian",
      signedAt: new Date(),
      validity: "valid",
      createdBy: scope.signerId,
      source: "human_entry",
    })
    .returning({ id: spedSignatures.id });
  return row!.id;
}

describe("C07 probe (verify 2) — every consent reference, including the decision's linked signature, binds to the authorized learner's own record", () => {
  it("R1: a guardian's consent-establishing signature on a SIBLING's plan, or on the learner's OTHER plan/version, cannot be cited to establish THIS consent", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const planA = identity.planId!;
    const versionA1 = await createDraftVersion(s.app, identity.caseManager.token, planA);
    const other = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);

    // Sibling B under the SAME guardian, same tenant, with a plan + draft.
    const [siblingUser] = await s.db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Probe Sibling (user)", role: "LEARNER", email: `sibling-${crypto.randomUUID()}@test.local`, emailVerified: true })
      .returning();
    const [sibling] = await s.db
      .insert(learners)
      .values({ tenantId: identity.tenantId, userId: siblingUser!.id, parentId: identity.guardian.id, name: "Probe Sibling", gradeLevel: "3", schoolId: identity.schoolId })
      .returning();
    const [planB] = await s.db
      .insert(spedIepPlans)
      .values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, lifecycleState: "evidence_collecting", createdBy: identity.caseManager.id, source: "human_entry" })
      .returning();
    const [versionB1] = await s.db
      .insert(spedIepVersions)
      .values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, planId: planB!.id, versionNumber: 1, state: "draft", contentHash: `sha256:${crypto.randomUUID()}`, reason: "initial", createdBy: identity.caseManager.id, source: "human_entry" })
      .returning();

    const siblingSignature = await insertGuardianConsentSignature(s, { tenantId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, planId: planB!.id, versionId: versionB1!.id, signerId: identity.guardian.id });
    const otherPlanSignature = await insertGuardianConsentSignature(s, { tenantId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId: other.planId, versionId: other.versionId, signerId: identity.guardian.id });

    const outcomes: Record<string, { status: number; code?: string; state: string; linkedSignatureId: string | null }> = {};
    for (const [label, signatureId] of [
      ["siblingPlanSignature", siblingSignature],
      ["ownOtherPlanSignature", otherPlanSignature],
    ] as const) {
      // A fresh pending consent of learner A, bound to plan A / v1, per case.
      const requested = await s.app.inject({
        method: "POST",
        url: `/api/iep/learners/${identity.learnerId}/consents`,
        headers: auth(identity.caseManager.token),
        payload: { kind: "amendment", consentText: "Consent to the human-authored amendment of plan A, version 1.", planId: planA, versionId: versionA1 },
      });
      expect(requested.statusCode, requested.body).toBe(201);
      const consentId = requested.json().id as string;
      const decided = await s.app.inject({
        method: "POST",
        url: `/api/iep/consents/${consentId}/decision`,
        headers: auth(identity.guardian.token),
        payload: { decision: "granted", linkedSignatureId: signatureId },
      });
      const [row] = await s.db.select({ state: spedConsents.state, linkedSignatureId: spedConsents.linkedSignatureId }).from(spedConsents).where(eq(spedConsents.id, consentId));
      outcomes[label] = { status: decided.statusCode, code: decided.json().code, state: row!.state, linkedSignatureId: row!.linkedSignatureId };
    }
    // Requirement: both citations are refused (400), the consent stays pending and cites no signature.
    expect(outcomes).toEqual({
      siblingPlanSignature: { status: 400, code: expect.any(String), state: "pending", linkedSignatureId: null },
      ownOtherPlanSignature: { status: 400, code: expect.any(String), state: "pending", linkedSignatureId: null },
    });
  }, 60_000);
});

/** A decided (approved) MATERIAL recommendation on the seeded learner's plan whose chain lacks only the parent consent — no re-signature required. */
async function seedApplyReadyRecommendation(s: TestStack, identity: SeededIdentity) {
  const planId = identity.planId!;
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId };
  // No required re-signers: the saga activates right after create_amendment.
  await s.db.update(spedTeamMemberships).set({ signatureRequired: false }).where(eq(spedTeamMemberships.planId, planId));

  const versionId = crypto.randomUUID();
  await s.db.insert(spedIepVersions).values({ ...scope, id: versionId, planId, versionNumber: 1, state: "active", contentHash: "pending", reason: "initial", activatedAt: new Date(), createdBy: identity.caseManager.id, source: "human_entry" });
  const baseHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash: baseHash }).where(eq(spedIepVersions.id, versionId));
  await s.db.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, planId));

  const [recommendation] = await s.db
    .insert(spedRecommendations)
    .values({
      ...scope,
      planId,
      baseVersionId: versionId,
      baseVersionHash: baseHash,
      origin: "team_member",
      title: "Amend supports",
      rationale: "Recent evidence supports it",
      evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
      sufficiency: "Sufficient evidence per the case manager's review.",
      materiality: "material",
      // A modification, not an accommodation: activation (`lib/activation.ts`) refuses an amendment whose
      // new accommodation has no implementer assigned, and this fixture exercises the apply path, not duty assignment.
      patches: [{ kind: "add_modification", modification: { name: "Shortened assignments", description: "Seat near the front of the room.", curriculumImpact: "Reduced item count; same standards.", settings: ["general education classroom"], evidence: [] } }],
      impact: "Environmental accommodation.",
      requiredChain: computeRequiredChain("material", { staffApproved: false, meetingHeldOrWrittenAgreement: false, priorWrittenNoticeIssued: false, parentConsentGranted: false, signaturesComplete: false, parentNotified: false }),
      state: "decided",
      idempotencyKey: crypto.randomUUID(),
      createdBy: identity.caseManager.id,
    })
    .returning();
  await s.db.insert(spedRecommendationDecisions).values({ ...scope, recommendationId: recommendation!.id, outcome: "approved", decidedBy: identity.caseManager.id, decidedByRole: "case_manager", authorityBasis: "sped_team_memberships:test", reason: "Reasonable change.", decidedAt: new Date(), createdBy: identity.caseManager.id });
  const [pwnNotice] = await s.db
    .insert(spedNotices)
    .values({ ...scope, planId, noticeType: "prior_written_notice", linkedRecommendationId: recommendation!.id, deliveryState: "issued", issuedAt: new Date(), createdBy: identity.caseManager.id })
    .returning();
  await s.db.insert(spedPriorWrittenNotices).values({ ...scope, noticeId: pwnNotice!.id, planId, linkedRecommendationId: recommendation!.id, actionKind: "proposed", actionDescription: "Add an accommodation", explanation: "Evidence supports the change.", proceduralSafeguardsStatement: "Safeguards were provided.", issuingAgency: "Test District", authorId: identity.caseManager.id, createdBy: identity.caseManager.id });
  await s.db.insert(spedMeetings).values({ ...scope, planId, meetingType: "amendment", purpose: "Amendment discussion", timezone: "UTC", status: "held", linkedRecommendationId: recommendation!.id, createdBy: identity.caseManager.id });

  const [consent] = await s.db
    .insert(spedConsents)
    .values({ ...scope, planId, versionId, versionContentHash: baseHash, linkedRecommendationId: recommendation!.id, kind: "amendment", state: "pending", consentText: "We consent to the described amendment.", requestedAt: new Date(), requestedBy: identity.caseManager.id, createdBy: identity.caseManager.id })
    .returning({ id: spedConsents.id });
  return { planId, versionId, recommendationId: recommendation!.id, consentId: consent!.id };
}

async function snapshot(s: TestStack, f: { recommendationId: string; consentId: string }) {
  const [rec] = await s.db.select({ state: spedRecommendations.state }).from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendationId));
  const [consent] = await s.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, f.consentId));
  const sagas = await s.db.select({ state: spedApplySagas.state }).from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendationId));
  return { recommendation: rec!.state, consent: consent!.state, sagas: sagas.map((r) => r.state).sort() };
}

describe("C07 probe (verify 2) — applying the request re-verifies the consent inside the apply transaction", () => {
  it("R2: a revoke landing between the saga's chain check and its apply transaction must not leave the change applied on a revoked consent", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;

    // Control: the same fixture, grant only → the saga applies the change.
    const controlIdentity = await seedIdentity(s.db);
    const control = await seedApplyReadyRecommendation(s, controlIdentity);
    const controlGrant = await s.app.inject({ method: "POST", url: `/api/iep/consents/${control.consentId}/decision`, headers: auth(controlIdentity.guardian.token), payload: { decision: "granted" } });
    expect(controlGrant.statusCode, controlGrant.body).toBe(200);
    expect(await snapshot(s, control)).toEqual({ recommendation: "applied", consent: "granted", sagas: ["completed"] });

    // The race: the saga's apply transaction is held at its first write (the
    // saga head INSERT) while the family's revoke commits through the route.
    const identity = await seedIdentity(s.db);
    const f = await seedApplyReadyRecommendation(s, identity);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let lockTaken!: () => void;
    const locked = new Promise<void>((resolve) => (lockTaken = resolve));
    const gate = s.db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE "sped_apply_sagas" IN EXCLUSIVE MODE`);
      lockTaken();
      await held;
    });
    await locked;

    const grant = s.app.inject({ method: "POST", url: `/api/iep/consents/${f.consentId}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted" } });
    // Wait until the saga is blocked on its INSERT (chain check already passed on the granted consent).
    let blocked = false;
    for (let i = 0; i < 100 && !blocked; i += 1) {
      const rows = await s.db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE '%sped_apply_sagas%'`);
      blocked = Number((rows as unknown as { n: number }[])[0]?.n ?? 0) > 0;
      if (!blocked) await new Promise((r) => setTimeout(r, 50));
    }
    expect(blocked, "saga apply transaction did not block on the held table lock").toBe(true);
    const whileHeld = await snapshot(s, f);
    expect(whileHeld).toEqual({ recommendation: "decided", consent: "granted", sagas: [] });

    const revoked = await s.app.inject({ method: "POST", url: `/api/iep/consents/${f.consentId}/revoke`, headers: auth(identity.guardian.token), payload: { reason: "We withdraw our consent." } });
    expect(revoked.statusCode, revoked.body).toBe(200);

    release();
    await gate;
    const grantResult = await grant;
    expect(grantResult.statusCode, grantResult.body).toBe(200);

    const after = await snapshot(s, f);
    // Requirement: the change is NOT applied on a revoked consent (the saga must
    // re-verify the consent under a lock inside its transaction, or not start).
    expect(after).toEqual({ recommendation: "decided", consent: "revoked", sagas: [] });
  }, 90_000);
});

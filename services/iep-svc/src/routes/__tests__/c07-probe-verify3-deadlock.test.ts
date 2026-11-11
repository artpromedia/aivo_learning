/**
 * C07 verification round 3 — lock-order probe (real Postgres, skip cleanly
 * when `AIVO_TEST_DATABASE_URL` is unset).
 *
 *   R3. The decision route locks consent (FOR UPDATE) → the learner's plan
 *       rows (FOR SHARE) → the bound version row (FOR SHARE). The apply saga
 *       locks the linked consent (FOR SHARE) and then, in `activateVersion`,
 *       UPDATEs the base version (→ superseded) BEFORE it UPDATEs the plan
 *       row. Two concurrent guardian actions on the SAME learner — granting
 *       consent Y (whose saga applies) while granting consent X bound to the
 *       same base version — therefore take plan/version in opposite orders.
 *       The saga is held (by a temporary trigger on the base version's
 *       "superseded" update) right after it locked the base version and
 *       before it touches the plan; the decision on X then holds the plan
 *       FOR SHARE and waits on the base version; releasing the saga makes it
 *       wait on the plan → Postgres detects a deadlock and aborts one side.
 *       Requirement: both requests complete without a deadlock (the saga
 *       applies, the grant on X is answered 200 or a clean 409).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  spedApplySagas,
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedMeetings,
  spedNotices,
  spedPriorWrittenNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  spedTeamMemberships,
} from "@aivo/db";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { computeRequiredChain } from "../../domain/recommendations.js";
import { seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const PROBE_LOCK_KEY = 20260307;

/** Same fixture as the round-2 probe: a decided MATERIAL recommendation whose chain lacks only the parent consent and needs no re-signature. */
async function seedApplyReadyRecommendation(s: TestStack, identity: SeededIdentity) {
  const planId = identity.planId!;
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId };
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
  const [pwnNotice] = await s.db.insert(spedNotices).values({ ...scope, planId, noticeType: "prior_written_notice", linkedRecommendationId: recommendation!.id, deliveryState: "issued", issuedAt: new Date(), createdBy: identity.caseManager.id }).returning();
  await s.db.insert(spedPriorWrittenNotices).values({ ...scope, noticeId: pwnNotice!.id, planId, linkedRecommendationId: recommendation!.id, actionKind: "proposed", actionDescription: "Add an accommodation", explanation: "Evidence supports the change.", proceduralSafeguardsStatement: "Safeguards were provided.", issuingAgency: "Test District", authorId: identity.caseManager.id, createdBy: identity.caseManager.id });
  await s.db.insert(spedMeetings).values({ ...scope, planId, meetingType: "amendment", purpose: "Amendment discussion", timezone: "UTC", status: "held", linkedRecommendationId: recommendation!.id, createdBy: identity.caseManager.id });
  const [consent] = await s.db
    .insert(spedConsents)
    .values({ ...scope, planId, versionId, versionContentHash: baseHash, linkedRecommendationId: recommendation!.id, kind: "amendment", state: "pending", consentText: "We consent to the described amendment.", requestedAt: new Date(), requestedBy: identity.caseManager.id, createdBy: identity.caseManager.id })
    .returning({ id: spedConsents.id });
  return { planId, versionId, recommendationId: recommendation!.id, consentId: consent!.id };
}

async function waitFor(s: TestStack, predicate: () => Promise<boolean>, label: string): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for: ${label}`);
}

/** Lock waits in THIS database only — pg_stat_activity is cluster-wide (see c07-probe-verify4.test.ts). */
async function countWaiting(s: TestStack, where: string): Promise<number> {
  const rows = await s.db.execute(sql.raw(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND ${where}`));
  return Number((rows as unknown as { n: number }[])[0]?.n ?? 0);
}

describe("C07 probe (verify 3) — the apply saga and the decision route take plan/version locks in a consistent order", () => {
  it("R3: granting consent Y (saga applies) concurrently with granting consent X bound to the same base version must not deadlock (no 500, no durable failed saga)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const f = await seedApplyReadyRecommendation(s, identity);

    // Consent X: another pending consent of the same learner bound to plan P / base version B (a human-authored amendment request).
    const requestedX = await s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/consents`, headers: auth(identity.caseManager.token), payload: { kind: "amendment", consentText: "Consent to a human-authored amendment of the current version.", planId: f.planId, versionId: f.versionId } });
    expect(requestedX.statusCode, requestedX.body).toBe(201);
    const consentX = requestedX.json().id as string;

    // Temporary trigger: the saga's `UPDATE sped_iep_versions SET state='superseded'` on B blocks on an advisory lock this test holds.
    await s.db.execute(sql.raw(`CREATE OR REPLACE FUNCTION c07_probe_block_${PROBE_LOCK_KEY}() RETURNS trigger AS $$ BEGIN PERFORM pg_advisory_xact_lock(${PROBE_LOCK_KEY}); RETURN NEW; END $$ LANGUAGE plpgsql`));
    await s.db.execute(sql.raw(`CREATE TRIGGER c07_probe_block_trg AFTER UPDATE OF state ON sped_iep_versions FOR EACH ROW WHEN (NEW.state = 'superseded' AND NEW.id = '${f.versionId}'::uuid) EXECUTE FUNCTION c07_probe_block_${PROBE_LOCK_KEY}()`));
    let releaseHold!: () => void;
    const held = new Promise<void>((resolve) => (releaseHold = resolve));
    let lockTaken!: () => void;
    const locked = new Promise<void>((resolve) => (lockTaken = resolve));
    const holder = s.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${PROBE_LOCK_KEY})`);
      lockTaken();
      await held;
    });
    await locked;

    let outcome: Record<string, unknown> = {};
    try {
      // Grant Y: the decision commits, the saga starts and is held right after it locked/updated base version B (before it touches plan P).
      const grantY = s.app.inject({ method: "POST", url: `/api/iep/consents/${f.consentId}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted" } });
      await waitFor(s, async () => (await countWaiting(s, `wait_event = 'advisory'`)) > 0, "saga blocked at the base-version update");

      // Grant X: consent X FOR UPDATE → plan P FOR SHARE → base version B FOR SHARE (waits on the saga's row lock on B).
      const grantX = s.app.inject({ method: "POST", url: `/api/iep/consents/${consentX}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted" } });
      await waitFor(s, async () => (await countWaiting(s, `wait_event IN ('transactionid','tuple') AND query ILIKE '%sped_iep_versions%' AND query ILIKE '%share%'`)) > 0, "decision on X blocked on the base version row");

      // Release the saga: it now UPDATEs plan P, which the decision on X holds FOR SHARE → cycle.
      releaseHold();
      await holder;
      const [resY, resX] = await Promise.all([grantY, grantX]);

      const [rec] = await s.db.select({ state: spedRecommendations.state }).from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendationId));
      const sagas = await s.db.select({ state: spedApplySagas.state, error: spedApplySagas.error }).from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendationId));
      const [rowX] = await s.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, consentX));
      outcome = {
        grantY: resY.statusCode,
        grantX: resX.statusCode,
        grantXAnswered: resX.statusCode === 200 || resX.statusCode === 409,
        grantXBody: resX.statusCode >= 500 ? resX.body : undefined,
        recommendation: rec!.state,
        sagas: sagas.map((r) => ({ state: r.state, deadlock: /deadlock/i.test(r.error ?? "") })),
        consentX: rowX!.state,
      };
    } finally {
      releaseHold();
      await holder.catch(() => undefined);
      await s.db.execute(sql.raw(`DROP TRIGGER IF EXISTS c07_probe_block_trg ON sped_iep_versions`));
      await s.db.execute(sql.raw(`DROP FUNCTION IF EXISTS c07_probe_block_${PROBE_LOCK_KEY}()`));
    }
    // Requirement: no deadlock — the saga applied (Y granted, recommendation applied, one completed saga) and the
    // decision on X was answered (200, or a clean 409 CONSENT_BINDING_STALE now that B is superseded) — never a 500,
    // never a durable `failed` saga bound to the decision.
    expect(outcome).toEqual({
      grantY: 200,
      grantX: expect.any(Number),
      grantXAnswered: true,
      grantXBody: undefined,
      recommendation: "applied",
      sagas: [{ state: "completed", deadlock: false }],
      consentX: expect.any(String),
    });
  }, 90_000);
});

/**
 * `retriggerPlanSagas` integration test — real Postgres 16, same
 * skip-cleanly-without-Docker/DB convention as
 * `packages/db/src/__tests__/schema-migration-parity.test.ts`
 * (`AIVO_TEST_DATABASE_URL`). This is the ONE DB-backed test in this
 * service; every other test in the suite is a pure-domain unit test —
 * proving the saga RE-TRIGGER wiring (wave-3 item 2) needs the real apply-
 * saga executors (`lib/apply-saga-executors.ts`), which write typed child
 * rows and recompute a content hash, so a fake query-builder mock would not
 * exercise the actual regression this test guards.
 */
import { beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  spedModifications,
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
  type Database,
} from "@aivo/db";
import { resolveChainContext, retriggerPlanSagas } from "./apply-saga-runner.js";
import { computeVersionContentHash } from "./version-content.js";
import { withLegacyForeignConsent } from "../routes/__tests__/legacy-consent-fixture.js";
import { computeRequiredChain } from "../domain/recommendations.js";

let db: Database | null = null;
let skipReason = "";

/**
 * Applies the full journaled migration set to `url` by shelling out to
 * `@aivo/db`'s own `db:migrate` script — reuses that package's `postgres` /
 * `drizzle-orm/postgres-js/migrator` dependencies rather than adding them
 * to this service directly for one test file.
 */
function migrateTestDatabase(url: string): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

beforeAll(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
    return;
  }
  migrateTestDatabase(url);
  db = createDb(url);
}, 120_000);

describe("retriggerPlanSagas", () => {
  it("does not start a saga while the minor chain's parent-notification step is outstanding, then starts and completes it once an issued linked notice satisfies that step", async (ctx) => {
    if (!db) return ctx.skip(skipReason);

    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();

    const [plan] = await db
      .insert(spedIepPlans)
      .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
      .returning();

    const versionId = crypto.randomUUID();
    await db.insert(spedIepVersions).values({
      id: versionId,
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "active",
      contentHash: "pending",
      reason: "initial",
      activatedAt: new Date(),
      createdBy: actorId,
    });
    const baseHash = await computeVersionContentHash(db, versionId);
    await db.update(spedIepVersions).set({ contentHash: baseHash }).where(eq(spedIepVersions.id, versionId));
    await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, plan!.id));

    const [recommendation] = await db
      .insert(spedRecommendations)
      .values({
        tenantId,
        districtId,
        schoolId,
        learnerId,
        planId: plan!.id,
        baseVersionId: versionId,
        baseVersionHash: baseHash,
        origin: "team_member",
        title: "Add a preferential-seating accommodation",
        rationale: "Recent classroom evidence supports it",
        evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        sufficiency: "Sufficient evidence per the case manager's review.",
        materiality: "minor",
        patches: [
          {
            kind: "add_modification",
            modification: {
              name: "Preferential seating",
              description: "Seat near the front of the room, away from high-traffic areas.",
              curriculumImpact: "Reduced item count; same standards.",
              settings: ["general education classroom"],
              evidence: [],
            },
          },
        ],
        impact: "Low-friction environmental accommodation.",
        state: "decided",
        idempotencyKey: crypto.randomUUID(),
        createdBy: actorId,
      })
      .returning();

    await db.insert(spedRecommendationDecisions).values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      recommendationId: recommendation!.id,
      outcome: "approved",
      decidedBy: actorId,
      decidedByRole: "case_manager",
      authorityBasis: "sped_team_memberships:test",
      reason: "Reasonable, low-impact change.",
      decidedAt: new Date(),
      createdBy: actorId,
    });

    // 1. Chain incomplete (no notice yet) — re-trigger must not start a saga.
    const first = await retriggerPlanSagas(db, plan!.id);
    expect(first.started).toEqual([]);
    expect(first.resumed).toEqual([]);
    const sagasBefore = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, recommendation!.id));
    expect(sagasBefore).toHaveLength(0);

    // 2. Issue the notice that completes the minor chain's ONLY remaining step.
    await db.insert(spedNotices).values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      noticeType: "meeting_notice",
      linkedRecommendationId: recommendation!.id,
      deliveryState: "issued",
      issuedAt: new Date(),
      createdBy: actorId,
    });

    // 3. Re-trigger again — the chain is now complete, so the saga starts
    // AND (minor changes skip re-signature) completes in the same call.
    const second = await retriggerPlanSagas(db, plan!.id);
    expect(second.started).toHaveLength(1);

    const [decided] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, recommendation!.id));
    expect(decided!.state).toBe("applied");

    const [saga] = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, recommendation!.id));
    expect(saga!.state).toBe("completed");
    expect(saga!.resultingVersionId).toBeTruthy();

    const [newVersion] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, saga!.resultingVersionId!));
    expect(newVersion!.state).toBe("active");
    expect(newVersion!.versionNumber).toBe(2);

    const [oldVersion] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
    expect(oldVersion!.state).toBe("superseded");

    const newModifications = await db.select().from(spedModifications).where(and(eq(spedModifications.versionId, saga!.resultingVersionId!), eq(spedModifications.name, "Preferential seating")));
    expect(newModifications).toHaveLength(1);

    // A third call is a no-op — the recommendation is already applied, so
    // there is nothing left to (re-)start.
    const third = await retriggerPlanSagas(db, plan!.id);
    expect(third.started).toEqual([]);
    expect(third.resumed).toEqual([]);
  }, 30_000);

  /** Plan + active hashed version + decided recommendation fixture (F11 tests). */
  async function seedDecidedRecommendation(opts: {
    materiality: "material" | "minor";
    accommodationName?: string;
    signatureRequired?: boolean;
  }) {
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();

    const [plan] = await db!
      .insert(spedIepPlans)
      .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
      .returning();
    const versionId = crypto.randomUUID();
    await db!.insert(spedIepVersions).values({
      id: versionId,
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "active",
      contentHash: "pending",
      reason: "initial",
      activatedAt: new Date(),
      createdBy: actorId,
    });
    const baseHash = await computeVersionContentHash(db!, versionId);
    await db!.update(spedIepVersions).set({ contentHash: baseHash }).where(eq(spedIepVersions.id, versionId));
    await db!.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, plan!.id));

    if (opts.signatureRequired) {
      await db!.insert(spedTeamMemberships).values({
        tenantId,
        districtId,
        schoolId,
        learnerId,
        planId: plan!.id,
        personId: actorId,
        role: "case_manager",
        relationshipBasis: "assigned_by:school_admin (test fixture)",
        canReview: true,
        canApprove: true,
        signatureRequired: true,
        effectiveAt: new Date(),
        state: "active",
        createdBy: actorId,
      });
    }

    const [recommendation] = await db!
      .insert(spedRecommendations)
      .values({
        tenantId,
        districtId,
        schoolId,
        learnerId,
        planId: plan!.id,
        baseVersionId: versionId,
        baseVersionHash: baseHash,
        origin: "team_member",
        title: "Amend supports",
        rationale: "Recent evidence supports it",
        evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        sufficiency: "Sufficient evidence per the case manager's review.",
        materiality: opts.materiality,
        patches: [
          {
            kind: "add_modification",
            modification: {
              name: opts.accommodationName ?? "Preferential seating",
              description: "Seat near the front of the room.",
              curriculumImpact: "Reduced item count; same standards.",
              settings: ["general education classroom"],
              evidence: [],
            },
          },
        ],
        impact: "Environmental accommodation.",
        // Real rows always carry the server-computed chain (created via
        // createRecommendationRecord); the fixture mirrors that.
        requiredChain: computeRequiredChain(opts.materiality, {
          staffApproved: false,
          meetingHeldOrWrittenAgreement: false,
          priorWrittenNoticeIssued: false,
          parentConsentGranted: false,
          signaturesComplete: false,
          parentNotified: false,
        }),
        state: "decided",
        idempotencyKey: crypto.randomUUID(),
        createdBy: actorId,
      })
      .returning();

    const [decision] = await db!
      .insert(spedRecommendationDecisions)
      .values({
        tenantId,
        districtId,
        schoolId,
        learnerId,
        recommendationId: recommendation!.id,
        outcome: "approved",
        decidedBy: actorId,
        decidedByRole: "case_manager",
        authorityBasis: "sped_team_memberships:test",
        reason: "Reasonable change.",
        decidedAt: new Date(),
        createdBy: actorId,
      })
      .returning();

    const scope = { tenantId, districtId, schoolId, learnerId };
    return { ...scope, actorId, plan: plan!, versionId, baseHash, recommendation: recommendation!, decision: decision! };
  }

  it("binds the material chain to the EXACT recommendation + base version: unrelated plan-level meeting/consent never authorize it; withdrawal mid-flow blocks the start", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedDecidedRecommendation({ materiality: "material", signatureRequired: true });
    const meetingBase = {
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: f.learnerId,
      planId: f.plan.id,
      meetingType: "amendment",
      purpose: "Amendment discussion",
      timezone: "UTC",
      status: "held",
      createdBy: f.actorId,
    };
    const consentBase = {
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: f.learnerId,
      planId: f.plan.id,
      kind: "amendment",
      consentText: "We consent to the described amendment.",
      requestedAt: new Date(),
      requestedBy: f.actorId,
      createdBy: f.actorId,
    };

    // PWN is already binding-aware (wave 3): a linked, issued PWN exists the
    // whole time — the steps under test are the meeting and the consent.
    const [pwnNotice] = await db
      .insert(spedNotices)
      .values({
        tenantId: f.tenantId,
        districtId: f.districtId,
        schoolId: f.schoolId,
        learnerId: f.learnerId,
        planId: f.plan.id,
        noticeType: "prior_written_notice",
        linkedRecommendationId: f.recommendation.id,
        deliveryState: "issued",
        issuedAt: new Date(),
        createdBy: f.actorId,
      })
      .returning();
    await db.insert(spedPriorWrittenNotices).values({
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: f.learnerId,
      noticeId: pwnNotice!.id,
      planId: f.plan.id,
      linkedRecommendationId: f.recommendation.id,
      actionKind: "proposed",
      actionDescription: "Add an accommodation",
      explanation: "Evidence supports the change.",
      proceduralSafeguardsStatement: "Safeguards were provided.",
      issuingAgency: "Test District",
      authorId: f.actorId,
      createdBy: f.actorId,
    });

    // 1. PRIOR UNRELATED PAPERWORK: a held plan-level amendment meeting and
    // a granted plan-level amendment consent, neither bound to this
    // recommendation — the chain must stay outstanding.
    await db.insert(spedMeetings).values({ ...meetingBase });
    await db.insert(spedConsents).values({ ...consentBase, state: "granted", decidedByPersonId: f.actorId, decidedAt: new Date() });
    const unbound = await retriggerPlanSagas(db, f.plan.id);
    expect(unbound.started).toEqual([]);
    expect(await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id))).toHaveLength(0);

    // 2. Meeting now bound; consent bound but to a DIFFERENT version than
    // the recommendation's base — still blocked. The other version is a REAL
    // later draft of the same plan: since 0285 (C07) a consent's version
    // must be of its own plan structurally, so a made-up id would be
    // unstorable, not merely non-matching.
    await db.insert(spedMeetings).values({ ...meetingBase, linkedRecommendationId: f.recommendation.id });
    const [laterDraft] = await db
      .insert(spedIepVersions)
      .values({
        tenantId: f.tenantId,
        districtId: f.districtId,
        schoolId: f.schoolId,
        learnerId: f.learnerId,
        planId: f.plan.id,
        versionNumber: 2,
        state: "draft",
        contentHash: `sha256:${crypto.randomUUID()}`,
        reason: "amendment",
        createdBy: f.actorId,
      })
      .returning({ id: spedIepVersions.id });
    await db.insert(spedConsents).values({
      ...consentBase,
      linkedRecommendationId: f.recommendation.id,
      versionId: laterDraft!.id,
      state: "granted",
      decidedByPersonId: f.actorId,
      decidedAt: new Date(),
    });
    const wrongVersion = await retriggerPlanSagas(db, f.plan.id);
    expect(wrongVersion.started).toEqual([]);

    // 3. Fully bound consent (exact recommendation + exact base version),
    // granted then REVOKED before the saga ever starts — withdrawal is
    // honored: the chain is not complete, nothing starts.
    const [boundConsent] = await db
      .insert(spedConsents)
      .values({
        ...consentBase,
        requestedAt: new Date(Date.now() + 1000),
        linkedRecommendationId: f.recommendation.id,
        versionId: f.versionId,
        state: "revoked",
        decidedByPersonId: f.actorId,
        decidedAt: new Date(),
        revokedAt: new Date(),
        revocationReason: "Family withdrew permission.",
      })
      .returning();
    const withdrawn = await retriggerPlanSagas(db, f.plan.id);
    expect(withdrawn.started).toEqual([]);
    expect(await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id))).toHaveLength(0);

    // 4. The family re-grants the SAME bound consent — the chain completes,
    // the saga starts and parks at signature_wait (a required signer exists).
    await db.update(spedConsents).set({ state: "granted", revokedAt: null, revocationReason: null }).where(eq(spedConsents.id, boundConsent!.id));
    const started = await retriggerPlanSagas(db, f.plan.id);
    expect(started.started).toHaveLength(1);
    const [saga] = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id));
    expect(saga!.state).toBe("waiting_signatures");
    expect(saga!.resultingVersionId).toBeTruthy();
  }, 30_000);

  it("leaves no orphaned 'running' saga when the apply transaction aborts: a durable 'failed' row is written and bound to the decision", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    // Passes contract validation (no max length on the draft name) but
    // violates sped_modifications.name varchar(200) INSIDE the apply tx —
    // the Postgres error aborts the transaction mid-saga (22001 then 25P02
    // on the journal write), which used to strand a pre-tx 'running' row.
    const f = await seedDecidedRecommendation({ materiality: "minor", accommodationName: "x".repeat(300) });
    await db.insert(spedNotices).values({
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: f.learnerId,
      planId: f.plan.id,
      noticeType: "meeting_notice",
      linkedRecommendationId: f.recommendation.id,
      deliveryState: "issued",
      issuedAt: new Date(),
      createdBy: f.actorId,
    });

    const result = await retriggerPlanSagas(db, f.plan.id);
    expect(result.started).toEqual([]);

    const sagas = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id));
    expect(sagas).toHaveLength(1);
    expect(sagas[0]!.state).toBe("failed");
    expect(sagas[0]!.error).toBeTruthy();
    expect(sagas[0]!.failedAt).toBeTruthy();

    const [decision] = await db.select().from(spedRecommendationDecisions).where(eq(spedRecommendationDecisions.id, f.decision.id));
    expect(decision!.applySagaId).toBe(sagas[0]!.id);

    // The recommendation was NOT laundered into applied, and a second
    // re-trigger does not start a duplicate run (the applySagaId guard
    // holds) — retry after a failure is the operator's explicit call.
    const [rec] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendation.id));
    expect(rec!.state).toBe("decided");
    const again = await retriggerPlanSagas(db, f.plan.id);
    expect(again.started).toEqual([]);
    expect(await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id))).toHaveLength(1);
  }, 30_000);
  it("apply-time re-verifies the parent consent through the canonical resolver: a legacy granted row of ANOTHER learner carrying this plan's id never satisfies the step, nor does an own row whose pinned content drifted; the exact own consent does, and stays satisfied on the applied record", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedDecidedRecommendation({ materiality: "material", signatureRequired: false });
    const [pwnNotice] = await db
      .insert(spedNotices)
      .values({ tenantId: f.tenantId, districtId: f.districtId, schoolId: f.schoolId, learnerId: f.learnerId, planId: f.plan.id, noticeType: "prior_written_notice", linkedRecommendationId: f.recommendation.id, deliveryState: "issued", issuedAt: new Date(), createdBy: f.actorId })
      .returning();
    await db.insert(spedPriorWrittenNotices).values({
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: f.learnerId,
      noticeId: pwnNotice!.id,
      planId: f.plan.id,
      linkedRecommendationId: f.recommendation.id,
      actionKind: "proposed",
      actionDescription: "Add an accommodation",
      explanation: "Evidence supports the change.",
      proceduralSafeguardsStatement: "Safeguards were provided.",
      issuingAgency: "Test District",
      authorId: f.actorId,
      createdBy: f.actorId,
    });
    await db.insert(spedMeetings).values({ tenantId: f.tenantId, districtId: f.districtId, schoolId: f.schoolId, learnerId: f.learnerId, planId: f.plan.id, meetingType: "amendment", purpose: "Amendment discussion", timezone: "UTC", status: "held", linkedRecommendationId: f.recommendation.id, createdBy: f.actorId });

    // 1. The documented dirty-production state: 0285's plan/learner FK is
    // still NOT VALID (left so by the migration on a table with historical
    // violations, pending the hand-run quarantine), and a legacy GRANTED
    // amendment consent of learner B carries plan A's id, this
    // recommendation's link and its base version. Dropped, inserted and
    // re-added NOT VALID in ONE transaction so no other writer ever sees the
    // table unconstrained.
    const learnerB = crypto.randomUUID();
    await withLegacyForeignConsent(db, {
      tenantId: f.tenantId,
      districtId: f.districtId,
      schoolId: f.schoolId,
      learnerId: learnerB,
      planId: f.plan.id,
      versionId: f.versionId,
      linkedRecommendationId: f.recommendation.id,
      kind: "amendment",
      state: "granted",
      consentText: "Legacy row of another learner.",
      requestedAt: new Date(),
      requestedBy: f.actorId,
      decidedByPersonId: f.actorId,
      decidedAt: new Date(),
      createdBy: f.actorId,
    }, async (legacyId) => {
      // The row has exactly the shape the OLD plan/kind/link/version match accepted.
      const oldPredicate = await db
        .select({ id: spedConsents.id })
        .from(spedConsents)
        .where(and(eq(spedConsents.planId, f.plan.id), eq(spedConsents.kind, "amendment"), eq(spedConsents.linkedRecommendationId, f.recommendation.id), eq(spedConsents.versionId, f.versionId), eq(spedConsents.state, "granted")));
      expect(oldPredicate.map((r) => r.id)).toEqual([legacyId]);

      const foreign = await retriggerPlanSagas(db, f.plan.id);
      expect(foreign.started).toEqual([]);
      expect(await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendation.id))).toHaveLength(0);
      expect((await resolveChainContext(db, f.recommendation, true, null)).parentConsentGranted).toBe(false);

      // 2. Learner A's OWN bound consent, but the content pinned at request
      // time is not the base version's content any more — stale, not satisfied.
      const [own] = await db
        .insert(spedConsents)
        .values({
          tenantId: f.tenantId,
          districtId: f.districtId,
          schoolId: f.schoolId,
          learnerId: f.learnerId,
          planId: f.plan.id,
          versionId: f.versionId,
          versionContentHash: `sha256:${crypto.randomUUID()}`,
          linkedRecommendationId: f.recommendation.id,
          kind: "amendment",
          state: "granted",
          consentText: "We consent to the described amendment.",
          requestedAt: new Date(Date.now() + 1000),
          requestedBy: f.actorId,
          decidedByPersonId: f.actorId,
          decidedAt: new Date(),
          createdBy: f.actorId,
        })
        .returning({ id: spedConsents.id });
      const drifted = await retriggerPlanSagas(db, f.plan.id);
      expect(drifted.started).toEqual([]);
      expect((await resolveChainContext(db, f.recommendation, true, null)).parentConsentGranted).toBe(false);

      // 3. The pin matches the base's content: the chain completes and (no
      // signer required) the saga applies the change.
      await db.update(spedConsents).set({ versionContentHash: f.baseHash }).where(eq(spedConsents.id, own!.id));
      expect((await resolveChainContext(db, f.recommendation, true, null)).parentConsentGranted).toBe(true);
      const started = await retriggerPlanSagas(db, f.plan.id);
      expect(started.started).toHaveLength(1);
      const [applied] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendation.id));
      expect(applied!.state).toBe("applied");

      // 4. Applied: the base is superseded by design — the displayed chain
      // still reports the consent step as satisfied for the applied record.
      const [base] = await db.select({ state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));
      expect(base!.state).toBe("superseded");
      expect((await resolveChainContext(db, applied!, true, null)).parentConsentGranted).toBe(true);
    });
  }, 30_000);
});

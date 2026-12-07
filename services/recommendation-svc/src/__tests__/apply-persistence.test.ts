/**
 * Durable-effect application (ADR 0011 §5) against REAL Postgres.
 *
 * The apply saga is transactional (governed profile revision + projection
 * updates + snapshot + outbox in one commit), so these tests run against
 * the migrated test database — a recording fake cannot prove atomicity.
 * Requires DATABASE_URL (CI's Postgres job provides it; skipped otherwise).
 *
 * Pinned guarantees:
 *   - delivery_level_change writes learners.curriculum_alignment AND appends
 *     a learner_adaptive_profiles revision + outbox events atomically, and
 *     (CC-08) sends the brain_states effect to brain-svc as a typed owner
 *     command in the SAME transaction — brain_states itself is never
 *     written by this service;
 *   - accommodation_add lands in the governed profile revision and in the
 *     brain command as a DELTA (`list_add`), never as the full list this
 *     transaction read — so two approvals against the same stale row both
 *     survive at the owner (lost-update proof), and the receipt's
 *     brainEffect is `pending`, not green, until the owner adjudicates;
 *   - EVERY type either applies durably or returns FAILED — the historic
 *     default-success arm is gone (unsupported payloads fail);
 *   - a failure mid-saga leaves NO partial writes (transaction rollback);
 *   - teacher_review_request's durable effect is the notification task;
 *   - a recommendation revision carries the base's measurement facts
 *     (assessed_at, lineage) verbatim and names the measured revision; a
 *     subject-less delivery change is accessProfile.instructionalOverride,
 *     never academicPlacements.all; the apply holds the revision writers'
 *     per-learner advisory lock.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  brainStates,
  createDb,
  adaptiveEventOutbox,
  learnerAdaptiveProfiles,
  learners,
  notificationTasks,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import {
  finalizeConfirmedPlacement,
  persistAppliedRecommendation,
  resolveDeliveryLevelTarget,
} from "../services/apply-persistence.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { recordBrainEffectVerdict } from "../services/brain-command-delivery.js";
import type { ProfileRecommendation } from "../services/types.js";

const log = { info: vi.fn(), warn: vi.fn() };
const ACTOR = { actorId: randomUUID(), actorRole: "parent" };

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

function rec(
  learnerId: string,
  tenantId: string,
  type: ProfileRecommendation["type"],
  proposedValue: unknown,
  amendedValue?: unknown,
): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    learnerId,
    tenantId,
    type,
    title: "t",
    parentSummary: "s",
    currentValue: null,
    proposedValue,
    amendedValue,
    confidence: 0.8,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: true,
      reversible: true,
    },
    status: "APPROVED",
    requiredRecipients: [{ role: "parent" }],
    createdAt: now,
    updatedAt: now,
  };
}

describeDb("persistAppliedRecommendation (Postgres)", () => {
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "apply-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Apply Parent",
      role: "PARENT",
      email: `apply-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Apply Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: ["extra_time"],
      functioningLevelProfile: { deliveryLevel: "2" },
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
      masteryLevels: { math: 0.5 },
    });
  });

  afterAll(async () => {
    // Cleanup in FK order; test rows only.
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db.delete(notificationTasks).where(eq(notificationTasks.learnerId, learnerId));
    await db.delete(profileRecommendationsV2).where(eq(profileRecommendationsV2.learnerId, learnerId));
    await db
      .delete(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("does not change the effective placement before confirmation or after a refusal", async () => {
    const store = new DrizzleRecommendationStore(db);
    const r = await store.create({
      ...rec(learnerId, tenantId, "delivery_level_change", { to: "3" }), status: "APPLYING",
    });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.receipt.profileVersionCreated).toBeUndefined();
    expect(outcome.receipt.rowsTouched).not.toContain("learners.curriculum_alignment");
    expect(outcome.receipt.rowsTouched).toContain("brain_state_commands");
    expect(outcome.receipt.rowsTouched).not.toContain("brain_states");
    expect(outcome.receipt.outboxEventIds).toHaveLength(1);

    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    expect((learner.curriculumAlignment as Record<string, unknown>).delivery_level).toBe("2");
    // CC-08: brain_states is OWNED by brain-svc — this service did not touch it.
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect((brain.functioningLevelProfile as Record<string, unknown>).deliveryLevel).toBe("2");
    expect(brain.stateSeq).toBe(0);
    // …the patch went to the owner's inbox as a typed command, same tx.
    const commands = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:recommendation-effect:${r.id}`));
    expect(commands.length).toBe(1);
    expect(commands[0].audience).toBe("brain-svc");
    expect(commands[0].targetPath).toBe("/api/brain/inbox/commands");
    const envelope = commands[0].payload as {
      commandType: string;
      payload: { effects: Array<Record<string, any>> };
    };
    expect(envelope.commandType).toBe("brain.recommendation_effect.apply");
    // DELTAS only: the subject-less placement travels as two merge effects.
    expect(envelope.payload).not.toHaveProperty("patch");
    expect(envelope.payload.effects).toEqual([
      { kind: "merge", field: "functioningLevelProfile", patch: { deliveryLevel: "3" } },
      expect.objectContaining({
        kind: "merge",
        field: "curriculumAlignment",
        patch: expect.objectContaining({ delivery_level: "3", delivery_level_recommendation_id: r.id }),
      }),
    ]);
    // The receipt is NOT green for the brain effect until the owner adjudicates.
    expect((outcome.receipt.details as any).brainEffect).toMatchObject({
      status: "pending",
      commandKey: `brain-cmd:recommendation-effect:${r.id}`,
    });
    expect(await recordBrainEffectVerdict(db, r.id, {
      status: "refused", commandKey: `brain-cmd:recommendation-effect:${r.id}`, reasonCode: "invalid_effect",
    })).toMatchObject({ status: "FAILED" });
    const [reloaded] = await db.select().from(learners).where(eq(learners.id, learnerId));
    expect(reloaded.curriculumAlignment).toEqual(learner.curriculumAlignment);
    const profiles = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(profiles).toEqual([]);
    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    expect(outbox.some((o) => o.eventType === "recommendation.applied")).toBe(false);
    expect(outbox.some((o) => o.eventType === "profile.version.created")).toBe(false);
  });

  it("accommodation_add lands in the profile revision + the brain command as a DELTA (never a direct brain write)", async () => {
    const r = rec(learnerId, tenantId, "accommodation_add", "read_aloud");
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect(brain.activeAccommodations as string[]).not.toContain("read_aloud");
    const [command] = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:recommendation-effect:${r.id}`));
    const envelope = command.payload as { payload: { effects: unknown[] } };
    expect(envelope.payload.effects).toEqual([
      { kind: "list_add", field: "activeAccommodations", token: "read_aloud" },
    ]);
    // Never the full list computed from this transaction's read of the row.
    expect(JSON.stringify(envelope.payload)).not.toContain('"extra_time"');
    const [profile] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    const accommodations = profile.accommodations as Array<{ accommodation: string }>;
    expect(accommodations.some((a) => a.accommodation === "read_aloud")).toBe(true);
  });

  it("two accommodation approvals against the SAME stale brain row both travel as independent deltas", async () => {
    // Both applies read brain_states as ['extra_time', …]; a full-list patch
    // from either would erase the other at the owner. Deltas cannot.
    const a = rec(learnerId, tenantId, "accommodation_add", "large_print");
    const b = rec(learnerId, tenantId, "accommodation_add", "frequent_breaks");
    expect((await persistAppliedRecommendation(db, log, a, ACTOR)).ok).toBe(true);
    expect((await persistAppliedRecommendation(db, log, b, ACTOR)).ok).toBe(true);
    const rows = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    const effectsOf = (id: string) =>
      (rows.find((c) => c.idempotencyKey === `brain-cmd:recommendation-effect:${id}`)!.payload as {
        payload: { effects: unknown[] };
      }).payload.effects;
    expect(effectsOf(a.id)).toEqual([{ kind: "list_add", field: "activeAccommodations", token: "large_print" }]);
    expect(effectsOf(b.id)).toEqual([{ kind: "list_add", field: "activeAccommodations", token: "frequent_breaks" }]);
    // brain_states untouched by this service; the owner folds both.
    const [brain] = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerId));
    expect(brain.stateSeq).toBe(0);
  });

  it("prefers the amended value over the proposed one", async () => {
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "2" }, { to: "4" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, r, outcome.receipt));
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    expect((learner.curriculumAlignment as Record<string, unknown>).delivery_level).toBe("4");
  });

  it("fails (not silently applies) when the learner is missing", async () => {
    const r = rec(randomUUID(), tenantId, "delivery_level_change", { to: "3" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome).toEqual({ ok: false, reason: "learner_not_found" });
  });

  it("fails on a tenant mismatch against the learner row", async () => {
    const r = rec(learnerId, randomUUID(), "delivery_level_change", { to: "3" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome).toEqual({ ok: false, reason: "tenant_mismatch" });
  });

  it("fails when the target band is unresolvable — and rolls back everything", async () => {
    const before = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "no-such-band" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(false);
    const after = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    expect(after.length).toBe(before.length); // no partial profile revision
  });

  it("mastery_adjustment requires a structured proposal and clamps the delta", async () => {
    const bad = rec(learnerId, tenantId, "mastery_adjustment", "adjusted");
    const badOutcome = await persistAppliedRecommendation(db, log, bad, ACTOR);
    expect(badOutcome.ok).toBe(false);

    const good = rec(learnerId, tenantId, "mastery_adjustment", {
      subjectKey: "math",
      delta: -0.5, // clamped to -0.1
    });
    const outcome = await persistAppliedRecommendation(db, log, good, ACTOR);
    expect(outcome.ok).toBe(true);
    // The clamped nudge is PROPOSED to brain-svc as a DELTA (bounded there
    // too, and applied in the row's own scale); no level is computed here
    // from a stale read and the projection is not written by this service.
    const [command] = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:recommendation-effect:${good.id}`));
    const envelope = command.payload as { payload: { effects: Array<Record<string, unknown>> } };
    expect(envelope.payload.effects).toEqual([{ kind: "mastery_nudge", subjectKey: "math", delta: -0.1 }]);
    expect(JSON.stringify(envelope.payload)).not.toContain("masteryLevels");
    if (outcome.ok) {
      expect(outcome.receipt.details?.delta).toBe(-0.1);
      expect(outcome.receipt.details).not.toHaveProperty("newLevel");
    }
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect((brain.masteryLevels as Record<string, number>).math).toBeCloseTo(0.5, 5);
  });

  it("teacher_review_request's durable effect is the notification task", async () => {
    const r = rec(learnerId, tenantId, "teacher_review_request", { note: "please review" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    const tasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, r.id));
    expect(tasks.length).toBe(1);
    expect(tasks[0].audienceRole).toBe("teacher");
  });

  it("stamps the rebaseline marker and fails when no profile exists", async () => {
    // This learner has no learner_profiles row → FAILED, never fake success.
    const r = rec(learnerId, tenantId, "rebaseline_request", { reason: "stall" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome).toEqual({ ok: false, reason: "no_learner_profile_to_rebaseline" });
  });

  it("every remaining type applies durably (no default-success arm)", async () => {
    const cases: Array<[ProfileRecommendation["type"], unknown]> = [
      ["functioning_level_change", "SUPPORTED"],
      ["preferred_surface_change", "scratchpad"],
      ["tutor_strategy_change", { strategy: "interest_led" }],
      ["self_regulation_support_add", "breathing_breaks"],
      ["sensory_setting_change", { reducedMotion: true }],
      ["language_support_change", { glossary: "simplified" }],
      ["accommodation_remove", "extra_time"],
    ];
    for (const [type, proposed] of cases) {
      const outcome = await persistAppliedRecommendation(
        db,
        log,
        rec(learnerId, tenantId, type, proposed),
        ACTOR,
      );
      expect(outcome.ok, `type ${type} must apply durably`).toBe(true);
      if (outcome.ok) {
        expect(
          outcome.receipt.rowsTouched.length,
          `type ${type} must touch rows`,
        ).toBeGreaterThan(0);
      }
    }
    // Every brain-affecting type produced exactly one owner command whose
    // effects[] carry DELTAS the owner folds onto its current row — never a
    // column value computed from the row as it stood here.
    const commands = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    const effectsFor = (type: ProfileRecommendation["type"]) => {
      const row = commands.find(
        (c) =>
          c.eventType === "owner.command" &&
          (c.payload as { payload: { recommendationType: string } }).payload.recommendationType === type,
      );
      expect(row, `owner command for ${type}`).toBeDefined();
      const payload = (row!.payload as { payload: { effects: Array<Record<string, any>>; patch?: unknown } }).payload;
      expect(payload.patch, `${type} must not send a full-column patch`).toBeUndefined();
      return payload.effects;
    };
    expect(effectsFor("accommodation_remove")).toEqual([
      { kind: "list_remove", field: "activeAccommodations", token: "extra_time" },
    ]);
    expect(effectsFor("functioning_level_change")).toEqual([
      // D-E: every brain reader takes functioning_level_profile.level (lesson-shell,
      // adaptation_profile.py, master_brain.py, curriculum.py) — never `functioningLevel`.
      { kind: "merge", field: "functioningLevelProfile", patch: { level: "SUPPORTED" } },
    ]);
    expect(effectsFor("preferred_surface_change")).toEqual([
      { kind: "list_add", field: "functioningLevelProfile", path: "preferredSurfaces", token: "scratchpad" },
    ]);
    expect(effectsFor("self_regulation_support_add")).toEqual([
      { kind: "list_add", field: "functioningLevelProfile", path: "regulationSupports", token: "breathing_breaks" },
    ]);
    expect(effectsFor("sensory_setting_change")).toEqual([
      { kind: "merge", field: "sensoryProfile", patch: { reducedMotion: true } },
    ]);
    expect(effectsFor("tutor_strategy_change")).toEqual([
      { kind: "merge", field: "functioningLevelProfile", patch: { tutorStrategy: { strategy: "interest_led" } } },
    ]);
    expect(effectsFor("language_support_change")).toEqual([
      { kind: "merge", field: "functioningLevelProfile", patch: { languageSupports: { glossary: "simplified" } } },
    ]);
    // And brain_states itself is untouched by this service.
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect(brain.stateSeq).toBe(0);
    expect(brain.activeAccommodations as string[]).toContain("extra_time");
    // LM5: a level change is a presentation hint on the brain only; no
    // profile revision records it as cognition.
    const revisions = await db
      .select({ cognitiveProfile: learnerAdaptiveProfiles.cognitiveProfile })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    for (const r of revisions) {
      expect((r.cognitiveProfile as Record<string, unknown> | null)?.functioningLevel).toBeUndefined();
    }
  });

  it("rejects an apply against a stale base profile version", async () => {
    const [latest] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    const r = {
      ...rec(learnerId, tenantId, "accommodation_add", "quiet_room"),
      baseProfileVersion: (latest?.profileVersion ?? 1) - 1,
    };
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome).toEqual({ ok: false, reason: "stale_base_profile_version" });
  });
});

describeDb("persistAppliedRecommendation — governing base (Postgres)", () => {
  // The base of a recommendation_effect revision is the GOVERNING (newest
  // approved) revision. A newer pending_review synthesis has had no SPED
  // review: copying it into the approved recommendation row would promote
  // it to governing without one.
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;
  let approvedId: string;
  let pendingId: string;

  const approvedPlacements = {
    math: { targetGrade: "4", currentIndependentLevel: "3", currentInstructionalLevel: "3" },
  };

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "apply-governing-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Governing Parent",
      role: "PARENT",
      email: `apply-gov-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Governing Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: ["extra_time"],
      functioningLevelProfile: { deliveryLevel: "3" },
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
      masteryLevels: { math: 0.5 },
    });
    const [approved] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId,
        learnerId,
        profileVersion: 1,
        enrolledGrade: "4",
        targetCurriculumGrade: "4",
        academicPlacements: approvedPlacements,
        accessProfile: { responseMode: "point" },
        accommodations: [{ token: "extra_time", required: true }],
        synthesisProfile: { strengths: ["approved strength"] },
        revisionReason: "evidence_synthesis",
        reviewStatus: "approved",
      })
      .returning();
    approvedId = approved.id;
    const [pending] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId,
        learnerId,
        profileVersion: 2,
        enrolledGrade: "4",
        targetCurriculumGrade: "4",
        academicPlacements: { math: { targetGrade: "4", currentIndependentLevel: "6" } },
        accessProfile: { requiresAAC: true },
        accommodations: [{ token: "pending_only", required: false }],
        synthesisProfile: { strengths: ["unreviewed strength"] },
        revisionReason: "evidence_synthesis",
        reviewStatus: "pending_review",
      })
      .returning();
    pendingId = pending.id;
  });

  afterAll(async () => {
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db
      .delete(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("a proposal based on the pending version is stale; one based on the governing version is not", async () => {
    const againstPending = {
      ...rec(learnerId, tenantId, "accommodation_add", "quiet_room"),
      baseProfileVersion: 2,
    };
    expect(await persistAppliedRecommendation(db, log, againstPending, ACTOR)).toEqual({
      ok: false,
      reason: "stale_base_profile_version",
    });
    // Nothing was written by the refused apply.
    const rows = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    expect(rows.length).toBe(2);
  });

  it("builds the approved revision on the governing base even when a newer pending synthesis exists", async () => {
    const r = {
      ...rec(learnerId, tenantId, "accommodation_add", "read_aloud"),
      baseProfileVersion: 1,
    };
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    // Allocated above EVERY revision, so the pending v2 keeps its version.
    expect(outcome.receipt.profileVersionCreated).toBe(3);

    const [created] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(created.profileVersion).toBe(3);
    expect(created.reviewStatus).toBe("approved");
    expect(created.revisionReason).toBe("recommendation_effect");
    // Content is the governing v1's plus the approved change — nothing of
    // the unreviewed v2 reaches the approved row.
    expect(created.synthesisProfile).toEqual({ strengths: ["approved strength"] });
    expect(created.academicPlacements).toEqual(approvedPlacements);
    expect(created.accessProfile).toEqual({ responseMode: "point" });
    const tokens = (created.accommodations as Array<{ accommodation: string }>).map((a) => a.accommodation);
    expect(tokens).toEqual(["extra_time", "read_aloud"]);
    expect(JSON.stringify(created)).not.toContain("unreviewed strength");
    expect(JSON.stringify(created)).not.toContain("pending_only");

    // The pending synthesis is left exactly as it was: still pending.
    const [pending] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.id, pendingId));
    expect(pending.reviewStatus).toBe("pending_review");
    expect(pending.profileVersion).toBe(2);
    // And the governing v1 is untouched history.
    const [approved] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.id, approvedId));
    expect(approved.reviewStatus).toBe("approved");
  });

  it("with no approved revision at all, no pending content is promoted", async () => {
    const soloLearner = randomUUID();
    await db.insert(learners).values({
      id: soloLearner,
      tenantId,
      userId: parentId,
      parentId,
      name: "Pending Only Learner",
      gradeLevel: "5",
      curriculumAlignment: { grade_band: "5", delivery_level: "5" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId: soloLearner,
      activeAccommodations: [],
      functioningLevelProfile: {},
      curriculumAlignment: { grade_band: "5", delivery_level: "5" },
      masteryLevels: {},
    });
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId: soloLearner,
      profileVersion: 1,
      enrolledGrade: "5",
      targetCurriculumGrade: "5",
      accommodations: [{ token: "pending_only", required: false }],
      synthesisProfile: { strengths: ["unreviewed strength"] },
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    });
    try {
      const outcome = await persistAppliedRecommendation(
        db,
        log,
        rec(soloLearner, tenantId, "accommodation_add", "read_aloud"),
        ACTOR,
      );
      expect(outcome.ok).toBe(true);
      const [created] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, soloLearner))
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      expect(created.profileVersion).toBe(2);
      expect(created.reviewStatus).toBe("approved");
      expect(created.synthesisProfile).toEqual({});
      expect((created.accommodations as Array<{ accommodation: string }>).map((a) => a.accommodation)).toEqual([
        "read_aloud",
      ]);
    } finally {
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, soloLearner));
      await db
        .delete(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, soloLearner));
      await db.delete(brainStates).where(eq(brainStates.learnerId, soloLearner));
      await db.delete(learners).where(eq(learners.id, soloLearner));
    }
  });

  it("a higher same-learner_id row under another tenant neither feeds the base nor collides on the version key", async () => {
    // uq_learner_adaptive_profiles_version is (learner_id, profile_version)
    // with no tenant: the version must be allocated in that scope, while the
    // CONTENT base stays tenant-scoped (the governing selector).
    const soloLearner = randomUUID();
    const foreignTenant = randomUUID();
    await db.insert(learners).values({
      id: soloLearner,
      tenantId,
      userId: parentId,
      parentId,
      name: "Cross Tenant Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "4" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId: soloLearner,
      activeAccommodations: [],
      functioningLevelProfile: {},
      curriculumAlignment: { grade_band: "4", delivery_level: "4" },
      masteryLevels: {},
    });
    await db.insert(learnerAdaptiveProfiles).values([
      {
        tenantId,
        learnerId: soloLearner,
        profileVersion: 1,
        enrolledGrade: "4",
        targetCurriculumGrade: "4",
        accommodations: [{ token: "extra_time", required: true }],
        synthesisProfile: { strengths: ["own strength"] },
        revisionReason: "baseline",
        reviewStatus: "approved",
      },
      {
        tenantId: foreignTenant,
        learnerId: soloLearner,
        profileVersion: 2,
        enrolledGrade: "9",
        targetCurriculumGrade: "9",
        accommodations: [{ token: "foreign_only", required: true }],
        synthesisProfile: { strengths: ["foreign strength"] },
        revisionReason: "evidence_synthesis",
        reviewStatus: "approved",
      },
    ]);
    try {
      const outcome = await persistAppliedRecommendation(
        db,
        log,
        {
          ...rec(soloLearner, tenantId, "accommodation_add", "read_aloud"),
          // The learner's own governing version: the foreign v2 never makes
          // this proposal stale.
          baseProfileVersion: 1,
        },
        ACTOR,
      );
      expect(outcome).toMatchObject({ ok: true });
      if (!outcome.ok) return;
      // Above EVERY row the unique key sees, including the foreign v2.
      expect(outcome.receipt.profileVersionCreated).toBe(3);

      const [created] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.learnerId, soloLearner),
            eq(learnerAdaptiveProfiles.profileVersion, 3),
          ),
        );
      expect(created.tenantId).toBe(tenantId);
      expect(created.reviewStatus).toBe("approved");
      expect(created.enrolledGrade).toBe("4");
      expect(created.synthesisProfile).toEqual({ strengths: ["own strength"] });
      expect((created.accommodations as Array<{ accommodation: string }>).map((a) => a.accommodation)).toEqual([
        "extra_time",
        "read_aloud",
      ]);
      expect(JSON.stringify(created)).not.toContain("foreign");
    } finally {
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, soloLearner));
      await db
        .delete(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, soloLearner));
      await db.delete(brainStates).where(eq(brainStates.learnerId, soloLearner));
      await db.delete(learners).where(eq(learners.id, soloLearner));
    }
  });
});

describeDb("persistAppliedRecommendation — measurement facts, overrides and the writer lock (Postgres)", () => {
  // A recommendation revision re-measures nothing: it carries the base's
  // measurement facts verbatim (assessed_at is never an adult decision's
  // date) and names the measured revision. A subject-less delivery change is
  // an instructional OVERRIDE, never a pseudo-subject `academicPlacements.all`.
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;
  let baseId: string;
  const assessedAt = new Date("2026-03-01T10:00:00.000Z");
  const startedAt = new Date("2026-03-01T09:40:00.000Z");
  const lineage = { kernelVersion: "aivo-irt-kernel/1.0.0", seedSource: "none" };

  async function newest() {
    const [row] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    return row;
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "apply-facts-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Facts Parent",
      role: "PARENT",
      email: `apply-facts-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Facts Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: [],
      functioningLevelProfile: { deliveryLevel: "2" },
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
      masteryLevels: {},
    });
    const [base] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId,
        learnerId,
        profileVersion: 1,
        enrolledGrade: "4",
        targetCurriculumGrade: "4",
        academicPlacements: {
          math: { targetGrade: "4", currentIndependentLevel: "2", currentInstructionalLevel: "2" },
          // A legacy pseudo-placement written by the pre-override apply.
          all: { currentInstructionalLevel: "3", source: "parent_approved_recommendation" },
        },
        accessProfile: { responseMode: "touch" },
        revisionReason: "baseline",
        reviewStatus: "approved",
        assessmentMethod: "adaptive-baseline-3pl/aivo-irt-kernel/1.0.0/elo-sgd-3pl/1.0.0",
        calibrationVersion: "baseline-core@v2.0.0",
        assessedAt,
        assessmentStartedAt: startedAt,
        estimatorVersion: "elo-sgd-3pl/1.0.0",
        measurementLineage: lineage,
      })
      .returning();
    baseId = base.id;
  });

  afterAll(async () => {
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db
      .delete(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("a subject-less delivery change is an instructional override, never academicPlacements.all; measurement facts are the base's", async () => {
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "3" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, r, outcome.receipt));
    const created = await newest();
    expect(created.revisionReason).toBe("recommendation_effect");
    expect(Object.keys(created.academicPlacements as object)).toEqual(["math"]);
    expect((created.accessProfile as Record<string, unknown>).instructionalOverride).toEqual({
      instructionalLevel: "3",
      source: "parent_approved_recommendation",
      recommendationId: r.id,
    });
    expect((created.accessProfile as Record<string, unknown>).responseMode).toBe("touch");
    // Measurement facts: verbatim from the measured base, never this decision's date.
    expect(created.assessedAt?.toISOString()).toBe(assessedAt.toISOString());
    expect(created.assessmentStartedAt?.toISOString()).toBe(startedAt.toISOString());
    expect(created.assessmentMethod).toBe("adaptive-baseline-3pl/aivo-irt-kernel/1.0.0/elo-sgd-3pl/1.0.0");
    expect(created.calibrationVersion).toBe("baseline-core@v2.0.0");
    expect(created.estimatorVersion).toBe("elo-sgd-3pl/1.0.0");
    expect(created.measurementLineage).toEqual(lineage);
    expect(created.measuredFromRevisionId).toBe(baseId);
    expect(created.effectiveAt).toBeInstanceOf(Date);
  });

  it("a per-subject change patches that subject; the measured revision stays the original baseline across revisions", async () => {
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "3", subjectKey: "math" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, r, outcome.receipt));
    const created = await newest();
    const placements = created.academicPlacements as Record<string, Record<string, unknown>>;
    expect(Object.keys(placements)).toEqual(["math"]);
    expect(placements.math.currentInstructionalLevel).toBe("3");
    // Built on the previous recommendation revision, still measured by the baseline.
    expect(created.measuredFromRevisionId).toBe(baseId);
    expect(created.assessedAt?.toISOString()).toBe(assessedAt.toISOString());
    // The earlier override survives on the access profile.
    expect((created.accessProfile as Record<string, any>).instructionalOverride.instructionalLevel).toBe("3");
  });

  it("takes the revision writers' per-learner advisory lock before touching anything", async () => {
    // A second connection holds the learner's revision-writer lock in an open
    // transaction; the apply must wait for it.
    const holderDb = createDb(DATABASE_URL!, { max: 1 });
    const before = await newest();
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    let settled = false;
    try {
      const holding = holderDb.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${learnerId}`}))`);
        locked();
        await released;
      });
      await lockTaken;
      const pending = persistAppliedRecommendation(
        db,
        log,
        rec(learnerId, tenantId, "accommodation_add", "quiet_corner"),
        ACTOR,
      ).then((o) => {
        settled = true;
        return o;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(settled).toBe(false);
      expect((await newest()).profileVersion).toBe(before.profileVersion);
      release();
      await holding;
      const outcome = await pending;
      expect(outcome.ok).toBe(true);
      expect((await newest()).profileVersion).toBe(before.profileVersion + 1);
    } finally {
      release?.();
      await (holderDb as any).$client?.end?.({ timeout: 2 });
    }
  });
});

describe("resolveDeliveryLevelTarget", () => {
  it("resolves { to } proposals and clamps stretch to grade+1", () => {
    expect(resolveDeliveryLevelTarget({ to: "4" }, { grade_band: "4" })).toBe("4");
    expect(resolveDeliveryLevelTarget({ to: "8" }, { grade_band: "4" })).toBe("5");
  });
  it("resolves 'lower' against the subject band when present", () => {
    expect(
      resolveDeliveryLevelTarget(
        { subjectKey: "math", to: "3" },
        { grade_band: "4", delivery_levels: { math: "2" } },
      ),
    ).toBe("3");
    expect(resolveDeliveryLevelTarget("lower", { delivery_level: "3" })).toBe("2");
  });
  it("returns null for unresolvable targets", () => {
    expect(resolveDeliveryLevelTarget({ to: "??" }, {})).toBeNull();
    expect(resolveDeliveryLevelTarget(undefined, {})).toBeNull();
  });
});

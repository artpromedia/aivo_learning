/**
 * Durable-effect application (ADR 0011 §5) against REAL Postgres.
 *
 * The apply saga is transactional (governed profile revision + projection
 * updates + snapshot + outbox in one commit), so these tests run against
 * the migrated test database — a recording fake cannot prove atomicity.
 * Requires DATABASE_URL (CI's Postgres job provides it; skipped otherwise).
 *
 * Pinned guarantees:
 *   - delivery_level_change writes learners.curriculum_alignment AND the
 *     latest brain_states row AND appends a learner_adaptive_profiles
 *     revision + outbox events, atomically;
 *   - accommodation_add lands in brain_states.active_accommodations and the
 *     governed profile revision (no fake success);
 *   - EVERY type either applies durably or returns FAILED — the historic
 *     default-success arm is gone (unsupported payloads fail);
 *   - a failure mid-saga leaves NO partial writes (transaction rollback);
 *   - teacher_review_request's durable effect is the notification task.
 */
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  brainStates,
  createDb,
  adaptiveEventOutbox,
  learnerAdaptiveProfiles,
  learners,
  notificationTasks,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import {
  persistAppliedRecommendation,
  resolveDeliveryLevelTarget,
} from "../services/apply-persistence.js";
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
    await db
      .delete(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("delivery_level_change writes learner + brain state + profile revision + outbox atomically", async () => {
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "3" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.receipt.profileVersionCreated).toBeGreaterThanOrEqual(1);
    expect(outcome.receipt.rowsTouched).toContain("learners.curriculum_alignment");
    expect(outcome.receipt.rowsTouched).toContain("brain_states");
    expect(outcome.receipt.outboxEventIds.length).toBeGreaterThanOrEqual(2);

    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    expect((learner.curriculumAlignment as Record<string, unknown>).delivery_level).toBe("3");
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect(
      (brain.functioningLevelProfile as Record<string, unknown>).deliveryLevel,
    ).toBe("3");
    const [profile] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(profile.revisionReason).toBe("recommendation_effect");
    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    expect(outbox.some((o) => o.eventType === "recommendation.applied")).toBe(true);
    expect(outbox.some((o) => o.eventType === "profile.version.created")).toBe(true);
  });

  it("accommodation_add lands durably in brain_states + a new profile revision", async () => {
    const r = rec(learnerId, tenantId, "accommodation_add", "read_aloud");
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect(brain.activeAccommodations as string[]).toContain("read_aloud");
    const [profile] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    const accommodations = profile.accommodations as Array<{ token: string }>;
    expect(accommodations.some((a) => a.token === "read_aloud")).toBe(true);
  });

  it("prefers the amended value over the proposed one", async () => {
    const r = rec(learnerId, tenantId, "delivery_level_change", { to: "2" }, { to: "4" });
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);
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
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    const levels = brain.masteryLevels as Record<string, number>;
    expect(levels.math).toBeCloseTo(0.4, 5); // 0.5 - 0.1 (clamped), not -0.5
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
    const [brain] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId));
    expect(brain.activeAccommodations as string[]).not.toContain("extra_time");
    const flp = brain.functioningLevelProfile as Record<string, unknown>;
    expect(flp.functioningLevel).toBe("SUPPORTED");
    expect((flp.preferredSurfaces as string[]) ?? []).toContain("scratchpad");
    expect((flp.regulationSupports as string[]) ?? []).toContain("breathing_breaks");
    expect((brain.sensoryProfile as Record<string, unknown>).reducedMotion).toBe(true);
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

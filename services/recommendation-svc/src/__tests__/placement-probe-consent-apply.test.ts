/**
 * J4 / D2 — an APPROVED placement-probe consent recommendation writes the
 * probe's band as provisional, source placement_probe, and clears the pending
 * marker learning-svc left (Postgres).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { adaptiveEventOutbox, brainStates, createDb, learnerAdaptiveProfiles, learners, tenants, users, type Database } from "@aivo/db";
import { finalizeConfirmedPlacement, persistAppliedRecommendation } from "../services/apply-persistence.js";
import { buildPlacementProbeConsentCandidate } from "../services/progression-candidates.js";

const log = { info: vi.fn(), warn: vi.fn() };
const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

describeDb("persistAppliedRecommendation — placement probe consent (Postgres)", () => {
  let db: Database;
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const learnerId = randomUUID();
  const alignment = {
    grade_band: "3",
    delivery_level: "3",
    delivery_levels: { coding: "3", math: "3" },
    delivery_levels_status: { coding: "not_measured", math: "sufficient" },
    placement_probe_pending: { coding: { band: "2", sessionId: "ls1", requestedAt: "2026-11-27T00:00:00.000Z" } },
  };

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    await db.insert(tenants).values({ id: tenantId, name: "probe-consent-test", type: "B2C_FAMILY" });
    await db.insert(users).values({ id: parentId, tenantId, name: "P", role: "PARENT", email: `probe-consent-${tenantId}@test.local` });
    await db.insert(learners).values({ id: learnerId, tenantId, userId: parentId, parentId, name: "L", gradeLevel: "3", curriculumAlignment: alignment });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: [],
      functioningLevelProfile: { level: "STANDARD" },
      curriculumAlignment: alignment,
      masteryLevels: {},
    });
  });

  afterAll(async () => {
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("writes the band as provisional placement_probe and clears the pending marker", async () => {
    const rec = buildPlacementProbeConsentCandidate({
      learnerId,
      tenantId,
      subjectKey: "coding",
      band: "2",
      currentBand: "3",
      reason: "not_measured",
      sessionId: "ls1",
    })!;
    rec.status = "APPROVED";
    const outcome = await persistAppliedRecommendation(db, log, rec, { actorId: parentId, actorRole: "parent" });
    expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, rec, outcome.receipt));

    const [row] = await db.select({ a: learners.curriculumAlignment }).from(learners).where(eq(learners.id, learnerId));
    const a = row!.a as Record<string, any>;
    expect(a.delivery_levels).toMatchObject({ coding: "2", math: "3" });
    expect(a.delivery_levels_status).toMatchObject({ coding: "provisional", math: "sufficient" });
    expect(a.delivery_levels_reason?.coding).toBe("placement_probe");
    expect(a.delivery_levels_source_by_subject?.coding).toBe("placement_probe");
    expect(a.placement_probe_pending?.coding).toBeUndefined();
    expect(a.delivery_policy_version).toBeUndefined();
  });
});

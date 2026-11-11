/**
 * The Living IEP legacy export (migration-plan store #1): read-only,
 * deterministic, and shaped the way iep-svc's migration validates.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { exportLegacyIepSnapshot, LEGACY_SNAPSHOT_FORMAT, WEB_LIVING_IEP_SOURCE } from "../legacyExport";

const PLATFORM_TENANT = "11111111-1111-4111-8111-111111111111";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const counts = async () => ({
  profiles: (await db.select().from(s.iepProfiles)).length,
  goals: (await db.select().from(s.iepGoals)).length,
  signatures: (await db.select().from(s.iepSignatures)).length,
  progress: (await db.select().from(s.iepGoalProgress)).length,
});

describe("exportLegacyIepSnapshot", () => {
  it("exports every IEP head of the tenant with its children, keyed by source table and id", async () => {
    const profiles = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.tenantId, T));
    expect(profiles.length).toBeGreaterThan(0);
    const snapshot = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT });

    expect(snapshot).toMatchObject({ format: LEGACY_SNAPSHOT_FORMAT, sourceSystem: WEB_LIVING_IEP_SOURCE, tenantId: PLATFORM_TENANT });
    expect(LEGACY_SNAPSHOT_FORMAT).toBe("aivo.iep.legacy-snapshot/v1"); // the format iep-svc accepts
    expect(snapshot.records.map((r) => r.sourceId).sort()).toEqual(profiles.map((p) => p.id).sort());

    for (const record of snapshot.records) {
      const profile = profiles.find((p) => p.id === record.sourceId)!;
      expect(record.sourceTable).toBe("iep_profiles");
      expect(record.lifecycleState).toBe(profile.lifecycleState);
      expect(record.inForce).toBe(["active", "amendment_proposed", "amendment_review"].includes(profile.lifecycleState));
      const goals = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, T), eq(s.iepGoals.profileId, profile.id)));
      expect(record.goals.map((g) => g.sourceId).sort()).toEqual(goals.map((g) => g.id).sort());
      for (const g of record.goals) {
        const row = goals.find((x) => x.id === g.sourceId)!;
        expect({ statement: g.statement, progressPercent: g.progressPercent }).toEqual({ statement: row.text, progressPercent: row.pct });
      }
      // No typed names leave the store.
      expect(JSON.stringify(record.signatures)).not.toMatch(/typedName/);
    }
    // Every exported row has a unique (table, id) — iep-svc refuses duplicates.
    const refs = snapshot.records.flatMap((r) => [r, ...r.presentLevels, ...r.goals, ...r.supports, ...r.services, ...r.progress, ...r.signatures]).map((r) => `${r.sourceTable}|${r.sourceId}`);
    expect(new Set(refs).size).toBe(refs.length);
  });

  it("is deterministic and read-only", async () => {
    const before = await counts();
    const a = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT });
    const b = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(await counts()).toEqual(before);
  });

  it("translates learner ids through the map and passes unknown ones through for iep-svc to flag", async () => {
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.tenantId, T));
    const platformLearner = "22222222-2222-4222-8222-222222222222";
    const snapshot = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT, learnerIdMap: { [profile!.learnerId]: platformLearner } });
    expect(snapshot.records.find((r) => r.sourceId === profile!.id)!.learnerId).toBe(platformLearner);
    const unmapped = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT });
    expect(unmapped.records.find((r) => r.sourceId === profile!.id)!.learnerId).toBe(profile!.learnerId);
  });

  it("reports rows whose parent is gone as orphans instead of dropping them", async () => {
    await db.insert(s.iepGoalProgress).values({ tenantId: T, learnerId: "lrn-none", goalId: "goal-that-does-not-exist", value: 40 });
    await db.insert(s.iepGoals).values({ tenantId: T, profileId: "profile-that-does-not-exist", learnerId: "lrn-none", domain: "reading", text: "An unparented goal." });
    const snapshot = await exportLegacyIepSnapshot(db, T, { platformTenantId: PLATFORM_TENANT });
    expect(snapshot.orphans).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourceTable: "iep_goal_progress", kind: "progress", missing: "iep_goals goal-that-does-not-exist" }),
        expect.objectContaining({ sourceTable: "iep_goals", kind: "goal", missing: "iep_profiles profile-that-does-not-exist" }),
      ]),
    );
  });

  it("exports nothing from another tenant", async () => {
    const snapshot = await exportLegacyIepSnapshot(db, "tenant-that-does-not-exist", { platformTenantId: PLATFORM_TENANT });
    expect(snapshot.records).toEqual([]);
    expect(snapshot.orphans).toEqual([]);
  });
});

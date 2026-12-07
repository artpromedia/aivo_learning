/**
 * DV2 / DB-01 on real Postgres: after 0478 renames a draft's legacy rule, the
 * re-stamp brings exactly that draft's content hash back in line and leaves
 * signed versions alone.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { spedIepVersions, spedMeasurementPlanRuleRepairs, spedMeasurementPlans } from "@aivo/db";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { restampDecisionRuleRepairs } from "../../lib/restamp-rule-repairs.js";
import { seedActivatablePlan } from "./activation-fixture.js";
import { setupTestStack, type TestStack } from "./helpers.js";

let s: TestStack | null = null;
beforeAll(async () => {
  s = await setupTestStack();
}, 120_000);
afterAll(async () => {
  await s?.app.close();
});

describe("re-stamp of DB-01 repaired drafts", () => {
  it("re-stamps a repaired draft and nothing else", async (ctx) => {
    if (!s) return ctx.skip();
    const f = await seedActivatablePlan(s);
    const db: any = s.db;
    const [before] = await db.select({ hash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));
    const [plan] = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.id, f.measurementPlanId));
    // What 0478 does to one draft row, with its backup row.
    await db
      .update(spedMeasurementPlans)
      .set({ decisionRuleKind: "consecutive_vs_aimline", decisionRuleParams: { consecutive: 4 }, updatedBy: null })
      .where(eq(spedMeasurementPlans.id, f.measurementPlanId));
    await db.insert(spedMeasurementPlanRuleRepairs).values({
      tenantId: plan.tenantId,
      learnerId: plan.learnerId,
      planId: f.measurementPlanId,
      versionId: f.versionId,
      previousKind: "three_consecutive_below_aimline",
      previousParams: {},
      previousUpdatedAt: plan.updatedAt ?? new Date(),
      previousUpdatedBy: null,
      repairedKind: "consecutive_vs_aimline",
      repairedParams: { consecutive: 4 },
      versionContentHashBefore: before.hash ?? "",
    });
    const stale = await computeVersionContentHash(db, f.versionId);
    expect(stale).not.toBe(before.hash);

    const result = await restampDecisionRuleRepairs(s.db);
    expect(result.restamped).toContain(f.versionId);
    const [after] = await db.select({ hash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));
    expect(after.hash).toBe(stale);

    // Once signed, the version is never re-stamped again.
    await db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, f.versionId));
    const again = await restampDecisionRuleRepairs(s.db);
    expect(again.restamped).not.toContain(f.versionId);
  });
});

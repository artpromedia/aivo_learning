/**
 * IEP-09 / DISC-02 (Discovery half) — the school version in force governs
 * Discovery access on a cut-over tenant, and an amendment changes the next
 * run.
 *
 * Red-team P0: the school portals read the canonical `sped_*` plan while
 * Discovery read finalised legacy `iep_profiles` rows by learner. An
 * amendment the family and teacher could see never reached the next scored
 * presentation. Real Postgres (skipped without DATABASE_URL, the repo's
 * convention); the only fixture shortcut is stamping activation columns the
 * way `iep-svc` `commitVersionActivation` writes them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

async function seed() {
  const db: any = (await import("@aivo/db")).createDb(process.env.DATABASE_URL!);
  const { tenants, schools, users, learners, iepProfiles, spedIepPlans, spedIepVersions, spedAccommodations } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: `canon-${crypto.randomUUID()}`, type: "B2B_DISTRICT" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `school-${crypto.randomUUID()}` }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "P", role: "PARENT", email: `p-${crypto.randomUUID()}@test.local` }).returning();
  const [learnerUser] = await db.insert(users).values({ tenantId: tenant.id, name: "L", role: "LEARNER", email: `l-${crypto.randomUUID()}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "4", schoolId: school.id })
    .returning();
  // The retired legacy copy: still finalised, says text-to-speech.
  await db.insert(iepProfiles).values({ learnerId: learner.id, accommodations: ["Text-to-speech for all passages"], lifecycleState: "finalised" });

  const scope = { tenantId: tenant.id, districtId: tenant.id, schoolId: school.id, learnerId: learner.id };
  const [plan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "draft" }).returning();
  const mkVersion = async (n: number, accommodations: string[]) => {
    const [v] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: n, contentHash: `h${n}-${crypto.randomUUID()}`, reason: n === 1 ? "initial" : "amendment" }).returning();
    for (const name of accommodations) {
      await db.insert(spedAccommodations).values({ ...scope, planId: plan.id, versionId: v.id, name, description: "School-issued accommodation." });
    }
    return v.id as string;
  };
  const activate = async (versionId: string, effectiveStart: string, activatedAt: Date) => {
    await db.update(spedIepVersions).set({ state: "superseded", supersededAt: activatedAt }).where(and(eq(spedIepVersions.planId, plan.id), eq(spedIepVersions.state, "active")));
    await db.update(spedIepVersions).set({ state: "active", activatedAt, effectiveStart, effectiveEnd: day(400) }).where(eq(spedIepVersions.id, versionId));
    await db.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, plan.id));
  };
  return { db, tenantId: tenant.id as string, learnerId: learner.id as string, mkVersion, activate };
}

test("canonical tenant: the version in force governs; legacy rows are not unioned; an amendment changes the next run", { skip: SKIP }, async () => {
  const { loadBaselineAccessContext } = await import("../src/services/baseline-access-context.js");
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  const fx = await seed();
  try {
    const v1 = await fx.mkVersion(1, ["Reduced motion: no animation on screens"]);
    await fx.activate(v1, day(-30), new Date(Date.now() - 2 * 86_400_000));

    // Pre-cutover tenant: the legacy plane owns the plan (unchanged behavior).
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
    const legacy = await loadBaselineAccessContext(fx.db, fx.learnerId, fx.tenantId);
    assert.equal(legacy.sources.officialPlane, "legacy_iep_profiles");
    assert.equal(legacy.requiresReadAloud, true);
    assert.equal(legacy.sources.iepSourceVersion, null);

    // Cut over: ONLY the canonical version in force counts.
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    const underV1 = await loadBaselineAccessContext(fx.db, fx.learnerId, fx.tenantId);
    assert.equal(underV1.sources.officialPlane, "canonical_sped");
    assert.equal(underV1.requiresReadAloud, false, "the retired legacy copy must not keep governing");
    assert.equal(underV1.sensory.reducedMotion, true);
    assert.equal(underV1.sensory.reducedAudio, false);
    assert.equal(underV1.fieldSources.reducedMotion, "iep_official");
    assert.equal(underV1.sources.iepSourceVersion?.versionId, v1);
    assert.deepEqual(underV1.sources.iepProfileIds, []);

    // V2 activated with a LATER start: V1 still governs; V2 is announced.
    const v2 = await fx.mkVersion(2, ["Reduced motion: no animation on screens", "Noise-cancelling headphones; sound off by default"]);
    await fx.activate(v2, day(7), new Date());
    const beforeStart = await loadBaselineAccessContext(fx.db, fx.learnerId, fx.tenantId);
    assert.equal(beforeStart.sources.iepSourceVersion?.versionId, v1);
    assert.equal(beforeStart.sources.iepScheduledVersionId, v2);
    assert.equal(beforeStart.sensory.reducedAudio, false);

    // V2 becomes effective: the next run applies the new support, bound to V2.
    await fx.db.update((await import("@aivo/db")).spedIepVersions).set({ effectiveStart: day(0) }).where(eq((await import("@aivo/db")).spedIepVersions.id, v2));
    const underV2 = await loadBaselineAccessContext(fx.db, fx.learnerId, fx.tenantId);
    assert.equal(underV2.sources.iepSourceVersion?.versionId, v2);
    assert.equal(underV2.sensory.reducedMotion, true);
    assert.equal(underV2.sensory.reducedAudio, true);
    // The earlier context object (as persisted on a V1 session) is untouched.
    assert.equal(underV1.sources.iepSourceVersion?.versionId, v1);
  } finally {
    __setIepCutoverLoaderForTests(null);
    await fx.db.$client?.end?.({ timeout: 2 }).catch(() => undefined);
  }
});

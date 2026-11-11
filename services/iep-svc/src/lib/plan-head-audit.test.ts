/**
 * Plan-head audit / reconciliation on real Postgres (skips cleanly when
 * `AIVO_TEST_DATABASE_URL` is unset).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { spedIepPlans, spedIepVersions, spedImplementationResponsibilities, spedSignatures, spedTasks } from "@aivo/db";
import { setupTestStack, type TestStack } from "../routes/__tests__/helpers.js";
import { activate, seedActivatablePlan, seedActivePlan } from "../routes/__tests__/activation-fixture.js";
import { auditPlanHeads, reconcilePlanHeads, revertPlanHeadRun } from "./plan-head-audit.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const kinds = async (s: TestStack, tenantId: string) => (await auditPlanHeads(s.db, { tenantId })).findings.map((f) => f.kind).sort();
const pointer = async (s: TestStack, planId: string) => (await s.db.select({ p: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, planId)))[0]!.p;

describe("plan-head audit and reconciliation", () => {
  it("a plan activated through the gate is clean", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedActivePlan(stack);
    expect(await kinds(stack, f.identity.tenantId)).toEqual([]);
  }, 120_000);

  it("finds each inconsistency the old paths could leave, by id and state only", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;

    // State-only transition: `active` with no active version.
    const stateOnly = await seedActivatablePlan(s);
    await s.db.update(spedIepPlans).set({ lifecycleState: "active" }).where(eq(spedIepPlans.id, stateOnly.planId));
    expect(await kinds(s, stateOnly.identity.tenantId)).toEqual(["active_without_version"]);

    // Bare pointer flip (the old amendment path): active, but unsigned and with no duties.
    const bare = await seedActivePlan(s);
    await s.db.update(spedSignatures).set({ validity: "voided" }).where(eq(spedSignatures.versionId, bare.versionId));
    await s.db.update(spedImplementationResponsibilities).set({ state: "superseded" }).where(eq(spedImplementationResponsibilities.versionId, bare.versionId));
    const found = (await auditPlanHeads(s.db, { tenantId: bare.identity.tenantId })).findings;
    expect(found.map((f) => f.kind).sort()).toEqual(["active_version_uncovered", "active_version_unsigned"]);
    const uncovered = found.find((f) => f.kind === "active_version_uncovered")!;
    expect(uncovered.detail).toMatchObject({ uncoveredCount: 2, namedProviderWithoutDuty: 1 });
    // Ids and kinds only — never a statement, a name or a narrative.
    expect(JSON.stringify(found)).not.toMatch(/Read grade-level|Extended time|reading instruction/);

    // Two active versions.
    const twice = await seedActivePlan(s);
    await s.db.insert(spedIepVersions).values({ tenantId: twice.identity.tenantId, districtId: twice.identity.tenantId, schoolId: twice.identity.schoolId, learnerId: twice.identity.learnerId, planId: twice.planId, versionNumber: 2, state: "active", contentHash: "x", reason: "amendment", createdBy: twice.identity.caseManager.id });
    expect(await kinds(s, twice.identity.tenantId)).toEqual(["multiple_active_versions"]);

    // The gate refuses to build on that head.
    const refused = await activate(s, twice.identity.caseManager.token, twice.planId, { dryRun: true });
    expect(refused.json().canActivate).toBe(false);
  }, 180_000);

  it("repairs only the unambiguous pointer mismatch — dry run writes nothing, apply is idempotent and recorded, revert restores exactly what the run changed", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const tenantId = f.identity.tenantId;
    await s.db.update(spedIepPlans).set({ activeVersionId: null }).where(eq(spedIepPlans.id, f.planId));
    // A second plan in the same tenant with a finding that needs a person.
    await s.db.insert(spedIepPlans).values({ tenantId, districtId: tenantId, schoolId: f.identity.schoolId, learnerId: f.identity.learnerId, lifecycleState: "active", createdBy: f.identity.caseManager.id });

    // Run ids are per-run: the scratch database is shared across runs.
    const RUN = `CHG-TEST-${crypto.randomUUID()}`;
    const dry = await reconcilePlanHeads(s.db, { tenantId });
    expect(dry).toMatchObject({ mode: "dry_run", applied: [] });
    expect(dry.candidates.map((c) => [c.kind, c.planId, c.activePointer, c.activeVersionIds])).toEqual([["pointer_mismatch", f.planId, null, [f.versionId]]]);
    expect(dry.needsDecision.map((n) => n.kind)).toEqual(["active_without_version"]);
    expect(await pointer(s, f.planId)).toBeNull();

    const applied = await reconcilePlanHeads(s.db, { tenantId, apply: true, runId: RUN });
    expect(applied.applied).toEqual([{ planId: f.planId, tenantId, before: { activeVersionId: null }, after: { activeVersionId: f.versionId } }]);
    expect(await pointer(s, f.planId)).toBe(f.versionId);
    const records = await s.db.select().from(spedTasks).where(and(eq(spedTasks.planId, f.planId), eq(spedTasks.kind, "plan_head_reconciliation")));
    expect(records).toHaveLength(1);
    expect(records[0]!.payload).toMatchObject({ runId: RUN, finding: "pointer_mismatch", before: { activeVersionId: null }, after: { activeVersionId: f.versionId } });
    // The plan that needs a person was not touched.
    expect((await auditPlanHeads(s.db, { tenantId })).findings.map((x) => x.kind)).toEqual(["active_without_version"]);

    // Running it again finds nothing to do.
    expect((await reconcilePlanHeads(s.db, { tenantId, apply: true, runId: `${RUN}-again` })).applied).toEqual([]);

    const reverted = await revertPlanHeadRun(s.db, RUN);
    expect(reverted.reverted.map((r) => r.planId)).toEqual([f.planId]);
    expect(await pointer(s, f.planId)).toBeNull();
    // A revert is not repeated, and a pointer someone has since moved is left alone.
    expect((await revertPlanHeadRun(s.db, RUN)).reverted).toEqual([]);
  }, 180_000);
});

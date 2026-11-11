/**
 * Plan-head audit and reconciliation.
 *
 * Until `lib/activation.ts` there were three ways for a plan to become
 * "active" and only one of them moved the version, the pointer and the
 * duties together. Records written through the other two can be
 * inconsistent in ways the single activation operation now refuses to build
 * on (`plan_head_changed`). This module FINDS those records and repairs the
 * one class that has exactly one right answer.
 *
 * Findings (ids and states only — never content):
 *   pointer_mismatch         exactly ONE active version exists and the plan's
 *                            active pointer is empty or names another row.
 *                            REPAIRABLE: point at the active version.
 *   active_without_version   the plan says `active` and has no active
 *                            version at all (a state-only transition).
 *   multiple_active_versions more than one version of the plan is active.
 *   lifecycle_not_in_force   a version is active but the plan's lifecycle is
 *                            not one in which a plan is in force.
 *   active_version_unsigned  the active version has no valid signature on
 *                            its current content hash.
 *   active_version_uncovered the active version has items that need an
 *                            implementer and have no live responsibility.
 * Everything but `pointer_mismatch` needs a person: which version is the
 * legal one, whether the plan was ever lawfully activated, who implements
 * what. Those are listed under `needsDecision` and are NEVER acted on.
 *
 * Apply is scoped (tenant / limit), idempotent, and reversible: each repair
 * is one transaction that re-checks the finding under a row lock and writes
 * a `plan_head_reconciliation` record carrying the run id and the exact
 * before / after values; `revertPlanHeadRun` restores `before` wherever the
 * pointer still equals `after`.
 */
import { and, eq } from "drizzle-orm";
import { spedIepPlans, spedIepVersions, spedSignatures, spedTasks, type Database } from "@aivo/db";
import { evaluateImplementationCoverage } from "./implementation.js";

export type PlanHeadFindingKind =
  | "pointer_mismatch"
  | "active_without_version"
  | "multiple_active_versions"
  | "lifecycle_not_in_force"
  | "active_version_unsigned"
  | "active_version_uncovered";

export interface PlanHeadFinding {
  kind: PlanHeadFindingKind;
  tenantId: string;
  planId: string;
  learnerId: string;
  lifecycleState: string;
  activePointer: string | null;
  activeVersionIds: string[];
  detail?: Record<string, unknown>;
}

export interface PlanHeadRepair {
  planId: string;
  tenantId: string;
  before: { activeVersionId: string | null };
  after: { activeVersionId: string };
}

export interface PlanHeadReport {
  runId: string;
  mode: "dry_run" | "apply";
  scannedAt: string;
  tenantId: string | null;
  limit: number;
  plansScanned: number;
  /** Repairable findings (pointer_mismatch). */
  candidates: PlanHeadFinding[];
  /** Findings that need a person; never acted on. */
  needsDecision: PlanHeadFinding[];
  applied: PlanHeadRepair[];
  summary: Record<PlanHeadFindingKind, number>;
}

/** Lifecycle states in which a plan has a version in force. */
const IN_FORCE_STATES = ["active", "amendment_proposed", "amendment_review", "superseded"];
export const PLAN_HEAD_RECONCILIATION_KIND = "plan_head_reconciliation";
const DEFAULT_LIMIT = 500;

export async function auditPlanHeads(db: Database, opts: { tenantId?: string; limit?: number } = {}): Promise<{ plansScanned: number; findings: PlanHeadFinding[] }> {
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const plans = await db
    .select()
    .from(spedIepPlans)
    .where(opts.tenantId ? eq(spedIepPlans.tenantId, opts.tenantId) : undefined)
    .orderBy(spedIepPlans.createdAt)
    .limit(limit);
  const findings: PlanHeadFinding[] = [];
  for (const plan of plans) {
    const active = await db.select({ id: spedIepVersions.id, contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(and(eq(spedIepVersions.planId, plan.id), eq(spedIepVersions.state, "active")));
    const base = { tenantId: plan.tenantId, planId: plan.id, learnerId: plan.learnerId, lifecycleState: plan.lifecycleState, activePointer: plan.activeVersionId ?? null, activeVersionIds: active.map((v) => v.id) };
    if (active.length > 1) {
      findings.push({ kind: "multiple_active_versions", ...base });
      continue; // nothing below is decidable until a person picks the legal version
    }
    if (active.length === 0) {
      if (plan.lifecycleState === "active" || plan.activeVersionId) findings.push({ kind: "active_without_version", ...base });
      continue;
    }
    const version = active[0]!;
    if ((plan.activeVersionId ?? null) !== version.id) findings.push({ kind: "pointer_mismatch", ...base });
    if (!IN_FORCE_STATES.includes(plan.lifecycleState)) findings.push({ kind: "lifecycle_not_in_force", ...base });
    const signatures = await db.select({ validity: spedSignatures.validity, versionHash: spedSignatures.versionHash }).from(spedSignatures).where(eq(spedSignatures.versionId, version.id));
    if (!signatures.some((s) => s.validity === "valid" && s.versionHash === version.contentHash)) findings.push({ kind: "active_version_unsigned", ...base });
    const coverage = await evaluateImplementationCoverage(db, version.id);
    const uncovered = coverage.uncovered.length + coverage.providerAutoAssignments.length;
    if (uncovered > 0) {
      findings.push({ kind: "active_version_uncovered", ...base, detail: { uncoveredCount: coverage.uncovered.length, namedProviderWithoutDuty: coverage.providerAutoAssignments.length, subjects: [...coverage.uncovered.map((u) => ({ subjectKind: u.subjectKind, subjectId: u.subjectId })), ...coverage.providerAutoAssignments.map((p) => ({ subjectKind: "service_prescription", subjectId: p.prescriptionId }))] } });
    }
  }
  return { plansScanned: plans.length, findings };
}

function summarize(findings: PlanHeadFinding[]): Record<PlanHeadFindingKind, number> {
  const summary: Record<PlanHeadFindingKind, number> = { pointer_mismatch: 0, active_without_version: 0, multiple_active_versions: 0, lifecycle_not_in_force: 0, active_version_unsigned: 0, active_version_uncovered: 0 };
  for (const f of findings) summary[f.kind] += 1;
  return summary;
}

export async function reconcilePlanHeads(db: Database, opts: { apply?: boolean; tenantId?: string; limit?: number; runId?: string } = {}): Promise<PlanHeadReport> {
  const runId = opts.runId ?? crypto.randomUUID();
  const { plansScanned, findings } = await auditPlanHeads(db, opts);
  const candidates = findings.filter((f) => f.kind === "pointer_mismatch");
  const report: PlanHeadReport = {
    runId,
    mode: opts.apply ? "apply" : "dry_run",
    scannedAt: new Date().toISOString(),
    tenantId: opts.tenantId ?? null,
    limit: opts.limit ?? DEFAULT_LIMIT,
    plansScanned,
    candidates,
    needsDecision: findings.filter((f) => f.kind !== "pointer_mismatch"),
    applied: [],
    summary: summarize(findings),
  };
  if (!opts.apply) return report;

  for (const candidate of candidates) {
    const repair = await db.transaction(async (tx) => {
      // Re-decide under the locks, versions before plan (the order
      // activation takes): the finding must still be exactly what was
      // scanned, or this plan is left alone.
      const active = await tx.select({ id: spedIepVersions.id }).from(spedIepVersions).where(and(eq(spedIepVersions.planId, candidate.planId), eq(spedIepVersions.state, "active"))).for("update");
      const [plan] = await tx.select().from(spedIepPlans).where(eq(spedIepPlans.id, candidate.planId)).for("update");
      if (!plan || active.length !== 1 || (plan.activeVersionId ?? null) === active[0]!.id) return null;
      const before = { activeVersionId: plan.activeVersionId ?? null };
      const after = { activeVersionId: active[0]!.id };
      await tx.update(spedIepPlans).set({ activeVersionId: after.activeVersionId, updatedAt: new Date() }).where(eq(spedIepPlans.id, plan.id));
      await tx
        .insert(spedTasks)
        .values({
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          planId: plan.id,
          kind: PLAN_HEAD_RECONCILIATION_KIND,
          title: "Plan head reconciled",
          description: "The plan's active pointer was set to its one active version by a reconciliation run.",
          deepLink: `/iep/plans/${plan.id}`,
          assigneeRole: "case_manager",
          state: "completed",
          completedAt: new Date(),
          dedupeKey: `plan-head:${runId}:${plan.id}`,
          payload: { runId, finding: "pointer_mismatch", before, after },
        })
        .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] });
      return { planId: plan.id, tenantId: plan.tenantId, before, after };
    });
    if (repair) report.applied.push(repair);
  }
  return report;
}

/** Undo an apply run: restore `before` wherever the pointer still equals what the run set. */
export async function revertPlanHeadRun(db: Database, runId: string): Promise<{ runId: string; reverted: PlanHeadRepair[]; skipped: { planId: string; reason: "pointer_moved_since" }[] }> {
  const records = await db.select().from(spedTasks).where(eq(spedTasks.kind, PLAN_HEAD_RECONCILIATION_KIND));
  const mine = records.filter((r) => (r.payload as { runId?: string }).runId === runId && !(r.payload as { revertedAt?: string }).revertedAt);
  const reverted: PlanHeadRepair[] = [];
  const skipped: { planId: string; reason: "pointer_moved_since" }[] = [];
  for (const record of mine) {
    const payload = record.payload as { before: { activeVersionId: string | null }; after: { activeVersionId: string } };
    const done = await db.transaction(async (tx) => {
      const [plan] = await tx.select().from(spedIepPlans).where(eq(spedIepPlans.id, record.planId!)).for("update");
      if (!plan || plan.activeVersionId !== payload.after.activeVersionId) return false;
      await tx.update(spedIepPlans).set({ activeVersionId: payload.before.activeVersionId, updatedAt: new Date() }).where(eq(spedIepPlans.id, plan.id));
      await tx.update(spedTasks).set({ payload: { ...(record.payload as object), revertedAt: new Date().toISOString() } }).where(eq(spedTasks.id, record.id));
      return true;
    });
    if (done) reverted.push({ planId: record.planId!, tenantId: record.tenantId, before: payload.before, after: payload.after });
    else skipped.push({ planId: record.planId!, reason: "pointer_moved_since" });
  }
  return { runId, reverted, skipped };
}

// Re-exported for callers that only need the list of kinds.
export const PLAN_HEAD_FINDING_KINDS: readonly PlanHeadFindingKind[] = ["pointer_mismatch", "active_without_version", "multiple_active_versions", "lifecycle_not_in_force", "active_version_unsigned", "active_version_uncovered"];

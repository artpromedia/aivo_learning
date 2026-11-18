/**
 * Strict read-only projections over canonical `sped_*` tables for cross-service
 * governance and safety gates (`identity-svc` cutover readiness verification and
 * `family-svc` Learner Voice school-team authority conflict checks).
 *
 * Canonical writes remain exclusively inside `services/iep-svc` (`CANONICAL_OWNERSHIP.md`).
 */
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import {
  iepGoals,
  iepPresentLevels,
  iepProfiles,
  iepRecords,
  iepServices,
  learners,
  spedAccommodations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMigrationConflicts,
  spedMigrationReceipts,
  spedMigrationRuns,
} from "./schema/index.js";

export const CANONICAL_IEP_ACCOMMODATIONS_SOURCE = "sped_accommodations" as const;
export const CANONICAL_IEP_GOALS_SOURCE = "sped_goals" as const;
export const CANONICAL_IEP_GOAL_OBJECTIVE_SOURCE = "sped_goal" as const;

export type CanonicalIepAccommodationsSource = typeof CANONICAL_IEP_ACCOMMODATIONS_SOURCE;
export type CanonicalIepGoalsSource = typeof CANONICAL_IEP_GOALS_SOURCE;
export type CanonicalIepGoalObjectiveSource = typeof CANONICAL_IEP_GOAL_OBJECTIVE_SOURCE;

export interface IepCutoverGateVerification {
  ready: boolean;
  blockers: string[];
  appliedRunIds: string[];
  receiptIds: string[];
}

const OPEN_MIGRATION_STATES = new Set([
  "created",
  "inventory",
  "dry_run",
  "conflicts_pending",
  "ready_to_apply",
  "applying",
  "failed",
]);

function parseCleanParityTimestamp(ref: string | null | undefined): Date | null {
  if (!ref || !ref.startsWith("parity:clean:0:")) return null;
  const iso = ref.slice("parity:clean:0:".length).trim();
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Read-only verification for positive `iepCanonicalCutover` tenant overrides:
 * requires at least one applied `sped_migration_runs` row for `tenantId`,
 * zero open/failed runs, zero unresolved conflicts, a signed non-dry-run
 * `sped_migration_receipts` row matching each applied run, a clean zero-finding
 * `reconciliation_report_ref` (`parity:clean:0:<ISO>`), zero legacy IEP source
 * mutations after that parity comparison, and human adoption (`active_version_id`)
 * on every non-archived/non-superseded migrated canonical plan.
 */
export async function verifyCanonicalIepCutoverReadiness(
  db: unknown,
  tenantId: string,
): Promise<IepCutoverGateVerification> {
  const d = db as any;
  const blockers: string[] = [];
  const runs = await d
    .select()
    .from(spedMigrationRuns)
    .where(eq(spedMigrationRuns.tenantId, tenantId));

  const applied = runs.filter((r: any) => r.state === "applied");
  const open = runs.filter((r: any) => OPEN_MIGRATION_STATES.has(String(r.state)));

  if (applied.length === 0) blockers.push("no_applied_migration_run");
  if (open.length > 0) blockers.push("migration_run_in_progress");

  const receiptIds: string[] = [];
  if (applied.length > 0) {
    const appliedIds = applied.map((r: any) => r.id as string);
    const [openConflicts, receipts] = await Promise.all([
      d
        .select({ id: spedMigrationConflicts.id, runId: spedMigrationConflicts.runId })
        .from(spedMigrationConflicts)
        .where(
          and(
            eq(spedMigrationConflicts.tenantId, tenantId),
            inArray(spedMigrationConflicts.runId, appliedIds),
            eq(spedMigrationConflicts.state, "open"),
          ),
        ),
      d
        .select()
        .from(spedMigrationReceipts)
        .where(
          and(
            eq(spedMigrationReceipts.tenantId, tenantId),
            inArray(spedMigrationReceipts.runId, appliedIds),
          ),
        ),
    ]);

    if (openConflicts.length > 0) {
      blockers.push(`unresolved_conflicts:${openConflicts.length}`);
    }

    for (const run of applied) {
      if (!run.signedBy) {
        blockers.push(`unsigned_migration_run:${run.id}`);
      }
      const matchingReceipt = receipts.find(
        (rec: any) =>
          rec.runId === run.id &&
          rec.runState === "applied" &&
          rec.dryRun === false &&
          Boolean(rec.signedBy) &&
          (!run.rollbackRef || rec.id === run.rollbackRef),
      );
      if (!matchingReceipt) {
        blockers.push(`missing_migration_receipt:${run.id}`);
      } else {
        receiptIds.push(matchingReceipt.id as string);
      }

      if (!run.reconciliationReportRef) {
        blockers.push(`parity_not_run:${run.id}`);
        continue;
      }
      if (!String(run.reconciliationReportRef).startsWith("parity:clean:0:")) {
        blockers.push(`parity_drift:${run.id}`);
        continue;
      }
      const parityAt = parseCleanParityTimestamp(run.reconciliationReportRef);
      if (!parityAt) {
        blockers.push(`invalid_parity_timestamp:${run.id}`);
        continue;
      }

      const [driftedProfiles, driftedGoals, driftedRecords] = await Promise.all([
        d
          .select({ id: iepProfiles.id })
          .from(iepProfiles)
          .innerJoin(learners, eq(learners.id, iepProfiles.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepProfiles.updatedAt, parityAt)))
          .limit(1),
        d
          .select({ id: iepGoals.id })
          .from(iepGoals)
          .innerJoin(learners, eq(learners.id, iepGoals.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepGoals.updatedAt, parityAt)))
          .limit(1),
        d
          .select({ id: iepRecords.id })
          .from(iepRecords)
          .innerJoin(learners, eq(learners.id, iepRecords.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepRecords.createdAt, parityAt)))
          .limit(1),
      ]);
      let subRowDrifted = false;
      const tenantProfileIdsRows = await d
        .select({ id: iepProfiles.id })
        .from(iepProfiles)
        .innerJoin(learners, eq(learners.id, iepProfiles.learnerId))
        .where(eq(learners.tenantId, tenantId));
      const profileIds = tenantProfileIdsRows.map((p: any) => p.id as string);
      if (profileIds.length > 0) {
        const [plDrift, svcDrift] = await Promise.all([
          d
            .select({ id: iepPresentLevels.id })
            .from(iepPresentLevels)
            .where(
              and(
                inArray(iepPresentLevels.iepProfileId, profileIds),
                gt(iepPresentLevels.updatedAt, parityAt),
              ),
            )
            .limit(1),
          d
            .select({ id: iepServices.id })
            .from(iepServices)
            .where(
              and(
                inArray(iepServices.iepProfileId, profileIds),
                gt(iepServices.updatedAt, parityAt),
              ),
            )
            .limit(1),
        ]);
        subRowDrifted = plDrift.length > 0 || svcDrift.length > 0;
      }
      if (run.sourceSystem === "aivo_platform_legacy_iep" && Array.isArray(run.sourceFiles)) {
        const profEntry = (run.sourceFiles as { name?: string; rows?: number }[]).find(
          (f) => f.name === "iep_profiles",
        );
        if (profEntry && typeof profEntry.rows === "number" && profEntry.rows !== profileIds.length) {
          subRowDrifted = true;
        }
      }
      if (
        driftedProfiles.length > 0 ||
        driftedGoals.length > 0 ||
        driftedRecords.length > 0 ||
        subRowDrifted
      ) {
        blockers.push(`stale_parity_source_changed:${run.id}`);
      }
    }
  }

  const migrated = await d
    .selectDistinct({
      id: spedIepPlans.id,
      learnerId: spedIepPlans.learnerId,
      lifecycleState: spedIepPlans.lifecycleState,
      activeVersionId: spedIepPlans.activeVersionId,
    })
    .from(spedIepVersions)
    .innerJoin(spedIepPlans, eq(spedIepPlans.id, spedIepVersions.planId))
    .where(
      and(
        eq(spedIepVersions.tenantId, tenantId),
        eq(spedIepVersions.reason, "migration"),
        sql`${spedIepVersions.migrationRunId} IS NOT NULL`,
      ),
    );

  const adoptionRequired = migrated.filter(
    (p: any) =>
      !p.activeVersionId &&
      p.lifecycleState !== "archived" &&
      p.lifecycleState !== "superseded",
  );
  if (adoptionRequired.length > 0) {
    blockers.push(`adoption_required:${adoptionRequired.length}`);
  }

  return {
    ready: blockers.length === 0,
    blockers,
    appliedRunIds: applied.map((r: any) => r.id as string),
    receiptIds,
  };
}

export interface CanonicalIepAccommodationProjection {
  id: string;
  name: string;
  description: string;
  settings: unknown;
}

export interface CanonicalIepGoalProjection {
  id: string;
  domain: string | null;
  statement: string;
  standardRefs: unknown;
  skillRefs: unknown;
}

/**
 * Read-only projection of a learner's active canonical IEP accommodations and goals
 * for Learner Voice conflict routing (`school_team_review`).
 */
export async function readActiveCanonicalIepVoiceAuthority(
  db: unknown,
  tenantId: string,
  learnerId: string,
): Promise<{
  accommodations: CanonicalIepAccommodationProjection[];
  goals: CanonicalIepGoalProjection[];
}> {
  const d = db as any;
  const [accomRows, goalRows] = await Promise.all([
    d
      .select({
        id: spedAccommodations.id,
        name: spedAccommodations.name,
        description: spedAccommodations.description,
        settings: spedAccommodations.settings,
      })
      .from(spedAccommodations)
      .innerJoin(spedIepVersions, eq(spedAccommodations.versionId, spedIepVersions.id))
      .innerJoin(spedIepPlans, eq(spedAccommodations.planId, spedIepPlans.id))
      .where(
        and(
          eq(spedAccommodations.tenantId, tenantId),
          eq(spedAccommodations.learnerId, learnerId),
          or(eq(spedIepVersions.state, "active"), eq(spedIepPlans.activeVersionId, spedIepVersions.id)),
          sql`${spedIepVersions.state} NOT IN ('voided', 'superseded', 'historical')`,
        ),
      )
      .limit(100),
    d
      .select({
        id: spedGoals.id,
        domain: spedGoals.domain,
        statement: spedGoals.statement,
        standardRefs: spedGoals.standardRefs,
        skillRefs: spedGoals.skillRefs,
      })
      .from(spedGoals)
      .innerJoin(spedIepVersions, eq(spedGoals.versionId, spedIepVersions.id))
      .innerJoin(spedIepPlans, eq(spedGoals.planId, spedIepPlans.id))
      .where(
        and(
          eq(spedGoals.tenantId, tenantId),
          eq(spedGoals.learnerId, learnerId),
          or(eq(spedIepVersions.state, "active"), eq(spedIepPlans.activeVersionId, spedIepVersions.id)),
          sql`${spedIepVersions.state} NOT IN ('voided', 'superseded', 'historical')`,
        ),
      )
      .limit(100),
  ]);

  return {
    accommodations: accomRows.map((r: any) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
      description: String(r.description ?? ""),
      settings: r.settings ?? null,
    })),
    goals: goalRows.map((g: any) => ({
      id: String(g.id),
      domain: g.domain ? String(g.domain) : null,
      statement: String(g.statement ?? ""),
      standardRefs: g.standardRefs ?? [],
      skillRefs: g.skillRefs ?? [],
    })),
  };
}

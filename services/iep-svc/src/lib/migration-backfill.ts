/**
 * Legacy IEP → canonical backfill: the database half.
 *
 * `domain/migration-backfill.ts` decides WHAT a run writes; this module reads
 * the platform legacy store into a snapshot, gathers the facts the planner
 * needs, writes a plan inside the caller's transaction, reads the run's rows
 * back for parity, and removes them again on rollback.
 *
 * Rollback removes exactly the rows a run wrote — rows carrying its
 * `migration_run_id`, plus the review tasks it opened — and nothing else. If
 * a person has since built on a migrated plan (opened a draft from it, held a
 * meeting, assigned a duty), the database's own foreign keys refuse the
 * delete, the transaction's savepoint unwinds, and the rollback is reported
 * as blocked with the constraint that held. Human work is never removed to
 * make a rollback succeed.
 */
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import {
  districtSettings,
  verifyMigrationParityReceipt,
  iepGoals,
  iepPresentLevels,
  iepProfiles,
  iepRecords,
  iepServices,
  iepSignatures,
  learners,
  spedAccommodations,
  spedAssistiveTechnology,
  spedGoals,
  spedIdMappings,
  spedIepPlans,
  spedIepVersions,
  spedMigrationConflicts,
  spedMigrationReceipts,
  spedMigrationRuns,
  spedModifications,
  spedPresentLevels,
  spedTasks,
  type Database,
  type SpedMigrationRunRow,
} from "@aivo/db";
import { createTenantFlagResolver, isValidFlagKey, type TenantOverrides } from "@aivo/feature-flags";
import {
  LEGACY_SNAPSHOT_FORMAT,
  LEGACY_SOURCE_SYSTEMS,
  canonicalIdFor,
  type BackfillPlan,
  type CanonicalMigratedRow,
  type ExistingCanonicalPlan,
  type LearnerScope,
  type LegacyIepRecord,
  type LegacyIepSnapshot,
  type LegacyOrphan,
  type LegacySupport,
  type PlannedRow,
  type PlanningContext,
} from "../domain/migration-backfill.js";
import { computeVersionContentHash } from "./version-content.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

export const PLATFORM_LEGACY_SOURCE = "aivo_platform_legacy_iep" as const;

const iso = (d: Date | string | null | undefined): string | null => (d ? new Date(d).toISOString() : null);

/** Legacy `accommodations` / `assistive_technology` jsonb: a list of strings or `{ name, description }` objects. */
function jsonItems(value: unknown): { name: string; detail: string | null; kind?: string }[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === "string") return { name: item, detail: null };
    const o = (item ?? {}) as Record<string, unknown>;
    const name = [o.name, o.title, o.label, o.device].find((v) => typeof v === "string") as string | undefined;
    const detail = [o.description, o.detail, o.notes, o.purpose].find((v) => typeof v === "string") as string | undefined;
    return { name: name ?? "", detail: detail ?? null, kind: typeof o.kind === "string" ? o.kind : undefined };
  });
}

/**
 * Read the tenant's platform legacy IEP store (`iep_profiles` and what hangs
 * off it) into a snapshot. Read-only: the migration never writes a legacy
 * table. Rows are ordered by id so two reads of an unchanged store produce
 * the same snapshot.
 */
export async function readPlatformLegacySnapshot(db: Database, tenantId: string): Promise<LegacyIepSnapshot> {
  const profiles = await db
    .select({ profile: iepProfiles })
    .from(iepProfiles)
    .innerJoin(learners, eq(learners.id, iepProfiles.learnerId))
    .where(eq(learners.tenantId, tenantId))
    .orderBy(iepProfiles.id);
  const profileIds = profiles.map((p) => p.profile.id);
  const tenantGoals = await db
    .select({ goal: iepGoals })
    .from(iepGoals)
    .innerJoin(learners, eq(learners.id, iepGoals.learnerId))
    .where(eq(learners.tenantId, tenantId))
    .orderBy(iepGoals.id);
  const [presentLevels, services, signatures] = profileIds.length
    ? await Promise.all([
        db.select().from(iepPresentLevels).where(inArray(iepPresentLevels.iepProfileId, profileIds)).orderBy(iepPresentLevels.id),
        db.select().from(iepServices).where(inArray(iepServices.iepProfileId, profileIds)).orderBy(iepServices.id),
        db.select().from(iepSignatures).where(inArray(iepSignatures.iepProfileId, profileIds)).orderBy(iepSignatures.id),
      ])
    : [[], [], []];

  const orphans: LegacyOrphan[] = [];
  const known = new Set(profileIds);
  for (const { goal } of tenantGoals) {
    if (!goal.iepProfileId || !known.has(goal.iepProfileId)) {
      orphans.push({ sourceTable: "iep_goals", sourceId: goal.id, kind: "goal", missing: goal.iepProfileId ? `iep_profiles ${goal.iepProfileId}` : "an IEP profile (the goal names none)" });
    }
  }

  const records: LegacyIepRecord[] = profiles.map(({ profile }) => {
    const supports: LegacySupport[] = jsonItems(profile.accommodations).map((item, i) => ({
      sourceTable: "iep_profiles.accommodations",
      sourceId: `${profile.id}#${i}`,
      kind: item.kind === "modification" ? "modification" : "accommodation",
      name: item.name,
      detail: item.detail,
    }));
    const inlineGoals = Array.isArray(profile.goals) ? profile.goals : [];
    const unmapped: Record<string, unknown> = {};
    if (inlineGoals.length > 0) unmapped.inlineGoals = inlineGoals;
    if (profile.communicationSystem) unmapped.communicationSystem = profile.communicationSystem;
    if (profile.placement) unmapped.placement = profile.placement;
    if (profile.recommendedFunctioningLevel) unmapped.recommendedFunctioningLevel = profile.recommendedFunctioningLevel;
    if (profile.gradeLevel) unmapped.gradeLevel = profile.gradeLevel;
    const categories = Array.isArray(profile.disabilityCategories) ? (profile.disabilityCategories as unknown[]).filter((c): c is string => typeof c === "string") : [];
    return {
      sourceTable: "iep_profiles",
      sourceId: profile.id,
      learnerId: profile.learnerId,
      lifecycleState: profile.lifecycleState,
      inForce: profile.lifecycleState === "finalised",
      reviewDate: iso(profile.reviewDate),
      reevaluationDue: null,
      eligibilityPrimary: categories[0] ?? null,
      eligibilitySecondary: categories[1] ?? null,
      presentLevels: presentLevels.filter((r) => r.iepProfileId === profile.id).map((r) => ({ sourceTable: "iep_present_levels", sourceId: r.id, area: r.area, narrative: r.narrative })),
      goals: tenantGoals
        .filter(({ goal }) => goal.iepProfileId === profile.id)
        .map(({ goal }) => ({ sourceTable: "iep_goals", sourceId: goal.id, statement: goal.goalText, domain: goal.domain, baseline: goal.baseline, target: goal.targetCriteria, progressPercent: goal.currentProgress, status: goal.status })),
      supports,
      assistiveTechnology: jsonItems(profile.assistiveTechnology).map((item, i) => ({ sourceTable: "iep_profiles.assistive_technology", sourceId: `${profile.id}#${i}`, device: item.name, purpose: item.detail })),
      services: services.filter((r) => r.iepProfileId === profile.id).map((r) => ({ sourceTable: "iep_services", sourceId: r.id, serviceType: r.serviceType, providerRole: r.providerRole, minutesPerWeek: r.minutesPerWeek, frequency: r.frequency, location: r.location })),
      progress: [],
      // The platform store binds a signature to a profile, not to content.
      signatures: signatures.filter((r) => r.iepProfileId === profile.id).map((r) => ({ sourceTable: "iep_signatures", sourceId: r.id, role: r.signerRole, signedAt: iso(r.signedAt)!, validity: r.status === "signed" ? "valid" : r.status, versionHash: "" })),
      unmapped,
    };
  });

  return { format: LEGACY_SNAPSHOT_FORMAT, sourceSystem: PLATFORM_LEGACY_SOURCE, tenantId, records, orphans };
}

/** Facts the planner needs about the canonical plane and the people who have already decided things. */
export async function loadPlanningContext(db: Database, run: SpedMigrationRunRow, snapshot: LegacyIepSnapshot): Promise<PlanningContext> {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const learnerIds = [...new Set(snapshot.records.map((r) => r.learnerId).filter((id) => UUID_RE.test(id)))];
  const learnerScopes = new Map<string, LearnerScope | null>();
  const canonicalPlans = new Map<string, ExistingCanonicalPlan[]>();
  for (let i = 0; i < learnerIds.length; i += 500) {
    const chunk = learnerIds.slice(i, i + 500);
    const rows = await db.select({ id: learners.id, schoolId: learners.schoolId }).from(learners).where(and(eq(learners.tenantId, run.tenantId), inArray(learners.id, chunk)));
    for (const row of rows) {
      // Same scope stamping as plan creation: the tenant is the district.
      learnerScopes.set(row.id, row.schoolId ? { tenantId: run.tenantId, districtId: run.tenantId, schoolId: row.schoolId, learnerId: row.id } : null);
    }
    const plans = await db
      .select({ id: spedIepPlans.id, learnerId: spedIepPlans.learnerId, lifecycleState: spedIepPlans.lifecycleState, sourceSystem: spedIepPlans.sourceSystem, sourceTable: spedIepPlans.sourceTable, sourceId: spedIepPlans.sourceId })
      .from(spedIepPlans)
      .where(and(eq(spedIepPlans.tenantId, run.tenantId), inArray(spedIepPlans.learnerId, chunk)));
    const counts = plans.length
      ? await db.select({ planId: spedIepVersions.planId, n: sql<number>`count(*)::int` }).from(spedIepVersions).where(inArray(spedIepVersions.planId, plans.map((p) => p.id))).groupBy(spedIepVersions.planId)
      : [];
    const versionCount = new Map(counts.map((c) => [c.planId, Number(c.n)]));
    for (const plan of plans) canonicalPlans.set(plan.learnerId, [...(canonicalPlans.get(plan.learnerId) ?? []), { ...plan, versionCount: versionCount.get(plan.id) ?? 0 }]);
  }
  const resolved = await db.select().from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.runId, run.id), eq(spedMigrationConflicts.state, "resolved")));
  const resolutions = new Map<string, string>();
  for (const c of resolved) {
    const key = (c.detail as { key?: string } | null)?.key;
    if (key && c.resolution) resolutions.set(key, c.resolution);
  }
  const landedVersions = new Map<string, string>();
  const sourceByVersion = new Map(snapshot.records.map((r) => [canonicalIdFor(run.tenantId, snapshot.sourceSystem, r.sourceTable, r.sourceId, "sped_iep_versions"), r]));
  const versionIds = [...sourceByVersion.keys()];
  for (let i = 0; i < versionIds.length; i += 500) {
    const landed = await db.select({ id: spedIepVersions.id, runId: spedIepVersions.migrationRunId }).from(spedIepVersions)
      .where(and(eq(spedIepVersions.tenantId, run.tenantId), inArray(spedIepVersions.id, versionIds.slice(i, i + 500))));
    const runIds = [...new Set(landed.flatMap((v) => v.runId ? [v.runId] : []))];
    const attachments = runIds.length ? await db.select().from(spedMigrationConflicts).where(and(
      eq(spedMigrationConflicts.tenantId, run.tenantId), inArray(spedMigrationConflicts.runId, runIds),
      eq(spedMigrationConflicts.state, "resolved"), eq(spedMigrationConflicts.resolution, "attach_to_existing_plan"),
    )) : [];
    // The approved disposition pins the intended plan. Reading the planId from
    // the migrated version itself would accept a version moved to another plan.
    const approved = new Map<string, string>();
    for (const conflict of attachments) {
      const ids = (conflict.detail as { canonicalPlanIds?: unknown[] } | null)?.canonicalPlanIds;
      if (ids?.length === 1 && typeof ids[0] === "string") approved.set(`${conflict.runId}|${conflict.sourceTable}|${conflict.sourceId}`, ids[0]);
    }
    for (const version of landed) {
      const r = sourceByVersion.get(version.id)!;
      const intended = approved.get(`${version.runId}|${r.sourceTable}|${r.sourceId}`);
      landedVersions.set(version.id, intended ?? canonicalIdFor(run.tenantId, snapshot.sourceSystem, r.sourceTable, r.sourceId, "sped_iep_plans"));
    }
  }
  return { runId: run.id, learnerScopes, canonicalPlans, resolutions, landedVersions };
}

const TABLES = {
  sped_present_levels: spedPresentLevels,
  sped_goals: spedGoals,
  sped_accommodations: spedAccommodations,
  sped_modifications: spedModifications,
  sped_assistive_technology: spedAssistiveTechnology,
} as const;
/** Child tables first: the order rows are removed in on rollback. */
const ROLLBACK_ORDER = [spedPresentLevels, spedGoals, spedAccommodations, spedModifications, spedAssistiveTechnology] as const;

const reviewTaskKey = (planId: string) => `migration_review:${planId}`;

/** The canonical record moved between planning and writing; the apply is abandoned whole. */
export class BackfillPreconditionError extends Error {}

export interface AppliedBackfill {
  plans: number;
  rows: number;
  reviewTasks: number;
  idMappings: number;
}

/**
 * Write a conflict-free plan. Every row carries the run's provenance; every
 * source id gets its deterministic mapping. Idempotent for a source row that
 * a previous run already landed and was not rolled back: the existing row is
 * left exactly as it is (the mapping table is the record that it is there).
 */
export async function applyBackfill(tx: Tx, run: SpedMigrationRunRow, plan: BackfillPlan, actorId: string): Promise<AppliedBackfill> {
  let rows = 0;
  let reviewTasks = 0;
  let idMappings = 0;
  const audit = { createdBy: actorId, updatedBy: actorId, source: "migration" };
  const map = async (prov: PlannedRow["provenance"], canonicalTable: string, canonicalId: string) => {
    const inserted = await tx
      .insert(spedIdMappings)
      .values({ tenantId: run.tenantId, sourceSystem: prov.sourceSystem, sourceTable: prov.sourceTable, sourceId: prov.sourceId, canonicalTable, canonicalId, migrationRunId: run.id, sourceDigest: prov.sourceDigest })
      .onConflictDoNothing({ target: [spedIdMappings.tenantId, spedIdMappings.sourceSystem, spedIdMappings.sourceTable, spedIdMappings.sourceId] })
      .returning({ id: spedIdMappings.id });
    idMappings += inserted.length;
  };

  for (const p of plan.plans) {
    const [existing] = await tx.select({ id: spedIepVersions.id }).from(spedIepVersions).where(eq(spedIepVersions.id, p.versionId));
    if (existing) continue;
    if (p.attachedToExistingPlan) {
      // The plan head is someone else's row: held, checked, never rewritten.
      const [head] = await tx.select({ id: spedIepPlans.id }).from(spedIepPlans).where(and(eq(spedIepPlans.id, p.planId), eq(spedIepPlans.tenantId, run.tenantId), eq(spedIepPlans.learnerId, p.learnerId), eq(spedIepPlans.districtId, p.scope.districtId), eq(spedIepPlans.schoolId, p.scope.schoolId))).for("update");
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(spedIepVersions).where(eq(spedIepVersions.planId, p.planId));
      if (!head || Number(n) > 0) throw new BackfillPreconditionError(`plan ${p.planId} is no longer an empty plan head`);
    } else {
      await tx.insert(spedIepPlans).values({ id: p.planId, ...p.scope, lifecycleState: p.lifecycleState, ...p.planValues, ...audit, ...p.planProvenance });
    }
    // The immutable record of what the legacy store held. Never `active`.
    await tx.insert(spedIepVersions).values({ id: p.versionId, ...p.scope, planId: p.planId, versionNumber: 0, state: "historical", contentHash: "pending", reason: "migration", ...audit, ...p.versionProvenance });
    for (const row of p.rows) {
      await tx.insert(TABLES[row.canonicalTable]).values({ id: row.id, ...p.scope, planId: p.planId, versionId: p.versionId, ...row.values, ...audit, ...row.provenance });
      await map(row.provenance, row.canonicalTable, row.id);
      rows += 1;
    }
    await tx.update(spedIepVersions).set({ contentHash: await computeVersionContentHash(tx, p.versionId) }).where(eq(spedIepVersions.id, p.versionId));
    await map(p.planProvenance, p.attachedToExistingPlan ? "sped_iep_versions" : "sped_iep_plans", p.attachedToExistingPlan ? p.versionId : p.planId);

    if (p.inForceAtSource || p.manualEntry.length > 0) {
      const inserted = await tx
        .insert(spedTasks)
        .values({
          tenantId: p.scope.tenantId,
          districtId: p.scope.districtId,
          schoolId: p.scope.schoolId,
          learnerId: p.learnerId,
          planId: p.planId,
          kind: "migration_review",
          title: p.lifecycleState === "draft" ? "Adopt the migrated IEP" : "Review the migrated IEP record",
          description:
            p.lifecycleState === "draft"
              ? "This IEP was in force in the previous system. Open a draft from the migrated record, enter the items listed here by hand, and take it through team review, signatures and activation."
              : "A closed IEP record was migrated from the previous system. The items listed here could not be expressed as structured entries.",
          deepLink: `/iep/plans/${p.planId}/versions/${p.versionId}`,
          assigneeRole: "case_manager",
          dedupeKey: reviewTaskKey(p.planId),
          payload: { migrationRunId: run.id, versionId: p.versionId, inForceAtSource: p.inForceAtSource, signedAtSource: p.signedAtSource, manualEntry: p.manualEntry },
          ...audit,
        })
        .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] })
        .returning({ id: spedTasks.id });
      reviewTasks += inserted.length;
    }
  }
  return { plans: plan.plans.length, rows, reviewTasks, idMappings };
}

const PARITY_FIELDS: Record<string, readonly string[]> = {
  sped_iep_plans: ["annualReviewDue", "reevaluationDue", "eligibilityPrimaryCategory", "eligibilitySecondaryCategory"],
  sped_present_levels: ["area", "narrative"],
  sped_goals: ["statement", "domain", "baselineStatement", "targetStatement", "standardRefs", "skillRefs", "objectivesRequired"],
  sped_accommodations: ["name", "description", "contexts", "settings"],
  sped_modifications: ["name", "description", "curriculumImpact", "settings"],
  sped_assistive_technology: ["device", "purpose", "kind", "settings"],
};

/** Every canonical row the run wrote, with the fields the transform planned. */
export async function loadMigratedRows(db: Database | Tx, run: SpedMigrationRunRow): Promise<CanonicalMigratedRow[]> {
  const out: CanonicalMigratedRow[] = [];
  const scopeFields = ["tenantId", "districtId", "schoolId", "learnerId"];
  const tables: [string, Tx][] = [["sped_iep_plans", spedIepPlans], ["sped_iep_versions", spedIepVersions], ...Object.entries(TABLES)];
  for (const [canonicalTable, table] of tables) {
    const where = and(eq(table.migrationRunId, run.id), eq(table.tenantId, run.tenantId));
    const rows: Record<string, unknown>[] = canonicalTable === "sped_iep_versions"
      ? (await db.select({ version: spedIepVersions, planLearnerId: spedIepPlans.learnerId, planTenantId: spedIepPlans.tenantId,
          planDistrictId: spedIepPlans.districtId, planSchoolId: spedIepPlans.schoolId }).from(spedIepVersions)
          .leftJoin(spedIepPlans, and(eq(spedIepPlans.id, spedIepVersions.planId), eq(spedIepPlans.tenantId, run.tenantId))).where(where))
          .map(({ version, ...head }: { version: Record<string, unknown> }) => ({ ...version, ...head }))
      : await db.select().from(table).where(where);
    const links = canonicalTable === "sped_iep_plans" ? [] : canonicalTable === "sped_iep_versions"
      ? ["planId", "planLearnerId", "planTenantId", "planDistrictId", "planSchoolId"] : ["planId", "versionId"];
    const fields = [...scopeFields, ...links, ...(PARITY_FIELDS[canonicalTable] ?? [])];
    for (const row of rows) {
      out.push({ canonicalTable, id: row.id as string, sourceTable: (row.sourceTable as string) ?? null, sourceId: (row.sourceId as string) ?? null, sourceDigest: (row.sourceDigest as string) ?? null, values: Object.fromEntries(fields.map((f) => [f, row[f] ?? null])) });
    }
  }
  return out;
}

export type RollbackOutcome =
  | { ok: true; removed: { plans: number; versions: number; rows: number; reviewTasks: number; idMappings: number } }
  | { ok: false; blockedBy: { constraint: string | null; table: string | null; detail: string | null } };

/**
 * Remove what the run wrote. Runs in a savepoint: a foreign key held by work
 * someone did on a migrated plan unwinds the whole removal and is reported.
 */
export async function rollbackBackfill(tx: Tx, run: SpedMigrationRunRow): Promise<RollbackOutcome> {
  // A version someone created on a plan that carries a migrated record — an
  // adoption draft, an amendment — was built on that record. Its rows point
  // back at the migrated rows by lineage, which no foreign key guards (and a
  // record attached to an existing plan head leaves the plan row in place),
  // so this is checked explicitly rather than left to the database.
  const landed: { planId: string }[] = await tx.select({ planId: spedIepVersions.planId }).from(spedIepVersions).where(eq(spedIepVersions.migrationRunId, run.id));
  const landedPlanIds = [...new Set(landed.map((v) => v.planId))];
  if (landedPlanIds.length > 0) {
    const built: { id: string; planId: string }[] = await tx
      .select({ id: spedIepVersions.id, planId: spedIepVersions.planId })
      .from(spedIepVersions)
      .where(and(inArray(spedIepVersions.planId, landedPlanIds), sql`${spedIepVersions.migrationRunId} IS DISTINCT FROM ${run.id}`));
    if (built.length > 0) {
      return { ok: false, blockedBy: { constraint: null, table: "sped_iep_versions", detail: `${built.length} version(s) were created on ${new Set(built.map((v) => v.planId)).size} migrated plan(s) after the migration` } };
    }
  }
  try {
    return await tx.transaction(async (sp: Tx) => {
      const plans: { id: string }[] = await sp.select({ id: spedIepPlans.id }).from(spedIepPlans).where(eq(spedIepPlans.migrationRunId, run.id));
      const planIds = plans.map((p) => p.id);
      let reviewTasks = 0;
      if (planIds.length > 0) {
        const removed = await sp
          .delete(spedTasks)
          .where(and(eq(spedTasks.tenantId, run.tenantId), eq(spedTasks.kind, "migration_review"), inArray(spedTasks.dedupeKey, planIds.map(reviewTaskKey))))
          .returning({ id: spedTasks.id });
        reviewTasks = removed.length;
      }
      let rows = 0;
      for (const table of ROLLBACK_ORDER) {
        const removed = await sp.delete(table).where(eq(table.migrationRunId, run.id)).returning({ id: table.id });
        rows += removed.length;
      }
      const versions = await sp.delete(spedIepVersions).where(eq(spedIepVersions.migrationRunId, run.id)).returning({ id: spedIepVersions.id });
      const removedPlans = await sp.delete(spedIepPlans).where(eq(spedIepPlans.migrationRunId, run.id)).returning({ id: spedIepPlans.id });
      const mappings = await sp.delete(spedIdMappings).where(eq(spedIdMappings.migrationRunId, run.id)).returning({ id: spedIdMappings.id });
      return { ok: true as const, removed: { plans: removedPlans.length, versions: versions.length, rows, reviewTasks, idMappings: mappings.length } };
    });
  } catch (err) {
    const e = (err as { cause?: unknown }).cause ?? err;
    const pg = e as { code?: string; constraint_name?: string; table_name?: string; detail?: string };
    if (pg.code !== "23503") throw err;
    return { ok: false, blockedBy: { constraint: pg.constraint_name ?? null, table: pg.table_name ?? null, detail: pg.detail ?? null } };
  }
}

/**
 * Resolve the tenant's effective `iepCanonicalCutover` flag via
 * `@aivo/feature-flags` `createTenantFlagResolver` backed by durable
 * `district_settings.feature_overrides` (`drizzle-orm` / `@aivo/db`), so
 * `AIVO_KILL_IEP_CANONICAL_CUTOVER` overrides a tenant's `true` row immediately.
 */
export async function isCutoverFlagOn(db: Database, tenantId: string): Promise<boolean> {
  const resolver = createTenantFlagResolver({
    cacheTtlMs: 0,
    loadOverrides: async (tid: string): Promise<TenantOverrides> => {
      const [row] = await db
        .select({ featureOverrides: districtSettings.featureOverrides })
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tid))
        .limit(1);
      const raw = (row?.featureOverrides ?? {}) as Record<string, unknown>;
      const out: TenantOverrides = {};
      for (const [key, value] of Object.entries(raw)) {
        if (isValidFlagKey(key) && typeof value === "boolean") {
          out[key] = value;
        }
      }
      return out;
    },
  });
  const flags = await resolver.resolveForTenant(tenantId);
  return flags.iepCanonicalCutover;
}

export interface CutoverReadiness {
  ready: boolean;
  cutoverFlagOn: boolean;
  blockers: string[];
  appliedRuns: { id: string; sourceSystem: string; appliedAt: string | null; parity: string | null }[];
  openRuns: { id: string; state: string }[];
  /** In-force legacy IEPs whose canonical plan has no active version yet. */
  adoptionRequired: { learnerId: string; planId: string; lifecycleState: string }[];
  migratedPlans: number;
}



/**
 * Whether the tenant can retire its legacy IEP writers. Ready means: a
 * migration was applied with a signed non-dry-run receipt and is still in
 * place, nothing is half-run, zero unresolved conflicts remain, the last
 * parity comparison of every applied run was clean with zero post-parity
 * legacy source mutations, and every IEP that was in force in the legacy
 * store has been adopted (`active_version_id`) in the canonical store.
 */
export async function cutoverReadiness(db: Database, tenantId: string): Promise<CutoverReadiness> {
  const runs = await db.select().from(spedMigrationRuns).where(eq(spedMigrationRuns.tenantId, tenantId));
  const applied = runs.filter((r) => r.state === "applied");
  const open = runs.filter((r) =>
    ["created", "inventory", "dry_run", "conflicts_pending", "ready_to_apply", "applying", "failed"].includes(r.state),
  );
  // Every plan carrying a migrated legacy record — whether the run created
  // the plan or attached the record to an existing plan head.
  const migrated = await db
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
        inArray(spedIepVersions.sourceSystem, [...LEGACY_SOURCE_SYSTEMS]),
        sql`${spedIepVersions.migrationRunId} IS NOT NULL`,
      ),
    );
  const adoptionRequired = migrated
    .filter((p) => !p.activeVersionId && p.lifecycleState !== "archived" && p.lifecycleState !== "superseded")
    .map((p) => ({ learnerId: p.learnerId, planId: p.id, lifecycleState: p.lifecycleState }));

  const blockers: string[] = [];
  if (applied.length === 0) blockers.push("no_applied_migration_run");
  if (open.length > 0) blockers.push("migration_run_in_progress");

  if (applied.length > 0) {
    const appliedIds = applied.map((r) => r.id);
    const [openConflicts, receipts, tenantProfileIdsRows] = await Promise.all([
      db
        .select({ id: spedMigrationConflicts.id })
        .from(spedMigrationConflicts)
        .where(
          and(
            eq(spedMigrationConflicts.tenantId, tenantId),
            inArray(spedMigrationConflicts.runId, appliedIds),
            eq(spedMigrationConflicts.state, "open"),
          ),
        ),
      db
        .select()
        .from(spedMigrationReceipts)
        .where(
          and(
            eq(spedMigrationReceipts.tenantId, tenantId),
            inArray(spedMigrationReceipts.runId, appliedIds),
          ),
        ),
      db
        .select({ id: iepProfiles.id })
        .from(iepProfiles)
        .innerJoin(learners, eq(learners.id, iepProfiles.learnerId))
        .where(eq(learners.tenantId, tenantId)),
    ]);

    if (openConflicts.length > 0) {
      blockers.push(`unresolved_conflicts:${openConflicts.length}`);
    }

    const profileIds = tenantProfileIdsRows.map((p) => p.id);

    for (const run of applied) {
      if (!run.signedBy) {
        blockers.push(`unsigned_migration_run:${run.id}`);
      }
      const matchingReceipt = receipts.find(
        (rec) =>
          rec.runId === run.id &&
          rec.runState === "applied" &&
          rec.dryRun === false &&
          Boolean(rec.signedBy) &&
          (!run.rollbackRef || rec.id === run.rollbackRef),
      );
      if (!matchingReceipt) {
        blockers.push(`missing_migration_receipt:${run.id}`);
      }

      const parity = await verifyMigrationParityReceipt(db, run);
      if ("blocker" in parity) {
        blockers.push(parity.blocker);
        continue;
      }
      const parityAt = parity.at;

      const [driftedProfiles, driftedGoals, driftedRecords] = await Promise.all([
        db
          .select({ id: iepProfiles.id })
          .from(iepProfiles)
          .innerJoin(learners, eq(learners.id, iepProfiles.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepProfiles.updatedAt, parityAt)))
          .limit(1),
        db
          .select({ id: iepGoals.id })
          .from(iepGoals)
          .innerJoin(learners, eq(learners.id, iepGoals.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepGoals.updatedAt, parityAt)))
          .limit(1),
        db
          .select({ id: iepRecords.id })
          .from(iepRecords)
          .innerJoin(learners, eq(learners.id, iepRecords.learnerId))
          .where(and(eq(learners.tenantId, tenantId), gt(iepRecords.createdAt, parityAt)))
          .limit(1),
      ]);

      let subRowDrifted = false;
      if (profileIds.length > 0) {
        const [plDrift, svcDrift] = await Promise.all([
          db
            .select({ id: iepPresentLevels.id })
            .from(iepPresentLevels)
            .where(
              and(
                inArray(iepPresentLevels.iepProfileId, profileIds),
                gt(iepPresentLevels.updatedAt, parityAt),
              ),
            )
            .limit(1),
          db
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

      if (run.sourceSystem === PLATFORM_LEGACY_SOURCE && Array.isArray(run.sourceFiles)) {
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

  if (adoptionRequired.length > 0) blockers.push(`adoption_required:${adoptionRequired.length}`);

  return {
    ready: blockers.length === 0,
    cutoverFlagOn: await isCutoverFlagOn(db, tenantId),
    blockers,
    appliedRuns: applied.map((r) => ({
      id: r.id,
      sourceSystem: r.sourceSystem,
      appliedAt: r.appliedAt ? r.appliedAt.toISOString() : null,
      parity: r.reconciliationReportRef,
    })),
    openRuns: open.map((r) => ({ id: r.id, state: r.state })),
    adoptionRequired,
    migratedPlans: migrated.length,
  };
}

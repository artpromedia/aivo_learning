/**
 * D20 Phase B Proposal 4: Nightly roster upkeep, reconcile, and soft-delete engine.
 *
 * - Strictly tenant-scoped to `(tenantId, provider)`.
 * - Never wipes a district's roster on a single partial/empty run:
 *   1. Anomaly guard aborts soft-delete when > maxDropRatio (default 50%) of active
 *      entities vanish in a single run unless `forceDrop` is explicitly set.
 *   2. Missing rows increment `absent_consecutive_runs` and are soft-deleted
 *      (`status = 'inactive'`, `deactivated_at = now()`) only after
 *      `absentThreshold` consecutive full runs (default 2).
 *   3. Returning rows automatically reactivate (`absent_consecutive_runs = 0`,
 *      `status = 'active'`, `deactivated_at = null`).
 */
import { and, eq, lte } from "drizzle-orm";
import { rosterEntityLinks, rosterSyncSchedules } from "@aivo/db";

export interface ReconcileKey {
  entityKind: "orgs" | "terms" | "courses" | "classes" | "enrollments";
  sourcedId: string;
}

export interface ReconcileOptions {
  tenantId: string;
  provider: string;
  runId: string;
  seenKeys: ReconcileKey[];
  /** Number of consecutive absent full runs before soft-delete (default 2). */
  absentThreshold?: number;
  /** Abort soft-delete if missing/active exceeds this ratio (default 0.5). */
  maxDropRatio?: number;
  /** Override anomaly guard (admin-initiated full reset only). */
  forceDrop?: boolean;
}

export interface ReconcileResult {
  abortedAnomaly: boolean;
  activeBefore: number;
  seenCount: number;
  missingCount: number;
  markedAbsentCount: number;
  softDeletedCount: number;
  reactivatedCount: number;
  softDeletedKeys: ReconcileKey[];
}

function keyStr(k: ReconcileKey): string {
  return `${k.entityKind}:${k.sourcedId}`;
}

export async function reconcileRosterEntityLinks(
  db: any,
  opts: ReconcileOptions,
): Promise<ReconcileResult> {
  const absentThreshold = opts.absentThreshold ?? 2;
  const maxDropRatio = opts.maxDropRatio ?? 0.5;
  const seenSet = new Set(opts.seenKeys.map(keyStr));

  const existing: any[] = await db
    .select()
    .from(rosterEntityLinks)
    .where(
      and(
        eq(rosterEntityLinks.tenantId, opts.tenantId),
        eq(rosterEntityLinks.provider, opts.provider),
      ),
    );

  const activeRows = existing.filter((r) => r.status === "active");
  const missingActive = activeRows.filter(
    (r) => !seenSet.has(keyStr({ entityKind: r.entityKind, sourcedId: r.sourcedId })),
  );

  // Anomaly guard: protect against empty/truncated upstream snapshot wiping the district
  if (
    !opts.forceDrop &&
    activeRows.length > 0 &&
    missingActive.length / activeRows.length > maxDropRatio
  ) {
    return {
      abortedAnomaly: true,
      activeBefore: activeRows.length,
      seenCount: seenSet.size,
      missingCount: missingActive.length,
      markedAbsentCount: 0,
      softDeletedCount: 0,
      reactivatedCount: 0,
      softDeletedKeys: [],
    };
  }

  const now = new Date();
  let reactivatedCount = 0;
  let markedAbsentCount = 0;
  let softDeletedCount = 0;
  const softDeletedKeys: ReconcileKey[] = [];

  for (const row of existing) {
    const k = keyStr({ entityKind: row.entityKind, sourcedId: row.sourcedId });
    if (seenSet.has(k)) {
      const wasInactive = row.status !== "active";
      await db
        .update(rosterEntityLinks)
        .set({
          lastSeenRunId: opts.runId,
          absentConsecutiveRuns: 0,
          status: "active",
          deactivatedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(rosterEntityLinks.id, row.id),
            eq(rosterEntityLinks.tenantId, opts.tenantId),
          ),
        );
      if (wasInactive) reactivatedCount++;
    } else if (row.status === "active") {
      const nextAbsent = Number(row.absentConsecutiveRuns ?? 0) + 1;
      if (nextAbsent >= absentThreshold) {
        await db
          .update(rosterEntityLinks)
          .set({
            absentConsecutiveRuns: nextAbsent,
            status: "inactive",
            deactivatedAt: now,
            updatedAt: now,
          })
          .where(
            and(
              eq(rosterEntityLinks.id, row.id),
              eq(rosterEntityLinks.tenantId, opts.tenantId),
            ),
          );
        softDeletedCount++;
        softDeletedKeys.push({ entityKind: row.entityKind, sourcedId: row.sourcedId });
      } else {
        await db
          .update(rosterEntityLinks)
          .set({
            absentConsecutiveRuns: nextAbsent,
            updatedAt: now,
          })
          .where(
            and(
              eq(rosterEntityLinks.id, row.id),
              eq(rosterEntityLinks.tenantId, opts.tenantId),
            ),
          );
        markedAbsentCount++;
      }
    }
  }

  return {
    abortedAnomaly: false,
    activeBefore: activeRows.length,
    seenCount: seenSet.size,
    missingCount: missingActive.length,
    markedAbsentCount,
    softDeletedCount,
    reactivatedCount,
    softDeletedKeys,
  };
}

export async function listDueRosterUpkeepSchedules(db: any, now: Date = new Date()) {
  return db
    .select()
    .from(rosterSyncSchedules)
    .where(and(eq(rosterSyncSchedules.enabled, true), lte(rosterSyncSchedules.nextRunAt, now)));
}

export async function recordRosterUpkeepResult(
  db: any,
  params: {
    scheduleId: string;
    tenantId: string;
    status: "ok" | "error" | "aborted_anomaly";
    summary: Record<string, unknown>;
    cadenceHours: number;
    now?: Date;
  },
) {
  const now = params.now ?? new Date();
  const nextRunAt = new Date(now.getTime() + params.cadenceHours * 60 * 60 * 1000);
  const [existing] = await db
    .select()
    .from(rosterSyncSchedules)
    .where(
      and(
        eq(rosterSyncSchedules.id, params.scheduleId),
        eq(rosterSyncSchedules.tenantId, params.tenantId),
      ),
    )
    .limit(1);
  const nextFailures =
    params.status === "ok" ? 0 : Number(existing?.consecutiveFailures ?? 0) + 1;

  const [updated] = await db
    .update(rosterSyncSchedules)
    .set({
      lastRunAt: now,
      lastRunStatus: params.status,
      lastSummary: params.summary,
      consecutiveFailures: nextFailures,
      nextRunAt,
      updatedAt: now,
    })
    .where(
      and(
        eq(rosterSyncSchedules.id, params.scheduleId),
        eq(rosterSyncSchedules.tenantId, params.tenantId),
      ),
    )
    .returning();
  return updated;
}

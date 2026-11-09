/**
 * Postgres-backed ReportsRepository over drizzle. One row per run/schedule;
 * run updates are optimistic (WHERE id = ? AND version = ?); the daily quota
 * increment is a single atomic INSERT … ON CONFLICT … DO UPDATE guarded by
 * `count < limit`, so concurrent replicas cannot race past the cap.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import {
  reportDailyQuota,
  reportResultCache,
  reportRuns,
  reportSchedules,
} from "@aivo/db";
import type { ReportFormat } from "./registry/types.js";
import type { RunLineage } from "./lineage.js";
import { DAILY_QUOTA, type ReportRun, type ReportSchedule, type RunStatus } from "./domain.js";
import {
  OptimisticLockError,
  quotaTenantKey,
  type CacheEntry,
  type QuotaResult,
  type ReportRunPatch,
  type ReportsRepository,
} from "./repository.js";

/** Any drizzle Postgres database handle (postgres-js in production). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DrizzleDb = any;

type RunRow = typeof reportRuns.$inferSelect;
type ScheduleRow = typeof reportSchedules.$inferSelect;

function iso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function runFromRow(row: RunRow): ReportRun {
  return {
    id: row.id,
    reportId: row.reportId,
    tenantId: row.tenantId ?? null,
    format: row.format as ReportFormat,
    params: (row.params ?? {}) as Record<string, unknown>,
    status: row.status as RunStatus,
    rowCount: row.rowCount ?? null,
    error: row.error ?? null,
    lineage: (row.lineage ?? null) as RunLineage | null,
    cacheKey: row.cacheKey,
    cached: row.cached,
    requestedBy: row.requestedBy,
    createdAt: iso(row.createdAt)!,
    completedAt: iso(row.completedAt),
    artifactRef: row.artifactRef ?? null,
    artifactChecksum: row.artifactChecksum ?? null,
    artifactContentType: row.artifactContentType ?? null,
    artifactExtension: row.artifactExtension ?? null,
    version: row.version,
  };
}

function scheduleFromRow(row: ScheduleRow): ReportSchedule {
  return {
    id: row.id,
    reportId: row.reportId,
    tenantId: row.tenantId ?? null,
    params: (row.params ?? {}) as Record<string, unknown>,
    cron: row.cron,
    recipients: (row.recipients ?? []) as string[],
    format: row.format as ReportFormat,
    createdBy: row.createdBy,
    createdAt: iso(row.createdAt)!,
    lastRunAt: iso(row.lastRunAt),
  };
}

export class DrizzleReportsRepository implements ReportsRepository {
  constructor(private readonly db: DrizzleDb) {}

  async createRun(run: ReportRun): Promise<void> {
    await this.db.insert(reportRuns).values({
      id: run.id,
      tenantId: run.tenantId,
      reportId: run.reportId,
      format: run.format,
      params: run.params,
      status: run.status,
      rowCount: run.rowCount,
      error: run.error,
      lineage: run.lineage,
      cacheKey: run.cacheKey,
      cached: run.cached,
      requestedBy: run.requestedBy,
      createdAt: new Date(run.createdAt),
      completedAt: run.completedAt ? new Date(run.completedAt) : null,
      artifactRef: run.artifactRef,
      artifactChecksum: run.artifactChecksum,
      artifactContentType: run.artifactContentType,
      artifactExtension: run.artifactExtension,
      version: run.version || 1,
    });
  }

  async getRun(id: string): Promise<ReportRun | null> {
    const [row] = await this.db
      .select()
      .from(reportRuns)
      .where(eq(reportRuns.id, id))
      .limit(1);
    return row ? runFromRow(row) : null;
  }

  async listRuns(tenantId: string | null): Promise<ReportRun[]> {
    const rows = await this.db
      .select()
      .from(reportRuns)
      .where(tenantId === null ? sql`${reportRuns.tenantId} IS NULL` : eq(reportRuns.tenantId, tenantId))
      .orderBy(desc(reportRuns.createdAt));
    return rows.map(runFromRow);
  }

  async updateRun(
    id: string,
    expectedVersion: number,
    patch: ReportRunPatch,
  ): Promise<ReportRun> {
    const set: Record<string, unknown> = { version: sql`${reportRuns.version} + 1` };
    if (patch.status !== undefined) set.status = patch.status;
    if (patch.rowCount !== undefined) set.rowCount = patch.rowCount;
    if (patch.error !== undefined) set.error = patch.error;
    if (patch.lineage !== undefined) set.lineage = patch.lineage;
    if (patch.completedAt !== undefined) {
      set.completedAt = patch.completedAt ? new Date(patch.completedAt) : null;
    }
    if (patch.artifactRef !== undefined) set.artifactRef = patch.artifactRef;
    if (patch.artifactChecksum !== undefined) set.artifactChecksum = patch.artifactChecksum;
    if (patch.artifactContentType !== undefined) {
      set.artifactContentType = patch.artifactContentType;
    }
    if (patch.artifactExtension !== undefined) set.artifactExtension = patch.artifactExtension;
    if (patch.cached !== undefined) set.cached = patch.cached;

    const rows = await this.db
      .update(reportRuns)
      .set(set)
      .where(and(eq(reportRuns.id, id), eq(reportRuns.version, expectedVersion)))
      .returning();
    if (!rows.length) {
      throw new OptimisticLockError(
        `report run ${id} version mismatch (expected ${expectedVersion})`,
      );
    }
    return runFromRow(rows[0]);
  }

  async upsertSchedule(schedule: ReportSchedule): Promise<void> {
    const values = {
      id: schedule.id,
      tenantId: schedule.tenantId,
      reportId: schedule.reportId,
      params: schedule.params,
      cron: schedule.cron,
      recipients: schedule.recipients,
      format: schedule.format,
      createdBy: schedule.createdBy,
      createdAt: new Date(schedule.createdAt),
      lastRunAt: schedule.lastRunAt ? new Date(schedule.lastRunAt) : null,
    };
    await this.db
      .insert(reportSchedules)
      .values(values)
      .onConflictDoUpdate({
        target: reportSchedules.id,
        set: {
          params: values.params,
          cron: values.cron,
          recipients: values.recipients,
          format: values.format,
          lastRunAt: values.lastRunAt,
          version: sql`${reportSchedules.version} + 1`,
        },
      });
  }

  async getSchedule(id: string): Promise<ReportSchedule | null> {
    const [row] = await this.db
      .select()
      .from(reportSchedules)
      .where(eq(reportSchedules.id, id))
      .limit(1);
    return row ? scheduleFromRow(row) : null;
  }

  async listSchedules(): Promise<ReportSchedule[]> {
    const rows = await this.db.select().from(reportSchedules);
    return rows.map(scheduleFromRow);
  }

  async deleteSchedule(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(reportSchedules)
      .where(eq(reportSchedules.id, id))
      .returning({ id: reportSchedules.id });
    return rows.length > 0;
  }

  async getCache(cacheKey: string): Promise<CacheEntry | null> {
    const [row] = await this.db
      .select()
      .from(reportResultCache)
      .where(eq(reportResultCache.cacheKey, cacheKey))
      .limit(1);
    if (!row) return null;
    return { runId: row.runId, expiresAt: new Date(row.expiresAt).getTime() };
  }

  async putCache(cacheKey: string, runId: string, expiresAt: number): Promise<void> {
    const values = { cacheKey, runId, expiresAt: new Date(expiresAt) };
    await this.db
      .insert(reportResultCache)
      .values(values)
      .onConflictDoUpdate({
        target: reportResultCache.cacheKey,
        set: { runId: values.runId, expiresAt: values.expiresAt },
      });
  }

  async incrementQuota(
    tenantId: string | null,
    day: string,
    limit: number = DAILY_QUOTA,
  ): Promise<QuotaResult> {
    const key = quotaTenantKey(tenantId);
    // Atomic check-and-increment: the DO UPDATE only fires while the stored
    // count is below the limit, so two replicas incrementing in parallel can
    // never both step past it. No matching row returned → over quota.
    const rows = await this.db
      .insert(reportDailyQuota)
      .values({ tenantId: key, day, count: 1 })
      .onConflictDoUpdate({
        target: [reportDailyQuota.tenantId, reportDailyQuota.day],
        set: { count: sql`${reportDailyQuota.count} + 1` },
        setWhere: sql`${reportDailyQuota.count} < ${limit}`,
      })
      .returning({ count: reportDailyQuota.count });
    if (rows.length) {
      return { ok: true, count: rows[0].count, limit };
    }
    const { used } = await this.quotaUsage(tenantId, day, limit);
    return { ok: false, count: used, limit };
  }

  async quotaUsage(
    tenantId: string | null,
    day: string,
    limit: number = DAILY_QUOTA,
  ): Promise<{ used: number; limit: number }> {
    const [row] = await this.db
      .select({ count: reportDailyQuota.count })
      .from(reportDailyQuota)
      .where(
        and(eq(reportDailyQuota.tenantId, quotaTenantKey(tenantId)), eq(reportDailyQuota.day, day)),
      )
      .limit(1);
    return { used: row?.count ?? 0, limit };
  }
}

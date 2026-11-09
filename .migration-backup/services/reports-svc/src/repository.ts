/**
 * ReportsRepository — the persistence seam for runs, schedules, the result
 * cache, and per-tenant daily quota counters.
 *
 * Production uses DrizzleReportsRepository (./db-repository.ts) over Postgres:
 * one row per run/schedule, optimistic locking on run updates, and an atomic
 * INSERT … ON CONFLICT quota increment so concurrent replicas cannot race
 * past the daily limit.
 *
 * InMemoryReportsRepository exists ONLY for the db-less dev/test seam
 * (buildApp({ db: null })); server.ts refuses to boot production without a
 * DATABASE_URL, so this class can never back production traffic.
 */
import {
  DAILY_QUOTA,
  PLATFORM_TENANT_KEY,
  type ReportRun,
  type ReportSchedule,
} from "./domain.js";

/** Thrown when an optimistic-locked update loses the race (HTTP 409 shape). */
export class OptimisticLockError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "OptimisticLockError";
  }
}

/** Fields a run update may change; version is managed by the repository. */
export type ReportRunPatch = Partial<
  Pick<
    ReportRun,
    | "status"
    | "rowCount"
    | "error"
    | "lineage"
    | "completedAt"
    | "artifactRef"
    | "artifactChecksum"
    | "artifactContentType"
    | "artifactExtension"
    | "cached"
  >
>;

export interface QuotaResult {
  ok: boolean;
  /** Post-increment count when ok; current count when the limit blocked it. */
  count: number;
  limit: number;
}

export interface CacheEntry {
  runId: string;
  /** Epoch ms. */
  expiresAt: number;
}

export interface ReportsRepository {
  createRun(run: ReportRun): Promise<void>;
  getRun(id: string): Promise<ReportRun | null>;
  listRuns(tenantId: string | null): Promise<ReportRun[]>;
  /**
   * Optimistic update: applies `patch` only when the stored version matches
   * `expectedVersion` (SQL: WHERE id = ? AND version = ?), bumping the
   * version. Throws OptimisticLockError when a concurrent writer won.
   */
  updateRun(id: string, expectedVersion: number, patch: ReportRunPatch): Promise<ReportRun>;

  upsertSchedule(schedule: ReportSchedule): Promise<void>;
  getSchedule(id: string): Promise<ReportSchedule | null>;
  listSchedules(): Promise<ReportSchedule[]>;
  deleteSchedule(id: string): Promise<boolean>;

  getCache(cacheKey: string): Promise<CacheEntry | null>;
  putCache(cacheKey: string, runId: string, expiresAt: number): Promise<void>;

  /**
   * Atomically count one run against the tenant's day window. Backed by
   * INSERT … ON CONFLICT (tenant_id, day) DO UPDATE SET count = count + 1
   * guarded by `count < limit`, so parallel requests across replicas can
   * never exceed the limit.
   */
  incrementQuota(tenantId: string | null, day: string, limit?: number): Promise<QuotaResult>;
  quotaUsage(
    tenantId: string | null,
    day: string,
    limit?: number,
  ): Promise<{ used: number; limit: number }>;
}

export function quotaTenantKey(tenantId: string | null): string {
  return tenantId ?? PLATFORM_TENANT_KEY;
}

/** In-memory implementation for the db-less dev/test seam. */
export class InMemoryReportsRepository implements ReportsRepository {
  private readonly runs = new Map<string, ReportRun>();
  private readonly schedules = new Map<string, ReportSchedule>();
  private readonly cache = new Map<string, CacheEntry>();
  private readonly quota = new Map<string, number>();

  async createRun(run: ReportRun): Promise<void> {
    this.runs.set(run.id, { ...run, version: run.version || 1 });
  }

  async getRun(id: string): Promise<ReportRun | null> {
    const run = this.runs.get(id);
    return run ? { ...run } : null;
  }

  async listRuns(tenantId: string | null): Promise<ReportRun[]> {
    return [...this.runs.values()]
      .filter((r) => r.tenantId === tenantId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r }));
  }

  async updateRun(
    id: string,
    expectedVersion: number,
    patch: ReportRunPatch,
  ): Promise<ReportRun> {
    const current = this.runs.get(id);
    if (!current || current.version !== expectedVersion) {
      throw new OptimisticLockError(
        `report run ${id} version mismatch (expected ${expectedVersion})`,
      );
    }
    const next: ReportRun = { ...current, ...patch, version: current.version + 1 };
    this.runs.set(id, next);
    return { ...next };
  }

  async upsertSchedule(schedule: ReportSchedule): Promise<void> {
    this.schedules.set(schedule.id, { ...schedule });
  }

  async getSchedule(id: string): Promise<ReportSchedule | null> {
    const s = this.schedules.get(id);
    return s ? { ...s } : null;
  }

  async listSchedules(): Promise<ReportSchedule[]> {
    return [...this.schedules.values()].map((s) => ({ ...s }));
  }

  async deleteSchedule(id: string): Promise<boolean> {
    return this.schedules.delete(id);
  }

  async getCache(cacheKey: string): Promise<CacheEntry | null> {
    const hit = this.cache.get(cacheKey);
    return hit ? { ...hit } : null;
  }

  async putCache(cacheKey: string, runId: string, expiresAt: number): Promise<void> {
    this.cache.set(cacheKey, { runId, expiresAt });
  }

  async incrementQuota(
    tenantId: string | null,
    day: string,
    limit: number = DAILY_QUOTA,
  ): Promise<QuotaResult> {
    const key = `${quotaTenantKey(tenantId)}:${day}`;
    const current = this.quota.get(key) ?? 0;
    if (current >= limit) {
      return { ok: false, count: current, limit };
    }
    const next = current + 1;
    this.quota.set(key, next);
    return { ok: true, count: next, limit };
  }

  async quotaUsage(
    tenantId: string | null,
    day: string,
    limit: number = DAILY_QUOTA,
  ): Promise<{ used: number; limit: number }> {
    return { used: this.quota.get(`${quotaTenantKey(tenantId)}:${day}`) ?? 0, limit };
  }
}

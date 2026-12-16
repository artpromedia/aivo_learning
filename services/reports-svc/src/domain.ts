/**
 * Report domain types + pure helpers (ids, cache keys, quota window math).
 *
 * Persistence lives in ./repository.ts (interface + in-memory test seam) and
 * ./db-repository.ts (Postgres via drizzle). Artifact bytes are NEVER part of
 * a run record — they live in object storage (see lib/report-artifact-store)
 * and runs carry only `artifactRef` + `artifactChecksum`.
 */
import { createHash, randomUUID } from "node:crypto";
import type { ReportFormat } from "./registry/types.js";
import type { RunLineage } from "./lineage.js";

export type RunStatus = "queued" | "running" | "succeeded" | "failed";

export interface ReportRun {
  id: string;
  reportId: string;
  tenantId: string | null;
  format: ReportFormat;
  params: Record<string, unknown>;
  status: RunStatus;
  rowCount: number | null;
  error: string | null;
  lineage: RunLineage | null;
  cacheKey: string;
  cached: boolean;
  requestedBy: string;
  createdAt: string;
  completedAt: string | null;
  /** Object-storage ref of the rendered artifact (null until succeeded). */
  artifactRef: string | null;
  /** sha256 hex of the artifact bytes, verified on download. */
  artifactChecksum: string | null;
  artifactContentType: string | null;
  artifactExtension: string | null;
  /** Optimistic-lock version; new runs start at 1. */
  version: number;
}

export interface ReportSchedule {
  id: string;
  reportId: string;
  tenantId: string | null;
  params: Record<string, unknown>;
  cron: string;
  recipients: string[];
  format: ReportFormat;
  createdBy: string;
  createdAt: string;
  lastRunAt: string | null;
}

export function runId(): string {
  return `run_${randomUUID()}`;
}
export function scheduleId(): string {
  return `sch_${randomUUID()}`;
}

/** Deterministic cache key for identical (reportId + params + tenant + format). */
export function cacheKeyOf(
  reportId: string,
  params: Record<string, unknown>,
  tenantId: string | null,
  format: ReportFormat,
  /** F7: the rendered language, for formats whose bytes depend on it (PDF).
   *  Left out of the key when absent, so CSV/JSON/Parquet keys are unchanged. */
  locale?: string,
): string {
  const canonical = JSON.stringify({
    reportId,
    tenantId,
    format,
    params: sortedParams(params),
    ...(locale === undefined ? {} : { locale }),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function sortedParams(params: Record<string, unknown>): Array<[string, unknown]> {
  return Object.keys(params)
    .sort()
    .map((k) => [k, params[k]] as [string, unknown]);
}

export const DAILY_QUOTA = Number(process.env.REPORTS_DAILY_QUOTA ?? 1000);

/** Quota rows for platform-scoped (tenant-less) runs use this key. */
export const PLATFORM_TENANT_KEY = "_platform";

/** UTC day (YYYY-MM-DD) a run at `now` counts against. */
export function quotaDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

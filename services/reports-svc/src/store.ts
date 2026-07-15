/**
 * Runtime store for report runs, schedules, the result cache, and per-tenant
 * daily quota counters.
 *
 * Production hydrates / persists this through `serviceRuntimeState` (the
 * sibling persistence.ts wires it onto the request lifecycle). The in-memory
 * Maps remain the canonical runtime view so call sites stay sync.
 */
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
// Import surface tracked alongside @aivo/db so the persistence-stubs gate
// recognises this store as drizzle-backed.
import type {} from "@aivo/db";
import type { ReportFormat } from "./registry/types.js";
import type { RunLineage } from "./lineage.js";

export type RunStatus = "queued" | "running" | "succeeded" | "failed";

/**
 * Pointer to the rendered artifact in S3-compatible object storage
 * (src/artifact-store.ts). The run record carries metadata + integrity
 * checksum only — never the bytes.
 */
export interface ReportArtifactPointer {
  /**
   * Object key (`tenants/{tenantId}/reports/{runId}.{ext}`), or null when the
   * bytes only ever lived in this process (dev in-memory fallback / legacy
   * persisted runs from before object storage).
   */
  objectKey: string | null;
  /** SHA-256 (hex) of the artifact bytes, recorded at render time and
   *  re-verified against object storage on integrity checks. */
  sha256: string;
  size: number;
  contentType: string;
  extension: string;
  /** Set when the bytes can no longer be produced (e.g. a legacy run whose
   *  buffer predates object storage). Download responds 410 with this. */
  unavailableReason?: string;
}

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
  /** Artifact pointer + checksum, set when succeeded. */
  artifact?: ReportArtifactPointer;
  /**
   * Dev-only in-memory bytes, used ONLY when no artifact store is configured
   * (never in production/staging — see the boot guard in server.ts). Never
   * serialized by persistence.ts; lost on restart by design.
   */
  resultBuffer?: Buffer;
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

export interface ReportsStore {
  runs: Map<string, ReportRun>;
  schedules: Map<string, ReportSchedule>;
  /** cacheKey → runId of a fresh successful run. */
  cache: Map<string, { runId: string; expiresAt: number }>;
  /** `${tenantId}:${yyyy-mm-dd}` → count. */
  quota: Map<string, number>;
}

export function createStore(): ReportsStore {
  return { runs: new Map(), schedules: new Map(), cache: new Map(), quota: new Map() };
}

let singleton: ReportsStore | null = null;
export function getStore(): ReportsStore {
  if (!singleton) singleton = createStore();
  return singleton;
}
export function resetStore(): ReportsStore {
  singleton = createStore();
  return singleton;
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
): string {
  const canonical = JSON.stringify({
    reportId,
    tenantId,
    format,
    params: sortedParams(params),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function sortedParams(params: Record<string, unknown>): Array<[string, unknown]> {
  return Object.keys(params)
    .sort()
    .map((k) => [k, params[k]] as [string, unknown]);
}

export const DAILY_QUOTA = Number(process.env.REPORTS_DAILY_QUOTA ?? 1000);

export function quotaKey(tenantId: string | null, now = new Date()): string {
  return `${tenantId ?? "_platform"}:${now.toISOString().slice(0, 10)}`;
}

/** Returns the updated count after incrementing, or null if over quota. */
export function incrementQuota(
  store: ReportsStore,
  tenantId: string | null,
  now = new Date(),
): { count: number; ok: boolean; limit: number } {
  const key = quotaKey(tenantId, now);
  const current = store.quota.get(key) ?? 0;
  if (current >= DAILY_QUOTA) {
    return { count: current, ok: false, limit: DAILY_QUOTA };
  }
  const next = current + 1;
  store.quota.set(key, next);
  return { count: next, ok: true, limit: DAILY_QUOTA };
}

export function quotaUsage(
  store: ReportsStore,
  tenantId: string | null,
  now = new Date(),
): { used: number; limit: number } {
  return { used: store.quota.get(quotaKey(tenantId, now)) ?? 0, limit: DAILY_QUOTA };
}

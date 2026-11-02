/**
 * Durable persistence for reports-svc (replaces the whole-service
 * serviceRuntimeState JSONB snapshot).
 *
 * - report_runs:        one row per report run; artifact bytes live in object
 *                       storage (artifact_ref + artifact_checksum), never in
 *                       the row. `version` supports optimistic locking.
 * - report_schedules:   scheduled deliveries (cron + recipients).
 * - report_result_cache: cacheKey → runId with an expiry, so identical run
 *                       requests are served from a prior successful run.
 * - report_daily_quota: per-tenant per-day run counters, incremented
 *                       atomically (INSERT .. ON CONFLICT .. DO UPDATE).
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const reportRuns = pgTable(
  "report_runs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    tenantId: varchar("tenant_id", { length: 128 }),
    reportId: varchar("report_id", { length: 128 }).notNull(),
    format: varchar("format", { length: 16 }).notNull(),
    params: jsonb("params").notNull().default({}),
    status: varchar("status", { length: 16 }).notNull(),
    rowCount: integer("row_count"),
    error: text("error"),
    lineage: jsonb("lineage"),
    cacheKey: varchar("cache_key", { length: 64 }).notNull(),
    cached: boolean("cached").notNull().default(false),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** Object-storage ref (s3://… or local path in dev/test); bytes never live in the row. */
    artifactRef: text("artifact_ref"),
    /** sha256 hex of the artifact bytes, verified on download. */
    artifactChecksum: varchar("artifact_checksum", { length: 64 }),
    artifactContentType: varchar("artifact_content_type", { length: 128 }),
    artifactExtension: varchar("artifact_extension", { length: 16 }),
    version: integer("version").notNull().default(1),
    // ── Role-report export jobs (round 2 / D2, migration 0388) ──────────
    /** The requesting principal's role (teacher/therapist/parent/caregiver); null on admin runs. */
    requestedByRole: varchar("requested_by_role", { length: 32 }),
    /** The learner a learner-scoped role report covers (canonical policy admitted). */
    learnerId: uuid("learner_id"),
    /** The receipted create (operation_receipts.operation_id). */
    operationId: uuid("operation_id"),
    /** Typed failure class of a failed render. */
    errorClass: varchar("error_class", { length: 40 }),
    /** When the rendered artifact stops being downloadable. */
    artifactExpiresAt: timestamp("artifact_expires_at", { withTimezone: true }),
    /** sha256 of the current signed download token (never the token). */
    downloadTokenHash: varchar("download_token_hash", { length: 64 }),
    downloadExpiresAt: timestamp("download_expires_at", { withTimezone: true }),
    downloadCount: integer("download_count").notNull().default(0),
    lastDownloadedAt: timestamp("last_downloaded_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_report_runs_tenant_created").on(table.tenantId, table.createdAt),
    index("idx_report_runs_cache_key").on(table.cacheKey),
    index("idx_report_runs_requested_by_created").on(table.requestedBy, table.createdAt),
  ],
);

export const reportSchedules = pgTable(
  "report_schedules",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    tenantId: varchar("tenant_id", { length: 128 }),
    reportId: varchar("report_id", { length: 128 }).notNull(),
    params: jsonb("params").notNull().default({}),
    cron: varchar("cron", { length: 64 }).notNull(),
    recipients: jsonb("recipients").notNull().default([]),
    format: varchar("format", { length: 16 }).notNull(),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (table) => [index("idx_report_schedules_tenant").on(table.tenantId)],
);

export const reportResultCache = pgTable(
  "report_result_cache",
  {
    cacheKey: varchar("cache_key", { length: 64 }).primaryKey(),
    runId: varchar("run_id", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("idx_report_result_cache_expires").on(table.expiresAt)],
);

export const reportDailyQuota = pgTable(
  "report_daily_quota",
  {
    /** Tenant id, or the literal "_platform" for platform-scoped runs. */
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    /** UTC day, YYYY-MM-DD. */
    day: varchar("day", { length: 10 }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.day] })],
);

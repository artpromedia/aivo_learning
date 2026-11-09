/**
 * Migration-run lifecycle machinery (`sped_` family, contracts
 * `IepMigrationReceipt` in domain-process.ts).
 *
 * The source-adapter TRANSFORMS themselves (how one legacy vendor's export
 * maps onto canonical `sped_*` rows) are explicitly OUT of scope here and
 * land per-vendor in a later wave — this module is only the run lifecycle,
 * the conflict queue humans resolve, and the receipt/id-mapping trail an
 * applied run leaves behind (`sped_id_mappings`, sped-iep-ops.ts, already
 * carries the deterministic source-id -> canonical-id trace this wave's
 * apply step writes into).
 *
 * A run is NOT learner-scoped (it spans many learners) so it does not use
 * `spedLearnerScope`; it is always tenant-scoped and optionally narrowed to
 * one district.
 */
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { spedAudit, spedGovernance } from "./sped-iep-core.js";

/**
 * One migration run. `state` is a MIGRATION_RUN_STATES member (created ->
 * inventory -> dry_run -> conflicts_pending -> ready_to_apply -> applying ->
 * applied, or rolled_back/failed/cancelled). `tallies` is the running count
 * {inventoried, mapped, imported, rejected, conflicts, reconciled}.
 */
export const spedMigrationRuns = pgTable(
  "sped_migration_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id"),
    sourceSystem: varchar("source_system", { length: 80 }).notNull(),
    state: varchar("state", { length: 30 }).notNull().default("created"),
    dryRun: boolean("dry_run").notNull().default(true),
    /** [{name, sha256, rows}]. */
    sourceFiles: jsonb("source_files").notNull().default([]),
    /** {inventoried, mapped, imported, rejected, conflicts, reconciled}. */
    tallies: jsonb("tallies").notNull().default({}),
    reconciliationReportRef: text("reconciliation_report_ref"),
    /** Typed name of the authenticated district admin who authorized apply — never a service account. */
    signedBy: uuid("signed_by"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    /** Rollback anchor: the pre-apply snapshot reference. */
    rollbackRef: text("rollback_ref"),
    rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
    rolledBackReason: text("rolled_back_reason"),
    ...spedAudit(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    index("sped_migration_runs_tenant_state_idx").on(t.tenantId, t.state),
    index("sped_migration_runs_district_idx").on(t.tenantId, t.districtId),
  ],
);

/**
 * One conflict a dry run (or apply) surfaced. `kind` is a
 * MIGRATION_CONFLICT_KINDS member; `state` is open | resolved. Resolution
 * always carries a chooser (`resolvedBy`) and a reason — never a silent
 * auto-pick.
 */
export const spedMigrationConflicts = pgTable(
  "sped_migration_conflicts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    runId: uuid("run_id")
      .notNull()
      .references(() => spedMigrationRuns.id),
    kind: varchar("kind", { length: 40 }).notNull(),
    sourceTable: varchar("source_table", { length: 120 }),
    sourceId: varchar("source_id", { length: 160 }),
    description: text("description").notNull(),
    /** Structured context: the competing candidate rows/values. */
    detail: jsonb("detail").notNull().default({}),
    state: varchar("state", { length: 20 }).notNull().default("open"),
    /** The chosen resolution strategy (e.g. "keep_canonical", "keep_source", "merge"). */
    resolution: varchar("resolution", { length: 60 }),
    resolvedReason: text("resolved_reason"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    index("sped_migration_conflicts_run_idx").on(t.runId, t.state),
    index("sped_migration_conflicts_tenant_idx").on(t.tenantId, t.state),
  ],
);

/**
 * Immutable receipt for a completed (applied or rolled-back) run — the
 * contracts `IepMigrationReceipt` shape verbatim. Never updated after
 * `signedAt` is stamped; a rollback writes a fresh receipt rather than
 * mutating the applied one.
 */
export const spedMigrationReceipts = pgTable(
  "sped_migration_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id"),
    runId: uuid("run_id")
      .notNull()
      .references(() => spedMigrationRuns.id),
    runState: varchar("run_state", { length: 30 }).notNull(),
    sourceSystem: varchar("source_system", { length: 80 }).notNull(),
    sourceFiles: jsonb("source_files").notNull().default([]),
    tallies: jsonb("tallies").notNull().default({}),
    /** Partial<Record<MigrationConflictKind, number>>. */
    conflictSummary: jsonb("conflict_summary").notNull().default({}),
    dryRun: boolean("dry_run").notNull(),
    reconciliationReportRef: text("reconciliation_report_ref"),
    signedBy: uuid("signed_by"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    rollbackRef: text("rollback_ref"),
    ...spedAudit(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [index("sped_migration_receipts_run_idx").on(t.runId), index("sped_migration_receipts_tenant_idx").on(t.tenantId, t.createdAt)],
);

export type SpedMigrationRunRow = typeof spedMigrationRuns.$inferSelect;
export type SpedMigrationConflictRow = typeof spedMigrationConflicts.$inferSelect;
export type SpedMigrationReceiptRow = typeof spedMigrationReceipts.$inferSelect;

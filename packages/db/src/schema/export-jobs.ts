import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Asynchronous, policy-checked export jobs (admin enterprise design doc 10;
 * packet A6). One table serves BOTH admin surfaces:
 *
 *   surface='platform'  control-plane exports (tenant_id NULL — cross-tenant
 *                       scope is the platform's, never a customer's)
 *   surface='customer'  org-scoped exports, pinned to tenant_id
 *
 * The policy matrix (@aivo/admin-contracts/export-policy) is re-derived
 * SERVER-side on create and again at generation — a job row records what was
 * requested and what policy stripped, it never grants anything by existing.
 *
 * Downloads: the artifact lives in export storage (storage_ref); download
 * links are minted per click as single-use hashed tokens with a ≤15-minute
 * TTL (mirroring dsar_export_artifacts), and every click appends to
 * `downloads` — a quiet export is not a thing this system has.
 */
export const exportJobs = pgTable(
  "export_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    surface: varchar("surface", { length: 16 }).notNull(),
    dataset: varchar("dataset", { length: 64 }).notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    requestedByRole: varchar("requested_by_role", { length: 64 }).notNull(),
    scopeSummary: text("scope_summary").notNull(),
    /** Requested field keys — the generator intersects with policy, never trusts. */
    fields: jsonb("fields").notNull().default([]),
    filters: text("filters").notNull().default(""),
    reason: text("reason").notNull(),
    reference: varchar("reference", { length: 255 }),
    /** queued │ generating │ ready │ failed │ expired │ cancelled │ awaiting_review */
    status: varchar("status", { length: 24 }).notNull().default("queued"),
    rowCount: integer("row_count"),
    sizeBytes: integer("size_bytes"),
    checksum: varchar("checksum", { length: 128 }),
    storageRef: text("storage_ref"),
    errorClass: varchar("error_class", { length: 64 }),
    auditRef: varchar("audit_ref", { length: 128 }),
    /** Whether policy flagged the request for review (over threshold). */
    policyFlagged: boolean("policy_flagged").notNull().default(false),
    /** Single-use signed-download state (sha256 of the token; plaintext never stored). */
    downloadTokenHash: varchar("download_token_hash", { length: 64 }),
    downloadExpiresAt: timestamp("download_expires_at"),
    /** Append-only [{ at, by }] — every download click, audited server-side. */
    downloads: jsonb("downloads").notNull().default([]),
    /** Artifact expiry — after this the job renders `expired` and re-request is the only path. */
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    index("idx_export_jobs_tenant").on(table.tenantId),
    index("idx_export_jobs_status").on(table.status),
    index("idx_export_jobs_requested_by").on(table.requestedBy),
  ],
);

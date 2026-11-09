/**
 * District overview scale support (migration 0231): last-known-good
 * snapshot store + the tenant-scoped district compliance evidence model
 * (the district tier of @aivo/admin-contracts compliance.ts — never the
 * platform SOC 2 register).
 */
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Last-known-good district overview envelopes, one row per
 * (tenant, period, contract version, source). Only envelopes from
 * successfully AUTHORIZED reads are saved; the composite primary key makes
 * cross-tenant collision structurally impossible; ON DELETE CASCADE plus
 * the explicit purge helper cover tenant deletion and data-lifecycle
 * events.
 */
export const districtOverviewSnapshots = pgTable(
  "district_overview_snapshots",
  {
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    periodKey: varchar("period_key", { length: 16 }).notNull(),
    contractVersion: integer("contract_version").notNull(),
    sourceKey: varchar("source_key", { length: 48 }).notNull(),
    /** {state:'ok'|'empty', data, sourceAsOf?, readAt} — verified envelope only. */
    envelope: jsonb("envelope").notNull(),
    savedAt: timestamp("saved_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.periodKey, t.contractVersion, t.sourceKey] }),
    index("idx_district_overview_snapshots_saved").on(t.savedAt),
  ],
);

/** Per-tenant state of one of the 16 district compliance controls. */
export const districtComplianceControls = pgTable(
  "district_compliance_controls",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    controlId: varchar("control_id", { length: 40 }).notNull(),
    /** met | partial | missing | excluded (ControlStatus). */
    status: varchar("status", { length: 12 }).default("missing").notNull(),
    weight: integer("weight").default(1).notNull(),
    excludedReason: text("excluded_reason"),
    remediationHref: varchar("remediation_href", { length: 255 }),
    updatedBy: uuid("updated_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("uniq_district_compliance_control").on(t.tenantId, t.controlId)],
);

/**
 * Evidence METADATA for a district control. Artifact contents live in the
 * approved evidence object store (EVIDENCE_S3_* pattern); this row carries
 * only the reference + provenance, and the dashboard response never
 * includes artifact keys or contents.
 */
export const districtComplianceEvidence = pgTable(
  "district_compliance_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    controlId: varchar("control_id", { length: 40 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    ownerUserId: uuid("owner_user_id"),
    ownerName: varchar("owner_name", { length: 255 }),
    evidenceDate: timestamp("evidence_date").notNull(),
    expiresAt: timestamp("expires_at"),
    reviewDueAt: timestamp("review_due_at"),
    /** manual_upload | integration | attestation | policy_doc. */
    source: varchar("source", { length: 40 }).default("manual_upload").notNull(),
    artifactKey: varchar("artifact_key", { length: 512 }),
    artifactSha256: varchar("artifact_sha256", { length: 64 }),
    /** submitted | accepted | rejected | expired | replaced | deleted. */
    status: varchar("status", { length: 16 }).default("submitted").notNull(),
    reviewNote: text("review_note"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    replacedById: uuid("replaced_by_id"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("idx_district_compliance_evidence_control").on(t.tenantId, t.controlId, t.status)],
);

/**
 * Point-in-time district score with the full method behind the number
 * (included/excluded controls + weights + missing evidence), so the
 * methodology drawer and the score can never disagree. score NULL = not
 * calculable — never zero.
 */
export const districtComplianceScoreSnapshots = pgTable(
  "district_compliance_score_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    score: integer("score"),
    calculationVersion: varchar("calculation_version", { length: 20 }).notNull(),
    includedControls: jsonb("included_controls").notNull(),
    excludedControls: jsonb("excluded_controls").notNull(),
    missingEvidence: jsonb("missing_evidence").notNull(),
    computedAt: timestamp("computed_at").defaultNow().notNull(),
  },
  (t) => [index("idx_district_compliance_scores_tenant").on(t.tenantId, t.computedAt)],
);

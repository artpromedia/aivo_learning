import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { schools } from "./schools.js";
import { classrooms } from "./district.js";

export const districtLaunchPolicies = pgTable("district_launch_policies", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull().unique().references(() => tenants.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull().default(1),
  signInMode: text("sign_in_mode").notNull().default("password_sso"),
  rosterSource: text("roster_source").notNull().default("csv"),
  personalizedLearning: text("personalized_learning").notNull().default("enabled"),
  homeworkMode: text("homework_mode").notNull().default("socratic"),
  parentRequestsPolicy: text("parent_requests_policy").notNull().default("review"),
  signInVerified: boolean("sign_in_verified").notNull().default(false),
  signInVerifiedAt: timestamp("sign_in_verified_at", { withTimezone: true }),
  signInVerifiedRef: text("sign_in_verified_ref"),
  agreementVerified: boolean("agreement_verified").notNull().default(false),
  agreementVersion: text("agreement_version"),
  agreementSignatoryId: uuid("agreement_signatory_id").references(() => users.id),
  agreementSignedAt: timestamp("agreement_signed_at", { withTimezone: true }),
  source: text("source").notNull().default("district_launch_policy"),
  updatedBy: uuid("updated_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const districtCampusSetupReceipts = pgTable(
  "district_campus_setup_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    termId: text("term_id").notNull().default("term-current"),
    terms: text("terms").notNull().default("Current academic term"),
    rosterSource: text("roster_source").notNull().default("Reviewed CSV import"),
    academicYear: text("academic_year").notNull().default("2026-2027"),
    revision: integer("revision").notNull().default(1),
    confirmed: boolean("confirmed").notNull().default(false),
    confirmedBy: uuid("confirmed_by").references(() => users.id),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("district_campus_setup_receipts_tenant_school_uq").on(table.tenantId, table.schoolId)],
);

export const districtStaffImportPreviews = pgTable(
  "district_staff_import_previews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    scopeId: text("scope_id").notNull(),
    role: text("role").notNull(),
    contentHash: text("content_hash").notNull(),
    revision: text("revision").notNull(),
    rowsJson: jsonb("rows_json").notNull().default([]),
    validLines: jsonb("valid_lines").notNull().default([]),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    committedBatchId: uuid("committed_batch_id"),
    committedAt: timestamp("committed_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_district_staff_import_previews_tenant").on(table.tenantId, table.role, table.createdAt)],
);

export const districtClassSetupPreferences = pgTable(
  "district_class_setup_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    classroomId: uuid("classroom_id").notNull().references(() => classrooms.id, { onDelete: "cascade" }),
    termId: text("term_id").notNull().default("term-current"),
    displayLabel: text("display_label").notNull().default(""),
    discoveryWindowLabel: text("discovery_window_label").notNull().default("School schedule"),
    proposedDiscoveryWindow: jsonb("proposed_discovery_window"),
    preferenceRevision: integer("preference_revision").notNull().default(1),
    rosterRevision: integer("roster_revision").notNull().default(1),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
    reconciledBy: uuid("reconciled_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("district_class_setup_preferences_tenant_class_term_uq").on(
      table.tenantId,
      table.classroomId,
      table.termId,
    ),
  ],
);

export const districtRosterDiscrepancies = pgTable(
  "district_roster_discrepancies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    classroomId: uuid("classroom_id").notNull().references(() => classrooms.id, { onDelete: "cascade" }),
    termId: text("term_id").notNull().default("term-current"),
    category: text("category").notNull(),
    status: text("status").notNull().default("open"),
    observedRosterRevision: text("observed_roster_revision").notNull(),
    revision: integer("revision").notNull().default(1),
    readbackRef: text("readback_ref"),
    reasonCode: text("reason_code"),
    reportedBy: uuid("reported_by").notNull().references(() => users.id),
    reportedAt: timestamp("reported_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [index("idx_district_roster_discrepancy_school").on(table.tenantId, table.schoolId, table.status)],
);

export const districtAdminHandoffs = pgTable("district_admin_handoffs", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  proposerId: uuid("proposer_id").notNull().references(() => users.id),
  successorEmail: text("successor_email").notNull(),
  successorUserId: uuid("successor_user_id").references(() => users.id),
  status: text("status").notNull().default("proposed"),
  revision: integer("revision").notNull().default(1),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  decidedBy: uuid("decided_by").references(() => users.id),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const districtExitCases = pgTable("district_exit_cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  openedBy: uuid("opened_by").notNull().references(() => users.id),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("open"),
  legalHold: boolean("legal_hold").notNull().default(false),
  nextOwner: text("next_owner").notNull().default("District data steward"),
  revision: integer("revision").notNull().default(1),
  nonrenewalRecordedAt: timestamp("nonrenewal_recorded_at", { withTimezone: true }),
  archiveRequestedAt: timestamp("archive_requested_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const districtInsightsSnapshots = pgTable(
  "district_insights_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    scopeKind: text("scope_kind").notNull(),
    scopeId: text("scope_id").notNull(),
    scopeLabel: text("scope_label").notNull(),
    definitionVersion: text("definition_version").notNull().default("b14-b15.v1"),
    filtersJson: jsonb("filters_json").notNull().default({}),
    optionsJson: jsonb("options_json").notNull().default({}),
    periodJson: jsonb("period_json").notNull().default({}),
    disclosureJson: jsonb("disclosure_json").notNull().default({}),
    rowsJson: jsonb("rows_json").notNull().default([]),
    status: text("status").notNull(),
    boardReleased: boolean("board_released").notNull().default(false),
    dataAsOf: timestamp("data_as_of", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_district_insights_snapshots_tenant").on(
      table.tenantId,
      table.scopeKind,
      table.scopeId,
      table.createdAt,
    ),
  ],
);

export const districtBoardExportJobs = pgTable(
  "district_board_export_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => districtInsightsSnapshots.id, { onDelete: "cascade" }),
    audience: text("audience").notNull().default("board"),
    format: text("format").notNull(),
    status: text("status").notNull().default("ready"),
    contentType: text("content_type").notNull(),
    artifactBody: text("artifact_body").notNull(),
    artifactSha256: text("artifact_sha256").notNull(),
    suppressionPolicyVersion: text("suppression_policy_version").notNull(),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_district_board_export_jobs_tenant").on(table.tenantId, table.snapshotId, table.createdAt)],
);

export const districtLaunchIdempotency = pgTable(
  "district_launch_idempotency",
  {
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    routeKey: text("route_key").notNull(),
    operationKey: text("operation_key").notNull(),
    requestHash: text("request_hash").notNull(),
    statusCode: integer("status_code").notNull(),
    responseBody: jsonb("response_body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.actorId, table.routeKey, table.operationKey] })],
);

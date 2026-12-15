import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  integer,
  boolean,
  text,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const connectorTypeEnum = pgEnum("connector_type", ["lms", "sis", "sso", "assessment"]);

export const connectionStatusEnum = pgEnum("connection_status", [
  "pending",
  "authorized",
  "active",
  "syncing",
  "error",
  "disconnected",
]);

export const syncStatusEnum = pgEnum("sync_status", [
  "pending",
  "running",
  "completed",
  "partial",
  "failed",
]);

export const integrationConnections = pgTable(
  "integration_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectorId: varchar("connector_id", { length: 64 }).notNull(),
    connectorName: varchar("connector_name", { length: 128 }).notNull(),
    connectorType: connectorTypeEnum("connector_type").notNull(),
    status: connectionStatusEnum("status").notNull().default("pending"),
    credentials: jsonb("credentials").default({}),
    config: jsonb("config").default({}),
    metadata: jsonb("metadata").default({}),
    externalOrgId: varchar("external_org_id", { length: 255 }),
    lastSyncAt: timestamp("last_sync_at"),
    connectedBy: uuid("connected_by"),
    connectedAt: timestamp("connected_at"),
    disconnectedAt: timestamp("disconnected_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_ic_tenant").on(table.tenantId),
    index("idx_ic_connector").on(table.connectorId),
    index("idx_ic_status").on(table.status),
  ],
);

export const integrationOauthTransactions = pgTable(
  "integration_oauth_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    stateHash: varchar("state_hash", { length: 64 }).notNull(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    connectorId: varchar("connector_id", { length: 64 }).notNull(),
    initiatedBy: varchar("initiated_by", { length: 255 }).notNull(),
    sessionBindingHash: varchar("session_binding_hash", { length: 64 }).notNull(),
    redirectUri: text("redirect_uri").notNull(),
    clientConnectionId: varchar("client_connection_id", { length: 255 }),
    pkceVerifierEncrypted: jsonb("pkce_verifier_encrypted").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    consumedAt: timestamp("consumed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_integration_oauth_state_hash").on(table.stateHash),
    index("idx_integration_oauth_expiry").on(table.expiresAt),
    index("idx_integration_oauth_tenant_connector").on(table.tenantId, table.connectorId),
  ],
);

export const integrationWaitlistEntries = pgTable(
  "integration_waitlist_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    connectorId: varchar("connector_id", { length: 64 }).notNull(),
    districtId: uuid("district_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    contactEmail: varchar("contact_email", { length: 320 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("waiting"),
    source: varchar("source", { length: 64 }).notNull().default("admin_console"),
    notifiedAt: timestamp("notified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_integration_waitlist_identity").on(
      table.connectorId,
      table.districtId,
      sql`lower(${table.contactEmail})`,
    ),
    index("idx_integration_waitlist_district").on(table.districtId),
    index("idx_integration_waitlist_status").on(table.status),
  ],
);

export const integrationSyncLogs = pgTable(
  "integration_sync_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id),
    syncType: varchar("sync_type", { length: 64 }).notNull(),
    status: syncStatusEnum("status").notNull().default("pending"),
    recordsSynced: integer("records_synced").default(0),
    recordsFailed: integer("records_failed").default(0),
    recordsSkipped: integer("records_skipped").default(0),
    details: jsonb("details").default({}),
    errors: jsonb("errors").default([]),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
    durationMs: integer("duration_ms"),
    triggeredBy: uuid("triggered_by"),
  },
  (table) => [
    index("idx_isl_connection").on(table.connectionId),
    index("idx_isl_started").on(table.startedAt),
  ],
);

export const integrationRosterMappings = pgTable(
  "integration_roster_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id),
    externalId: varchar("external_id", { length: 255 }).notNull(),
    externalType: varchar("external_type", { length: 64 }).notNull(),
    aivoId: uuid("aivo_id"),
    aivoType: varchar("aivo_type", { length: 64 }).notNull(),
    externalData: jsonb("external_data").default({}),
    lastSyncedAt: timestamp("last_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("idx_irm_unique_mapping").on(
      table.connectionId,
      table.externalId,
      table.externalType,
    ),
    index("idx_irm_connection").on(table.connectionId),
  ],
);

// ── AAC Sync State (Sprint 20) ─────────────────────────────────────────────

export const aacVendorEnum = pgEnum("aac_vendor", [
  "coughdrop",
  "proloquo2go",
  "snap_core",
  "lamp",
]);

export const aacSyncStatusEnum = pgEnum("aac_sync_status", ["synced", "pending", "error", "never"]);

export const aacSyncState = pgTable(
  "aac_sync_state",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    vendor: aacVendorEnum("vendor").notNull(),
    externalBoardId: varchar("external_board_id", { length: 255 }),
    lastSyncAt: timestamp("last_sync_at"),
    syncStatus: aacSyncStatusEnum("sync_status").notNull().default("never"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("idx_aac_sync_learner_vendor").on(table.learnerId, table.vendor),
    index("idx_aac_sync_learner").on(table.learnerId),
  ],
);

// Best practice: every AAC user's board is anchored by a curated set of core
// (high-frequency, topic-independent) words, with fringe words layered on top.
export const aacWordKindEnum = pgEnum("aac_word_kind", ["core", "fringe"]);

/**
 * Per-learner AAC vocabulary. The symbol board synced to external AAC vendors
 * (CoughDrop, Proloquo2Go, …) is built from these rows. `symbolKey` is the
 * stable identifier within the configured symbol set; the image URL is
 * resolved at board-build time so the symbol set can change without a data
 * migration.
 */
export const aacVocabulary = pgTable(
  "aac_vocabulary",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    locale: varchar("locale", { length: 16 }).notNull().default("en"),
    label: varchar("label", { length: 128 }).notNull(),
    symbolKey: varchar("symbol_key", { length: 128 }).notNull(),
    kind: aacWordKindEnum("kind").notNull().default("fringe"),
    gridRow: integer("grid_row").notNull(),
    gridCol: integer("grid_col").notNull(),
    backgroundColor: varchar("background_color", { length: 16 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("idx_aac_vocab_learner_locale_symbol").on(
      table.learnerId,
      table.locale,
      table.symbolKey,
    ),
    index("idx_aac_vocab_learner_locale").on(table.learnerId, table.locale),
  ],
);

export const familySettings = pgTable(
  "family_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    coughdropApiKeyEncrypted: text("coughdrop_api_key_encrypted"),
    coughdropUserId: varchar("coughdrop_user_id", { length: 128 }),
    aacVendorPreference: varchar("aac_vendor_preference", { length: 32 }),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("idx_family_settings_user").on(table.userId)],
);

/**
 * D20 Phase B Proposal 4: nightly roster upkeep schedules per integration connection.
 */
export const rosterSyncSchedules = pgTable(
  "roster_sync_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .unique()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(true),
    cadenceHours: integer("cadence_hours").notNull().default(24),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).defaultNow().notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastRunStatus: text("last_run_status"),
    lastSummary: jsonb("last_summary").$type<Record<string, unknown>>().notNull().default({}),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_roster_sync_schedules_due").on(table.enabled, table.nextRunAt),
    index("idx_roster_sync_schedules_tenant").on(table.tenantId),
  ],
);

/**
 * D20 Phase B Proposal 5: Clever contacts / guardians linked to rostered students.
 */
export const rosterGuardianContacts = pgTable(
  "roster_guardian_contacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    externalContactId: text("external_contact_id").notNull(),
    externalStudentId: text("external_student_id").notNull(),
    learnerId: uuid("learner_id").references(() => learners.id, { onDelete: "set null" }),
    fullName: text("full_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    relationship: text("relationship"),
    status: text("status").notNull().default("active"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_roster_guardian_contacts_pair").on(
      table.tenantId,
      table.provider,
      table.externalContactId,
      table.externalStudentId,
    ),
    index("idx_roster_guardian_contacts_learner").on(table.tenantId, table.learnerId),
  ],
);

/**
 * D20 Phase B Proposal 5: idempotent family notice log naming which district system feeds Aivo.
 */
export const integrationFamilyNotices = pgTable(
  "integration_family_notices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    guardianContactId: uuid("guardian_contact_id").references(() => rosterGuardianContacts.id, {
      onDelete: "set null",
    }),
    recipientEmail: text("recipient_email").notNull(),
    providerDisplayName: text("provider_display_name").notNull(),
    noticeKind: text("notice_kind").notNull().default("district_system_notice"),
    deliveryStatus: text("delivery_status").notNull().default("queued"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull().unique(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_integration_family_notices_tenant").on(table.tenantId, table.connectionId),
  ],
);

/**
 * D20 Phase B Proposal 3: school-admin queue for unmatched or ambiguous external students.
 */
export const studentMatchQueue = pgTable(
  "student_match_queue",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id"),
    provider: text("provider").notNull(),
    externalStudentId: text("external_student_id").notNull(),
    externalSisId: text("external_sis_id"),
    externalEmail: text("external_email"),
    displayName: text("display_name").notNull(),
    reason: text("reason").notNull(),
    candidateLearnerIds: jsonb("candidate_learner_ids").$type<string[]>().notNull().default([]),
    status: text("status").notNull().default("pending"),
    resolvedLearnerId: uuid("resolved_learner_id").references(() => learners.id, {
      onDelete: "set null",
    }),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_student_match_queue_conn_ext").on(
      table.tenantId,
      table.connectionId,
      table.externalStudentId,
    ),
    index("idx_student_match_queue_pending").on(table.tenantId, table.connectionId, table.status),
  ],
);

/**
 * D20 Phase B Proposal 6: disconnect receipts, provider token revocation status,
 * and gated scheduled data-purge tracking.
 */
export const integrationDisconnectReceipts = pgTable(
  "integration_disconnect_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    connectorId: text("connector_id").notNull(),
    disconnectedByUserId: uuid("disconnected_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    disconnectedAt: timestamp("disconnected_at", { withTimezone: true }).defaultNow().notNull(),
    tokenRevocationStatus: text("token_revocation_status").notNull(),
    tokenRevocationDetail: text("token_revocation_detail"),
    purgeWindowDays: integer("purge_window_days").notNull().default(30),
    scheduledPurgeAt: timestamp("scheduled_purge_at", { withTimezone: true }).notNull(),
    purgeStatus: text("purge_status").notNull().default("scheduled"),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    receiptHash: varchar("receipt_hash", { length: 64 }).notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_integration_disconnect_receipts_tenant_conn").on(table.tenantId, table.connectionId),
    index("idx_integration_disconnect_receipts_due").on(table.purgeStatus, table.scheduledPurgeAt),
  ],
);

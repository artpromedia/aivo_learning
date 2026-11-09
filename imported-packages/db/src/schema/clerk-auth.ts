/**
 * Clerk adult-authentication support tables (ADR 0022).
 *
 * Clerk is the authentication authority for ADULTS ONLY; AIVO remains the
 * authority for identity (UUID), tenancy, roles, permissions, learners,
 * consent, and entitlements. These tables never store Clerk session tokens,
 * OAuth tokens, passwords, OTPs, or any other secret — and never store child
 * education records.
 *
 * - user_contact_methods: normalized projection of an adult's verified email
 *   and phone identifiers. Clerk is authoritative for whether an adult contact
 *   method is verified; AIVO stores the projection for invitations,
 *   notifications, support, auditing, and account resolution — never for
 *   credential verification.
 * - clerk_webhook_events: durable idempotency/dedup ledger for Clerk webhook
 *   deliveries (payload hash only — no raw PII retention).
 * - clerk_migration_ledger: resumable per-adult checkpoint state for the
 *   legacy→Clerk user migration CLI.
 */
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  boolean,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const userContactMethods = pgTable(
  "user_contact_methods",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "email" | "phone". */
    type: varchar("type", { length: 8 }).notNull(),
    /** Lowercased email, or E.164 phone digits. Display formatting never stored. */
    valueNormalized: varchar("value_normalized", { length: 320 }).notNull(),
    /** Set only from a verified Clerk identifier or a legacy verified column. */
    verifiedAt: timestamp("verified_at"),
    isPrimary: boolean("is_primary").default(false).notNull(),
    /** Clerk identifier id (idn_… / email_address / phone_number id). Not a secret. */
    clerkIdentifierId: varchar("clerk_identifier_id", { length: 64 }),
    /** "legacy" | "clerk" | "migration" | "invitation" | "support". */
    source: varchar("source", { length: 16 }).default("legacy").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("user_contact_methods_user_type_value_uq").on(
      t.userId,
      t.type,
      t.valueNormalized,
    ),
    // Account-resolution hot path: "which users hold this verified identifier?"
    index("user_contact_methods_type_value_idx").on(t.type, t.valueNormalized),
    index("user_contact_methods_user_idx").on(t.userId),
  ],
);

export type UserContactMethod = typeof userContactMethods.$inferSelect;
export type UserContactMethodInsert = typeof userContactMethods.$inferInsert;

export const clerkWebhookEvents = pgTable(
  "clerk_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Clerk/svix event id (svix-id header / evt_… id) — the dedup key. */
    eventId: varchar("event_id", { length: 128 }).notNull(),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    /** Clerk-side creation time — drives out-of-order delivery decisions. */
    eventCreatedAt: timestamp("event_created_at"),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
    processedAt: timestamp("processed_at"),
    /** "pending" | "processed" | "failed" | "skipped". */
    status: varchar("status", { length: 16 }).default("pending").notNull(),
    attemptCount: integer("attempt_count").default(0).notNull(),
    /** sha256 hex of the raw payload — integrity/dedup without PII retention. */
    payloadHash: varchar("payload_hash", { length: 64 }),
    /** Redacted failure reason (error class/code only, never payload content). */
    failureReason: varchar("failure_reason", { length: 512 }),
  },
  (t) => [
    uniqueIndex("clerk_webhook_events_event_id_uq").on(t.eventId),
    index("clerk_webhook_events_status_received_idx").on(t.status, t.receivedAt),
  ],
);

export type ClerkWebhookEvent = typeof clerkWebhookEvents.$inferSelect;

export const clerkMigrationLedger = pgTable(
  "clerk_migration_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Clerk user id once created (user_…). Never used as an AIVO foreign key. */
    clerkUserId: varchar("clerk_user_id", { length: 64 }),
    /** Clerk instance issuer the user was migrated into. */
    issuer: varchar("issuer", { length: 512 }),
    /**
     * "pending" | "created" | "linked" | "failed" | "skipped" | "collision" |
     * "quarantined" (deactivated users held out per policy).
     */
    status: varchar("status", { length: 16 }).default("pending").notNull(),
    /** Opaque resumable checkpoint id for the migration run that owns this row. */
    checkpoint: varchar("checkpoint", { length: 64 }),
    migrationRunId: varchar("migration_run_id", { length: 64 }),
    attemptCount: integer("attempt_count").default(0).notNull(),
    passwordMigrated: boolean("password_migrated").default(false).notNull(),
    /** Normalized identifiers captured at planning time for collision review. */
    emailNormalized: varchar("email_normalized", { length: 320 }),
    phoneNormalized: varchar("phone_normalized", { length: 32 }),
    /** Redacted error (class/code only — no secrets, no raw identifiers). */
    lastError: varchar("last_error", { length: 512 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("clerk_migration_ledger_user_uq").on(t.userId),
    index("clerk_migration_ledger_status_idx").on(t.status),
    index("clerk_migration_ledger_clerk_user_idx").on(t.clerkUserId),
  ],
);

export type ClerkMigrationLedgerRow = typeof clerkMigrationLedger.$inferSelect;

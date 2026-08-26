/**
 * Canonical language-preference storage.
 *
 * Before this, a user's language lived in a cookie on one browser and a learner's lived in
 * `language_profiles.preferred_instruction_language` — so signing out lost the choice, a
 * second device never learned it, and there was nowhere at all to record an organization's
 * policy. These three tables are the account-scoped system of record the platform reads
 * through {@link EffectiveLanguageResolver}.
 *
 * Every locale column stores a SUPPORTED BASE CODE (`es`, not `es-MX`) — the API boundary
 * normalizes through `@aivo/i18n-contract/schema` before a value reaches here, so a column
 * can never hold a tag the registry cannot resolve.
 */
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";

/**
 * A user's own language, per account.
 *
 * `ui_locale` is required — a user always has chrome to read. The other two are nullable and
 * a null means "follow `ui_locale`", which is a different statement from "equals the current
 * value of `ui_locale`": a parent who never touched their notification language keeps
 * following their interface language when they later switch it, while one who explicitly
 * chose English notifications keeps English. Copying the value down would erase that
 * difference permanently.
 */
export const userLanguagePreferences = pgTable(
  "user_language_preferences",
  {
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .primaryKey(),
    /** Denormalized for tenant-scoped admin reads and policy joins. */
    tenantId: uuid("tenant_id").references(() => tenants.id),
    uiLocale: varchar("ui_locale", { length: 8 }).notNull(),
    notificationLocale: varchar("notification_locale", { length: 8 }),
    preferredContentLocale: varchar("preferred_content_locale", { length: 8 }),
    /** 'self' | 'cascade' | 'org_policy' | 'device_hint' | 'migration'. */
    source: varchar("source", { length: 16 }).notNull().default("self"),
    /**
     * Whether a human actually chose this.
     *
     * False for a row seeded from a browser header or backfilled by a migration. The
     * resolver ranks a non-explicit row BELOW the organization default, which is what makes
     * "an org default fills a gap but never overwrites a choice" enforceable — without this
     * flag a first-run device hint would be indistinguishable from a deliberate choice and
     * would outrank every school policy forever.
     */
    explicit: boolean("explicit").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("user_language_preferences_tenant_idx").on(t.tenantId)],
);

/**
 * An organization's language policy.
 *
 * `allowed_locales` is a hard boundary, not a display filter: a locale absent from it is
 * refused on write (`LOCALE_NOT_ENABLED_FOR_ORG`) and substituted on read, so a policy that
 * narrows later cannot leave an administrator's console rendering in a language the district
 * never enabled.
 */
export const organizationLanguagePolicies = pgTable("organization_language_policies", {
  organizationId: uuid("organization_id")
    .references(() => tenants.id, { onDelete: "cascade" })
    .primaryKey(),
  /** Fills the gap for users with no explicit preference. */
  defaultLocale: varchar("default_locale", { length: 8 }).notNull().default("en"),
  /** Base codes the organization permits. Empty array = no restriction. */
  allowedLocales: jsonb("allowed_locales").$type<string[]>().notNull().default([]),
  /** Served when a requested locale is outside `allowed_locales`. */
  fallbackLocale: varchar("fallback_locale", { length: 8 }).notNull().default("en"),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * One family-cascade batch, and the per-learner before/after it wrote.
 *
 * This exists so Undo restores from the AUDIT RECORD rather than from client state: a parent
 * who cascades, closes the tab, and comes back an hour later must still be able to put every
 * learner back exactly as they were, and a client-held "previous value" cannot survive that.
 * It is also what lets an operator answer "who changed this child's language, and to what"
 * without reconstructing it from event logs.
 */
export const languageCascadeBatches = pgTable(
  "language_cascade_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** The guardian whose family was cascaded. */
    guardianId: uuid("guardian_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    locale: varchar("locale", { length: 8 }).notNull(),
    /** The learner scopes the cascade was asked to write. */
    scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
    /**
     * Per-learner outcome and the axis values REPLACED, shaped as
     * `{ learnerId: { status, applied: {scope: locale}, previous: {scope: locale|null} } }`.
     * Locale codes and ids only — never a learner's name or any free text.
     */
    entries: jsonb("entries").$type<Record<string, unknown>>().notNull().default({}),
    /** Hash of the undo token. The raw token is returned once and never stored. */
    undoTokenHash: text("undo_token_hash").notNull(),
    undoExpiresAt: timestamp("undo_expires_at").notNull(),
    undoneAt: timestamp("undone_at"),
    /** Deduplicates a retried apply so a double-tap cannot cascade twice. */
    idempotencyKey: varchar("idempotency_key", { length: 200 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("language_cascade_batches_idem_uidx").on(t.guardianId, t.idempotencyKey),
    index("language_cascade_batches_guardian_idx").on(t.guardianId, t.createdAt),
  ],
);

/**
 * A learner-language change a caller was not permitted to make directly.
 *
 * When an organization policy owns a scope, the write is refused with `LOCKED_BY_ORG_POLICY`
 * and the requester is offered this instead — a locked control that merely greys out tells a
 * caregiver nothing about how to proceed, which is the failure mode this row replaces.
 */
export const learnerLanguageChangeRequests = pgTable(
  "learner_language_change_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    requestedBy: uuid("requested_by")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** One of LEARNER_LANGUAGE_SCOPES. */
    scope: varchar("scope", { length: 20 }).notNull(),
    requestedLocale: varchar("requested_locale", { length: 8 }).notNull(),
    /** 'pending' | 'approved' | 'rejected' | 'withdrawn'. */
    status: varchar("status", { length: 12 }).notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("learner_language_change_requests_learner_idx").on(t.learnerId, t.status),
    index("learner_language_change_requests_requester_idx").on(t.requestedBy),
  ],
);

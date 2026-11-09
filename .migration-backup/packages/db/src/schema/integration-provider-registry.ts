import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Platform LMS provider registry (CC-01 / D01, 2026-09-17) — versioned
 * provider definitions the whole platform consumes: catalogs, OAuth, jobs
 * and both admin UIs read the SAME registry authority.
 *
 * A registry row configures an instance of an INSTALLED, contract-tested
 * adapter family (`adapter_family` must exist in integration-svc's code
 * registry) — publishing a name or URL never installs a vendor, and no
 * admin-defined URL may become an unrestricted proxy (origins are an
 * allowlist validated server-side). Credentials never live here:
 * `secret_refs` holds write-only reference NAMES, and diagnostics stay
 * redacted.
 *
 * Lifecycle: DRAFT → NEEDS_CONFIGURATION → TEST_FAILED | VALIDATED →
 * PUBLISHED → PAUSED → RETIRED. `version` is optimistic-concurrency;
 * publishing snapshots the definition into
 * integration_provider_versions — published versions are immutable, and
 * district connections keep their identity (`canonical_id` matches the
 * historical connector id for backfilled built-ins).
 */
export const integrationProviders = pgTable(
  "integration_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable canonical id — what connections reference as connector_id. */
    canonicalId: varchar("canonical_id", { length: 64 }).notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    /** Installed adapter family (validated against the code registry). */
    adapterFamily: varchar("adapter_family", { length: 64 }).notNull(),
    /** Adapter build/version recorded at publish time. */
    adapterVersion: varchar("adapter_version", { length: 40 }),
    /** oauth2 | api_token | none */
    authType: varchar("auth_type", { length: 32 }).notNull().default("oauth2"),
    /** [{ key, label, kind: text|url|select|secret_ref, required, options? }] */
    configSchema: jsonb("config_schema").notNull().default([]),
    /** Capability manifest — a SUBSET of the adapter family's implemented set. */
    capabilities: jsonb("capabilities").notNull().default([]),
    requiredScopes: jsonb("required_scopes").notNull().default([]),
    /** https origins this instance may call — the server-side allowlist. */
    approvedOrigins: jsonb("approved_origins").notNull().default([]),
    /** Write-only secret reference NAMES; values live in the secret store. */
    secretRefs: jsonb("secret_refs").notNull().default([]),
    healthTestPolicy: jsonb("health_test_policy").notNull().default({}),
    /** { mode: "all" | "selected", tenantIds: [] } */
    availability: jsonb("availability").notNull().default({ mode: "all", tenantIds: [] }),
    /** DRAFT | NEEDS_CONFIGURATION | TEST_FAILED | VALIDATED | PUBLISHED | PAUSED | RETIRED */
    lifecycle: varchar("lifecycle", { length: 24 }).notNull().default("DRAFT"),
    /** Optimistic concurrency: every mutation must present the current value. */
    version: integer("version").notNull().default(1),
    publishedVersionId: uuid("published_version_id"),
    /** Backfilled from the code registry; connection identity untouched. */
    builtin: boolean("builtin").notNull().default(false),
    statusEvents: jsonb("status_events").notNull().default([]),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("integration_providers_canonical_uq").on(t.canonicalId),
    index("integration_providers_lifecycle_idx").on(t.lifecycle),
  ],
);

/** Immutable published snapshots — what a district connection binds to. */
export const integrationProviderVersions = pgTable(
  "integration_provider_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => integrationProviders.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    /** The full definition at publish time; never edited afterwards. */
    snapshot: jsonb("snapshot").notNull(),
    publishedBy: uuid("published_by"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("integration_provider_versions_uq").on(t.providerId, t.version)],
);

/** Durable test receipts — one row per test run, redacted diagnostics only. */
export const integrationProviderTestReceipts = pgTable(
  "integration_provider_test_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => integrationProviders.id, { onDelete: "cascade" }),
    /** Provider row version the test ran against. */
    version: integer("version").notNull(),
    /** passed | failed */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    /** [{ key, ok, detail }] — detail is REDACTED, never secret material. */
    checks: jsonb("checks").notNull().default([]),
    correlationId: varchar("correlation_id", { length: 64 }).notNull(),
    ranBy: uuid("ran_by"),
    ranAt: timestamp("ran_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("integration_provider_receipts_provider_idx").on(t.providerId, t.ranAt)],
);

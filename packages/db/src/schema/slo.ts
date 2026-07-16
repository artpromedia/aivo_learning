/**
 * Normalized SLO persistence for alerts-proxy-svc (replaces the whole-store
 * serviceRuntimeState JSONB snapshot AND the service-local legacy
 * `slos`/`slo_observations` sketch). One row per definition/objective/
 * observation so concurrent replicas read/write directly instead of
 * hydrating a process-local Map and blind-overwriting the snapshot
 * (last-writer-wins).
 *
 * - slo_definitions carries a `version` column for optimistic locking on
 *   PUT-style updates.
 * - slo_objectives is append-only history: the CURRENT objective for a
 *   definition is the row with the latest effective_from.
 * - slo_observation_events is the append-only good/bad delta ledger;
 *   slo_observed_windows is the rolling aggregate, incremented via an
 *   atomic ON CONFLICT upsert so multi-replica writers never lose counts.
 *
 * tenant_id / tenant_key are TEXT with NO foreign key to tenants(id) on
 * purpose: the runtime API uses external tenant keys (e.g.
 * "tenant-springfield") supplied by Alertmanager labels and dashboards —
 * they are not tenants.id uuids, so a validating FK would reject real
 * production data. The (service, tenant_id) index covers the lookups.
 */
import {
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const sloDefinitions = pgTable(
  "slo_definitions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    service: text("service").notNull(),
    /** External tenant key ("tenant-springfield"); NULL = platform-wide. */
    tenantId: text("tenant_id"),
    name: text("name").notNull(),
    indicatorQuery: text("indicator_query").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_slo_definitions_service_tenant").on(table.service, table.tenantId)],
);

export const sloObjectives = pgTable(
  "slo_objectives",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sloId: varchar("slo_id", { length: 64 })
      .references(() => sloDefinitions.id, { onDelete: "cascade" })
      .notNull(),
    /** Target as a fraction in (0, 1), e.g. 0.999 for 99.9%. */
    target: doublePrecision("target").notNull(),
    windowDays: integer("window_days").notNull().default(30),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_slo_objectives_slo_effective").on(table.sloId, table.effectiveFrom.desc()),
    check("slo_objectives_target_fraction", sql`${table.target} > 0 AND ${table.target} < 1`),
  ],
);

export const sloObservationEvents = pgTable(
  "slo_observation_events",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    service: text("service").notNull(),
    /** Normalized tenant key ('' = service-wide). */
    tenantKey: text("tenant_key").notNull().default(""),
    goodDelta: bigint("good_delta", { mode: "number" }).notNull().default(0),
    badDelta: bigint("bad_delta", { mode: "number" }).notNull().default(0),
    source: text("source").notNull().default("ingest"),
    observedAt: timestamp("observed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_slo_observation_events_service_tenant_observed").on(
      table.service,
      table.tenantKey,
      table.observedAt,
    ),
  ],
);

export const sloObservedWindows = pgTable(
  "slo_observed_windows",
  {
    service: text("service").notNull(),
    /** Normalized tenant key ('' = service-wide). */
    tenantKey: text("tenant_key").notNull().default(""),
    goodEvents: bigint("good_events", { mode: "number" }).notNull().default(0),
    badEvents: bigint("bad_events", { mode: "number" }).notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      name: "slo_observed_windows_pkey",
      columns: [table.service, table.tenantKey],
    }),
  ],
);

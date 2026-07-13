/**
 * Durable persistence for status-page-svc (replaces the whole-service
 * serviceRuntimeState JSONB snapshot). One row per entity so concurrent
 * replicas read/write directly instead of hydrating a process-local Map
 * and blind-overwriting the snapshot (last-writer-wins).
 *
 * Entities that receive PATCH-style updates (components, incidents,
 * maintenances) carry a `version` column for optimistic locking.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const statusComponents = pgTable("status_components", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  group: varchar("component_group", { length: 128 }).notNull().default("General"),
  status: varchar("status", { length: 32 }).notNull().default("operational"),
  dependsOn: jsonb("depends_on").notNull().default([]),
  affectedTenants: jsonb("affected_tenants").notNull().default([]),
  order: integer("display_order").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  version: integer("version").notNull().default(1),
});

export const statusIncidents = pgTable(
  "status_incidents",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: text("title").notNull(),
    lifecycle: varchar("lifecycle", { length: 24 }).notNull(),
    impact: varchar("impact", { length: 16 }).notNull(),
    affectedComponentIds: jsonb("affected_component_ids").notNull().default([]),
    affectedTenants: jsonb("affected_tenants").notNull().default([]),
    postmortemUrl: text("postmortem_url"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    autoCreated: boolean("auto_created").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (table) => [index("idx_status_incidents_lifecycle_created").on(table.lifecycle, table.createdAt)],
);

export const statusIncidentUpdates = pgTable(
  "status_incident_updates",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    incidentId: varchar("incident_id", { length: 64 }).notNull(),
    lifecycle: varchar("lifecycle", { length: 24 }).notNull(),
    body: text("body").notNull(),
    author: varchar("author", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_status_incident_updates_incident").on(table.incidentId, table.createdAt)],
);

export const statusMaintenances = pgTable("status_maintenances", {
  id: varchar("id", { length: 64 }).primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  componentIds: jsonb("component_ids").notNull().default([]),
  state: varchar("state", { length: 24 }).notNull().default("scheduled"),
  scheduledStart: timestamp("scheduled_start", { withTimezone: true }).notNull(),
  scheduledEnd: timestamp("scheduled_end", { withTimezone: true }).notNull(),
  notifyLeadMinutes: integer("notify_lead_minutes").notNull().default(60),
  createdBy: varchar("created_by", { length: 128 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  version: integer("version").notNull().default(1),
});

export const statusSubscribers = pgTable(
  "status_subscribers",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    channel: varchar("channel", { length: 16 }).notNull(),
    target: text("target").notNull(),
    componentIds: jsonb("component_ids").notNull().default([]),
    tenantId: varchar("tenant_id", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /** Normalized tenant key ('' when tenantId is null) so the uniqueness
     *  constraint makes re-subscribing idempotent even without a tenant. */
    tenantKey: varchar("tenant_key", { length: 128 }).notNull().default(""),
  },
  (table) => [
    uniqueIndex("uq_status_subscribers_channel_target").on(
      table.channel,
      table.target,
      table.tenantKey,
    ),
  ],
);

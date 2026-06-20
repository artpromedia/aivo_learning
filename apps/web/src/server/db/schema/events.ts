/**
 * Durable event log — the persisted spine behind the in-process event bus
 * (events/bus.ts). Every published domain event is appended here so IEP proposals,
 * decision traces, CBM probes, and analytics egress have an auditable source.
 *
 * Legacy `packages/events` is contract-only (no bus); we add a real, queryable
 * pub/sub spine while keeping the same `{type, tenantId, payload, source}` shape.
 */
import { pgTable, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const eventLog = pgTable(
  "event_log",
  {
    id: pk(),
    tenantId: tenantCol(),
    type: text("type").notNull(),
    source: text("source").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""), // learnerId when learner-scoped
    payload: jsonb("payload").notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    index("event_tenant_type_idx").on(t.tenantId, t.type),
    index("event_subject_idx").on(t.tenantId, t.subjectId),
  ],
);

export type EventRow = typeof eventLog.$inferSelect;

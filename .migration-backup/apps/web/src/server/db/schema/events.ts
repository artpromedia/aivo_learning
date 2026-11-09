/**
 * Durable event log — the persisted spine behind the in-process event bus
 * (events/bus.ts). Every published domain event is appended here so IEP proposals,
 * decision traces, CBM probes, and analytics egress have an auditable source.
 *
 * Legacy `packages/events` is contract-only (no bus); we add a real, queryable
 * pub/sub spine while keeping the same `{type, tenantId, payload, source}` shape.
 */
import { pgTable, text, timestamp, jsonb, integer, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

/**
 * Publication state of the row on the REQUIRED durable transport (C10). The
 * event_log row is the committed outbox: a broker outage or a process restart
 * between the DB commit and the broker publish leaves the row `pending`, and
 * `drainEventOutbox` (events/bus.ts) re-publishes it once the required
 * transport contract is active. Consumers dedupe by event id, so a re-publish
 * is at-least-once on the wire and once logically.
 *
 *  - `local`     — no durable transport is required (in-process default).
 *  - `pending`   — durable transport required; not yet acknowledged by it.
 *  - `published` — acknowledged by the REQUIRED contract (never by a fallback).
 */
export type EventTransportStatus = "local" | "pending" | "published";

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
    /** local | pending | published — see EventTransportStatus. */
    transportStatus: text("transport_status").notNull().default("local"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    publishAttempts: integer("publish_attempts").notNull().default(0),
    lastPublishError: text("last_publish_error").notNull().default(""),
  },
  (t) => [
    index("event_tenant_type_idx").on(t.tenantId, t.type),
    index("event_subject_idx").on(t.tenantId, t.subjectId),
    index("event_log_transport_pending_idx").on(t.transportStatus, t.occurredAt),
  ],
);

export type EventRow = typeof eventLog.$inferSelect;

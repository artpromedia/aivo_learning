/**
 * Immutable, tamper-evident audit log (Phase E).
 *
 * Ports the legacy AIVO-LMS pattern (`audit_events_v2` + `lib/hashChain.ts`):
 * each row stores `prev_hash` and `hash = sha256(prev_hash ‖ canonical(payload))`,
 * making insert/update/delete/reorder detectable. Append-only; 7-yr (FERPA) retention.
 */
import { pgTable, text, timestamp, integer, jsonb, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const auditEvents = pgTable(
  "audit_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    seq: integer("seq").notNull(), // monotonic per tenant (chain order)
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    actorId: text("actor_id").notNull().default(""),
    actorRole: text("actor_role").notNull().default(""),
    action: text("action").notNull(),
    resource: text("resource").notNull(),
    subjectId: text("subject_id").notNull().default(""), // the child record, when applicable
    outcome: text("outcome").notNull().default("OK"), // OK | Blocked
    details: jsonb("details").notNull().default({}), // allowlist-redacted
    ip: text("ip").notNull().default(""),
    prevHash: text("prev_hash").notNull(),
    hash: text("hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_tenant_seq_idx").on(t.tenantId, t.seq),
    index("audit_subject_idx").on(t.tenantId, t.subjectId),
    index("audit_action_idx").on(t.tenantId, t.action),
  ],
);

export type AuditEventRow = typeof auditEvents.$inferSelect;

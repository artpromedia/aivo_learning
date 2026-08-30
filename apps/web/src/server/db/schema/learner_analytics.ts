/**
 * First-party LEARNER-SAFE analytics store (learner-experience measurement).
 *
 * DELIBERATELY SEPARATE from three neighbours:
 *  - from the audit chain, which is governed evidence about who did what to
 *    whose record. These rows are disposable product measurement, and mixing
 *    the two would let a deletion obligation on one contaminate the retention
 *    obligation on the other.
 *  - from `product_analytics_events`, whose subject is an anonymous ADULT
 *    activation session. Learner ids are never subjects there by policy
 *    (docs/privacy/product-analytics.md), so the learner plane gets its own
 *    table with a real, access-checked learner subject.
 *  - from `web_lesson_shell_events`, which is per-session lesson telemetry
 *    anchored to a lesson session id. These rows are cross-surface and outlive
 *    any single session.
 *
 * PRIVACY SHAPE:
 *  - `learner_id` and `tenant_id` are attached SERVER-side from the
 *    authenticated learner session. The wire batch has no field for either,
 *    and the intake refuses a payload that tries to add one.
 *  - `props` holds only the closed, validated vocabulary of
 *    `@/lib/learner-analytics`. Free text is structurally unrepresentable.
 *  - Dedup is by (learner_id, idempotency_key). Scoping the unique index to
 *    the learner means one device can never squat another learner's key, and
 *    a retried batch is still exactly-once for its own subject.
 *  - Deletion for a child record is DELETION, not de-linking: these rows
 *    carry a real learner subject, so `purgeLearnerAnalytics` removes them
 *    rather than leaving an anonymized shell behind.
 *  - Rows expire by the retention sweep (LEARNER_ANALYTICS_RETENTION_DAYS).
 */
import { pgTable, text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const webLearnerEvents = pgTable(
  "web_learner_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    /** Server-attached learner subject, resolved from the session. Never from the payload. */
    learnerId: text("learner_id").notNull(),
    /** Closed vocabulary name (LEARNER_EVENT_NAMES). */
    name: text("name").notNull(),
    schemaVersion: text("schema_version").notNull(),
    /** Which build emitted the batch: "web" or "mobile". Not a device identifier. */
    surface: text("surface").notNull(),
    /** Client event time (ISO); received time is created_at. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    /** Validated closed-vocabulary props, serialized JSON. */
    props: text("props").notNull().default("{}"),
    /** Client idempotency key, the dedup anchor (unique per learner). */
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("web_learner_events_idem_idx").on(t.learnerId, t.idempotencyKey),
    index("web_learner_events_learner_idx").on(t.learnerId, t.occurredAt),
    index("web_learner_events_name_idx").on(t.name, t.occurredAt),
    index("web_learner_events_tenant_idx").on(t.tenantId, t.occurredAt),
  ],
);

export type WebLearnerEvent = typeof webLearnerEvents.$inferSelect;

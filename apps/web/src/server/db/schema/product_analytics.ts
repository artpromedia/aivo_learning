/**
 * First-party product analytics (activation + subscription funnel).
 *
 * DELIBERATELY SEPARATE from the audit log and every security/operational
 * surface: the audit chain answers "who did what to whose record" and is
 * governed evidence; these rows answer "where does the activation funnel
 * leak" and are DISPOSABLE product measurement. Mixing them would let a
 * deletion obligation on one contaminate the retention obligation on the
 * other (docs/privacy/product-analytics.md).
 *
 * PRIVACY SHAPE:
 *  - the subject is the client-minted anonymous `session_id`;
 *  - `user_id` is the OPTIONAL server-attached adult linkage (never sent by
 *    the client), access-controlled to the funnel queries, and NULLED —
 *    irreversibly de-linked — the moment the account requests deletion;
 *  - `props` holds only the closed, validated vocabulary of
 *    `@/lib/product-analytics` (the route rejects everything else);
 *  - rows expire by the retention job (`PRODUCT_ANALYTICS_RETENTION_DAYS`).
 */
import { pgTable, text, boolean, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, createdAt } from "./_shared";

export const productAnalyticsEvents = pgTable(
  "product_analytics_events",
  {
    id: pk(),
    /** Anonymous activation-session id (client-minted, random). */
    sessionId: text("session_id").notNull(),
    /** Server-attached adult linkage; NULL = anonymous or de-linked. */
    userId: text("user_id"),
    name: text("name").notNull(),
    schemaVersion: text("schema_version").notNull(),
    platform: text("platform").notNull(),
    appVersion: text("app_version").notNull(),
    buildNumber: text("build_number").notNull(),
    locale: text("locale").notNull(),
    /** Client event time (ISO); received time is created_at. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    /** Validated closed-vocabulary props, serialized JSON. */
    props: text("props").notNull().default("{}"),
    /** Client idempotency key — the dedup anchor (unique). */
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("product_analytics_idem_idx").on(t.idempotencyKey),
    index("product_analytics_session_idx").on(t.sessionId, t.occurredAt),
    index("product_analytics_name_idx").on(t.name, t.occurredAt),
    index("product_analytics_user_idx").on(t.userId),
  ],
);

/** Adult-only experiments: server-assigned, session-stable, kill-switchable. */
export const analyticsExperiments = pgTable("analytics_experiments", {
  id: pk(),
  /** Identifier-shaped name (the wire `experimentId`). */
  name: text("name").notNull().unique(),
  /** Comma-separated variant identifiers; assignment picks among them. */
  variants: text("variants").notNull(),
  /** Kill switch: inactive experiments assign "control" and emit nothing. */
  active: boolean("active").notNull().default(false),
  /** Documented success + guardrail metrics (operator-entered, reviewable). */
  metricsDoc: text("metrics_doc").notNull().default(""),
  createdAt: createdAt(),
});

export const analyticsExperimentAssignments = pgTable(
  "analytics_experiment_assignments",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    experimentId: text("experiment_id").notNull(),
    variant: text("variant").notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("analytics_assignment_idx").on(t.sessionId, t.experimentId)],
);

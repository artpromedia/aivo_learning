/**
 * BH-04 — P8 whole-learner share consent → adult delivery (migration 0381).
 *
 * A learner's "share with an adult" tick on a Harmony / Vigor check-in, a
 * Harmony goal or a Muse critique is INTENT. This ledger is the durable
 * request of record — one row per attempt (session, step, attempt key),
 * deduplicated on replay — and the delivery state machine learning-svc's
 * outbox drain moves through:
 *
 *   pending → retrying (transient comms-svc failure; the outbox retries)
 *           → failed   (no adult holds read authority for the learner, or
 *                       the retries are exhausted)
 *           → delivered (every authorized adult holds the in-app notice;
 *                       `deliveredTo` names them)
 *
 * Nothing learner-visible may claim the share before `delivered`.
 */
import { pgTable, uuid, varchar, timestamp, jsonb, text, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { lessonSessions } from "./learning.js";
import { domainItemResponses } from "./domain-items.js";

export const WHOLE_LEARNER_SHARE_STATES = ["pending", "retrying", "failed", "delivered"] as const;
export type WholeLearnerShareState = (typeof WHOLE_LEARNER_SHARE_STATES)[number];

export const wholeLearnerShareRequests = pgTable(
  "whole_learner_share_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    lessonSessionId: uuid("lesson_session_id")
      .references(() => lessonSessions.id)
      .notNull(),
    stepId: text("step_id").notNull(),
    /** The answer attempt's clientEventId — the dedupe key. */
    attemptKey: text("attempt_key").notNull(),
    /** The whole-learner schema the shared value belongs to (e.g. HAR-CHECK@v1). */
    schema: text("schema").notNull(),
    /** The persisted response row, when the attempt was banked. */
    responseId: uuid("response_id").references(() => domainItemResponses.id, { onDelete: "set null" }),
    /** pending | retrying | failed | delivered */
    state: varchar("state", { length: 16 }).default("pending").notNull(),
    /** The learner-chosen content exactly as persisted on the attempt (safety-redacted). */
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    /** Paths the safety route withheld before persistence (never the text). */
    redactedPaths: jsonb("redacted_paths").$type<string[]>().notNull().default([]),
    attempts: integer("attempts").default(0).notNull(),
    lastError: text("last_error"),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    /** User ids of the authorized adults the notice reached. */
    deliveredTo: jsonb("delivered_to").$type<string[]>().notNull().default([]),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_whole_learner_share_requests_attempt").on(t.lessonSessionId, t.stepId, t.attemptKey),
    index("idx_whole_learner_share_requests_learner").on(t.tenantId, t.learnerId, t.requestedAt),
    index("idx_whole_learner_share_requests_state").on(t.state, t.updatedAt),
  ],
);

export type WholeLearnerShareRequest = typeof wholeLearnerShareRequests.$inferSelect;

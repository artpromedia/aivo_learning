/**
 * Homework journey — web-local (in-process PGlite) per-item progress store.
 *
 * The first-party half of the planned tutor-svc homework item-state ledger
 * (Aivo redesign W3 §5.9/§5.10, W6): one row per (tenant, learner,
 * assignment, item) holding the server-applied HomeworkItemState and the
 * highest help-ladder step really shown. F-10 pattern — a real local store
 * serving the shared @aivo/lesson-shell homework-journey shapes (the way
 * learnerPlanReads.ts serves billing), never a fixture.
 *
 * Invariants (enforced by the /api/homework routes, mirrored here as
 * defaults): `state` is written ONLY via the shared `nextItemState` reducer —
 * clients send events, never states; `hint_step` is monotonic (only ever
 * raised); a row exists only after a real event — a missing row IS
 * "not_seen" and is never materialized on read.
 */
import { pgTable, text, integer, uniqueIndex, timestamp } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const webHomeworkItemProgress = pgTable(
  "web_homework_item_progress",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    assignmentId: text("assignment_id").notNull(),
    /** Zero-based index into the assignment's adapted problems. */
    itemIndex: integer("item_index").notNull(),
    /** HomeworkItemState — advanced server-side through nextItemState only. */
    state: text("state").notNull().default("not_seen"),
    /** Highest help-ladder step really shown (0 = none). Never lowered. */
    hintStep: integer("hint_step").notNull().default(0),
    /** B07: number of events applied to this row; the client's acknowledgement watermark. */
    revision: integer("revision").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The logical key: one row per learner+assignment item (upsert target).
    uniqueIndex("web_homework_item_progress_key_idx").on(t.tenantId, t.learnerId, t.assignmentId, t.itemIndex),
  ],
);

export type WebHomeworkItemProgress = typeof webHomeworkItemProgress.$inferSelect;

/**
 * B07 — one row per acknowledged client event id. A retried event is answered
 * from here (`replayed: true`) and never reapplied to the item row.
 */
export const webHomeworkItemEvents = pgTable(
  "web_homework_item_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    assignmentId: text("assignment_id").notNull(),
    itemIndex: integer("item_index").notNull(),
    clientEventId: text("client_event_id").notNull(),
    eventType: text("event_type").notNull(),
    hintStep: integer("hint_step"),
    resultingState: text("resulting_state").notNull(),
    resultingRevision: integer("resulting_revision").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("web_homework_item_events_client_uq").on(t.tenantId, t.learnerId, t.clientEventId)],
);

export type WebHomeworkItemEvent = typeof webHomeworkItemEvents.$inferSelect;

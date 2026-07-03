/**
 * Adaptive lesson shell persistence.
 *
 * The shell's lesson script + durable state machine live in
 * `lesson_sessions.session_data` (jsonb, see ./learning.ts) so the existing
 * session lifecycle (entitlement gates, usage ledger, co-view, completion
 * rollups) is reused unchanged. These two tables add what that row cannot
 * carry:
 *
 *  - `lesson_shell_events` — the append-only per-step event log
 *    (hints, breaks, read-alouds, answers, scaffolds) with a partial unique
 *    index on (session, client_event_id) so offline replays are retry-safe;
 *  - `lesson_session_summaries` — the one-payload SessionSummary (specs/05)
 *    rendered by parent / teacher / caregiver / therapist / district
 *    dashboards, exactly one per completed session.
 */
import { pgTable, text, uuid, boolean, jsonb, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

export const lessonShellEvents = pgTable(
  "lesson_shell_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    eventType: text("event_type").notNull(),
    stepId: text("step_id"),
    payload: jsonb("payload").notNull().default({}),
    clientEventId: text("client_event_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionIdx: index("lesson_shell_events_session_idx").on(t.lessonSessionId, t.createdAt),
    learnerIdx: index("lesson_shell_events_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
    typeIdx: index("lesson_shell_events_type_idx").on(t.eventType, t.createdAt),
  }),
);

export const lessonSessionSummaries = pgTable(
  "lesson_session_summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    subject: text("subject").notNull(),
    skillCode: text("skill_code").notNull(),
    completed: boolean("completed").notNull().default(true),
    /** Full SessionSummary payload (specs/05) — one payload, five audiences. */
    summary: jsonb("summary").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionUq: uniqueIndex("lesson_session_summaries_session_uq").on(t.lessonSessionId),
    learnerIdx: index("lesson_session_summaries_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
    tutorIdx: index("lesson_session_summaries_tutor_idx").on(t.tutorSlug, t.createdAt),
  }),
);

/**
 * Adaptive Lesson Shell — web-local (in-process PGlite) session store.
 *
 * The first-party mirror of learning-svc's lesson-shell runtime
 * (services/learning-svc/src/routes/lesson-shell.ts) for the default
 * service-less topology:
 *
 * - `web_lesson_shell_sessions`  — one row per prepared lesson run. The whole
 *   composed script + durable shell state lives in `session_data`
 *   ({ lesson, state, renderProfile, adaptation, templateId, lessonVersion,
 *   composer, selectionRationale }); `active_seconds` is the minimal weekly
 *   usage ledger for the Free plan (rolled forward from state.activeMs on
 *   every persist, summed per usage week at prepare/answer time).
 * - `web_lesson_shell_events`    — durable, retry-safe event log (unique per
 *   (session, clientEventId) so offline retries never double-log).
 * - `web_lesson_shell_summaries` — the one-payload SessionSummary every adult
 *   dashboard renders (unique per session; written once at complete).
 */
import { pgTable, text, integer, jsonb, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const webLessonShellSessions = pgTable(
  "web_lesson_shell_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    tutorSku: text("tutor_sku"),
    subject: text("subject").notNull().default(""),
    // lesson | homework
    mode: text("mode").notNull().default("lesson"),
    // in_progress | completed | abandoned
    status: text("status").notNull().default("in_progress"),
    taskOccurrenceId: text("task_occurrence_id"),
    objectiveId: text("objective_id"),
    assignmentId: text("assignment_id"),
    assignmentVersion: integer("assignment_version"),
    completionId: text("completion_id"),
    sessionData: jsonb("session_data").notNull().default({}),
    /** Server-authoritative active seconds (from LessonShellState.activeMs) — the Free weekly ledger. */
    activeSeconds: integer("active_seconds").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("web_lesson_shell_session_learner_idx").on(t.tenantId, t.learnerId, t.tutorSlug, t.status),
    index("web_lesson_shell_session_occ_idx").on(t.tenantId, t.learnerId, t.taskOccurrenceId),
  ],
);

export const webLessonShellEvents = pgTable(
  "web_lesson_shell_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    sessionId: text("session_id").notNull(),
    learnerId: text("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull().default(""),
    eventType: text("event_type").notNull(),
    stepId: text("step_id"),
    payload: jsonb("payload").notNull().default({}),
    /** Idempotency key from the client; NULL for server-originated entries. */
    clientEventId: text("client_event_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("web_lesson_shell_event_session_idx").on(t.sessionId),
    // Duplicate client retries are absorbed (insert … onConflictDoNothing).
    uniqueIndex("web_lesson_shell_event_dedupe_idx").on(t.sessionId, t.clientEventId),
  ],
);

export const webLessonShellSummaries = pgTable(
  "web_lesson_shell_summaries",
  {
    id: pk(),
    tenantId: tenantCol(),
    sessionId: text("session_id").notNull(),
    learnerId: text("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    subject: text("subject").notNull().default(""),
    skillCode: text("skill_code").notNull().default(""),
    summary: jsonb("summary").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("web_lesson_shell_summary_session_idx").on(t.sessionId),
    index("web_lesson_shell_summary_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type WebLessonShellSession = typeof webLessonShellSessions.$inferSelect;
export type WebLessonShellEvent = typeof webLessonShellEvents.$inferSelect;
export type WebLessonShellSummary = typeof webLessonShellSummaries.$inferSelect;

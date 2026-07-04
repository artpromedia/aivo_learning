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

/**
 * Generated leveled lesson scripts (Phase 2, G1) — the content cache behind
 * the promise. Each row is one shell-ready LessonTemplate generated for a
 * (tutor, skill, grade_target, delivery_level) cell: GRADE-TARGET objectives
 * written at DELIVERY-LEVEL readability, validated against the shell's
 * lessonSchema and ai-svc's quality gates before it is ever stored. The
 * deterministic shell runtime executes it exactly like an authored template.
 * `status` is the human-review lever: 'active' serves, 'retired' never
 * serves again (a reviewer or an incident retires a script without a deploy).
 */
export const generatedLessonScripts = pgTable(
  "generated_lesson_scripts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorSlug: text("tutor_slug").notNull(),
    subjectKey: text("subject_key").notNull(),
    skillCode: text("skill_code").notNull(),
    /** Enrolled-grade band the objectives are anchored to. */
    gradeTarget: text("grade_target").notNull(),
    /** Ability band the language is written at (≤ gradeTarget + stretch). */
    deliveryLevel: text("delivery_level").notNull(),
    /** Shell-ready LessonTemplate (validated with @aivo/lesson-shell lessonSchema). */
    template: jsonb("template").notNull(),
    model: text("model"),
    qualityLog: jsonb("quality_log"),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    cellIdx: index("generated_lesson_scripts_cell_idx").on(
      t.tutorSlug,
      t.skillCode,
      t.gradeTarget,
      t.deliveryLevel,
      t.status,
    ),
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

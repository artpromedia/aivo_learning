/**
 * Kindergarten lesson sessions (migration 0401; K2 + K5 of
 * docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
 *
 * Owner: tutor-svc. A K lesson is deterministic authored content served by
 * tutor-svc's own `k_lesson` session type (never the agentic gate): the
 * planner composes a plan over the reviewed K packs, the server projects the
 * plan's activities into steps, scores every answer against the pinned pack
 * and records ONE row per attempt here. Nothing client-declared is scored;
 * `result` and `supported` are server facts, and the answer key never leaves
 * the server.
 *
 *   tutor_k_step_answers    — one row per (session, step, attempt); the
 *                             completion route turns these rows into the
 *                             session's outcome record (receipt key
 *                             `k_step:<id>`), and learning-svc's K progress
 *                             projection (K4) reads the counts through
 *                             tutor-svc's internal feed. Never mastery.
 *   tutor_k_try_at_home_acks — the adult's "we tried it / not yet" on a
 *                             transfer task (K5); adult-reported, one row per
 *                             (tenant, learner, task), replaced in place.
 */
import { boolean, index, integer, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

/** Server verdict on one attempt. `skipped` is unanswered, never incorrect. */
export const TUTOR_K_STEP_RESULTS = ["correct", "incorrect", "support", "skipped"] as const;
export type TutorKStepResult = (typeof TUTOR_K_STEP_RESULTS)[number];

/** Adult-reported outcome of a try-at-home transfer task. */
export const TUTOR_K_TRY_AT_HOME_OUTCOMES = ["tried", "not_yet"] as const;
export type TutorKTryAtHomeOutcome = (typeof TUTOR_K_TRY_AT_HOME_OUTCOMES)[number];

export const tutorKStepAnswers = pgTable(
  "tutor_k_step_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The `k_lesson` tutor_sessions row. */
    sessionId: uuid("session_id").notNull(),
    planId: uuid("plan_id").notNull(),
    /** The plan version the step was served from (a replan changes it). */
    planVersion: integer("plan_version").notNull(),
    /** `<segmentId>:<activityId>` (or `reteach:<activityId>` for a routed reteach). */
    stepId: varchar("step_id", { length: 200 }).notNull(),
    activityId: varchar("activity_id", { length: 160 }).notNull(),
    contentPackId: varchar("content_pack_id", { length: 120 }).notNull(),
    contentPackVersion: varchar("content_pack_version", { length: 32 }).notNull(),
    skillId: varchar("skill_id", { length: 160 }).notNull(),
    /** Content-pack instructional phase of the activity. */
    phase: varchar("phase", { length: 32 }).notNull(),
    /** Served interaction (multiple_choice | tap | drag_drop | narration | voice | draw). */
    interaction: varchar("interaction", { length: 32 }).notNull(),
    attemptNo: integer("attempt_no").notNull(),
    /**
     * correct | incorrect | support | skipped — the server's verdict.
     * `skipped` is also what a record WITHOUT a verdict carries: work kept by
     * reference (a drawing, a recording), an adult observation, a deferral,
     * an access failure. `response.work` says which it is; no reader counts
     * a `skipped` row as an answer.
     */
    result: varchar("result", { length: 16 }).notNull(),
    /** Guided phase, or a reteach already served for the skill in this session. */
    supported: boolean("supported").notNull().default(false),
    /**
     * `{ choiceId, placements, touchTrace }` — the learner's own work only.
     * An extended answer (`k-lesson/1` with a `responseMode`) adds `work`:
     * the attempt key, the mode, the learner-work/v1 envelope (artifact
     * REFERENCES only, never media), `scored`, and the receipt recorded with
     * the row (tutor-svc lib/k-learner-work.ts `KStoredWork`).
     */
    response: jsonb("response").notNull().default({}),
    /** SHA-256 of the canonical response JSON. */
    responseDigest: varchar("response_digest", { length: 64 }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqAttempt: uniqueIndex("uq_tutor_k_step_answers_attempt").on(t.sessionId, t.stepId, t.attemptNo),
    sessionIdx: index("idx_tutor_k_step_answers_session").on(t.sessionId, t.answeredAt),
    learnerSkillIdx: index("idx_tutor_k_step_answers_learner_skill").on(t.tenantId, t.learnerId, t.skillId, t.answeredAt),
  }),
);

export type TutorKStepAnswerRow = typeof tutorKStepAnswers.$inferSelect;
export type NewTutorKStepAnswerRow = typeof tutorKStepAnswers.$inferInsert;

export const tutorKTryAtHomeAcks = pgTable(
  "tutor_k_try_at_home_acks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** `<packId>@<packVersion>:<activityId>` of the transfer activity. */
    taskId: varchar("task_id", { length: 240 }).notNull(),
    /** tried | not_yet. */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    acknowledgedByUserId: uuid("acknowledged_by_user_id"),
    acknowledgedByRole: varchar("acknowledged_by_role", { length: 32 }).notNull(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqTask: uniqueIndex("uq_tutor_k_try_at_home_acks_task").on(t.tenantId, t.learnerId, t.taskId),
  }),
);

export type TutorKTryAtHomeAckRow = typeof tutorKTryAtHomeAcks.$inferSelect;
export type NewTutorKTryAtHomeAckRow = typeof tutorKTryAtHomeAcks.$inferInsert;

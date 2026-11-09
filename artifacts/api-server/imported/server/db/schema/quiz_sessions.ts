/**
 * Quiz attempt state: the web-local (in-process PGlite) per-learner ledger (D10).
 *
 * The quiz runner used to keep the whole attempt in React state, so a reload,
 * a battery death or a "finish later" lost every answer and there was no way
 * to flag a question and come back. This table is the durable half of that
 * promise: one row per (tenant, learner, quiz) holding the IN-FLIGHT attempt.
 *
 * Deliberately narrow, following the webHomeworkItemProgress pattern
 * (schema/homework_journey.ts):
 *  - GRADING IS NOT HERE. Submission stays a one-shot family-svc write
 *    (POST /api/family/quizzes/:id/submit) which owns scoring and the
 *    submission record; this row only remembers what the learner had typed
 *    and flagged so coming back is real rather than a promise.
 *  - `status` is in_progress | submitted. It marks the local attempt as
 *    settled once the learner submitted; it is NOT a claim about the
 *    family-svc submission and carries no score.
 *  - A missing row IS "no attempt started" and is never materialized on read.
 */
import { pgTable, text, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const webQuizSessions = pgTable(
  "web_quiz_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** family-svc quiz id the attempt belongs to. */
    quizId: text("quiz_id").notNull(),
    /** questionId -> the learner's current response text. */
    answers: jsonb("answers").notNull().default({}),
    /** Question ids the learner marked to come back to. */
    flaggedQuestionIds: jsonb("flagged_question_ids").notNull().default([]),
    /** in_progress | submitted. Local attempt state, never a score. */
    status: text("status").notNull().default("in_progress"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The logical key: one attempt row per learner+quiz (upsert target).
    uniqueIndex("web_quiz_sessions_key_idx").on(t.tenantId, t.learnerId, t.quizId),
  ],
);

export type WebQuizSession = typeof webQuizSessions.$inferSelect;

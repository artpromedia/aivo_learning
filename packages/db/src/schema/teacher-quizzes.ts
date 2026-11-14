/**
 * Teacher-authored quizzes with server-side auto-grading. Deliberately separate from the
 * adaptive-baseline `assessment_*` tables and the onboarding intake instruments — this is a
 * classic teacher quiz: author questions with an answer key, learners submit, objective
 * questions are graded on the server (never trusting a client-sent `correct` flag).
 */
import { pgTable, uuid, varchar, text, timestamp, real, integer, jsonb, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";

export const teacherQuizzes = pgTable(
  "teacher_quizzes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    teacherUserId: uuid("teacher_user_id").references(() => users.id).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 120 }),
    description: text("description"),
    status: varchar("status", { length: 20 }).notNull().default("draft"), // draft | published | archived
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("idx_teacher_quizzes_teacher").on(t.tenantId, t.teacherUserId)],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    quizId: uuid("quiz_id").references(() => teacherQuizzes.id).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    type: varchar("type", { length: 24 }).notNull(), // multiple_choice | true_false | short_answer
    prompt: text("prompt").notNull(),
    options: jsonb("options").default([]), // string[] for multiple_choice
    correctAnswer: text("correct_answer").notNull().default(""), // answer key (short_answer: "a|b" = any-of)
    points: real("points").notNull().default(1),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("idx_quiz_questions_quiz").on(t.quizId)],
);

export const quizSubmissions = pgTable(
  "quiz_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    quizId: uuid("quiz_id").references(() => teacherQuizzes.id).notNull(),
    learnerId: uuid("learner_id").references(() => learners.id).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("submitted"), // in_progress | submitted | graded
    score: real("score").notNull().default(0),
    maxScore: real("max_score").notNull().default(0),
    pctCorrect: integer("pct_correct").notNull().default(0),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    submittedAt: timestamp("submitted_at"),
    gradedAt: timestamp("graded_at"),
    /**
     * 0395: the Idempotency-Key the client sent on submit. Null for legacy
     * rows / callers without a key. Unique per (tenant, quiz, learner, key)
     * so a retried submit replays its receipt instead of grading twice.
     */
    submissionKey: varchar("submission_key", { length: 200 }),
  },
  (t) => [
    index("idx_quiz_submissions_quiz").on(t.quizId),
    index("idx_quiz_submissions_learner").on(t.tenantId, t.learnerId),
    uniqueIndex("uq_quiz_submissions_submission_key").on(t.tenantId, t.quizId, t.learnerId, t.submissionKey).where(sql`submission_key IS NOT NULL`),
  ],
);

export const quizResponses = pgTable(
  "quiz_responses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    submissionId: uuid("submission_id").references(() => quizSubmissions.id).notNull(),
    questionId: uuid("question_id").references(() => quizQuestions.id).notNull(),
    response: text("response"),
    isCorrect: boolean("is_correct").notNull().default(false),
    pointsEarned: real("points_earned").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_quiz_responses_submission").on(t.submissionId),
    // 0395: one response row per (submission, question) — a repeated answer
    // can never be graded twice (B02).
    uniqueIndex("uq_quiz_responses_submission_question").on(t.submissionId, t.questionId),
  ],
);

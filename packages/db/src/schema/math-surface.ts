/**
 * B12 — math surface attempts and durable ink artifacts (migration 0392).
 *
 * One row per resolved math-surface task attempt. The task itself lives in
 * the learning-svc catalogue (services/learning-svc/src/services/
 * math-surface-catalogue.ts) keyed by (task_id, task_version); the row pins
 * the version the learner was shown so an answer against a later catalogue
 * version is refused (409 stale_task_version) instead of being scored
 * against a key the learner never saw. The answer key is never stored here:
 * only the learner's response, the server verdict and the scoring evidence
 * (parsed value, accepted form, precision) — the key stays in the catalogue.
 */
import { pgTable, text, jsonb, integer, timestamp, index } from "drizzle-orm/pg-core";

export const mathSurfaceAttempts = pgTable(
  "math_surface_attempts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    taskId: text("task_id").notNull(),
    taskVersion: integer("task_version").notNull(),
    catalogueVersion: text("catalogue_version").notNull(),
    /** resolved (per-subject instructional level) | assignment (allowlisted launch). */
    launchSource: text("launch_source").notNull().default("resolved"),
    instructionalBand: text("instructional_band").notNull(),
    instructionalSource: text("instructional_source").notNull(),
    presentationGrade: text("presentation_grade"),
    assignmentId: text("assignment_id"),
    assignmentVersion: integer("assignment_version"),
    /** open | answered */
    status: text("status").notNull().default("open"),
    response: jsonb("response"),
    /** correct | incorrect (never the key). */
    verdict: text("verdict"),
    evidence: jsonb("evidence"),
    scorerVersion: text("scorer_version"),
    answerIdempotencyKey: text("answer_idempotency_key"),
    answerBodyHash: text("answer_body_hash"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdByUserId: text("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("math_surface_attempts_learner_idx").on(t.tenantId, t.learnerId, t.createdAt)],
);

/**
 * Durable ink / ruler / drawing state for one attempt. `version` is the
 * optimistic-concurrency token (If-Match / expectedVersion → 409
 * stale_version with currentVersion). A payload the reader cannot validate
 * is reported as `unreadable`, never silently dropped.
 */
export const mathSurfaceArtifacts = pgTable(
  "math_surface_artifacts",
  {
    attemptId: text("attempt_id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    version: integer("version").notNull().default(1),
    schemaVersion: text("schema_version").notNull(),
    /** complete | incomplete — the client's own declaration of whether the drawing is finished. */
    completion: text("completion").notNull().default("incomplete"),
    payload: jsonb("payload").notNull(),
    byteSize: integer("byte_size").notNull(),
    savedByUserId: text("saved_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("math_surface_artifacts_learner_idx").on(t.tenantId, t.learnerId)],
);

export type MathSurfaceAttemptRow = typeof mathSurfaceAttempts.$inferSelect;
export type MathSurfaceArtifactRow = typeof mathSurfaceArtifacts.$inferSelect;

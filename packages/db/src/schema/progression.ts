import { boolean, integer, jsonb, pgTable, text, timestamp, uuid, uniqueIndex, index } from "drizzle-orm/pg-core";
import { lessonSessions } from "./learning.js";

/** Immutable facts from learning-svc's server scorer. Never client-supplied mastery. */
export const learningResponseEvidence = pgTable("learning_response_evidence", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull(), learnerId: uuid("learner_id").notNull(),
  sessionId: uuid("session_id").notNull().references(() => lessonSessions.id, { onDelete: "cascade" }),
  eventKey: text("event_key").notNull(), subjectKey: text("subject_key").notNull(),
  skillId: text("skill_id").notNull(), objectiveId: text("objective_id").notNull(),
  curriculumVersionId: text("curriculum_version_id").notNull(), profileRevisionId: text("profile_revision_id").notNull(),
  itemId: text("item_id").notNull(), itemFingerprint: text("item_fingerprint").notNull(),
  formId: text("form_id").notNull(), contextId: text("context_id").notNull(),
  independent: boolean("independent").notNull(), correct: boolean("correct").notNull(),
  hints: integer("hints").notNull(), revealed: boolean("revealed").notNull(), attempts: integer("attempts").notNull(),
  barrier: text("barrier"), language: text("language").notNull(), rubricVersion: text("rubric_version").notNull(),
  sourceSurface: text("source_surface").notNull(), inputMode: text("input_mode").notNull(), latencyMs: integer("latency_ms"),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  provenance: jsonb("provenance").notNull(),
}, (t) => [uniqueIndex("learning_response_evidence_session_event_idx").on(t.sessionId, t.eventKey),
  index("learning_response_evidence_current_idx").on(t.tenantId,t.learnerId,t.subjectKey,t.skillId,t.observedAt)]);

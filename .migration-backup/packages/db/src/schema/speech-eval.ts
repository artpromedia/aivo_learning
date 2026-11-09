import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";

/**
 * B05 (frontend audit F05): one durable row per speech attempt, idempotent
 * on (learner, attempt_key). The evidence block keeps participation,
 * semantic interpretation and articulation as SEPARATE fields — they are
 * never folded into one "correct". Raw audio is never stored here (the
 * platform's transient-audio stance, see speech-eval capabilities
 * retention); `audio_ref` records the secure-upload reference only.
 */
export const speechEvalAttempts = pgTable(
  "speech_eval_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull(),
    stepId: text("step_id").notNull(),
    targetLang: varchar("target_lang", { length: 35 }).notNull(),
    attemptKey: varchar("attempt_key", { length: 128 }).notNull(),
    audioRef: text("audio_ref"),
    /** accepted | uncertain | unavailable */
    status: varchar("status", { length: 16 }).notNull(),
    /** { participation: boolean, semantic: {match,confidence}|null, articulation: {score,model}|null } */
    evidence: jsonb("evidence").notNull().default({}),
    transcript: text("transcript"),
    provider: varchar("provider", { length: 64 }),
    modelVersion: varchar("model_version", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("speech_eval_attempts_key_uidx").on(t.learnerId, t.attemptKey),
    index("speech_eval_attempts_session_idx").on(t.sessionId),
  ],
);

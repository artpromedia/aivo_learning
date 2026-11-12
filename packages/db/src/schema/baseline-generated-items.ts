/**
 * LLM-served adaptive baseline — frozen generated item instances (ADR 0014).
 *
 * The frozen approved bank stays the MEASUREMENT authority (skill, objective,
 * IRT parameters, correct answer, stopping rules). What the LLM may own is
 * PRESENTATION: stem wording, scenario, distractor wording within blueprint
 * constraints, hints, accessible surface directives — individualized per
 * learner from sanitized interests + access plan.
 *
 * Every served presentation is a durable row here, FROZEN before it reaches
 * the learner:
 *   * `/respond` accepts only the served item id; the answer specification is
 *     retrieved server-side from the frozen row's blueprint binding — never
 *     regenerated, never trusted from the client.
 *   * All validation gate results (schema, deterministic answer verification,
 *     semantic skill equivalence, curriculum code, readability, PII, safety,
 *     accessibility, bias review) are persisted per instance.
 *   * `source_mode` is the honest serving label: llm_generated |
 *     reviewed_bank | reviewed_bank_fallback | observational. A fallback is
 *     recorded WITH ITS REASON — silent bank substitution is a contract
 *     violation (AIVO_BASELINE_ITEM_MODE=llm_required forbids it entirely).
 *
 * Mirrors migration 0187_baseline_generated_items.sql.
 */
import {
  boolean,
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { adaptiveBaselineSessions } from "./assessments.js";

/** Serving modes for baseline items (persisted + evented on every serve). */
export const BASELINE_ITEM_SOURCE_MODES = [
  "llm_generated",
  "reviewed_bank",
  "reviewed_bank_fallback",
  "observational",
] as const;

/** Instance lifecycle. Frozen before serve; answered is terminal for scoring. */
export const GENERATED_ITEM_STATUSES = [
  "generated",
  "frozen",
  "served",
  "answered",
  "rejected",
  "retired",
] as const;

export const baselineGeneratedItems = pgTable(
  "baseline_generated_items",
  {
    /** The served item id the client echoes back on /respond. */
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    sessionId: uuid("session_id")
      .references(() => adaptiveBaselineSessions.id)
      .notNull(),
    /** Position of this item in the session's serving order. */
    sequence: integer("sequence").notNull(),
    /** Blueprint binding: the measurement-authority bank item. */
    bankId: varchar("bank_id", { length: 60 }).notNull(),
    bankVersion: integer("bank_version").notNull(),
    /** assessment_bank_items.item_key inside that bank version. */
    blueprintItemKey: varchar("blueprint_item_key", { length: 160 }).notNull(),
    /** Prompt/model provenance for the generated presentation. */
    promptVersion: varchar("prompt_version", { length: 60 }),
    model: varchar("model", { length: 100 }),
    provider: varchar("provider", { length: 40 }),
    /** Render-safe frozen payload actually served (never contains the answer key). */
    generatedPayload: jsonb("generated_payload").notNull().default({}),
    /** sha256:<hex> over generatedPayload — client-tamper detection. */
    payloadHash: varchar("payload_hash", { length: 80 }).notNull(),
    /** sha256:<hex> over the blueprint's correct-response specification. */
    answerSpecHash: varchar("answer_spec_hash", { length: 80 }).notNull(),
    /** Gate verdicts, persisted per instance (PII-safe). */
    safetyResult: jsonb("safety_result").notNull().default({}),
    curriculumValidation: jsonb("curriculum_validation").notNull().default({}),
    semanticEquivalence: jsonb("semantic_equivalence").notNull().default({}),
    accessibilityResult: jsonb("accessibility_result").notNull().default({}),
    readabilityResult: jsonb("readability_result").notNull().default({}),
    biasReview: jsonb("bias_review").notNull().default({}),
    /** BASELINE_ITEM_SOURCE_MODES member — the honest serving label. */
    sourceMode: varchar("source_mode", { length: 30 }).notNull(),
    /** Why a fallback served instead of a generated presentation, when it did. */
    fallbackReason: varchar("fallback_reason", { length: 120 }),
    /**
     * Psychometric provenance (migration 0232). `calibrationVersion` names
     * the calibration of the blueprint the instance inherits parameters
     * from; `scoredEligible` records whether the serving was allowed to
     * update θ (false for any instance without valid calibration — the
     * mission's uncalibrated-exclusion rule, persisted per serving).
     */
    calibrationVersion: varchar("calibration_version", { length: 60 }),
    scorecardDigest: varchar("scorecard_digest", { length: 80 }),
    modelPolicyVersion: varchar("model_policy_version", { length: 60 }),
    scoredEligible: boolean("scored_eligible").notNull().default(false),
    /** GENERATED_ITEM_STATUSES member. */
    status: varchar("status", { length: 20 }).notNull().default("generated"),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
    servedAt: timestamp("served_at", { withTimezone: true }),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    /**
     * Who sent the answer and under which BASELINE_ASSESSMENT_CAPABILITIES
     * member (migration 0394). `learner_self` is the only verified learner
     * performance; any other value is an adult session mediating the run and
     * is never reported as the learner's own unassisted response. NULL on an
     * answer recorded before 0394 — not recorded, never inferred.
     */
    answeredByActorId: uuid("answered_by_actor_id"),
    answeredCapability: varchar("answered_capability", { length: 32 }),
    /** The client's operation id for the answer, so a lost response replays. */
    answerOperationId: varchar("answer_operation_id", { length: 64 }),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    retirementReason: varchar("retirement_reason", { length: 160 }),
  },
  (t) => [
    index("baseline_generated_items_session_idx").on(t.sessionId, t.sequence),
    index("baseline_generated_items_learner_idx").on(t.learnerId, t.generatedAt),
    // One live instance per (session, sequence): duplicate serves are a bug.
    uniqueIndex("baseline_generated_items_session_seq_uq").on(t.sessionId, t.sequence),
  ],
);

export type BaselineGeneratedItemRow = typeof baselineGeneratedItems.$inferSelect;

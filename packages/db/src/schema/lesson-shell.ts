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
import {
  pgTable,
  text,
  uuid,
  boolean,
  jsonb,
  timestamp,
  varchar,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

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
 * BX03 (migration 0343) adds the pre-generation lifecycle: 'candidate' rows
 * are the pre-generation job's output and are NEVER selected by prepare;
 * `pnpm lessons:promote` flips candidate → 'certified' only under a sealed
 * lesson scorecard the existing verifier accepts, recording that scorecard's
 * identity on the row — prepare serves a certified row only while its
 * scorecardImageDigest matches the serving image (LESSON_IMAGE_DIGEST).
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
    /**
     * Reading-demand band the text was written for (four-area Discovery P04).
     * Part of the CROSS-LEARNER cache key so a cell generated at a higher
     * reading demand is never re-served to a learner with a lower reading
     * access at the same delivery band. NULL on legacy rows, which then never
     * match a cell that carries a demand.
     */
    readingDemand: text("reading_demand"),
    /** Shell-ready LessonTemplate (validated with @aivo/lesson-shell lessonSchema). */
    template: jsonb("template").notNull(),
    model: text("model"),
    qualityLog: jsonb("quality_log"),
    status: text("status").notNull().default("active"),
    // ---- Safe cache key extensions (ADR 0014, migration 0188; readingDemand
    // added by P04 migration 0299). The cache key is (tutor, skill, gradeTarget,
    // deliveryLevel, readingDemand, accessPlanClass, locale, promptVersion,
    // modelPolicyVersion) — cross-learner by design, so it may NEVER contain
    // learner PII. Bumping promptVersion or modelPolicyVersion naturally
    // invalidates stale cells.
    locale: text("locale").notNull().default("en"),
    /** Access-plan CLASS (e.g. standard | reduced_choices | aac_first) — never a learner id. */
    accessPlanClass: text("access_plan_class").notNull().default("standard"),
    promptVersion: text("prompt_version"),
    modelPolicyVersion: text("model_policy_version"),
    /** Published curriculum version the objectives were grounded in, when any. */
    curriculumVersionRef: text("curriculum_version_ref"),
    /** sha256:<hex> over the stored template. */
    contentHash: varchar("content_hash", { length: 80 }),
    safetyGateResult: jsonb("safety_gate_result"),
    /**
     * R04 (migration 0306): the grounding key — sha256 over the immutable
     * curriculum/objective/source bundle, content-relevant access
     * fingerprint, language pair, authorization scope and every version
     * that changes the words (learning-svc scriptGroundingKey). The lookup
     * binds to it; a legacy row (NULL) never matches and regenerates.
     */
    groundingKey: varchar("grounding_key", { length: 80 }),
    /** The ORIGINAL generation inputs the words were produced from (R04). */
    generationInputs: jsonb("generation_inputs"),
    retiredAt: timestamp("retired_at"),
    retirementReason: text("retirement_reason"),
    /**
     * BX03 promotion record (migration 0343) — set only by lessons:promote,
     * only from a SEALED scorecard the verifier accepted: the scorecard's
     * self-hash, the image digest it was sealed for, when and by whom the
     * flip happened. NULL on every non-certified row.
     */
    scorecardSha256: varchar("scorecard_sha256", { length: 64 }),
    scorecardImageDigest: varchar("scorecard_image_digest", { length: 80 }),
    certifiedAt: timestamp("certified_at"),
    certifiedBy: text("certified_by"),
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
    groundingKeyIdx: index("generated_lesson_scripts_grounding_key_idx").on(
      t.groundingKey,
      t.status,
    ),
    cacheKeyIdx: index("generated_lesson_scripts_cache_key_idx").on(
      t.tutorSlug,
      t.skillCode,
      t.gradeTarget,
      t.deliveryLevel,
      t.readingDemand,
      t.accessPlanClass,
      t.locale,
      t.promptVersion,
      t.modelPolicyVersion,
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

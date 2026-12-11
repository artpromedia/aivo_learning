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
import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  uuid,
  boolean,
  integer,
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
    // The existing timestamp column is decoded as UTC. Stamp new events using
    // the database clock in UTC even when the connection uses a local zone.
    createdAt: timestamp("created_at").notNull().defaultNow().$defaultFn(() => sql`CURRENT_TIMESTAMP AT TIME ZONE 'UTC'`),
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

/**
 * P4 (D01 handoff) — representation.v1 durable request receipts (migration
 * 0365). One row per (lesson session, client requestId): intent + idempotency
 * digest + the generated delivery (wire projection AND the server-held
 * replacement step the atomic apply splices — `serverStep` never ships on the
 * wire) + lifecycle status. The row is the GET-reread receipt, the
 * pending-recovery source after a client restart, and the adult explanation's
 * history. Tenant-scoped RLS in the migration.
 */
export const lessonRepresentationRequests = pgTable(
  "lesson_representation_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    requestId: varchar("request_id", { length: 128 }).notNull(),
    stepId: text("step_id").notNull(),
    kind: varchar("kind", { length: 32 }).notNull(),
    basePlanVersion: integer("base_plan_version").notNull(),
    contentVersion: text("content_version").notNull(),
    bodySha256: varchar("body_sha256", { length: 64 }).notNull(),
    requestedBy: varchar("requested_by", { length: 16 }).notNull().default("learner"),
    /** pending | delivered | failed | refused | applied */
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    /** { code, retryable, alternatives[] } when failed/refused. */
    failure: jsonb("failure"),
    /** The WIRE delivery (client-safe projection; never an answer key). */
    delivery: jsonb("delivery"),
    /** Server-held replacement step (answers intact; never on the wire). */
    serverStep: jsonb("server_step"),
    revisionId: uuid("revision_id"),
    appliedPlanVersion: integer("applied_plan_version"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    requestUq: uniqueIndex("uq_lesson_repr_request").on(t.lessonSessionId, t.requestId),
    sessionStepIdx: index("lesson_repr_session_step_idx").on(t.lessonSessionId, t.stepId, t.createdAt),
  }),
);

/**
 * The generated-lesson reserve (migration 0453): per learner, per tutor, two
 * to three school days of GENERATED lessons made ahead of time, so a child is
 * never kept waiting when a fresh generation fails or runs past its deadline.
 *
 * One row is one prepared lesson for one planned school day (`plan_day`). It
 * was produced by the same generator, gates and answer isolation as a fresh
 * serve, for the learner's profile revision at fill time, and it is served at
 * most once: prepare claims the oldest `ready` row whose objective, grade
 * target, rubric version and profile revision still match the current plan
 * (`UPDATE … WHERE state = 'ready' … RETURNING`, one winner) and binds the
 * claimed session in the session-create transaction.
 *
 *   state        ready → claimed (served once) | invalidated (with a reason;
 *                never served) | expired (plan_day + 7 days passed).
 *   format       `lesson_shell` (a lesson-shell LessonTemplate, stored as the
 *                generated-script cache stores it, with the answer keys the
 *                server holds and the wire projection strips) or
 *                `lesson_studio_v1` (an aivo.lesson.v1 StoredGeneratedLesson
 *                bound to its authorized assignment occurrence by `scope`).
 *   generation_id the artifact's own id: the generated_lesson_scripts row
 *                (status 'reserve') for the lesson shell, the `lsg_…` id for
 *                the studio. A claimed session points at it.
 *
 * Learner-scoped: tenant-isolated by row-level security, behind the privacy
 * erasure fence, exported and erased by learning-svc's lifecycle subscriber.
 * The export projection withholds `script` (the full template with its
 * answer keys), as every other answer-bearing artifact is withheld.
 */
import { sql } from "drizzle-orm";
import { date, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const LESSON_RESERVE_STATES = ["ready", "claimed", "invalidated", "expired"] as const;
export type LessonReserveState = (typeof LESSON_RESERVE_STATES)[number];
export const LESSON_RESERVE_FORMATS = ["lesson_shell", "lesson_studio_v1"] as const;
export type LessonReserveFormat = (typeof LESSON_RESERVE_FORMATS)[number];

export const lessonReserveItems = pgTable(
  "lesson_reserve_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    subject: text("subject").notNull(),
    format: text("format").notNull().default("lesson_shell"),
    /** The plan's objective (the generated cell's skill code, or the studio objective id). */
    skillCode: text("skill_code").notNull(),
    objectiveId: text("objective_id").notNull(),
    gradeTarget: text("grade_target").notNull(),
    rubricVersion: text("rubric_version").notNull(),
    /** The approved learning-profile revision the lesson was generated for. */
    profileRevision: text("profile_revision").notNull(),
    /** Digest of the learner's governing IEP / profile context at fill time (WS4.8 / migration 0458). */
    learnerContextDigest: text("learner_context_digest"),
    /** The school day this lesson was prepared for (the Today planner's calendar). */
    planDay: date("plan_day").notNull(),
    generationId: text("generation_id").notNull(),
    contentHash: varchar("content_hash", { length: 80 }).notNull(),
    promptVersion: text("prompt_version").notNull(),
    modelPolicyVersion: text("model_policy_version").notNull(),
    safetyPolicyVersion: text("safety_policy_version").notNull(),
    /** The generated cell's grounding key (lesson shell) or the runtime scope (studio): the exact bundle it was written for. */
    groundingKey: text("grounding_key").notNull(),
    qualityGateResult: jsonb("quality_gate_result"),
    safetyGateResult: jsonb("safety_gate_result"),
    groundingReceipt: jsonb("grounding_receipt"),
    activityPlan: jsonb("activity_plan"),
    /** The full generated artifact, as the cache stores it (server-held: never on the wire, never exported). */
    script: jsonb("script").notNull(),
    model: text("model"),
    /** Who carries the generation cost: platform until claimed, then the learner (metering model). */
    metering: jsonb("metering").notNull().default({}),
    state: text("state").notNull().default("ready"),
    claimedSessionId: uuid("claimed_session_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** The Idempotency-Key of the request that claimed this row: a retry joins the same claim. */
    claimRequestKey: text("claim_request_key"),
    invalidatedReason: text("invalidated_reason"),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    claimIdx: index("lesson_reserve_items_claim_idx")
      .on(t.tenantId, t.learnerId, t.tutorSlug, t.format, t.objectiveId, t.planDay, t.createdAt)
      .where(sql`state = 'ready'`),
    learnerIdx: index("lesson_reserve_items_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
    tenantLearnerStateIdx: index("lesson_reserve_items_tenant_learner_state_idx").on(t.tenantId, t.learnerId, t.state),
    stateIdx: index("lesson_reserve_items_state_idx").on(t.state, t.expiresAt),
    claimKeyUq: uniqueIndex("uq_lesson_reserve_claim_request")
      .on(t.tenantId, t.learnerId, t.tutorSlug, t.claimRequestKey)
      .where(sql`claim_request_key IS NOT NULL`),
    claimedSessionUq: uniqueIndex("uq_lesson_reserve_claimed_session")
      .on(t.claimedSessionId)
      .where(sql`claimed_session_id IS NOT NULL`),
  }),
);

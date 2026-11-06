/**
 * abc-design §A — domain item banks + scoring + adult review.
 *
 * `domain_items` is the server-held bank: `payload` is learner-visible,
 * `answer_key` is server-only and must NEVER be serialized to a client
 * response (the `domainItemForClient` serializer in learning-svc is the
 * only projection, and it drops it).
 *
 * `domain_item_responses` is the durable record of every banked response —
 * idempotent on `idempotency_key` so a replayed attempt returns the same
 * outcome with no double credit.
 *
 * `domain_response_reviews` holds the adult-review queue for
 * `scoring_mode = 'adult_review'` items: pending until an authorized adult
 * confirms or rejects the suggested score.
 *
 * `domain_item_stats` is the calibration accumulator, updated on each
 * auto-scored attempt; p-value outliers flag the item (approved stays
 * approved — platform admin retires, never auto-retire).
 */
import {
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  index,
} from "drizzle-orm/pg-core";

export const domainItems = pgTable(
  "domain_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable public key e.g. "chr-seq.timeline.001"; versioned per row. */
    itemKey: text("item_key").notNull(),
    version: integer("version").notNull().default(1),
    /** Domain task schema id, e.g. "CHR-SEQ@v1". */
    schema: text("schema").notNull(),
    construct: text("construct").notNull(),
    /** Learner-visible task payload (serialized to clients). */
    payload: jsonb("payload").notNull().default({}),
    /** SERVER-ONLY scoring key — never serialized to clients. */
    answerKey: jsonb("answer_key"),
    /** auto | adult_review | unscored */
    scoringMode: text("scoring_mode").notNull().default("unscored"),
    rubric: jsonb("rubric"),
    /** draft | in_review | approved | retired */
    status: text("status").notNull().default("draft"),
    authoredBy: text("authored_by"),
    reviewedBy: text("reviewed_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    retireReason: text("retire_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // ---- Catalogue metadata (migration 0384, BK-F4). NULL = not recorded;
    // the admin item-bank list filters on them, the create route validates
    // them (learning-svc services/domain-item-list.ts).
    /** Canonical SubjectId (vocabulary.ts), e.g. "social-studies". */
    subject: text("subject"),
    /** Catalogue grade: PRE_K | K | 1–12 | ADULT. */
    grade: text("grade"),
    /** Skill-catalogue sub-domain slug, e.g. "informational-text". */
    subDomain: text("sub_domain"),
    /** Item surface slug, e.g. "multiple_choice". */
    surface: text("surface"),
  },
  (t) => ({
    uq: uniqueIndex("uq_domain_items_key_version").on(t.itemKey, t.version),
    idx: index("idx_domain_items_schema_status").on(t.schema, t.status),
    catalogueIdx: index("idx_domain_items_catalogue").on(t.subject, t.grade, t.subDomain),
  }),
);

export const domainItemResponses = pgTable(
  "domain_item_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    stepId: text("step_id").notNull(),
    /** Null only for responses recorded against a missing/unapproved itemRef. */
    itemId: uuid("item_id"),
    itemVersion: integer("item_version").notNull(),
    scorerVersion: text("scorer_version"),
    response: jsonb("response").notNull().default({}),
    /**
     * correct|incorrect|not_yet|malformed|invalid|inconclusive|access_barrier|
     * recorded|pending_review. `not_yet` (P8 whole-learner, BH-02) is kept
     * work: never incorrect, never mastery, never a calibration attempt.
     */
    result: text("result").notNull(),
    scoredAt: timestamp("scored_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull(),
    /**
     * task-support@v1 (migration 0331): the server-derived per-dimension
     * evidence receipt for this attempt (TaskEvidenceReceipt). Null for
     * other schemas and for rows written before 0331.
     */
    evidence: jsonb("evidence"),
    /** task-support@v1: adaptive plan version the attempt was bound to. */
    planVersion: integer("plan_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    // Scoped replay: the client-controlled idempotency key is unique only
    // within its (tenant, session, step) scope — two learners sharing a
    // clientEventId get independent rows.
    uq: uniqueIndex("uq_domain_item_responses_idem").on(t.tenantId, t.sessionId, t.stepId, t.idempotencyKey),
    idx: index("idx_domain_item_responses_learner").on(t.tenantId, t.learnerId),
    learnerItemIdx: index("idx_domain_item_responses_learner_item").on(t.tenantId, t.learnerId, t.itemId, t.createdAt),
  }),
);

export const domainResponseReviews = pgTable(
  "domain_response_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    responseId: uuid("response_id").notNull(),
    rubricVersion: text("rubric_version"),
    aiSuggestion: jsonb("ai_suggestion"),
    /** pending | confirmed | rejected */
    status: text("status").notNull().default("pending"),
    reviewerId: text("reviewer_id"),
    score: jsonb("score"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uq: uniqueIndex("uq_domain_response_reviews_response").on(t.responseId),
    idx: index("idx_domain_response_reviews_status").on(t.status),
  }),
);

export const domainItemStats = pgTable(
  "domain_item_stats",
  {
    itemId: uuid("item_id").primaryKey(),
    itemVersion: integer("item_version").notNull(),
    attempts: integer("attempts").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    pValue: real("p_value"),
    flaggedAt: timestamp("flagged_at", { withTimezone: true }),
    flagReason: text("flag_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

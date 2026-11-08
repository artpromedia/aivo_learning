import {
  index,
  integer,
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
 * B10 — Speech Discovery EDUCATIONAL communication probes (migration 0391).
 *
 * One row per administered probe (receptive follow-direction, expressive
 * label/describe, pragmatics turn-taking). `source` and `evidence_class` are
 * CHECK-constrained to 'educational_probe' / 'educational': no write path —
 * specialist review included — can relabel a probe as clinical evidence, and
 * no diagnostic claim is ever derived from these rows. The learning profile
 * reports this provenance separately from the governed clinical source
 * (therapist_assessments, discipline 'speech').
 */
export const SPEECH_PROBE_SOURCE = "educational_probe" as const;
export const SPEECH_PROBE_EVIDENCE_CLASS = "educational" as const;
export const SPEECH_PROBE_DOMAINS = ["receptive", "expressive", "pragmatics"] as const;
export type SpeechProbeDomain = (typeof SPEECH_PROBE_DOMAINS)[number];
export const SPEECH_PROBE_OUTCOMES = ["observed", "partial", "not_observed", "not_attempted"] as const;
export type SpeechProbeOutcome = (typeof SPEECH_PROBE_OUTCOMES)[number];
export const SPEECH_PROBE_ASSISTANCE_LEVELS = ["independent", "prompted", "modelled"] as const;
export type SpeechProbeAssistanceLevel = (typeof SPEECH_PROBE_ASSISTANCE_LEVELS)[number];
export const SPEECH_PROBE_REVIEW_DECISIONS = ["acknowledged", "needs_followup", "not_interpretable"] as const;
export type SpeechProbeReviewDecision = (typeof SPEECH_PROBE_REVIEW_DECISIONS)[number];

export const speechEducationalProbes = pgTable(
  "speech_educational_probes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** Catalog key, e.g. `receptive.follow_direction.one_step`. */
    probeKey: varchar("probe_key", { length: 80 }).notNull(),
    probeVersion: integer("probe_version").notNull(),
    /** receptive | expressive | pragmatics */
    domain: varchar("domain", { length: 16 }).notNull(),
    /** follow_direction | label | describe | turn_taking | greeting_response */
    taskKind: varchar("task_kind", { length: 32 }).notNull(),
    /** observed | partial | not_observed | not_attempted — descriptive, never a score. */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    /** independent | prompted | modelled — recorded separately from the outcome. */
    assistanceLevel: varchar("assistance_level", { length: 16 }).notNull(),
    /** Structured adult observation for the task (bounded; no free-text diagnosis fields). */
    response: jsonb("response").notNull().default({}),
    administeredBy: uuid("administered_by"),
    administeredRole: varchar("administered_role", { length: 32 }).notNull(),
    sessionRef: text("session_ref"),
    /** Always 'educational_probe' (CHECK). */
    source: varchar("source", { length: 32 }).notNull().default(SPEECH_PROBE_SOURCE),
    /** Always 'educational' (CHECK). */
    evidenceClass: varchar("evidence_class", { length: 16 }).notNull().default(SPEECH_PROBE_EVIDENCE_CLASS),
    /** pending | reviewed */
    reviewStatus: varchar("review_status", { length: 16 }).notNull().default("pending"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    /** sha256 of the canonical probe fields — a same-key replay with other content is a conflict. */
    requestDigest: varchar("request_digest", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_speech_probes_idem").on(t.tenantId, t.learnerId, t.idempotencyKey),
    index("idx_speech_probes_learner_created").on(t.learnerId, t.createdAt),
    index("idx_speech_probes_tenant_review").on(t.tenantId, t.reviewStatus, t.createdAt),
  ],
);

/** One specialist review per probe; provenance CHECK-constrained to 'educational_probe'. */
export const speechProbeReviews = pgTable(
  "speech_probe_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    probeId: uuid("probe_id")
      .notNull()
      .references(() => speechEducationalProbes.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").notNull(),
    reviewerId: uuid("reviewer_id"),
    reviewerRole: varchar("reviewer_role", { length: 32 }).notNull(),
    /** acknowledged | needs_followup | not_interpretable */
    decision: varchar("decision", { length: 24 }).notNull(),
    /** Governed specialist note — educational guidance, never a diagnosis. */
    note: text("note"),
    provenance: varchar("provenance", { length: 32 }).notNull().default(SPEECH_PROBE_SOURCE),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_speech_probe_reviews_probe").on(t.probeId)],
);

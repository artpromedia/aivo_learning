/**
 * Canonical Brain/mastery write authority — owner inboxes (CC-08).
 *
 * Truth rules (docs/brain/MASTERY_WRITE_AUTHORITY.md):
 *   * brain-svc is the ONLY writer of `brain_states`. Every other service
 *     that needs a brain mutation (learning-svc scaffold/mastery folds,
 *     recommendation-svc approved effects) enqueues a typed command through
 *     the transactional outbox; brain-svc adjudicates it via
 *     `brain_state_commands` (this inbox), de-duplicates on the idempotency
 *     key, replays applied evidence in observed order so out-of-order and
 *     duplicate deliveries converge, and bumps `brain_states.state_seq`
 *     monotonically on every applied command.
 *   * mastery-svc is the ONLY writer of per-skill mastery
 *     (`learner_skill_mastery`). Session completion submits OBSERVATIONS
 *     (item responses + timings + attempt id + content version + evidence
 *     hash); `mastery_observation_intake` records every batch verdict —
 *     accepted, rejected (with a closed reason code) or duplicate — so a
 *     replay, a tampered body or a stale version is an auditable refusal,
 *     never a silent second count.
 *   * Both inboxes are append-only ledgers: rows are never updated after
 *     adjudication; corrections are new commands/observations.
 *
 * Mirrors migration 0252_mastery_write_authority.sql.
 */
import {
  bigint,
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

/** Closed command vocabulary — mirrored in @aivo/aivo-intelligence-contracts. */
export const BRAIN_STATE_COMMAND_TYPES = [
  "brain.scaffold.apply_evidence",
  "brain.mastery_projection.fold",
  "brain.recommendation_effect.apply",
  "brain.enrolled_grade.set",
] as const;
export type BrainStateCommandType = (typeof BRAIN_STATE_COMMAND_TYPES)[number];

export const BRAIN_STATE_COMMAND_STATUSES = ["applied", "duplicate", "rejected", "superseded"] as const;
export type BrainStateCommandStatus = (typeof BRAIN_STATE_COMMAND_STATUSES)[number];

/**
 * brain-svc command inbox. One row per adjudicated command; the unique
 * idempotency key is the de-duplication boundary (a second delivery of the
 * same key reads the stored verdict and is answered `duplicate`).
 */
export const brainStateCommands = pgTable(
  "brain_state_commands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    commandType: varchar("command_type", { length: 64 }).notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    sourceService: varchar("source_service", { length: 64 }).notNull(),
    /** Producer's causation anchor (session id, recommendation id, outbox id). */
    sourceEventId: text("source_event_id"),
    /** When the evidence was observed — the replay ordering key. */
    observedAt: timestamp("observed_at").notNull(),
    /** Optional optimistic pin the producer took on brain_states.state_seq. */
    expectedStateSeq: bigint("expected_state_seq", { mode: "number" }),
    payload: jsonb("payload").notNull(),
    /** applied | duplicate | rejected | superseded */
    status: varchar("status", { length: 16 }).notNull(),
    /** Closed rejection code when status = rejected. */
    reasonCode: varchar("reason_code", { length: 64 }),
    /** What the owner did: before/after slices, replay size, proposal mismatch. */
    result: jsonb("result").notNull().default({}),
    appliedBrainStateId: uuid("applied_brain_state_id"),
    /** brain_states.state_seq after this command applied (monotonic per row). */
    appliedStateSeq: bigint("applied_state_seq", { mode: "number" }),
    receivedAt: timestamp("received_at").notNull().defaultNow(),
    adjudicatedAt: timestamp("adjudicated_at"),
  },
  (t) => [
    uniqueIndex("brain_state_commands_idem_uq").on(t.idempotencyKey),
    index("brain_state_commands_learner_idx").on(t.learnerId, t.commandType, t.observedAt),
    index("brain_state_commands_status_idx").on(t.status, t.receivedAt),
  ],
);

export const MASTERY_OBSERVATION_INTAKE_STATUSES = ["accepted", "rejected", "duplicate"] as const;
export type MasteryObservationIntakeStatus = (typeof MASTERY_OBSERVATION_INTAKE_STATUSES)[number];

/**
 * mastery-svc observation-batch inbox. `observation_id` is the batch
 * idempotency key (`<session>:<attempt>`); `evidence_hash` binds the batch
 * body so a replay with different content under the same id is recorded
 * as a tamper rejection rather than silently re-applied.
 */
export const masteryObservationIntake = pgTable(
  "mastery_observation_intake",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id").notNull(),
    observationId: text("observation_id").notNull(),
    sessionId: text("session_id"),
    sourceService: varchar("source_service", { length: 64 }).notNull(),
    /** web_lesson_stage | web_lesson_shell | mobile_lesson_stage | … */
    sourceSurface: varchar("source_surface", { length: 64 }),
    contractVersion: varchar("contract_version", { length: 16 }).notNull(),
    contentVersion: text("content_version"),
    skillGraphVersion: text("skill_graph_version"),
    evidenceHash: text("evidence_hash").notNull(),
    itemCount: integer("item_count").notNull().default(0),
    /** accepted | rejected | duplicate */
    status: varchar("status", { length: 16 }).notNull(),
    reasonCode: varchar("reason_code", { length: 64 }),
    /** PII-free: item ids, skills, correctness, timings — never prose. */
    payload: jsonb("payload").notNull(),
    /** Per-item verdicts + posterior movement, for reconciliation. */
    result: jsonb("result").notNull().default({}),
    receivedAt: timestamp("received_at").notNull().defaultNow(),
    adjudicatedAt: timestamp("adjudicated_at"),
  },
  (t) => [
    uniqueIndex("mastery_observation_intake_obs_uq").on(t.observationId),
    index("mastery_observation_intake_learner_idx").on(t.learnerId, t.receivedAt),
    index("mastery_observation_intake_status_idx").on(t.status, t.receivedAt),
  ],
);

/**
 * C05 — durable tutor-agent decision records and effect identities
 * (migration 0287).
 *
 * Before this table the tutor-agent turn (services/tutor-svc
 * agent/orchestrator.ts) decided whether a scoring receipt had already been
 * spent by reading an in-memory list inside `tutor_sessions.agent_state`,
 * ran the model and every tool effect, and only then blind-saved the state:
 * two concurrent deliveries of the same receipt both acted, and a crash
 * between a memory/evidence write and the final save repeated that effect
 * on retry.
 *
 * `tutor_agent_decisions` is the per-receipt decision record and the atomic
 * claim: the UNIQUE (tenant_id, receipt_event_id) index is the arbiter —
 * one INSERT … ON CONFLICT DO NOTHING per turn either owns the receipt or
 * finds the prior record (replayed when `decided`, reported as in-progress
 * while its lease is live, recovered once the lease expired). The lease is
 * bounded so a crashed worker never wedges a receipt; no database
 * transaction is held across the model call. `seq` is assigned under the
 * session row lock at finalize (UNIQUE per session), so the decision trace
 * sequence is monotonic across replicas.
 *
 * The receipt is bound to the AUTHORIZED ATTEMPT (`attempt_id` = the
 * lesson-shell session the agent session was opened for), not only to the
 * agent session id: a second agent session opened on the same lesson run
 * replays the prior decision for the same receipt instead of minting a
 * second canonical effect.
 *
 * `tutor_agent_effects` is the idempotency ledger for effectful tool calls
 * (file_evidence, propose_recommendation, remember). `effect_key` is the
 * server-issued identity — sha256 over tenant, learner, attempt, receipt,
 * call position and tool — and the writers refuse to apply an identity a
 * second time: the stored result is returned instead.
 *
 * Both are learner-keyed records: learner_id / session_id cascade on delete
 * (effects also cascade from their decision), so learner erasure through
 * learning-svc governance or identity-svc account deletion never fails on
 * them; governance additionally deletes and counts them explicitly.
 */
import {
  boolean,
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
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { tutorSessions } from "./learning.js";

export const TUTOR_AGENT_DECISION_STATUSES = ["in_progress", "decided", "failed"] as const;
export type TutorAgentDecisionStatus = (typeof TUTOR_AGENT_DECISION_STATUSES)[number];

export const TUTOR_AGENT_EFFECT_STATUSES = ["pending", "done", "failed"] as const;
export type TutorAgentEffectStatus = (typeof TUTOR_AGENT_EFFECT_STATUSES)[number];

export const tutorAgentDecisions = pgTable(
  "tutor_agent_decisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    sessionId: uuid("session_id")
      .references(() => tutorSessions.id, { onDelete: "cascade" })
      .notNull(),
    /** The authorized attempt the receipt belongs to: the lesson-shell
     *  session id the agent session was opened for (agent_state.lessonRunId),
     *  or the agent session id when the session has no lesson run. */
    attemptId: varchar("attempt_id", { length: 64 }).notNull(),
    /** lesson_shell_step | none (a turn without a receipt: unit harnesses). */
    receiptSource: varchar("receipt_source", { length: 32 }).notNull(),
    /** The verdict row id the turn consumes (lesson_shell_events.id); for a
     *  receipt-less turn the decision's own id, so the arbiter still holds. */
    receiptEventId: varchar("receipt_event_id", { length: 128 }).notNull(),
    /** in_progress | decided | failed. */
    status: varchar("status", { length: 16 }).default("in_progress").notNull(),
    /** Fresh per claim/recovery; the finalize must still hold it. */
    claimToken: uuid("claim_token").notNull(),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").default(1).notNull(),
    /** Assigned at finalize under the session row lock. */
    seq: integer("seq"),
    /** The TurnDecision served (kind/action/effect/reason/rung/latency). */
    decision: jsonb("decision"),
    traceId: uuid("trace_id"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    // The atomic claim: one decision record per receipt per tenant, whatever
    // agent session presents it.
    uniqueIndex("tutor_agent_decisions_receipt_uq").on(t.tenantId, t.receiptEventId),
    // Monotonic per-session sequence, enforced by the database.
    uniqueIndex("tutor_agent_decisions_session_seq_uq")
      .on(t.sessionId, t.seq)
      .where(sql`"seq" IS NOT NULL`),
    index("tutor_agent_decisions_session_idx").on(t.sessionId, t.createdAt),
    index("tutor_agent_decisions_attempt_idx").on(t.attemptId, t.createdAt),
  ],
);

export const tutorAgentEffects = pgTable(
  "tutor_agent_effects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** sha256 hex of the effect identity (see tutor-svc agent/decision-store.ts). */
    effectKey: varchar("effect_key", { length: 64 }).notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    sessionId: uuid("session_id")
      .references(() => tutorSessions.id, { onDelete: "cascade" })
      .notNull(),
    attemptId: varchar("attempt_id", { length: 64 }).notNull(),
    receiptEventId: varchar("receipt_event_id", { length: 128 }).notNull(),
    decisionId: uuid("decision_id").references(() => tutorAgentDecisions.id, { onDelete: "cascade" }),
    /** The decision claim that started (or last re-took) this effect. The
     *  CURRENT holder of that decision's claim may re-take a still-pending
     *  effect of its own decision at once (interrupted writer/ledger step);
     *  anyone may after the lease elapsed. */
    claimToken: uuid("claim_token").notNull(),
    /** 0-based ordinal of this TOOL's effectful calls within the turn
     *  (per tool, not a global call ordinal: a retry whose model re-orders
     *  its calls still meets the identity the crashed run filed under). */
    position: integer("position").notNull(),
    tool: varchar("tool", { length: 64 }).notNull(),
    /** pending | done | failed. */
    status: varchar("status", { length: 16 }).default("pending").notNull(),
    result: jsonb("result"),
    /** C05 fix round 9 (migration 0294): set when the row was RE-TAKEN from
     *  a state under which its outbound call may already have gone out (a
     *  `pending` row an earlier holder never settled, or an ambiguous
     *  transport failure); false for a fresh minting and for a re-take of a
     *  definitive failure (nothing ever went out). The commit-time cap fence
     *  reads it for the caller's OWN row: a possibly-landed re-take keeps
     *  its first-minting priority over younger pending rows (so its re-send
     *  resolves by the service's key replay); every other caller reserves
     *  against every other pending outbound row whatever its age. */
    possiblyLanded: boolean("possibly_landed").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("tutor_agent_effects_key_uq").on(t.effectKey),
    index("tutor_agent_effects_session_idx").on(t.sessionId, t.createdAt),
    // C05 fix round 4 (migration 0293): every recovered claim reads its
    // decision's ledger rows, and the cascade from tutor_agent_decisions
    // deletes by it — neither should scan the whole ledger.
    index("tutor_agent_effects_decision_idx").on(t.decisionId),
  ],
);

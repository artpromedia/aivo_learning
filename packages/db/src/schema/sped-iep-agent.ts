/**
 * Governed IEP agent persistence (`sped_` family, contracts agent.ts).
 *
 * iep-svc owns the session, permissions, tools, state, citations, and action
 * validation; the model tier is stateless and holds no storage access. What
 * is persisted per turn is the FULL auditable record: the binding envelope,
 * tool receipts, cited evidence ids, structured reason codes, policy
 * verdicts, and a concise user-facing explanation.
 *
 * There is deliberately NO raw scratchpad / free-form reasoning column in
 * this schema: hidden chain-of-thought is structurally unstorable here.
 * Reproducibility comes from the envelope + receipts + reason codes alone.
 */
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  spedAudit,
  spedGovernance,
  spedIepPlans,
  spedLearnerScope,
  spedLineage,
} from "./sped-iep-core.js";

/**
 * One governed conversation, scoped to a single learner and audience.
 * `audience` is an AGENT_AUDIENCES member (relationship-verified upstream);
 * `mode` an AGENT_MODES member. `state` is active | closed | expired.
 */
export const spedAgentSessions = pgTable(
  "sped_agent_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id"),
    audience: varchar("audience", { length: 40 }).notNull(),
    mode: varchar("mode", { length: 40 }).notNull(),
    language: varchar("language", { length: 30 }),
    state: varchar("state", { length: 20 }).notNull().default("active"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    index("sped_agent_sessions_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_agent_sessions_creator_idx").on(t.tenantId, t.createdBy),
    // A session's plan must be ITS learner's plan — a cross-learner planId is
    // structurally unstorable (backing UNIQUE (id, learner_id) on
    // sped_iep_plans ships in migration 0275; NULL plan_id passes MATCH
    // SIMPLE, so legacy plan-less rows remain valid).
    foreignKey({
      name: "sped_agent_sessions_plan_learner_fk",
      columns: [t.planId, t.learnerId],
      foreignColumns: [spedIepPlans.id, spedIepPlans.learnerId],
    }),
  ],
);

/**
 * One turn's stored record (contracts AgentTurnRecord). `envelope` is the
 * full binding envelope (versions, snapshot hashes, profile/prompt/model
 * versions, correlation ids) — any rendered answer is re-derivable in audit
 * from this row alone. `request_key` is the client idempotency key, unique
 * per session, so retries never double-execute. `state` is an
 * AGENT_TURN_STATES member; `action` an AGENT_ACTIONS member; `refusal_code`
 * an AGENT_REFUSAL_CODES member when the turn was refused.
 *
 * Citation gate: `cited_evidence_ids` must resolve against the ids the tool
 * receipts actually returned (validated upstream; stored for audit replay).
 */
export const spedAgentTurns = pgTable(
  "sped_agent_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => spedAgentSessions.id),
    /** Client idempotency key — unique per session. */
    requestKey: varchar("request_key", { length: 160 }).notNull(),
    /** AgentResponseEnvelope — the complete reproducibility binding. */
    envelope: jsonb("envelope").notNull(),
    /** The user's message or the mode's structured task input. */
    input: text("input").notNull(),
    mode: varchar("mode", { length: 40 }).notNull(),
    audience: varchar("audience", { length: 40 }).notNull(),
    state: varchar("state", { length: 30 }).notNull(),
    action: varchar("action", { length: 40 }).notNull(),
    citedEvidenceIds: jsonb("cited_evidence_ids").notNull().default([]),
    /** AgentToolReceipt[] — per-tool input digest, status, returned ids, timing. */
    toolReceipts: jsonb("tool_receipts").notNull().default([]),
    /** AGENT_REASON_CODES members — the stored reasoning record. */
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    /** Concise user-facing explanation (what was answered/refused and why). */
    explanation: text("explanation").notNull(),
    refusalCode: varchar("refusal_code", { length: 40 }),
    /** [{policy, verdict: pass|block, detail?}]. */
    policyVerdicts: jsonb("policy_verdicts").notNull().default([]),
    /** [{kind: draft|task|recommendation, id}] — artifacts only, never applied changes. */
    createdArtifacts: jsonb("created_artifacts").notNull().default([]),
    /** True when the deterministic non-model fallback produced the response. */
    deterministicFallback: boolean("deterministic_fallback").notNull().default(false),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    uniqueIndex("sped_agent_turns_request_key_uq").on(t.sessionId, t.requestKey),
    index("sped_agent_turns_session_idx").on(t.sessionId, t.createdAt),
    index("sped_agent_turns_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_agent_turns_state_idx").on(t.tenantId, t.state),
  ],
);

export type SpedAgentSessionRow = typeof spedAgentSessions.$inferSelect;
export type SpedAgentTurnRow = typeof spedAgentTurns.$inferSelect;

import {
  pgTable,
  uuid,
  varchar,
  integer,
  jsonb,
  text,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

/**
 * Planning Assistant domain (AIVO Planning Assistant WS4) — the adult
 * assistant session model shared by the two strictly separated workflows
 * (`teacher_syllabus`, `parent_holiday_learning`).
 *
 * family-svc owns every row here. Vocabulary mirrors
 * @aivo/aivo-intelligence-contracts `planning-assistant.ts` exactly.
 *
 * Privacy invariant carried at the storage layer: turns store the
 * user-VISIBLE message and the VALIDATED structured action only — there is
 * deliberately no column for model reasoning, and tool runs store redacted
 * payloads plus digests, never raw learner narrative.
 */

export const planningAssistantSessions = pgTable(
  "planning_assistant_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    actorUserId: uuid("actor_user_id")
      .references(() => users.id)
      .notNull(),
    actorRole: varchar("actor_role", { length: 32 }).notNull(),
    /** teacher_syllabus | parent_holiday_learning (CHECK-constrained). */
    workflow: varchar("workflow", { length: 32 }).notNull(),
    learnerId: uuid("learner_id").references(() => learners.id, {
      onDelete: "cascade",
    }),
    classroomId: uuid("classroom_id"),
    curriculumRequestId: uuid("curriculum_request_id"),
    curriculumDocumentId: uuid("curriculum_document_id"),
    curriculumVersionId: uuid("curriculum_version_id"),
    holidayPlanId: uuid("holiday_plan_id"),
    /** PLANNING_ASSISTANT_SESSION_STATUSES (CHECK-constrained). */
    status: varchar("status", { length: 24 }).notNull().default("CREATED"),
    currentStep: varchar("current_step", { length: 48 }),
    locale: varchar("locale", { length: 16 }),
    contextSnapshot: jsonb("context_snapshot").default({}),
    visibleHistoryDigest: text("visible_history_digest").default(""),
    /** Optimistic concurrency: every mutation bumps this. */
    sessionVersion: integer("session_version").notNull().default(1),
    tokenLimit: integer("token_limit").notNull().default(16000),
    promptTokensUsed: integer("prompt_tokens_used").notNull().default(0),
    completionTokensUsed: integer("completion_tokens_used").notNull().default(0),
    modelPolicyVersion: varchar("model_policy_version", { length: 64 }),
    lastModelServingMode: varchar("last_model_serving_mode", { length: 32 }),
    lastErrorCode: varchar("last_error_code", { length: 64 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    index("planning_assistant_sessions_tenant_idx").on(t.tenantId),
    index("planning_assistant_sessions_actor_idx").on(
      t.actorUserId,
      t.workflow,
      t.status,
    ),
    index("planning_assistant_sessions_learner_idx").on(t.learnerId),
    index("planning_assistant_sessions_expires_idx").on(t.expiresAt),
  ],
);

export const planningAssistantTurns = pgTable(
  "planning_assistant_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => planningAssistantSessions.id, { onDelete: "cascade" })
      .notNull(),
    seq: integer("seq").notNull(),
    /** user | assistant | system (CHECK-constrained). */
    actorType: varchar("actor_type", { length: 16 }).notNull(),
    /** The user-visible message. NEVER hidden model reasoning. */
    visibleContent: text("visible_content"),
    /** The validated structured action (strict-parsed in ai-svc + re-validated). */
    structuredAction: jsonb("structured_action"),
    stateBefore: varchar("state_before", { length: 24 }),
    stateAfter: varchar("state_after", { length: 24 }),
    clientEventId: varchar("client_event_id", { length: 80 }),
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("planning_assistant_turns_seq_uq").on(t.sessionId, t.seq),
  ],
);

export const planningAssistantToolRuns = pgTable(
  "planning_assistant_tool_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => planningAssistantSessions.id, { onDelete: "cascade" })
      .notNull(),
    turnId: uuid("turn_id").references(() => planningAssistantTurns.id, {
      onDelete: "set null",
    }),
    toolName: varchar("tool_name", { length: 64 }).notNull(),
    /** read | draft_write | approval_required (CHECK-constrained). */
    toolClass: varchar("tool_class", { length: 24 }).notNull(),
    inputDigest: varchar("input_digest", { length: 64 }).notNull(),
    redactedInput: jsonb("redacted_input").default({}),
    outputDigest: varchar("output_digest", { length: 64 }),
    redactedOutput: jsonb("redacted_output"),
    /** running | succeeded | failed | replayed (CHECK-constrained). */
    status: varchar("status", { length: 16 }).notNull().default("running"),
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    errorCode: varchar("error_code", { length: 64 }),
    retryCount: integer("retry_count").notNull().default(0),
  },
  (t) => [
    index("planning_assistant_tool_runs_session_idx").on(t.sessionId, t.startedAt),
  ],
);

export const planningAssistantProposals = pgTable(
  "planning_assistant_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => planningAssistantSessions.id, { onDelete: "cascade" })
      .notNull(),
    proposalType: varchar("proposal_type", { length: 48 }).notNull(),
    targetResourceType: varchar("target_resource_type", { length: 48 }).notNull(),
    targetResourceId: uuid("target_resource_id"),
    /** The target's version WHEN PROPOSED — apply refuses when stale. */
    targetResourceVersion: integer("target_resource_version"),
    payload: jsonb("payload").notNull().default({}),
    diff: jsonb("diff"),
    validation: jsonb("validation"),
    /** DRAFT | ACCEPTED | REJECTED | APPLIED | SUPERSEDED (CHECK). */
    status: varchar("status", { length: 16 }).notNull().default("DRAFT"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    appliedBy: uuid("applied_by"),
  },
  (t) => [
    index("planning_assistant_proposals_session_idx").on(t.sessionId, t.status),
  ],
);

export const planningAssistantApprovals = pgTable(
  "planning_assistant_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => planningAssistantSessions.id, { onDelete: "cascade" })
      .notNull(),
    proposalId: uuid("proposal_id")
      .references(() => planningAssistantProposals.id, { onDelete: "cascade" })
      .notNull(),
    actionType: varchar("action_type", { length: 48 }).notNull(),
    actorId: uuid("actor_id").notNull(),
    actorRole: varchar("actor_role", { length: 32 }).notNull(),
    /** applied | rejected (CHECK-constrained). */
    decision: varchar("decision", { length: 16 }).notNull(),
    decisionNote: text("decision_note"),
    /** sha256 of the proposal payload the decision was made against. */
    proposalHash: varchar("proposal_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("planning_assistant_approvals_proposal_idx").on(t.proposalId),
  ],
);

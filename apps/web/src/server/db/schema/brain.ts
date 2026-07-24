/**
 * Agentic brain persistence.
 *
 * - `brain_states`  — the per-learner "Brain Clone" (learner-state model), parent-approval
 *                     gated (teach gate), with an XAI explanation record. Ports legacy
 *                     brain-svc `brain_states` JSON fields + approval lifecycle.
 * - `brain_state_snapshots` — append-only version history (trigger-tagged).
 * - `decision_traces` — the UNIFIED {signal, profile, rule(+confidence), action, outcome}
 *                       trace written by the real adaptation/orchestrator engine. Legacy kept
 *                       this split across `tutor_decision_traces` + `profile_recommendations_v2`;
 *                       we unify it (the data behind StandardsProgress's decision-trace tab).
 * - `tutor_memories` — consent-gated episodic memory (TTL).
 */
import { pgTable, text, timestamp, integer, real, jsonb, boolean, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const brainStates = pgTable(
  "brain_states",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    version: integer("version").notNull().default(1),
    functioningLevel: text("functioning_level").notNull().default("STANDARD"),
    masteryLevels: jsonb("mastery_levels").notNull().default({}), // { subject: 0..1 }
    accommodations: jsonb("accommodations").notNull().default([]),
    activeTutors: text("active_tutors").array().notNull().default([]),
    sensoryProfile: jsonb("sensory_profile").notNull().default({}),
    episodicMemory: jsonb("episodic_memory").notNull().default([]),
    // pending_parent_review | approved | amended | declined  (only approved|amended may teach)
    approvalStatus: text("approval_status").notNull().default("approved"),
    xaiExplanation: jsonb("xai_explanation").notNull().default({}),
    // ── Provenance (nullable, additive) ─────────────────────────────────────
    // Which evidence the clone/profile was derived from. Recorded at build time
    // (cloneEvents.ts#createBrainClone); never load-bearing for behavior.
    //   sourceAssessmentIds — learner_assessments ids (submitted multi-rater instrument rows)
    //   sourceBaselineId    — learner_baselines id (the discovery quiz result)
    //   confidence          — 0..1 evidence coverage at build time (see cloneEvents)
    sourceAssessmentIds: jsonb("source_assessment_ids"),
    sourceBaselineId: text("source_baseline_id"),
    confidence: real("confidence"),
    // ── ADR 0009 §6 — profile-revision pinning (nullable, additive) ────────
    // The approved learner-adaptive-profile revision this brain state was
    // built from. The clone consumes the synthesized revision (contents +
    // field provenance), not bare assessment ids.
    learningProfileRevisionId: text("learning_profile_revision_id"),
    learningProfileVersion: integer("learning_profile_version"),
    bundleSnapshotId: text("bundle_snapshot_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("brain_state_learner_idx").on(t.tenantId, t.learnerId)],
);

export const brainStateSnapshots = pgTable(
  "brain_state_snapshots",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    trigger: text("trigger").notNull(), // initial_clone | parent_approved | adaptation_applied | rebaseline
    snapshot: jsonb("snapshot").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("brain_snapshot_learner_idx").on(t.tenantId, t.learnerId)],
);

export const decisionTraces = pgTable(
  "decision_traces",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    subject: text("subject").notNull().default(""),
    decision: text("decision").notNull(), // human-readable summary
    // the four trace stages, each {stage,title,detail,kind}
    signal: jsonb("signal").notNull(),
    profile: jsonb("profile").notNull(),
    rule: jsonb("rule").notNull(), // { name, threshold, confidence }
    action: jsonb("action").notNull(),
    outcome: jsonb("outcome").notNull().default({}), // { status, appliedAt, before/after }
    confidence: real("confidence").notNull().default(0),
    sourceEventIds: text("source_event_ids").array().notNull().default([]),
    flagged: boolean("flagged").notNull().default(false),
    overridden: boolean("overridden").notNull().default(false),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("trace_learner_idx").on(t.tenantId, t.learnerId)],
);

export const tutorMemories = pgTable(
  "tutor_memories",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    kind: text("kind").notNull(), // strategy_preference | interest | trigger | win
    note: text("note").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("memory_learner_idx").on(t.tenantId, t.learnerId)],
);

/**
 * Brain improvement proposals (S3 — AivoBrain pipeline). A learner clone proposes an improvement
 * from observed signals; it NEVER auto-applies. A human approves / amends (edits the value) / denies.
 * On approve|amend the change is applied to the clone (version bump + snapshot + decision trace).
 */
export const brainImprovements = pgTable(
  "brain_improvements",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    domain: text("domain").notNull().default(""), // standard code / "Schedule" / "Accommodation"
    text: text("text").notNull(),
    changeFrom: text("change_from").notNull().default(""),
    changeTo: text("change_to").notNull().default(""),
    signal: text("signal").notNull().default(""),
    audience: text("audience").notNull().default("parent"), // parent | teacher
    status: text("status").notNull().default("open"), // open | approved | amended | denied
    appliedValue: text("applied_value").notNull().default(""), // the value actually applied (amend = edited)
    decidedBy: text("decided_by").notNull().default(""),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("brain_improvement_idx").on(t.tenantId, t.learnerId)],
);

export type BrainState = typeof brainStates.$inferSelect;
export type DecisionTraceRow = typeof decisionTraces.$inferSelect;
export type BrainImprovementRow = typeof brainImprovements.$inferSelect;

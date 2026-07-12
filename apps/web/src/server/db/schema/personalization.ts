/**
 * Per-learner personalization.
 *
 * Two tables, two jobs:
 *
 * - `learner_profiles`     — a deterministic, versioned "profile card" per learner, distilled from
 *                            the Brain Clone state + tutor memories + IEP goals + what has actually
 *                            worked. It is rendered byte-stable so it can be sent as a CACHED prompt
 *                            prefix (Anthropic prompt caching) on every tutor turn for this learner.
 *                            This is "Claude + per-student context": personalize the prompt, not the
 *                            weights. Re-rendered (version bump) only when the underlying state moves.
 *
 * - `learner_interactions` — an append-only corpus of (situation → teaching decision) pairs with a
 *                            reward signal. It powers the per-turn record AND is the training dataset
 *                            for the *future* per-student LoRA switch: once enough accepted, positive
 *                            examples accrue, `exportLoraDataset` emits SFT-format JSONL and the
 *                            env-gated trainer seam can fine-tune a per-student adapter. Until then the
 *                            corpus just accumulates while the Claude+context path serves traffic.
 *
 * Both tables are tenant-scoped and covered by the FERPA export + right-to-erasure cascade.
 */
import { pgTable, text, integer, real, boolean, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const learnerProfiles = pgTable(
  "learner_profiles",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** The rendered, byte-stable profile card used as the cached prompt prefix. */
    profileText: text("profile_text").notNull().default(""),
    /** sha256(profileText) — cache key + change detector (only re-render when this moves). */
    profileHash: text("profile_hash").notNull().default(""),
    /** Structured form of the same facts (interests, strategies, goals, mastery, …). */
    facts: jsonb("facts").notNull().default({}),
    version: integer("version").notNull().default(1),
    builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("learner_profile_idx").on(t.tenantId, t.learnerId)],
);

export const learnerInteractions = pgTable(
  "learner_interactions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    traceId: text("trace_id").notNull().default(""), // link to decision_traces
    subject: text("subject").notNull().default(""),
    action: text("action").notNull().default(""),
    /** The model that produced the completion: a Claude model id, or "deterministic". */
    model: text("model").notNull().default("deterministic"),
    /** "model" when an LLM generated it, "deterministic" when the grounded fallback did. */
    source: text("source").notNull().default("deterministic"),
    systemText: text("system_text").notNull().default(""), // persona/system used (LoRA input)
    promptText: text("prompt_text").notNull().default(""),  // the situation (LoRA input)
    completionText: text("completion_text").notNull().default(""), // the decision (LoRA target)
    blocked: boolean("blocked").notNull().default(false),
    /** Reward signal in [0,1]: 0 if blocked, else 0.5 + mastery-delta (the preference label). */
    reward: real("reward").notNull().default(0),
    masteryBefore: real("mastery_before").notNull().default(0),
    masteryAfter: real("mastery_after").notNull().default(0),
    /** Usable as a supervised target: delivered (un-blocked). Export filters further by reward. */
    accepted: boolean("accepted").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("learner_interaction_idx").on(t.tenantId, t.learnerId)],
);

export type LearnerProfileRow = typeof learnerProfiles.$inferSelect;
export type LearnerInteractionRow = typeof learnerInteractions.$inferSelect;

/**
 * Per-student LoRA adapter lifecycle (Phase B). One row per learner tracks a trained adapter: the
 * trainer job, the adapter id the serving layer loads by, and the status. When `ready` AND a serving
 * endpoint is configured, `brain/llm.ts` routes that learner's generation to their adapter instead of
 * Claude. See infra/lora/ for the trainer + serving scaffold.
 */
export const learnerAdapters = pgTable(
  "learner_adapters",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    status: text("status").notNull().default("pending"), // pending | training | ready | failed
    adapterId: text("adapter_id").notNull().default(""), // serving model name (lora-{tenant}-{learner})
    baseModel: text("base_model").notNull().default(""),
    jobRef: text("job_ref").notNull().default(""),
    datasetSize: integer("dataset_size").notNull().default(0),
    error: text("error").notNull().default(""),
    /** Set ONLY after the adapter passed its serving-side evaluation probe —
     *  a trained adapter is never served without it (eval-before-serve). */
    evalPassedAt: timestamp("eval_passed_at", { withTimezone: true }),
    /** Evaluation probe outcome detail (probe count, failures, latency). */
    evalDetail: jsonb("eval_detail").notNull().default({}),
    /** Erasure verification: set when the trainer confirmed the adapter
     *  artifact is gone (verified tombstone for the FERPA cascade). */
    erasureVerifiedAt: timestamp("erasure_verified_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("learner_adapter_idx").on(t.tenantId, t.learnerId)],
);

export type LearnerAdapterRow = typeof learnerAdapters.$inferSelect;

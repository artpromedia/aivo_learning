/**
 * C05 — durable decision records, atomic receipt claims and effect
 * identities for the tutor-agent turn.
 *
 * The orchestrator (agent/orchestrator.ts) no longer decides "was this
 * receipt already spent?" from a list inside `tutor_sessions.agent_state`
 * and blind-saves the state at the end. Every turn now:
 *
 *   1. CLAIMS the receipt — one `tutor_agent_decisions` row per
 *      (tenant, receipt), inserted ON CONFLICT DO NOTHING. The loser of a
 *      concurrent delivery sees the winner's record: replayed when it is
 *      already `decided`, reported as explicit in-progress while the
 *      winner's bounded lease is live, recovered (re-claimed) once that
 *      lease expired without a decision (crashed worker).
 *   2. Runs the model and its tools with NO database transaction open.
 *      Every effectful tool call carries a server-issued identity
 *      (`effectIdentityKey`) that the effect ledger and the row writers
 *      enforce, so a re-run after a crash returns the stored result
 *      instead of filing the effect twice.
 *   3. FINALIZES in one short transaction: the session row is locked
 *      (SELECT … FOR UPDATE), the turn's deltas are merged onto the state
 *      that is CURRENT under the lock (seq = current + 1, counters added,
 *      ladder events replayed), the trace is inserted and the decision
 *      record flips to `decided` — only if this worker still holds the
 *      claim. Competing different-receipt turns therefore serialize at the
 *      finalize and neither loses the other's counters; an interrupted
 *      trace insert rolls the whole finalize back and the record stays
 *      recoverable.
 *
 * `memoryDecisionStore` gives the unit harnesses (no Postgres) the same
 * contract over an in-process map; `makePgAgentStore` is what the route
 * wires. Neither is a process-local mutex: the Postgres store's guarantees
 * come from the unique index, the lease columns and the row lock, which
 * hold across replicas.
 */
import { and, eq, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { tutorAgentDecisions, tutorAgentEffects, tutorDecisionTraces, tutorSessions } from "@aivo/db";
import type {
  AgentSessionRow,
  AgentSessionState,
  DecisionTraceInput,
  StoredTurnDecision,
} from "./orchestrator.js";

// ── Tunables ─────────────────────────────────────────────────────────────────

/** How long a claimed-but-undecided receipt stays owned by one worker. The
 *  ai-svc turn budget is AGENT_TURN_TIMEOUT_MS (4s) per roundtrip × up to 4
 *  roundtrips plus tool time; 30s comfortably covers a slow turn without
 *  wedging a crashed one for long. */
export const DEFAULT_DECISION_LEASE_MS = Math.max(
  5_000,
  parseInt(process.env.AGENT_DECISION_LEASE_MS || "30000", 10) || 30_000,
);

// ── Contracts ────────────────────────────────────────────────────────────────

export type ReceiptSource = "lesson_shell_step" | "none";

export interface DecisionClaimInput {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  /** The authorized attempt the receipt belongs to (the lesson-shell run
   *  the agent session opened for), or the session id without one. */
  attemptId: string;
  receiptSource: ReceiptSource;
  /** The verdict row id; null for a receipt-less turn (unit harnesses),
   *  which claims under its own decision id so the contract still holds. */
  receiptEventId: string | null;
  leaseMs: number;
}

export type DecisionClaimResult =
  | {
      status: "claimed";
      decisionId: string;
      claimToken: string;
      /** True when an expired or failed claim was taken over. */
      recovered: boolean;
      attempts: number;
    }
  | {
      status: "decided";
      decisionId: string;
      /** The agent session that produced the decision (may differ from the
       *  presenting session when a second session opened on the same run). */
      sessionId: string;
      seq: number;
      decision: StoredTurnDecision;
    }
  | {
      status: "in_progress";
      decisionId: string;
      sessionId: string;
      leaseExpiresAt: Date;
    };

export interface DecisionMergeResult {
  state: AgentSessionState;
  trace: DecisionTraceInput;
  decision: StoredTurnDecision;
}

export interface DecisionFinalizeInput {
  sessionId: string;
  decisionId: string;
  claimToken: string;
  /** Pure merge of this turn's deltas onto the state CURRENT under the
   *  session row lock. Must assign `state.seq = current.seq + 1` and carry
   *  that seq on the trace and the decision. */
  merge(current: AgentSessionState | null): DecisionMergeResult;
}

export type DecisionFinalizeResult =
  | { ok: true; seq: number; decision: StoredTurnDecision; traceId: string | null }
  | { ok: false; reason: "claim_lost" | "session_missing" | "session_closed" };

export interface DecisionFailInput {
  decisionId: string;
  claimToken: string;
  error: string;
}

export interface EffectIdentity {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  attemptId: string;
  receiptEventId: string;
  decisionId: string;
  position: number;
  tool: string;
}

export type EffectBeginResult =
  | { status: "new" }
  | { status: "done"; result: Record<string, unknown> }
  | { status: "pending" };

/** The C05 half of the orchestrator's store contract. */
export interface DecisionRecordStore {
  claimDecision(input: DecisionClaimInput): Promise<DecisionClaimResult>;
  finalizeDecision(input: DecisionFinalizeInput): Promise<DecisionFinalizeResult>;
  failDecision(input: DecisionFailInput): Promise<void>;
  beginEffect(identity: EffectIdentity, key: string, leaseMs: number): Promise<EffectBeginResult>;
  completeEffect(key: string, result: Record<string, unknown>, ok: boolean): Promise<void>;
}

/** The pre-C05 store surface (session read, state save, trace insert). */
export interface BaseAgentStore {
  loadSession(sessionId: string): Promise<AgentSessionRow | null>;
  saveAgentState(sessionId: string, state: AgentSessionState): Promise<void>;
  insertTrace(trace: DecisionTraceInput): Promise<void>;
}

/**
 * The server-issued identity of one effectful tool call: bound to the
 * tenant, learner, AUTHORIZED ATTEMPT, receipt, call position and tool. The
 * agent session id is deliberately NOT part of the key — a second agent
 * session opened on the same lesson run that somehow re-ran the same
 * receipt must dedupe against the first session's effects, not beside them.
 */
export function effectIdentityKey(id: EffectIdentity): string {
  return createHash("sha256")
    .update(
      [
        "tutor-agent-effect.v1",
        id.tenantId,
        id.learnerId,
        id.attemptId,
        id.receiptEventId,
        String(id.position),
        id.tool,
      ].join("|"),
    )
    .digest("hex");
}

// ── In-memory adapter (unit harnesses) ───────────────────────────────────────

interface MemoryDecisionRow {
  id: string;
  sessionId: string;
  status: "in_progress" | "decided" | "failed";
  claimToken: string;
  leaseExpiresAt: number;
  attempts: number;
  seq: number | null;
  decision: StoredTurnDecision | null;
}

interface MemoryEffectRow {
  status: "pending" | "done" | "failed";
  result: Record<string, unknown> | null;
  startedAt: number;
}

/**
 * Wrap a base store (session read / state save / trace insert) with an
 * in-process decision-record and effect ledger. The finalize runs
 * `merge` against the base store's CURRENT state and then saves + traces
 * through the base, so existing harness assertions on saved states and
 * traces keep their meaning. Test-only by nature: the map is per process.
 */
export function memoryDecisionStore<S extends BaseAgentStore>(
  base: S,
  opts: { now?: () => number } = {},
): S & DecisionRecordStore {
  const now = opts.now ?? Date.now;
  const decisions = new Map<string, MemoryDecisionRow>();
  const byId = new Map<string, MemoryDecisionRow>();
  const effects = new Map<string, MemoryEffectRow>();
  const keyOf = (tenantId: string, receiptEventId: string) => `${tenantId}:${receiptEventId}`;

  const store: DecisionRecordStore = {
    async claimDecision(input) {
      const id = randomUUID();
      const receiptEventId = input.receiptEventId ?? `decision:${id}`;
      const key = keyOf(input.tenantId, receiptEventId);
      const existing = decisions.get(key);
      if (!existing) {
        const row: MemoryDecisionRow = {
          id,
          sessionId: input.sessionId,
          status: "in_progress",
          claimToken: randomUUID(),
          leaseExpiresAt: now() + input.leaseMs,
          attempts: 1,
          seq: null,
          decision: null,
        };
        decisions.set(key, row);
        byId.set(row.id, row);
        return { status: "claimed", decisionId: row.id, claimToken: row.claimToken, recovered: false, attempts: 1 };
      }
      if (existing.status === "decided" && existing.decision) {
        return {
          status: "decided",
          decisionId: existing.id,
          sessionId: existing.sessionId,
          seq: existing.seq ?? existing.decision.seq,
          decision: existing.decision,
        };
      }
      if (existing.status === "in_progress" && existing.leaseExpiresAt > now()) {
        return {
          status: "in_progress",
          decisionId: existing.id,
          sessionId: existing.sessionId,
          leaseExpiresAt: new Date(existing.leaseExpiresAt),
        };
      }
      // Expired or failed: recover the claim under a fresh token.
      existing.status = "in_progress";
      existing.claimToken = randomUUID();
      existing.leaseExpiresAt = now() + input.leaseMs;
      existing.attempts += 1;
      existing.sessionId = input.sessionId;
      return {
        status: "claimed",
        decisionId: existing.id,
        claimToken: existing.claimToken,
        recovered: true,
        attempts: existing.attempts,
      };
    },
    async finalizeDecision(input) {
      const row = byId.get(input.decisionId);
      if (!row || row.status !== "in_progress" || row.claimToken !== input.claimToken) {
        return { ok: false, reason: "claim_lost" };
      }
      const session = await base.loadSession(input.sessionId);
      if (!session) return { ok: false, reason: "session_missing" };
      if (session.completedAt) return { ok: false, reason: "session_closed" };
      const merged = input.merge(session.agentState);
      await base.saveAgentState(input.sessionId, merged.state);
      await base.insertTrace(merged.trace);
      row.status = "decided";
      row.seq = merged.state.seq;
      row.decision = merged.decision;
      return { ok: true, seq: merged.state.seq, decision: merged.decision, traceId: null };
    },
    async failDecision(input) {
      const row = byId.get(input.decisionId);
      if (!row || row.claimToken !== input.claimToken || row.status !== "in_progress") return;
      row.status = "failed";
      row.leaseExpiresAt = now();
    },
    async beginEffect(_identity, key, leaseMs) {
      const existing = effects.get(key);
      if (!existing || existing.status === "failed") {
        effects.set(key, { status: "pending", result: null, startedAt: now() });
        return { status: "new" };
      }
      if (existing.status === "done") return { status: "done", result: existing.result ?? {} };
      if (existing.startedAt + leaseMs <= now()) {
        existing.startedAt = now();
        return { status: "new" };
      }
      return { status: "pending" };
    },
    async completeEffect(key, result, ok) {
      const existing = effects.get(key);
      if (!existing) return;
      existing.status = ok ? "done" : "failed";
      existing.result = result;
    },
  };
  return Object.assign(Object.create(Object.getPrototypeOf(base)), base, store) as S & DecisionRecordStore;
}

// ── Postgres store (the route's wiring) ──────────────────────────────────────

/** Thrown inside the finalize transaction to roll it back when another
 *  worker took the claim over while this one was still deciding. */
class ClaimLostError extends Error {
  constructor() {
    super("tutor agent decision claim lost");
  }
}

export interface PgAgentStoreHooks {
  /** Test seam: runs INSIDE the finalize transaction right before the trace
   *  insert; throwing here simulates an interrupted trace insert. */
  beforeTraceInsert?: () => void | Promise<void>;
}

function toStoredDecision(raw: unknown): StoredTurnDecision | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<StoredTurnDecision>;
  if (d.kind !== "action" && d.kind !== "deterministic") return null;
  return {
    kind: d.kind,
    action: (d.action ?? null) as StoredTurnDecision["action"],
    effect: (d.effect ?? null) as StoredTurnDecision["effect"],
    reason: typeof d.reason === "string" ? d.reason : null,
    rung: (d.rung ?? "full") as StoredTurnDecision["rung"],
    seq: typeof d.seq === "number" ? d.seq : 0,
    latencyMs: typeof d.latencyMs === "number" ? d.latencyMs : 0,
  };
}

/**
 * Drizzle-backed agent store: the session read / state save / trace insert
 * the route always had, plus the C05 decision-record and effect-ledger
 * operations over `tutor_agent_decisions` / `tutor_agent_effects`.
 */
export function makePgAgentStore(db: any, hooks: PgAgentStoreHooks = {}): BaseAgentStore & DecisionRecordStore {
  const base: BaseAgentStore = {
    async loadSession(sessionId: string): Promise<AgentSessionRow | null> {
      const [row] = await db.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId));
      if (!row) return null;
      return {
        id: row.id,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSku: row.tutorSku,
        sessionType: row.sessionType,
        functioningLevel: row.functioningLevel,
        brainContext: (row.brainContext as Record<string, unknown> | null) ?? {},
        agentState: (row.agentState as AgentSessionState | null) ?? null,
        completedAt: row.completedAt,
      };
    },
    async saveAgentState(sessionId: string, state: AgentSessionState): Promise<void> {
      await db.update(tutorSessions).set({ agentState: state }).where(eq(tutorSessions.id, sessionId));
    },
    async insertTrace(trace): Promise<void> {
      await db.insert(tutorDecisionTraces).values(traceRow(trace));
    },
  };

  function traceRow(trace: DecisionTraceInput): Record<string, unknown> {
    return {
      tenantId: trace.tenantId,
      sessionId: trace.sessionId,
      learnerId: trace.learnerId,
      tutorKey: trace.tutorKey,
      seq: trace.seq,
      observationDigest: trace.observationDigest,
      action: trace.action,
      rationale: trace.rationale,
      decision: trace.decision,
      rung: trace.rung,
      latencyMs: trace.latencyMs,
      // All-Tutors program: exact version/serving bindings (envelope).
      profileVersion: trace.profileVersion ?? null,
      policyVersion: trace.policyVersion ?? null,
      promptVersion: trace.promptVersion ?? null,
      modelId: trace.modelId ?? null,
      servingMode: trace.servingMode ?? null,
      fallbackReason: trace.fallbackReason ?? null,
      deploymentId: trace.deploymentId ?? null,
      artifactDigest: trace.artifactDigest ?? null,
      correlationId: trace.correlationId ?? null,
    };
  }

  const records: DecisionRecordStore = {
    async claimDecision(input) {
      const id = randomUUID();
      const claimToken = randomUUID();
      const receiptEventId = input.receiptEventId ?? `decision:${id}`;
      const leaseExpiresAt = new Date(Date.now() + input.leaseMs);
      // The UNIQUE (tenant_id, receipt_event_id) index is the arbiter: the
      // insert either owns the receipt or returns nothing.
      const inserted = (await db
        .insert(tutorAgentDecisions)
        .values({
          id,
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          sessionId: input.sessionId,
          attemptId: input.attemptId.slice(0, 64),
          receiptSource: input.receiptSource,
          receiptEventId: receiptEventId.slice(0, 128),
          status: "in_progress",
          claimToken,
          leaseExpiresAt,
          attempts: 1,
        })
        .onConflictDoNothing({
          target: [tutorAgentDecisions.tenantId, tutorAgentDecisions.receiptEventId],
        })
        .returning({ id: tutorAgentDecisions.id })) as Array<{ id: string }>;
      if (inserted.length > 0) {
        return { status: "claimed", decisionId: id, claimToken, recovered: false, attempts: 1 };
      }
      const [existing] = (await db
        .select()
        .from(tutorAgentDecisions)
        .where(
          and(
            eq(tutorAgentDecisions.tenantId, input.tenantId),
            eq(tutorAgentDecisions.receiptEventId, receiptEventId.slice(0, 128)),
          ),
        )
        .limit(1)) as Array<Record<string, unknown>>;
      if (!existing) {
        // The winner's row vanished between the insert and the read (a
        // rolled-back competitor). One more attempt owns or replays it.
        return records.claimDecision(input);
      }
      const stored = toStoredDecision(existing.decision);
      if (existing.status === "decided" && stored) {
        return {
          status: "decided",
          decisionId: String(existing.id),
          sessionId: String(existing.sessionId),
          seq: typeof existing.seq === "number" ? existing.seq : stored.seq,
          decision: stored,
        };
      }
      const lease =
        existing.leaseExpiresAt instanceof Date
          ? existing.leaseExpiresAt
          : new Date(String(existing.leaseExpiresAt));
      if (existing.status === "in_progress" && lease.getTime() > Date.now()) {
        return {
          status: "in_progress",
          decisionId: String(existing.id),
          sessionId: String(existing.sessionId),
          leaseExpiresAt: lease,
        };
      }
      // Expired or failed: take the claim over — the WHERE re-checks the
      // expiry so two recoverers cannot both win.
      const recovered = (await db
        .update(tutorAgentDecisions)
        .set({
          status: "in_progress",
          claimToken,
          leaseExpiresAt,
          attempts: sql`${tutorAgentDecisions.attempts} + 1`,
          sessionId: input.sessionId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tutorAgentDecisions.id, String(existing.id)),
            sql`${tutorAgentDecisions.status} IN ('in_progress', 'failed')`,
            sql`(${tutorAgentDecisions.status} = 'failed' OR ${tutorAgentDecisions.leaseExpiresAt} <= now())`,
          ),
        )
        .returning({ id: tutorAgentDecisions.id, attempts: tutorAgentDecisions.attempts })) as Array<{
        id: string;
        attempts: number;
      }>;
      if (recovered.length > 0) {
        return {
          status: "claimed",
          decisionId: String(existing.id),
          claimToken,
          recovered: true,
          attempts: Number(recovered[0].attempts) || 2,
        };
      }
      // Someone else recovered (or decided) it first — read the truth once more.
      return records.claimDecision(input);
    },

    async finalizeDecision(input) {
      try {
        return await db.transaction(async (tx: any) => {
          const [locked] = (await tx
            .select()
            .from(tutorSessions)
            .where(eq(tutorSessions.id, input.sessionId))
            .for("update")) as Array<Record<string, unknown>>;
          if (!locked) return { ok: false as const, reason: "session_missing" as const };
          if (locked.completedAt) return { ok: false as const, reason: "session_closed" as const };
          const merged = input.merge((locked.agentState as AgentSessionState | null) ?? null);
          await tx
            .update(tutorSessions)
            .set({ agentState: merged.state })
            .where(eq(tutorSessions.id, input.sessionId));
          if (hooks.beforeTraceInsert) await hooks.beforeTraceInsert();
          const traceRows = (await tx
            .insert(tutorDecisionTraces)
            .values(traceRow(merged.trace))
            .returning({ id: tutorDecisionTraces.id })) as Array<{ id: string }>;
          const traceId = traceRows[0]?.id ?? null;
          const flipped = (await tx
            .update(tutorAgentDecisions)
            .set({
              status: "decided",
              seq: merged.state.seq,
              decision: merged.decision,
              traceId,
              decidedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(tutorAgentDecisions.id, input.decisionId),
                eq(tutorAgentDecisions.claimToken, input.claimToken),
                eq(tutorAgentDecisions.status, "in_progress"),
              ),
            )
            .returning({ id: tutorAgentDecisions.id })) as Array<{ id: string }>;
          if (flipped.length === 0) throw new ClaimLostError();
          return { ok: true as const, seq: merged.state.seq, decision: merged.decision, traceId };
        });
      } catch (err) {
        if (err instanceof ClaimLostError) return { ok: false, reason: "claim_lost" };
        throw err;
      }
    },

    async failDecision(input) {
      await db
        .update(tutorAgentDecisions)
        .set({
          status: "failed",
          leaseExpiresAt: new Date(),
          lastError: input.error.slice(0, 2_000),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tutorAgentDecisions.id, input.decisionId),
            eq(tutorAgentDecisions.claimToken, input.claimToken),
            eq(tutorAgentDecisions.status, "in_progress"),
          ),
        );
    },

    async beginEffect(identity, key, leaseMs) {
      const inserted = (await db
        .insert(tutorAgentEffects)
        .values({
          effectKey: key,
          tenantId: identity.tenantId,
          learnerId: identity.learnerId,
          sessionId: identity.sessionId,
          attemptId: identity.attemptId.slice(0, 64),
          receiptEventId: identity.receiptEventId.slice(0, 128),
          decisionId: identity.decisionId,
          position: identity.position,
          tool: identity.tool.slice(0, 64),
          status: "pending",
        })
        .onConflictDoNothing({ target: tutorAgentEffects.effectKey })
        .returning({ id: tutorAgentEffects.id })) as Array<{ id: string }>;
      if (inserted.length > 0) return { status: "new" };
      const [existing] = (await db
        .select()
        .from(tutorAgentEffects)
        .where(eq(tutorAgentEffects.effectKey, key))
        .limit(1)) as Array<Record<string, unknown>>;
      if (!existing) return records.beginEffect(identity, key, leaseMs);
      if (existing.status === "done") {
        const result = existing.result;
        return {
          status: "done",
          result: result && typeof result === "object" ? (result as Record<string, unknown>) : {},
        };
      }
      // failed, or pending past the lease (a crashed worker): re-take it.
      const retaken = (await db
        .update(tutorAgentEffects)
        .set({ status: "pending", createdAt: new Date(), decisionId: identity.decisionId })
        .where(
          and(
            eq(tutorAgentEffects.effectKey, key),
            sql`(${tutorAgentEffects.status} = 'failed' OR (${tutorAgentEffects.status} = 'pending' AND ${tutorAgentEffects.createdAt} <= now() - (${leaseMs}::int * interval '1 millisecond')))`,
          ),
        )
        .returning({ id: tutorAgentEffects.id })) as Array<{ id: string }>;
      return retaken.length > 0 ? { status: "new" } : { status: "pending" };
    },

    async completeEffect(key, result, ok) {
      await db
        .update(tutorAgentEffects)
        .set({ status: ok ? "done" : "failed", result, completedAt: new Date() })
        .where(eq(tutorAgentEffects.effectKey, key));
    },
  };

  return { ...base, ...records };
}

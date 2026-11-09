/**
 * C05 — client-side idempotent application of tutor-agent decisions.
 *
 * tutor-svc now serves every turn decision under a STABLE `decisionId`
 * (the durable per-receipt decision record): a lost-response retry, a
 * duplicated delivery, or a second agent session on the same lesson run
 * all return the SAME decision with the same id. The server guarantees one
 * durable tool effect per identity; this module guarantees the matching
 * ONE client action — an advance, a hint or an offer is never applied
 * twice — and adds the two guards a late decision needs:
 *
 *   stale_step      the decision was requested for a step the learner has
 *                   since left (the shell cursor moved); applying it now
 *                   would act on a step it was not about;
 *   closed_session  the agent session the decision belongs to is no longer
 *                   the open one (unmounted, superseded by a re-prepare, or
 *                   explicitly closed): nothing may be applied.
 *
 * Also honoured: the server's explicit `in_progress` state (another
 * delivery holds the claim — nothing to apply YET: the hook keeps the
 * observation deferred and re-delivers it after `inProgressRetryDelayMs`,
 * so the committed decision still reaches this client exactly once) and
 * decisions from servers that predate the id (keyed on session + seq as a
 * fallback).
 *
 * Dependency-free on purpose: apps/mobile/src/lib/agentDecisionIdempotency.ts
 * is this file's byte-identical twin (the mobile app consumes the shared
 * hook by alias, and its node battery resolves no aliases), and
 * apps/mobile/src/__tests__/agent-decision-idempotency.test.ts proves the
 * two equivalent over the whole input space.
 */

/** The shape of a served turn result this module needs — structurally
 *  compatible with `AgentTurnDecision` (lib/api/lesson-shell) and with the
 *  202 `in_progress` body. */
export interface AgentDecisionLike {
  kind: string;
  seq: number;
  /** Stable durable decision id (tutor-svc C05). Absent on older servers. */
  decisionId?: string | null;
  replayed?: boolean;
}

export interface AgentDecisionApplyContext {
  /** The agent session the decision was requested under. */
  agentSessionId: string;
  /** The shell step index the observation was sent for. */
  sentForStepIndex: number;
  /** The shell step index on stage now (when the response lands). */
  currentStepIndex: number;
  /** True while `agentSessionId` is still the hook's open agent session. */
  sessionOpen: boolean;
}

export type AgentDecisionRefusal =
  | "closed_session"
  | "stale_step"
  | "duplicate_decision"
  | "in_progress";

export type AgentDecisionApplyOutcome<T> =
  | { applied: true; decisionKey: string; result: T }
  | { applied: false; decisionKey: string; reason: AgentDecisionRefusal };

/** Floor and ceiling for the client's re-delivery of an observation the
 *  server answered `in_progress` (its `retryAfterMs` is the lease remainder,
 *  up to the 30s decision lease; the client never waits that long between
 *  attempts, and never hammers below the floor). */
export const IN_PROGRESS_RETRY_MIN_MS = 250;
export const IN_PROGRESS_RETRY_MAX_MS = 5_000;
/** Fix round 3: the FINAL re-delivery of the attempt budget waits out the
 *  server's whole hint (the claim holder's lease remainder) plus this
 *  margin, so a claim whose worker died is re-presented after its lease
 *  expired and recovered — the short polls above would otherwise exhaust
 *  the budget before a 30s lease lapses. Bounded by the ceiling below. */
export const IN_PROGRESS_LEASE_MARGIN_MS = 250;
export const IN_PROGRESS_FINAL_RETRY_MAX_MS = 60_000;

/** Where a re-delivery sits in the hook's deferred-observation budget. */
export interface InProgressRetryBudget {
  /** The attempt number the NEXT delivery will carry (1-based after the
   *  first delivery). */
  attempt: number;
  /** The last attempt number the hook still delivers. */
  maxAttempts: number;
}

/**
 * How long to wait before re-delivering an observation the server answered
 * with the explicit `in_progress` state: the server's `retryAfterMs`,
 * clamped to [IN_PROGRESS_RETRY_MIN_MS, IN_PROGRESS_RETRY_MAX_MS]; a
 * missing or malformed hint waits the floor. On the budget's FINAL attempt
 * the whole hint (+ IN_PROGRESS_LEASE_MARGIN_MS, ≤ IN_PROGRESS_FINAL_RETRY_MAX_MS)
 * is honoured instead, so the last re-delivery lands after the holder's
 * lease can have expired and recovers a claim whose worker died.
 */
export function inProgressRetryDelayMs(
  decision: { retryAfterMs?: number | null },
  budget?: InProgressRetryBudget,
): number {
  const hinted =
    typeof decision.retryAfterMs === "number" && Number.isFinite(decision.retryAfterMs)
      ? Math.max(0, Math.floor(decision.retryAfterMs))
      : 0;
  const polled = Math.min(IN_PROGRESS_RETRY_MAX_MS, Math.max(IN_PROGRESS_RETRY_MIN_MS, hinted));
  const finalAttempt =
    budget !== undefined &&
    Number.isFinite(budget.attempt) &&
    Number.isFinite(budget.maxAttempts) &&
    budget.attempt >= budget.maxAttempts;
  if (!finalAttempt) return polled;
  return Math.min(IN_PROGRESS_FINAL_RETRY_MAX_MS, Math.max(polled, hinted + IN_PROGRESS_LEASE_MARGIN_MS));
}

/** Bounded per-session memory of applied decision keys. */
export const MAX_REMEMBERED_DECISIONS_PER_SESSION = 64;
/** Bounded number of agent sessions remembered at once (oldest evicted). */
export const MAX_REMEMBERED_SESSIONS = 8;

/**
 * The key one decision is applied under: the server's stable id when it
 * sends one, else the per-session turn sequence (older servers replay a
 * deterministic no-op, so seq is still unique per decision there).
 */
export function agentDecisionKey(decision: AgentDecisionLike): string {
  const id = typeof decision.decisionId === "string" ? decision.decisionId.trim() : "";
  return id ? `id:${id}` : `seq:${decision.seq}`;
}

/**
 * Pure judgement — no memory: given what the ledger already holds, may
 * this decision be applied now? Exported so the guard order is testable
 * and mirrored byte-for-byte on mobile.
 */
export function judgeAgentDecision(
  decision: AgentDecisionLike,
  ctx: AgentDecisionApplyContext,
  alreadyApplied: boolean,
): AgentDecisionRefusal | null {
  if (!ctx.sessionOpen) return "closed_session";
  if (decision.kind === "in_progress") return "in_progress";
  if (ctx.currentStepIndex !== ctx.sentForStepIndex) return "stale_step";
  if (alreadyApplied) return "duplicate_decision";
  return null;
}

export interface AgentDecisionApplier {
  /**
   * Apply `decision` through `apply` at most once per (agent session,
   * decision key). The ledger records the key BEFORE `apply` runs, so a
   * re-entrant duplicate landing mid-application is refused too.
   */
  applyOnce<T>(
    decision: AgentDecisionLike,
    ctx: AgentDecisionApplyContext,
    apply: (decision: AgentDecisionLike) => T,
  ): AgentDecisionApplyOutcome<T>;
  /** Has this decision key already been applied for the session? */
  has(agentSessionId: string, decision: AgentDecisionLike): boolean;
  /** Forget a session's ledger (closed / superseded). */
  forget(agentSessionId: string): void;
  /** Forget everything (tests). */
  reset(): void;
}

export function createAgentDecisionApplier(): AgentDecisionApplier {
  const ledger = new Map<string, string[]>();

  const remember = (agentSessionId: string, key: string): void => {
    let keys = ledger.get(agentSessionId);
    if (!keys) {
      keys = [];
      // Re-insert so the most recently used session is the newest entry.
      if (ledger.size >= MAX_REMEMBERED_SESSIONS) {
        const oldest = ledger.keys().next().value;
        if (oldest !== undefined) ledger.delete(oldest);
      }
    } else {
      ledger.delete(agentSessionId);
    }
    keys.push(key);
    if (keys.length > MAX_REMEMBERED_DECISIONS_PER_SESSION) {
      keys.splice(0, keys.length - MAX_REMEMBERED_DECISIONS_PER_SESSION);
    }
    ledger.set(agentSessionId, keys);
  };

  return {
    applyOnce(decision, ctx, apply) {
      const decisionKey = agentDecisionKey(decision);
      const alreadyApplied = (ledger.get(ctx.agentSessionId) ?? []).includes(decisionKey);
      const refusal = judgeAgentDecision(decision, ctx, alreadyApplied);
      if (refusal) return { applied: false, decisionKey, reason: refusal };
      remember(ctx.agentSessionId, decisionKey);
      return { applied: true, decisionKey, result: apply(decision) };
    },
    has(agentSessionId, decision) {
      return (ledger.get(agentSessionId) ?? []).includes(agentDecisionKey(decision));
    },
    forget(agentSessionId) {
      ledger.delete(agentSessionId);
    },
    reset() {
      ledger.clear();
    },
  };
}


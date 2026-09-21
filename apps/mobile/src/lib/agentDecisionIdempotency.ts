/**
 * C05 — client-side idempotent application of tutor-agent decisions: the
 * MOBILE twin of apps/web/src/lib/lesson-shell/agentDecisionIdempotency.ts.
 *
 * WHY a twin: the mobile lesson stage (screens/TutorStage.tsx) consumes the
 * SHARED hook `@/lib/lesson-shell/useLessonSession` by babel/metro alias, so
 * at runtime it already runs the web module. The mobile node battery
 * resolves no aliases, though — exactly like lessonShellSemantics.ts, the
 * logic lives here WITHOUT imports and
 * `__tests__/agent-decision-idempotency.test.ts` proves it byte-identical
 * to the web module (source pin) AND behaviourally equivalent over the
 * whole guard input space. Editing one side without the other fails CI.
 *
 * The contract (see the web file for the full rationale): a decision is
 * applied at most once per (agent session, decisionId) — a lost-response
 * retry causes ONE client action — and a late decision is refused when the
 * learner has left the step it was requested for (`stale_step`) or when
 * the agent session is no longer the open one (`closed_session`). The
 * server's explicit `in_progress` state applies nothing.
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


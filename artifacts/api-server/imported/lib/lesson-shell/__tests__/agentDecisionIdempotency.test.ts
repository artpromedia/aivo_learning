/**
 * C05 — the client applies a tutor-agent decision exactly once, with
 * stale-step and closed-session guards, however many times the same
 * decision reaches it (lost-response retry, duplicate delivery, a replay
 * from a second session on the same lesson run).
 */
import { describe, expect, it } from "vitest";
import {
  IN_PROGRESS_FINAL_RETRY_MAX_MS,
  IN_PROGRESS_LEASE_MARGIN_MS,
  IN_PROGRESS_RETRY_MAX_MS,
  IN_PROGRESS_RETRY_MIN_MS,
  MAX_REMEMBERED_DECISIONS_PER_SESSION,
  MAX_REMEMBERED_SESSIONS,
  agentDecisionKey,
  createAgentDecisionApplier,
  inProgressRetryDelayMs,
  judgeAgentDecision,
  type AgentDecisionApplyContext,
  type AgentDecisionLike,
} from "../agentDecisionIdempotency";

const decision = (over: Partial<AgentDecisionLike> = {}): AgentDecisionLike => ({
  kind: "action",
  seq: 1,
  decisionId: "d-1",
  replayed: false,
  ...over,
});

const ctx = (over: Partial<AgentDecisionApplyContext> = {}): AgentDecisionApplyContext => ({
  agentSessionId: "agent-1",
  sentForStepIndex: 3,
  currentStepIndex: 3,
  sessionOpen: true,
  ...over,
});

describe("agentDecisionKey", () => {
  it("uses the server's stable decision id when present, else the turn seq", () => {
    expect(agentDecisionKey(decision())).toBe("id:d-1");
    expect(agentDecisionKey(decision({ decisionId: "  d-2 " }))).toBe("id:d-2");
    expect(agentDecisionKey(decision({ decisionId: undefined }))).toBe("seq:1");
    expect(agentDecisionKey(decision({ decisionId: null, seq: 7 }))).toBe("seq:7");
    expect(agentDecisionKey(decision({ decisionId: "" }))).toBe("seq:1");
  });
});

describe("judgeAgentDecision (guard order)", () => {
  it("a closed session refuses before anything else", () => {
    expect(judgeAgentDecision(decision({ kind: "in_progress" }), ctx({ sessionOpen: false, currentStepIndex: 9 }), true)).toBe(
      "closed_session",
    );
  });
  it("the server's in-progress state is never applied", () => {
    expect(judgeAgentDecision(decision({ kind: "in_progress" }), ctx(), false)).toBe("in_progress");
  });
  it("a decision for a step the learner already left is stale", () => {
    expect(judgeAgentDecision(decision(), ctx({ currentStepIndex: 4 }), false)).toBe("stale_step");
    expect(judgeAgentDecision(decision(), ctx({ currentStepIndex: 2 }), false)).toBe("stale_step");
  });
  it("an already-applied key is a duplicate", () => {
    expect(judgeAgentDecision(decision(), ctx(), true)).toBe("duplicate_decision");
  });
  it("otherwise the decision may be applied (including deterministic and replayed ones)", () => {
    expect(judgeAgentDecision(decision(), ctx(), false)).toBeNull();
    expect(judgeAgentDecision(decision({ kind: "deterministic", replayed: true }), ctx(), false)).toBeNull();
  });
});

describe("createAgentDecisionApplier", () => {
  it("a lost-response retry (same decisionId) applies exactly once", () => {
    const applier = createAgentDecisionApplier();
    let applied = 0;
    const apply = () => {
      applied += 1;
      return "advanced";
    };
    const first = applier.applyOnce(decision(), ctx(), apply);
    expect(first).toEqual({ applied: true, decisionKey: "id:d-1", result: "advanced" });
    const retry = applier.applyOnce(decision({ replayed: true }), ctx(), apply);
    expect(retry).toEqual({ applied: false, decisionKey: "id:d-1", reason: "duplicate_decision" });
    expect(applied).toBe(1);
    expect(applier.has("agent-1", decision())).toBe(true);
  });

  it("a replay under the SAME id from a second agent session on the same run does not re-apply for that session either, and different ids do apply", () => {
    const applier = createAgentDecisionApplier();
    let applied = 0;
    const apply = () => (applied += 1);
    applier.applyOnce(decision(), ctx(), apply);
    // A different decision (new receipt, new id) applies.
    expect(applier.applyOnce(decision({ decisionId: "d-2", seq: 2 }), ctx(), apply).applied).toBe(true);
    // Same id again, even with a different seq echo, refuses.
    expect(applier.applyOnce(decision({ decisionId: "d-2", seq: 99 }), ctx(), apply).applied).toBe(false);
    expect(applied).toBe(2);
  });

  it("the ledger records the key BEFORE apply runs, so a re-entrant duplicate is refused", () => {
    const applier = createAgentDecisionApplier();
    let inner: ReturnType<typeof applier.applyOnce> | null = null;
    const outer = applier.applyOnce(decision(), ctx(), (d) => {
      inner = applier.applyOnce(d, ctx(), () => "again");
      return "once";
    });
    expect(outer.applied).toBe(true);
    expect(inner).toEqual({ applied: false, decisionKey: "id:d-1", reason: "duplicate_decision" });
  });

  it("a stale decision is refused and NOT remembered, so a fresh decision for the new step still applies", () => {
    const applier = createAgentDecisionApplier();
    const apply = () => "x";
    const stale = applier.applyOnce(decision(), ctx({ sentForStepIndex: 3, currentStepIndex: 4 }), apply);
    expect(stale).toEqual({ applied: false, decisionKey: "id:d-1", reason: "stale_step" });
    expect(applier.has("agent-1", decision())).toBe(false);
    expect(applier.applyOnce(decision({ decisionId: "d-2", seq: 2 }), ctx({ sentForStepIndex: 4, currentStepIndex: 4 }), apply).applied).toBe(
      true,
    );
  });

  it("a closed session refuses every decision, applied or not", () => {
    const applier = createAgentDecisionApplier();
    const calls: string[] = [];
    const closed = ctx({ sessionOpen: false });
    expect(applier.applyOnce(decision(), closed, () => calls.push("a")).applied).toBe(false);
    expect(applier.applyOnce(decision({ kind: "deterministic" }), closed, () => calls.push("b")).applied).toBe(false);
    expect(calls).toEqual([]);
  });

  it("the server's in-progress state applies nothing and is not remembered (the later replay still applies once)", () => {
    const applier = createAgentDecisionApplier();
    let applied = 0;
    const apply = () => (applied += 1);
    const pending = applier.applyOnce(decision({ kind: "in_progress" }), ctx(), apply);
    expect(pending).toEqual({ applied: false, decisionKey: "id:d-1", reason: "in_progress" });
    expect(applier.applyOnce(decision({ replayed: true }), ctx(), apply).applied).toBe(true);
    expect(applier.applyOnce(decision({ replayed: true }), ctx(), apply).applied).toBe(false);
    expect(applied).toBe(1);
  });

  it("older servers without a decisionId dedupe on seq", () => {
    const applier = createAgentDecisionApplier();
    let applied = 0;
    const apply = () => (applied += 1);
    expect(applier.applyOnce(decision({ decisionId: undefined, seq: 1 }), ctx(), apply).applied).toBe(true);
    expect(applier.applyOnce(decision({ decisionId: undefined, seq: 1 }), ctx(), apply).applied).toBe(false);
    expect(applier.applyOnce(decision({ decisionId: undefined, seq: 2 }), ctx(), apply).applied).toBe(true);
    expect(applied).toBe(2);
  });

  it("sessions are independent, forgettable, and the ledger stays bounded", () => {
    const applier = createAgentDecisionApplier();
    const apply = () => 1;
    applier.applyOnce(decision(), ctx({ agentSessionId: "s-a" }), apply);
    expect(applier.applyOnce(decision(), ctx({ agentSessionId: "s-b" }), apply).applied).toBe(true);
    applier.forget("s-a");
    expect(applier.has("s-a", decision())).toBe(false);
    expect(applier.has("s-b", decision())).toBe(true);

    // Per-session bound: only the newest keys are remembered.
    for (let i = 0; i < MAX_REMEMBERED_DECISIONS_PER_SESSION + 5; i += 1) {
      applier.applyOnce(decision({ decisionId: `k-${i}`, seq: i }), ctx({ agentSessionId: "s-c" }), apply);
    }
    expect(applier.has("s-c", decision({ decisionId: "k-0" }))).toBe(false);
    expect(applier.has("s-c", decision({ decisionId: `k-${MAX_REMEMBERED_DECISIONS_PER_SESSION + 4}` }))).toBe(true);

    // Session bound: the oldest session is evicted.
    applier.reset();
    for (let i = 0; i < MAX_REMEMBERED_SESSIONS + 1; i += 1) {
      applier.applyOnce(decision(), ctx({ agentSessionId: `evict-${i}` }), apply);
    }
    expect(applier.has("evict-0", decision())).toBe(false);
    expect(applier.has(`evict-${MAX_REMEMBERED_SESSIONS}`, decision())).toBe(true);
  });
});

describe("inProgressRetryDelayMs (fix round 3: the FINAL attempt waits out the lease)", () => {
  const budget = (attempt: number, maxAttempts = 5) => ({ attempt, maxAttempts });
  it("non-final attempts poll within the ceiling whatever the lease remainder is", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, budget(1))).toBe(IN_PROGRESS_RETRY_MAX_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, budget(4))).toBe(IN_PROGRESS_RETRY_MAX_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 900 }, budget(2))).toBe(900);
  });
  it("the final attempt honours the whole lease remainder plus the margin, so the last re-delivery lands after the lease expired", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, budget(5))).toBe(30_000 + IN_PROGRESS_LEASE_MARGIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 10_000 }, budget(5))).toBe(10_000 + IN_PROGRESS_LEASE_MARGIN_MS);
    // Past the budget (defensive) is final too.
    expect(inProgressRetryDelayMs({ retryAfterMs: 10_000 }, budget(7))).toBe(10_000 + IN_PROGRESS_LEASE_MARGIN_MS);
  });
  it("the final attempt never waits less than a normal poll, never longer than the final ceiling", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 0 }, budget(5))).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 100 }, budget(5))).toBe(Math.max(IN_PROGRESS_RETRY_MIN_MS, 100 + IN_PROGRESS_LEASE_MARGIN_MS));
    expect(inProgressRetryDelayMs({ retryAfterMs: 1_000 }, budget(5))).toBe(1_000 + IN_PROGRESS_LEASE_MARGIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 10 * 60_000 }, budget(5))).toBe(IN_PROGRESS_FINAL_RETRY_MAX_MS);
    expect(inProgressRetryDelayMs({}, budget(5))).toBe(IN_PROGRESS_RETRY_MIN_MS);
  });
  it("a malformed budget behaves like no budget", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, { attempt: Number.NaN, maxAttempts: 5 })).toBe(IN_PROGRESS_RETRY_MAX_MS);
  });
});

describe("inProgressRetryDelayMs (fix round 1: 202 is not terminal)", () => {
  it("honours the server's retryAfterMs inside [floor, ceiling]", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 900 })).toBe(900);
    expect(inProgressRetryDelayMs({ retryAfterMs: 1_234.7 })).toBe(1_234);
  });
  it("never hammers below the floor and never waits out a whole lease", () => {
    expect(inProgressRetryDelayMs({ retryAfterMs: 0 })).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 10 })).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: 30_000 })).toBe(IN_PROGRESS_RETRY_MAX_MS);
  });
  it("a missing or malformed hint waits the floor", () => {
    expect(inProgressRetryDelayMs({})).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: null })).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: Number.NaN })).toBe(IN_PROGRESS_RETRY_MIN_MS);
    expect(inProgressRetryDelayMs({ retryAfterMs: -5 })).toBe(IN_PROGRESS_RETRY_MIN_MS);
  });
});

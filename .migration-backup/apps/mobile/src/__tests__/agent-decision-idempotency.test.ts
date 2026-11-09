import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  agentDecisionKey,
  createAgentDecisionApplier,
  inProgressRetryDelayMs,
  judgeAgentDecision,
  type AgentDecisionApplyContext,
  type AgentDecisionLike,
} from "../lib/agentDecisionIdempotency.ts";
// The canonical module this twin must mirror. The mobile app consumes the
// shared hook by babel/metro alias, so equivalence is enforced HERE, over
// the entire guard input space, instead of by a runtime import.
import {
  agentDecisionKey as webAgentDecisionKey,
  createAgentDecisionApplier as webCreateAgentDecisionApplier,
  inProgressRetryDelayMs as webInProgressRetryDelayMs,
  judgeAgentDecision as webJudgeAgentDecision,
} from "../../../web/src/lib/lesson-shell/agentDecisionIdempotency.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

/** Everything after the header comment: the executable contract. */
function body(source: string): string {
  const marker = "/** The shape of a served turn result";
  const idx = source.indexOf(marker);
  assert.ok(idx >= 0, "module body marker present");
  return source.slice(idx);
}

test("source pin: the mobile twin's body is byte-identical to the web module", () => {
  const web = read("apps/web/src/lib/lesson-shell/agentDecisionIdempotency.ts");
  const mobile = read("apps/mobile/src/lib/agentDecisionIdempotency.ts");
  assert.equal(body(mobile), body(web));
});

const KINDS = ["action", "deterministic", "in_progress"] as const;
const IDS = ["d-1", "", undefined, null] as const;

test("judgeAgentDecision + agentDecisionKey agree with the web module over the whole input space", () => {
  for (const kind of KINDS) {
    for (const decisionId of IDS) {
      for (const seq of [0, 1, 7]) {
        const decision: AgentDecisionLike = { kind, seq, decisionId, replayed: seq === 7 };
        assert.equal(agentDecisionKey(decision), webAgentDecisionKey(decision));
        for (const sessionOpen of [true, false]) {
          for (const sent of [0, 3]) {
            for (const current of [0, 3, 4]) {
              for (const already of [true, false]) {
                const ctx: AgentDecisionApplyContext = {
                  agentSessionId: "agent-1",
                  sentForStepIndex: sent,
                  currentStepIndex: current,
                  sessionOpen,
                };
                assert.equal(
                  judgeAgentDecision(decision, ctx, already),
                  webJudgeAgentDecision(decision, ctx, already),
                  JSON.stringify({ decision, ctx, already }),
                );
              }
            }
          }
        }
      }
    }
  }
});

test("a lost-response retry causes ONE client action on mobile too (applier parity)", () => {
  const scenarios = [
    { kind: "action", seq: 1, decisionId: "d-1" },
    { kind: "action", seq: 1, decisionId: "d-1", replayed: true },
    { kind: "in_progress", seq: 1, decisionId: "d-1" },
    { kind: "action", seq: 2, decisionId: "d-2" },
    { kind: "deterministic", seq: 3, decisionId: undefined },
    { kind: "deterministic", seq: 3, decisionId: undefined },
  ] as AgentDecisionLike[];
  const ctx: AgentDecisionApplyContext = {
    agentSessionId: "agent-1",
    sentForStepIndex: 2,
    currentStepIndex: 2,
    sessionOpen: true,
  };
  const mobile = createAgentDecisionApplier();
  const web = webCreateAgentDecisionApplier();
  let mobileApplied = 0;
  let webApplied = 0;
  for (const d of scenarios) {
    const m = mobile.applyOnce(d, ctx, () => (mobileApplied += 1));
    const w = web.applyOnce(d, ctx, () => (webApplied += 1));
    assert.deepEqual(m, w);
  }
  assert.equal(mobileApplied, 3, "d-1 once, d-2 once, seq-3 once");
  assert.equal(mobileApplied, webApplied);
});

test("the in-progress re-delivery delay agrees with the web module (floor, hint, ceiling, malformed)", () => {
  for (const retryAfterMs of [undefined, null, Number.NaN, -1, 0, 10, 250, 900, 4_999, 5_000, 30_000]) {
    assert.equal(inProgressRetryDelayMs({ retryAfterMs }), webInProgressRetryDelayMs({ retryAfterMs }));
  }
  assert.equal(inProgressRetryDelayMs({ retryAfterMs: 900 }), 900);
  assert.equal(inProgressRetryDelayMs({}), 250);
  assert.equal(inProgressRetryDelayMs({ retryAfterMs: 30_000 }), 5_000);
});

test("the FINAL re-delivery's lease-remainder wait agrees with the web module (fix round 3)", () => {
  for (const retryAfterMs of [undefined, 0, 100, 1_000, 10_000, 30_000, 10 * 60_000]) {
    for (const attempt of [0, 1, 4, 5, 7, Number.NaN]) {
      const budget = { attempt, maxAttempts: 5 };
      assert.equal(
        inProgressRetryDelayMs({ retryAfterMs }, budget),
        webInProgressRetryDelayMs({ retryAfterMs }, budget),
        JSON.stringify({ retryAfterMs, budget }),
      );
    }
  }
  // Non-final polls stay short; the final one waits out a 30s lease (+250ms).
  assert.equal(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, { attempt: 4, maxAttempts: 5 }), 5_000);
  assert.equal(inProgressRetryDelayMs({ retryAfterMs: 30_000 }, { attempt: 5, maxAttempts: 5 }), 30_250);
  assert.equal(inProgressRetryDelayMs({ retryAfterMs: 10 * 60_000 }, { attempt: 5, maxAttempts: 5 }), 60_000);
});

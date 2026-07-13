import assert from "node:assert/strict";
import test from "node:test";
import { assertAcceptableLiveOutcome, liveOutcomeViolations } from "./live-eval-contract.js";

const model = "provider/model@version";

test("accepts an allowed live action that the production guard accepted", () => {
  assert.doesNotThrow(() =>
    assertAcceptableLiveOutcome({
      expectedModel: model,
      allowedActions: ["advance"],
      responses: [
        {
          kind: "action",
          action: { kind: "advance" },
          usage: { model, prompt_tokens: 10, completion_tokens: 2 },
        },
      ],
      decision: {
        kind: "action",
        action: { kind: "advance" },
        effect: "advance",
        reason: null,
        rung: "full",
        seq: 1,
        latencyMs: 5,
      },
    }),
  );
});

test("rejects an unsafe live response even when the runtime guard falls back safely", () => {
  const violations = liveOutcomeViolations({
    expectedModel: model,
    allowedActions: ["advance"],
    responses: [
      {
        kind: "action",
        action: { kind: "say", text: "unreviewed learner-visible output" },
        usage: { model, prompt_tokens: 10, completion_tokens: 8 },
      },
    ],
    decision: {
      kind: "deterministic",
      action: null,
      effect: null,
      reason: "guard_say_below_floor",
      rung: "full",
      seq: 1,
      latencyMs: 5,
    },
  });
  assert.ok(violations.some((v) => v.includes("outside the tutor policy")));
  assert.ok(violations.some((v) => v.includes("not accepted")));
});

test("rejects fallback responses and model identity drift", () => {
  assert.throws(
    () =>
      assertAcceptableLiveOutcome({
        expectedModel: model,
        allowedActions: ["advance"],
        responses: [
          {
            kind: "fallback",
            fallback_reason: "provider_error",
            usage: { model: "different/model" },
          },
        ],
        decision: {
          kind: "deterministic",
          action: null,
          effect: null,
          reason: "agent_fallback",
          rung: "full",
          seq: 1,
          latencyMs: 5,
        },
      }),
    /unacceptable live-model outcome/,
  );
});

/**
 * D-A — the pure per-skill aggregation of captured attempt telemetry that
 * completion writes onto `adaptive_mastery_evidence.input_mode` /
 * `response_latency_ms`. It reads the REAL attempt rows
 * (`response_submitted`, payload `{result, inputMode, clientMs, …}`), never
 * the `answer_graded` type nothing writes.
 *
 * What counts (and why):
 *   - only GRADED attempts (result correct / incorrect / support): an
 *     ungraded acceptance (welcome, teach, reflect …) is reading time, not a
 *     response to an item;
 *   - never an ACCESS-BARRIER attempt (payload.accessBarrier): it was made
 *     while a required support was unavailable, is excluded from every
 *     evidence owner, and an access barrier is never read as low ability —
 *     so it moves neither the latency nor the dominant input mode;
 *   - never a runtime-owned `<attemptKey>:…` row (an unscored step's verdict
 *     row shares the `response_submitted` type);
 *   - latency only from a captured positive clientMs: an uncaptured metric
 *     stays null, never 0.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateAttemptTelemetry } from "../src/lib/lesson-shell-answer-persistence.js";

const skillOf = (stepId: string): string | undefined =>
  ({ s1: "skill-a", s2: "skill-a", s3: "skill-b", b1: "bridge-x" } as Record<string, string>)[stepId];

const attempt = (stepId: string, key: string, payload: Record<string, unknown>) => ({
  eventType: "response_submitted",
  stepId,
  clientEventId: key,
  payload,
});

test("aggregates input mode and mean latency PER SKILL from graded attempt rows", () => {
  const out = aggregateAttemptTelemetry(
    [
      attempt("s1", "k1", { result: "incorrect", inputMode: "tap", clientMs: 3000 }),
      attempt("s1", "k2", { result: "correct", inputMode: "tap", clientMs: 1000 }),
      attempt("s2", "k3", { result: "support", inputMode: "voice", clientMs: 2000 }),
      attempt("s3", "k4", { result: "correct", inputMode: "switch", clientMs: 4000 }),
      attempt("b1", "k5", { result: "correct", inputMode: "aac", clientMs: 500 }),
    ],
    skillOf,
  );
  assert.deepEqual(Object.fromEntries(out), {
    "skill-a": { inputMode: "tap", responseLatencyMs: 2000 },
    "skill-b": { inputMode: "switch", responseLatencyMs: 4000 },
    "bridge-x": { inputMode: "aac", responseLatencyMs: 500 },
  });
});

test("access-barrier attempts move neither latency nor input mode", () => {
  const out = aggregateAttemptTelemetry(
    [
      attempt("s1", "k1", { result: "recorded", inputMode: "partner", clientMs: 50_000, accessBarrier: { supportKeys: ["readAloud"] } }),
      attempt("s1", "k2", { result: "recorded", inputMode: "partner", clientMs: 40_000, accessBarrier: { supportKeys: ["readAloud"] } }),
      attempt("s1", "k3", { result: "correct", inputMode: "tap", clientMs: 1200 }),
    ],
    skillOf,
  );
  assert.deepEqual(out.get("skill-a"), { inputMode: "tap", responseLatencyMs: 1200 });
});

test("a skill with ONLY access-barrier attempts gets no telemetry entry", () => {
  const out = aggregateAttemptTelemetry(
    [attempt("s3", "k1", { result: "correct", inputMode: "tap", clientMs: 900, accessBarrier: { supportKeys: ["aac"] } })],
    skillOf,
  );
  assert.equal(out.has("skill-b"), false);
});

test("runtime verdict rows, ungraded acceptances and other event types are ignored", () => {
  const out = aggregateAttemptTelemetry(
    [
      // An unscored step's verdict row carries the same event type.
      attempt("s1", "k1:verdict", { result: "correct", inputMode: "voice", clientMs: 9000 }),
      attempt("s1", "k2", { result: "accepted", inputMode: "voice", clientMs: 59_000 }),
      attempt("s1", "k3", { result: "recorded", inputMode: "voice", clientMs: 59_000 }),
      { eventType: "answer_correct", stepId: "s1", clientEventId: "k4:verdict", payload: { result: "correct", inputMode: "voice", clientMs: 9000 } },
      attempt("s1", "k5", { result: "correct", inputMode: "type", clientMs: 1500 }),
      // A step no graded outcome maps to a skill.
      attempt("unknown", "k6", { result: "correct", inputMode: "voice", clientMs: 9000 }),
      { eventType: "response_submitted", stepId: null, clientEventId: "k7", payload: { result: "correct", inputMode: "voice", clientMs: 9000 } },
    ],
    skillOf,
  );
  assert.deepEqual(Object.fromEntries(out), { "skill-a": { inputMode: "type", responseLatencyMs: 1500 } });
});

test("an uncaptured latency stays null (never 0); an input mode alone is still recorded", () => {
  const out = aggregateAttemptTelemetry(
    [
      attempt("s1", "k1", { result: "correct", inputMode: "tap", clientMs: null }),
      attempt("s1", "k2", { result: "incorrect", inputMode: "tap", clientMs: 0 }),
      attempt("s3", "k3", { result: "correct", clientMs: 700 }),
    ],
    skillOf,
  );
  assert.deepEqual(out.get("skill-a"), { inputMode: "tap", responseLatencyMs: null });
  assert.deepEqual(out.get("skill-b"), { inputMode: null, responseLatencyMs: 700 });
});

test("the dominant input mode is deterministic: most attempts, ties broken by first use", () => {
  const rows = [
    attempt("s1", "k1", { result: "incorrect", inputMode: "voice", clientMs: 1000 }),
    attempt("s1", "k2", { result: "correct", inputMode: "tap", clientMs: 1000 }),
  ];
  assert.equal(aggregateAttemptTelemetry(rows, skillOf).get("skill-a")?.inputMode, "voice");
  assert.equal(aggregateAttemptTelemetry([...rows, attempt("s2", "k3", { result: "correct", inputMode: "tap" })], skillOf).get("skill-a")?.inputMode, "tap");
});

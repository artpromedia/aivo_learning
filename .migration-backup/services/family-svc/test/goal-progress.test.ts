/**
 * GL-A6-2 — LearnerGoalProgressState producer.
 *
 * Status derivation against the row-explicit improvement direction, channel
 * separation (supported evidence never blends into independent), the closed
 * measure vocabulary as the compliance-proxy guard, honest exclusion of
 * out-of-vocabulary rows, and contract-schema validity of every produced
 * state. Pure unit tests — the producer takes rows, not a database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  computeGoalProgressStates,
  deriveStatus,
  validateMeasurementInput,
  type MeasurementRow,
} from "../src/services/goal-progress.js";
import { CONTRACT_SCHEMAS } from "@aivo/aivo-intelligence-contracts/schema";

function row(over: Partial<MeasurementRow> = {}): MeasurementRow {
  return {
    goalId: "goal-1",
    tenantId: "8c9e6679-7425-40de-944b-e07fc1f90ae7",
    learnerId: "9c9e6679-7425-40de-944b-e07fc1f90ae8",
    domain: "speech",
    measureKind: "frequency",
    value: 3,
    unit: "per-session",
    direction: "increase",
    evidenceChannel: "independent",
    isBaseline: false,
    isTarget: false,
    occurredAt: new Date("2026-08-01T00:00:00Z"),
    ...over,
  };
}

test("deriveStatus: full rule table, both directions", () => {
  assert.equal(deriveStatus({ series: [], direction: "increase" }), "not-started");
  assert.equal(deriveStatus({ series: [2], direction: "increase" }), "emerging");
  assert.equal(deriveStatus({ series: [2], direction: "increase", baseline: 1 }), "progressing");
  assert.equal(deriveStatus({ series: [2, 4], direction: "increase" }), "progressing");
  assert.equal(deriveStatus({ series: [4, 2], direction: "increase" }), "regressing");
  assert.equal(deriveStatus({ series: [2, 5], direction: "increase", target: 5 }), "met");
  assert.equal(deriveStatus({ series: [5, 6], direction: "increase", target: 5 }), "maintained");
  // decrease direction (e.g. latency): lower is better.
  assert.equal(deriveStatus({ series: [9, 7], direction: "decrease" }), "progressing");
  assert.equal(deriveStatus({ series: [7, 9], direction: "decrease" }), "regressing");
  assert.equal(deriveStatus({ series: [9, 4], direction: "decrease", target: 5 }), "met");
  assert.equal(deriveStatus({ series: [5, 4], direction: "decrease", target: 5 }), "maintained");
  // flat series with no baseline/target: emerging, not progressing.
  assert.equal(deriveStatus({ series: [3, 3], direction: "increase" }), "emerging");
});

test("the closed vocabulary rejects compliance proxies and junk", () => {
  const issues = validateMeasurementInput({
    domain: "speech",
    measureKind: "eye-contact",
    value: 1,
    unit: "count",
    direction: "increase",
    evidenceChannel: "independent",
  });
  assert.ok(issues.some((i) => i.startsWith("measureKind:")));
  assert.deepEqual(
    validateMeasurementInput({
      domain: "speech",
      measureKind: "latency",
      value: 12,
      unit: "seconds",
      direction: "decrease",
      evidenceChannel: "supported",
    }),
    [],
  );
});

test("supported and independent evidence produce SEPARATE states", () => {
  const { states } = computeGoalProgressStates(
    [
      row({ value: 2, occurredAt: new Date("2026-08-01T00:00:00Z") }),
      row({ value: 4, occurredAt: new Date("2026-08-02T00:00:00Z") }),
      row({
        value: 6,
        evidenceChannel: "supported",
        occurredAt: new Date("2026-08-03T00:00:00Z"),
      }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 2);
  const independent = states.find((s) => s.evidenceChannel === "independent")!;
  const supported = states.find((s) => s.evidenceChannel === "supported")!;
  assert.equal(independent.current.value, 4);
  assert.equal(independent.status, "progressing");
  // The supported channel's single observation never inflates independent
  // progress; on its own with no baseline it is merely emerging.
  assert.equal(supported.current.value, 6);
  assert.equal(supported.status, "emerging");
});

test("baseline/target rows shape the state and are not observations", () => {
  const { states } = computeGoalProgressStates(
    [
      row({ value: 1, isBaseline: true, occurredAt: new Date("2026-07-01T00:00:00Z") }),
      row({ value: 8, isTarget: true, occurredAt: new Date("2026-07-01T00:00:01Z") }),
      row({ value: 8, occurredAt: new Date("2026-08-05T00:00:00Z") }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 1);
  const state = states[0]!;
  assert.equal(state.status, "met");
  assert.equal(state.baseline?.value, 1);
  assert.equal(state.target?.value, 8);
  assert.equal(state.current.value, 8);
});

test("out-of-vocabulary rows are excluded AND reported, never coerced", () => {
  const { states, excluded } = computeGoalProgressStates(
    [row(), row({ goalId: "goal-bad", domain: "compliance" })],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 1);
  assert.equal(excluded.length, 1);
  assert.ok(excluded[0]!.startsWith("goal-bad:"));
});

test("every produced state validates against the frozen contract schema", () => {
  const { states } = computeGoalProgressStates(
    [
      row({ value: 1, isBaseline: true }),
      row({ value: 5, isTarget: true }),
      row({ value: 2, occurredAt: new Date("2026-08-01T00:00:00Z") }),
      row({ value: 3, occurredAt: new Date("2026-08-02T00:00:00Z") }),
      row({
        value: 4,
        evidenceChannel: "supported",
        occurredAt: new Date("2026-08-03T00:00:00Z"),
      }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.ok(states.length >= 2);
  for (const state of states) {
    const parsed = CONTRACT_SCHEMAS.LearnerGoalProgressState.safeParse(state);
    assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues));
  }
});

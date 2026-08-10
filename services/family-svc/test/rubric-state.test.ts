/**
 * GL-A6-3 — LearnerRubricState producer.
 *
 * The per-dimension level VECTOR is the state (no scalar collapse);
 * supported/independent channels stay separate; a re-score supersedes;
 * internally inconsistent scale rows are excluded AND reported; every
 * produced state validates against the frozen contract schema.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  computeRubricStates,
  validateDimensionInput,
  type RubricDimensionRow,
} from "../src/services/rubric-state.js";
import { CONTRACT_SCHEMAS } from "@aivo/aivo-intelligence-contracts/schema";

const LABELS = ["beginning", "developing", "proficient", "advanced"];

function row(over: Partial<RubricDimensionRow> = {}): RubricDimensionRow {
  return {
    tenantId: "8c9e6679-7425-40de-944b-e07fc1f90ae7",
    learnerId: "9c9e6679-7425-40de-944b-e07fc1f90ae8",
    rubricId: "rub_1",
    artifactId: "art_1",
    dimensionId: "ideas",
    level: 2,
    levelMax: 3,
    scaleLabels: LABELS,
    evidenceChannel: "independent",
    scoredBy: "usr_teacher",
    scoredAt: new Date("2026-08-01T00:00:00Z"),
    ...over,
  };
}

test("validateDimensionInput enforces the scale invariants", () => {
  assert.deepEqual(
    validateDimensionInput({
      dimensionId: "ideas",
      level: 2,
      levelMax: 3,
      scaleLabels: LABELS,
      evidenceChannel: "independent",
    }),
    [],
  );
  const bad = validateDimensionInput({
    dimensionId: "ideas",
    level: 5,
    levelMax: 3,
    scaleLabels: ["a", "b"],
    evidenceChannel: "sideways",
  });
  assert.ok(bad.includes("level: must be <= levelMax"));
  assert.ok(bad.includes("scaleLabels: length must be levelMax + 1"));
  assert.ok(bad.some((i) => i.startsWith("evidenceChannel:")));
});

test("assembles the dimension VECTOR, never a scalar", () => {
  const { states } = computeRubricStates(
    [
      row({ dimensionId: "ideas", level: 2 }),
      row({ dimensionId: "organization", level: 1 }),
      row({ dimensionId: "conventions", level: 3 }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 1);
  const state = states[0]!;
  assert.equal(state.dimensions.length, 3);
  // Sorted, distinct per-dimension levels — no averaging.
  assert.deepEqual(
    state.dimensions.map((d) => [d.dimensionId, d.level]),
    [
      ["conventions", 3],
      ["ideas", 2],
      ["organization", 1],
    ],
  );
});

test("supported and independent channels are separate states", () => {
  const { states } = computeRubricStates(
    [
      row({ dimensionId: "ideas", evidenceChannel: "independent", level: 1 }),
      row({ dimensionId: "ideas", evidenceChannel: "supported", level: 3 }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 2);
  const byChannel = Object.fromEntries(states.map((s) => [s.evidenceChannel, s]));
  assert.equal(byChannel.independent!.dimensions[0]!.level, 1);
  assert.equal(byChannel.supported!.dimensions[0]!.level, 3);
});

test("a re-score supersedes the earlier score for the dimension", () => {
  const { states } = computeRubricStates(
    [
      row({ dimensionId: "ideas", level: 1, scoredAt: new Date("2026-08-01T00:00:00Z") }),
      row({ dimensionId: "ideas", level: 3, scoredAt: new Date("2026-08-05T00:00:00Z") }),
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states.length, 1);
  assert.equal(states[0]!.dimensions[0]!.level, 3);
});

test("inconsistent scale rows are excluded and reported", () => {
  const { states, excluded } = computeRubricStates(
    [
      row({ dimensionId: "ideas", level: 2 }),
      row({ dimensionId: "bad", level: 9, levelMax: 3 }), // level > max
    ],
    "2026-08-10T00:00:00Z",
  );
  assert.equal(states[0]!.dimensions.length, 1);
  assert.equal(excluded.length, 1);
  assert.ok(excluded[0]!.includes("inconsistent scale"));
});

test("every produced state validates against the frozen contract schema", () => {
  const { states } = computeRubricStates(
    [
      row({ dimensionId: "ideas", level: 2 }),
      row({ dimensionId: "organization", level: 1 }),
    ],
    "2026-08-10T00:00:00Z",
  );
  for (const state of states) {
    const parsed = CONTRACT_SCHEMAS.LearnerRubricState.safeParse(state);
    assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues));
  }
});

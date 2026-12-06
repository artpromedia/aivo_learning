import assert from "node:assert/strict";
import test from "node:test";
import {
  CAREGIVER_CONSTRUCT_CROSSWALK,
  COMPARISON_SCALE_LEVELS,
  CROSSWALK_BY_ITEM_ID,
  THERAPY_DISCIPLINE_CANONICAL,
  mapBaselineGradeDeltaToComparisonScale,
  mapInstrumentResponseToComparisonScale,
  roleInstrument,
} from "../dist/index.js";

const ALL_ROLES = ["parent", "caregiver", "teacher", "therapist"];

test("LJ WS2 crosswalk covers every caregiver item with either a consumer or an explicit wire/retire disposition", () => {
  const observedItems = new Map();
  for (const role of ALL_ROLES) {
    for (const section of roleInstrument(role, "Maya")) {
      for (const question of section.questions) {
        const itemId = `${section.key}.${question.id}`;
        const roles = observedItems.get(itemId) ?? [];
        if (!roles.includes(role)) roles.push(role);
        observedItems.set(itemId, roles);
      }
    }
  }

  for (const [itemId, roles] of observedItems.entries()) {
    const entry = CROSSWALK_BY_ITEM_ID.get(itemId);
    assert.ok(entry, `Missing crosswalk entry for caregiver item "${itemId}" (roles: ${roles.join(", ")})`);
    for (const role of roles) {
      assert.ok(
        entry.instruments.includes(role),
        `Crosswalk entry "${itemId}" must include role "${role}"`,
      );
    }
    if (entry.consumer === null) {
      assert.ok(
        entry.disposition === "wire" || entry.disposition === "retire",
        `Caregiver item "${itemId}" has no consumer and must be marked "wire" or "retire"`,
      );
    } else {
      assert.equal(
        entry.disposition,
        "wired",
        `Caregiver item "${itemId}" names consumer "${entry.consumer}" and must have disposition "wired"`,
      );
    }
  }

  assert.equal(
    CAREGIVER_CONSTRUCT_CROSSWALK.length,
    observedItems.size,
    "Crosswalk must contain no stale entries beyond the live role instruments",
  );
});

test("each role has the same closed frustration trigger choices", () => {
  for (const role of ALL_ROLES) {
    const question = roleInstrument(role, "Maya").find((section) => section.key === "attention")
      ?.questions.find((item) => item.id === "REG-04");
    assert.equal(question?.type, "multi");
    assert.deepEqual(question.opts, ["Loud sounds", "Waiting", "Changes in routine", "Too many choices", "Being rushed"]);
  }
});

test("LJ WS2 B-09: Counseling maps to canonical sel instead of other", () => {
  assert.equal(THERAPY_DISCIPLINE_CANONICAL.Counseling, "sel");
});

test("LJ WS2 B-06: shared comparison scale normalizes adult responses and baseline deltas", () => {
  assert.deepEqual([...COMPARISON_SCALE_LEVELS], ["below", "at", "above", "not_sure"]);
  assert.equal(mapInstrumentResponseToComparisonScale("parent", "Below grade level"), "below");
  assert.equal(mapInstrumentResponseToComparisonScale("teacher", "on_grade"), "at");
  assert.equal(mapInstrumentResponseToComparisonScale("therapist", "Above grade level"), "above");
  assert.equal(mapInstrumentResponseToComparisonScale("caregiver", "Not sure"), "not_sure");
  assert.equal(mapInstrumentResponseToComparisonScale("parent", undefined), "not_sure");

  assert.equal(mapBaselineGradeDeltaToComparisonScale(5, 7), "below");
  assert.equal(mapBaselineGradeDeltaToComparisonScale(7, 7), "at");
  assert.equal(mapBaselineGradeDeltaToComparisonScale(8, 7), "above");
  assert.equal(mapBaselineGradeDeltaToComparisonScale(null, 7), "not_sure");
});

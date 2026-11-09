/**
 * Formatter contract for incomplete learner records (AIVO-DR-0021-C §09,
 * handoff §05). These are the exact artifacts run #111 put on a device screen:
 * `Age 0 · Grade Grade 4 · 0-day streak` and the `Mundefined`-style initials:
 * each case here pins the rule that makes that rendering impossible.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatGradeBand, formatAge, initialsFor, displayName, formatStreak, safeText } from "../presentation.ts";

// D9: formatGradeBand no longer returns English. It returns a KEY descriptor
// resolved through the catalog at the render site (learnerMeta.gradeBandText),
// so the words exist in ten locales instead of one hardcoded string. The
// normalization rules below are unchanged; only the carrier moved. This test
// was deliberately rewritten with that redesign (not weakened: every input
// case is still pinned, now to its key shape).
test("grade band normalizes to key descriptors and never double-prefixes", () => {
  assert.deepEqual(formatGradeBand("g35"), { key: "range", params: { from: "3", to: "5" } });
  assert.deepEqual(formatGradeBand("3-5"), { key: "range", params: { from: "3", to: "5" } });
  assert.deepEqual(formatGradeBand("Grade 4"), { key: "single", params: { grade: "4" } });
  assert.deepEqual(formatGradeBand(4), { key: "single", params: { grade: "4" } });
  assert.deepEqual(formatGradeBand("4th"), { key: "single", params: { grade: "4" } });
  assert.deepEqual(formatGradeBand("K"), { key: "kindergarten" });
  assert.equal(formatGradeBand(""), null);
  assert.equal(formatGradeBand(null), null);
  // A previously rendered EN label re-normalizes to the SAME key (the old
  // idempotence guarantee: "Grade Grade 4" artifacts stay impossible).
  assert.deepEqual(formatGradeBand("Grades 3–5"), { key: "range", params: { from: "3", to: "5" } });
  assert.deepEqual(formatGradeBand("Grade Grade 4"), { key: "single", params: { grade: "4" } });
});

test("every accepted grade representation normalizes", () => {
  // The EditLearner picker's canonical codes…
  assert.deepEqual(formatGradeBand("preK"), { key: "preK" });
  assert.deepEqual(formatGradeBand("k2"), { key: "kToTwo" });
  assert.deepEqual(formatGradeBand("g68"), { key: "range", params: { from: "6", to: "8" } });
  assert.deepEqual(formatGradeBand("g912"), { key: "range", params: { from: "9", to: "12" } });
  // …server-side range strings…
  assert.deepEqual(formatGradeBand("6-8"), { key: "range", params: { from: "6", to: "8" } });
  assert.deepEqual(formatGradeBand("9–12"), { key: "range", params: { from: "9", to: "12" } });
  // …and already-human values this build has no key for pass through as sent
  // (honest passthrough, never guessed into a neighbouring key).
  assert.deepEqual(formatGradeBand("Transition"), { key: "asIs", text: "Transition" });
  assert.deepEqual(formatGradeBand("Kindergarten"), { key: "asIs", text: "Kindergarten" });
});

test("age 0 is unknown, not an age", () => {
  assert.equal(formatAge(0), null);
  assert.equal(formatAge(null), null);
  assert.equal(formatAge(undefined), null);
  assert.equal(formatAge(-3), null);
  assert.equal(formatAge(Number.NaN), null);
  assert.equal(formatAge(9), "9");
});

test("initials use present parts only", () => {
  assert.equal(initialsFor("Ada Lovelace"), "AL");
  assert.equal(initialsFor("Prince"), "P"); // single-name learner: ONE letter
  assert.equal(initialsFor("Ada", null), "A");
  assert.equal(initialsFor("Ada", "Lovelace"), "AL");
  assert.equal(initialsFor(undefined), "");
  assert.equal(initialsFor("  "), "");
  // Double spaces must not manufacture `undefined` characters.
  assert.equal(initialsFor("Ada  Lovelace"), "AL");
  assert.equal(initialsFor("Ada Byron Lovelace"), "AB");
});

test("display name never renders an id", () => {
  assert.equal(displayName({ firstName: "Ada" }, "a learner"), "Ada");
  assert.equal(displayName({ firstName: "", lastName: "Lovelace" }, "a learner"), "Lovelace");
  assert.equal(displayName(null, "a learner"), "a learner");
  assert.equal(displayName({ firstName: "  " }, "a learner"), "a learner");
});

test("zero streak differs from unknown streak", () => {
  assert.equal(formatStreak(0, false), 0); // real zero renders
  assert.equal(formatStreak(0, true), null); // failed read renders no chip
  assert.equal(formatStreak(undefined, false), null);
  assert.equal(formatStreak(7, false), 7);
});

test("safeText scrubs stringified nullish", () => {
  assert.equal(safeText(undefined), "");
  assert.equal(safeText(null), "");
  assert.equal(safeText("undefined"), "");
  assert.equal(safeText("null"), "");
  assert.equal(safeText("NaN"), "");
  assert.equal(safeText(0), "0");
  assert.equal(safeText("Ada"), "Ada");
});

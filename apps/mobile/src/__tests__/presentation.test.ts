/**
 * Formatter contract for incomplete learner records (AIVO-DR-0021-C §09,
 * handoff §05). These are the exact artifacts run #111 put on a device screen:
 * `Age 0 · Grade Grade 4 · 0-day streak` and the `Mundefined`-style initials —
 * each case here pins the rule that makes that rendering impossible.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatGradeBand, formatAge, initialsFor, displayName, formatStreak, safeText } from "../presentation.ts";

test("grade band is idempotent and never double-prefixed", () => {
  assert.equal(formatGradeBand("g35"), "Grades 3–5");
  assert.equal(formatGradeBand("3-5"), "Grades 3–5");
  assert.equal(formatGradeBand("Grade 4"), "Grade 4");
  assert.equal(formatGradeBand(4), "Grade 4");
  assert.equal(formatGradeBand("4th"), "Grade 4");
  assert.equal(formatGradeBand("K"), "Kindergarten");
  assert.equal(formatGradeBand(""), null);
  assert.equal(formatGradeBand(null), null);
  assert.equal(formatGradeBand(formatGradeBand("g35")!), "Grades 3–5");
});

test("every accepted grade representation normalizes", () => {
  // The EditLearner picker's canonical codes…
  assert.equal(formatGradeBand("preK"), "Pre-K");
  assert.equal(formatGradeBand("k2"), "Grades K–2");
  assert.equal(formatGradeBand("g68"), "Grades 6–8");
  assert.equal(formatGradeBand("g912"), "Grades 9–12");
  // …server-side range strings…
  assert.equal(formatGradeBand("6-8"), "Grades 6–8");
  assert.equal(formatGradeBand("9–12"), "Grades 9–12");
  // …and already-human values stay untouched (idempotence over the whole set).
  assert.equal(formatGradeBand("Transition"), "Transition");
  assert.equal(formatGradeBand("Grades 3–5"), "Grades 3–5");
  assert.equal(formatGradeBand("Kindergarten"), "Kindergarten");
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

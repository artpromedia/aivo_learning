import { test } from "node:test";
import assert from "node:assert/strict";
import { skillIdsInStrand } from "../src/services/applied-variations.js";
import { functioningLevelSupports } from "../src/services/generation-learner-context.js";

test("D-08 narrower_scope: a standard-code strand selects only that strand's math skills", () => {
  const ids = skillIdsInStrand("math", "NF");
  assert.ok(ids.size > 0, "expected fraction skills in the math graphs");
  for (const id of ids) assert.ok(id.split(".").some((p) => p.toLowerCase() === "nf"), id);
});

test("D-08 narrower_scope: matching ignores case and punctuation", () => {
  assert.deepEqual([...skillIdsInStrand("math", " nf ")].sort(), [...skillIdsInStrand("math", "NF")].sort());
});

test("D-08 narrower_scope: an unknown strand selects nothing, so the walk is unchanged", () => {
  assert.equal(skillIdsInStrand("math", "no-such-strand").size, 0);
  assert.equal(skillIdsInStrand("math", "   ").size, 0);
});

test("S13 studio: a non-standard functioning level becomes one support line; STANDARD adds none", () => {
  assert.deepEqual(functioningLevelSupports("STANDARD"), []);
  assert.deepEqual(functioningLevelSupports(undefined), []);
  const [line] = functioningLevelSupports("NON_VERBAL");
  assert.match(line!, /NON_VERBAL/);
});

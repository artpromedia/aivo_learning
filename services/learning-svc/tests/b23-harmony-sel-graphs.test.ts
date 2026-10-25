/**
 * B23 C3 (coverage-reality gap 3): Harmony's lesson-shell registry subject
 * "Feelings & SEL" must resolve to the SEL skill graphs, so its planner
 * contract gets a real target like every other tutor (it then fails
 * objective binding until SEL templates land — that is the honest state,
 * not a missing contract).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { graphsForSubject } from "../src/services/skill-sequencer.js";

test("graphsForSubject('Feelings & SEL') returns the SEL graphs", () => {
  const graphs = graphsForSubject("Feelings & SEL");
  const ids = graphs.map((g) => g.id);
  assert.ok(graphs.length > 0, "Harmony resolved zero graphs");
  for (const expected of ["casel-sel-k2", "casel-sel-3-12", "sel-k12-depth"]) {
    assert.ok(ids.includes(expected), `missing ${expected} in ${ids.join(",")}`);
  }
  const skills = graphs.flatMap((g) => g.skills);
  assert.ok(skills.length >= 20, `expected the SEL skill inventory, got ${skills.length}`);
});

test("the raw 'sel' subject and Harmony's registry subject resolve to the same graphs", () => {
  const viaRegistrySubject = graphsForSubject("Feelings & SEL").map((g) => g.id).sort();
  const viaRawKey = graphsForSubject("sel").map((g) => g.id).sort();
  assert.deepEqual(viaRegistrySubject, viaRawKey);
});

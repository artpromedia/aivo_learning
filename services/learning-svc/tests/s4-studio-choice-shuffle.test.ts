/**
 * S4 — Studio `mark` and `order` options are served in a learner-seeded order,
 * never in the authored (key-first) order.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shuffleStudioDelivery } from "../src/services/studio-choice-shuffle.js";

const step = (tool: string, labels: string[]) => ({
  occurrenceId: "occ-1",
  studio: { tool, options: labels.map((label, i) => ({ id: `o${i}`, label })) },
});
const ids = (s: ReturnType<typeof step>) => s.studio.options.map((o) => o.id);

test("mark and order options never go out in authored order, and keep every option", () => {
  for (const tool of ["mark", "order"]) {
    for (let i = 0; i < 40; i++) {
      const served = shuffleStudioDelivery(step(tool, ["a", "b", "c"]), { learnerId: `l${i}`, attempt: "gen-1" });
      assert.notDeepEqual(ids(served), ["o0", "o1", "o2"]);
      assert.deepEqual([...ids(served)].sort(), ["o0", "o1", "o2"]);
    }
  }
});

test("the order is stable for one learner and generation", () => {
  const seed = { learnerId: "l1", attempt: "gen-1" };
  assert.deepEqual(ids(shuffleStudioDelivery(step("mark", ["a", "b", "c", "d"]), seed)), ids(shuffleStudioDelivery(step("mark", ["a", "b", "c", "d"]), seed)));
});

test("positional labels, other tools and single options keep their order", () => {
  const seed = { learnerId: "l1", attempt: "gen-1" };
  assert.deepEqual(ids(shuffleStudioDelivery(step("mark", ["a", "b", "all of the above"]), seed)), ["o0", "o1", "o2"]);
  assert.deepEqual(ids(shuffleStudioDelivery(step("compose", ["a", "b"]), seed)), ["o0", "o1"]);
  assert.deepEqual(ids(shuffleStudioDelivery(step("mark", ["a"]), seed)), ["o0"]);
});

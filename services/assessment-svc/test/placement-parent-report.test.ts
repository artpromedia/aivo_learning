/**
 * J4 — the baseline finalize carries the parent report's academic comfort on
 * the placement consent request so recommendation-svc can compare it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { placementParentReport } from "../src/services/canonical-assessment.js";

test("placementParentReport reads reported comfort from legacy and canonical rows", () => {
  const legacy = placementParentReport({
    id: "pa1",
    submitterRelationship: "parent",
    responses: { "comfort.math_comfort": "new", "comfort.reading_comfort": "ongrade" },
  });
  assert.deepEqual(legacy, { assessmentId: "pa1", submitterRelationship: "parent", comfort: { reading: "ongrade", math: "new" } });

  const canonical = placementParentReport({
    id: "pa2",
    responses: { schemaVersion: "1", sections: { math: { comfort: "advanced" } } } as never,
  });
  assert.deepEqual(canonical?.comfort, { math: "advanced" });
  assert.equal(canonical?.submitterRelationship, null);

  assert.equal(placementParentReport({ id: "pa3", responses: {} }), null);
});

/**
 * D-I: the access-barrier recommendation proposes the accommodation token
 * `response_mode_flexibility`. Once approved it must keep its instructional
 * meaning in the tutor's canonical vocabulary ("Other ways to answer"),
 * never fall through to unmapped free text.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveAccommodations } from "../src/agent/adaptive-state.js";

describe("tutor accommodation vocabulary — response_mode_flexibility (D-I)", () => {
  it("maps the recommendation token and its free-text forms to alternative_response", () => {
    for (const raw of ["response_mode_flexibility", "Response mode flexibility", "Flexible response options"]) {
      const out = resolveAccommodations([raw]);
      assert.deepEqual(
        out.entries.map((e) => e.code),
        ["alternative_response"],
        `${raw} → alternative_response`,
      );
      assert.equal(out.entries[0]!.label, "Other ways to answer");
      assert.deepEqual(out.freeText, []);
      assert.deepEqual(out.unresolved, []);
    }
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { studioEnvelopeGateMeasured, unifiedEnvelopeGatesEnabled } from "../src/services/served-lesson-gate.js";

test("STU-04: the studio envelope gate measure flag is off unless set, and independent of the unified gates", () => {
  assert.equal(studioEnvelopeGateMeasured({}), false);
  assert.equal(studioEnvelopeGateMeasured({ AIVO_STUDIO_ENVELOPE_GATE_MEASURE: "on" }), true);
  assert.equal(studioEnvelopeGateMeasured({ AIVO_STUDIO_ENVELOPE_GATE_MEASURE: "false" }), false);
  assert.equal(unifiedEnvelopeGatesEnabled({ AIVO_STUDIO_ENVELOPE_GATE_MEASURE: "on" }), false, "measuring never enforces");
});

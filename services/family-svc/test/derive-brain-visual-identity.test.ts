/** J4: the brain profile carries brain-svc's visual_identity so the visual reflects the child's data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveBrainProfile } from "../src/lib/derive-brain-profile.js";

test("brain profile passes through a valid visual_identity", () => {
  const p = deriveBrainProfile("l1", {
    brainState: {
      approvalStatus: "approved",
      visualIdentity: { primaryHue: "#10B981", secondaryHues: ["#7C3AED", "nope"], pulseRate: 1.1, growthParticles: [] },
    },
  });
  assert.deepEqual(p.visualIdentity, { primaryHue: "#10B981", secondaryHues: ["#7C3AED"], pulseRate: 1.1 });
});

test("no visual_identity before the brain is built, or when it is empty", () => {
  assert.equal(deriveBrainProfile("l1", {}).visualIdentity, undefined);
  assert.equal(deriveBrainProfile("l1", { brainState: { visualIdentity: {} } }).visualIdentity, undefined);
});

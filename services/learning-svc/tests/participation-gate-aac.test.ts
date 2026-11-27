import assert from "node:assert/strict";
import { test } from "node:test";

import { AUTHORED_LEGACY_ADVISORY, participationGateCheck } from "../src/services/participation-gate.js";

const mcq = (id: string, stage: string, n = 2) => ({
  id,
  stage,
  kind: "mcq",
  prompt: "Pick one",
  hints: [],
  choices: Array.from({ length: n }, (_, i) => ({ t: `c${i}`, ...(i === 0 ? { correct: true } : {}) })),
});
const aacPlan = {
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    { id: "s2", stage: "learn", kind: "teach", prompt: "Look.", hints: [] },
    mcq("s3", "guided"),
    mcq("s4", "practice"),
    mcq("s5", "show"),
  ],
} as never;

test("an AAC/switch plan of symbol selections is participation, not a 40% production failure", () => {
  const standard = participationGateCheck(aacPlan);
  assert.equal(standard.status, "failed");
  const aac = participationGateCheck(aacPlan, { aacFirst: true });
  assert.equal(aac.status, "passed", aac.note);
  assert.match(aac.note!, /AAC\/switch/);
});

test("AAC still keeps the pacing rule and the 2-option minimum", () => {
  const oneOption = { steps: [mcq("s3", "guided", 1), mcq("s4", "practice")] } as never;
  assert.match(participationGateCheck(oneOption, { aacFirst: true }).note!, /1 options \(minimum 2\)/);
  const passiveRun = {
    steps: [
      { id: "s1", stage: "learn", kind: "teach", prompt: "a", hints: [] },
      { id: "s2", stage: "learn", kind: "story", prompt: "b", hints: [] },
      mcq("s3", "practice"),
    ],
  } as never;
  assert.match(participationGateCheck(passiveRun, { aacFirst: true }).note!, /passive steps/);
});

test("legacy authored content: the ratio rules are advisory and stamped, pacing and the choice minimum still block", () => {
  const mcqOnly = {
    steps: [
      { id: "s1", stage: "learn", kind: "teach", prompt: "Look.", hints: [] },
      mcq("s3", "guided", 3),
      mcq("s4", "practice", 3),
      mcq("s5", "show", 3),
    ],
  } as never;
  assert.equal(participationGateCheck(mcqOnly).status, "failed");
  const authored = participationGateCheck(mcqOnly, { authoredLegacy: true });
  assert.equal(authored.status, "passed");
  assert.ok(authored.note!.startsWith(AUTHORED_LEGACY_ADVISORY), authored.note);
  assert.match(authored.note!, /below 40%/);
  const twoOptions = { steps: [mcq("s3", "guided", 2), mcq("s4", "practice")] } as never;
  const blocked = participationGateCheck(twoOptions, { authoredLegacy: true });
  assert.equal(blocked.status, "failed");
  assert.match(blocked.note!, /2 options \(minimum 3\)/);
});

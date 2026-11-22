import { test } from "node:test";
import assert from "node:assert/strict";
import { caseLabels, checkKLesson, kInteractionOf, loadWitnessed, registryKeys, unionMembers, validateObjective } from "../objective-delivery-validation.mjs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const FACTS = { stepKinds: ["mcq", "teach"], bandKinds: ["fracline"], kInteractions: ["drag_drop", "multiple_choice", "narration", "tap"], observerSurface: true };
const row = (over = {}) => ({
  id: "u.math.x",
  subject: "math",
  grade: "K",
  tutor: "nova",
  skills: [{ id: "aivo.math.k.x" }],
  loop: { activityTypes: ["match", "multiple_choice"] },
  delivery: { paths: [{ route: "k_lesson_session", eligibleToServe: true, inventory: [] }, { route: "tutor_agent_plan", eligibleToServe: true, inventory: [] }] },
  ...over,
});

test("kindergarten projection mirrors tutor-svc kInteractionOf, with the silent fallback made visible", () => {
  assert.equal(kInteractionOf("match"), "drag_drop");
  assert.equal(kInteractionOf("video"), "narration");
  assert.equal(kInteractionOf("sort_bins"), null);
});

test("a kindergarten objective with only narration has no learner action", () => {
  assert.deepEqual(checkKLesson(row({ loop: { activityTypes: ["narration", "video"] } }), FACTS), ["no_learner_action"]);
  assert.deepEqual(checkKLesson(row({ loop: { activityTypes: ["sort_bins", "tap"] } }), FACTS), ["k_type_falls_back_to_narration:sort_bins"]);
  // A platform whose kindergarten renderer lacks an interaction is a gap for that platform.
  assert.deepEqual(checkKLesson(row({ loop: { activityTypes: ["draw"] } }), FACTS), ["k_interaction_unrendered:draw"]);
});

test("an objective reachable only through the agentic tutor is model_required, never validated", () => {
  const o = validateObjective(row({ delivery: { paths: [{ route: "tutor_agent_plan", eligibleToServe: true, inventory: [] }] } }), { byPlatform: { web: FACTS, ios: FACTS, android: FACTS } }, null, new Map(), undefined);
  for (const p of ["web", "ios", "android"]) assert.equal(o.platforms[p].staticStatus, "model_required");
});

test("a validated objective is not witnessed without a passed receipt", () => {
  const o = validateObjective(row(), { byPlatform: { web: FACTS, ios: FACTS, android: FACTS } }, null, new Map(), undefined);
  assert.equal(o.platforms.web.staticStatus, "validated");
  assert.equal(o.platforms.web.witnessed, false);
});

test("receipts: only a passed, complete receipt marks an objective witnessed on its platform", () => {
  const dir = mkdtempSync(join(tmpdir(), "odv-"));
  writeFileSync(join(dir, "a.json"), JSON.stringify([
    { schema: "aivo.client-journey-receipt/1", platform: "web", cellId: "math:K", outcome: "passed", deliveredObjective: "u.math.x", taskId: "t", completionReceiptId: "c", environment: "staging", evidenceLink: "e" },
    { schema: "aivo.client-journey-receipt/1", platform: "ios", cellId: "math:K", outcome: "failed", deliveredObjective: "u.math.x" },
  ]));
  const { witnessed, receiptCount } = loadWitnessed(dir);
  assert.equal(receiptCount, 2);
  assert.deepEqual([...witnessed.get("u.math.x")], ["web"]);
});

test("source parsers read registries, dispatch cases and unions", () => {
  assert.deepEqual(registryKeys("const R: X = {\n  a: (p) => <A {...p} />,\n  bee: (p) => ({ nested: 1 }),\n};", "R"), ["a", "bee"]);
  assert.deepEqual(caseLabels('switch (k) { case "mcq": case "teach": break; }'), ["mcq", "teach"]);
  assert.deepEqual(unionMembers('export type K = "tap" | "draw";', "K"), ["draw", "tap"]);
});

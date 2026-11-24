import { test } from "node:test";
import assert from "node:assert/strict";
import { caseLabels, checkKLesson, kInteractionOf, loadWitnessed, registryKeys, unionMembers, validateObjective } from "../objective-delivery-validation.mjs";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { KEY, NOW, makeCandidate, makeJourney, makeRows, signedExport } from "./journey-evidence.fixture.mjs";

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

test("receipts: only a passed receipt the journey verifier accepts marks an objective witnessed on its platform", () => {
  const dir = mkdtempSync(join(tmpdir(), "odv-"));
  const web = makeJourney({ platform: "web" });
  const ios = makeJourney({ platform: "ios", outcome: "failed" });
  const android = makeJourney({ platform: "android" });
  android.receipt.client.build = "a build that is not the candidate's";
  // A /1 receipt asserts a pass with no candidate binding or server evidence.
  const legacy = { schema: "aivo.client-journey-receipt/1", platform: "web", cellId: "reading:K", outcome: "passed", deliveredObjective: "obj.reading.K.a", taskId: "t", completionReceiptId: "c", environment: "staging", evidenceLink: "e" };
  writeFileSync(join(dir, "a.json"), JSON.stringify([web.receipt, ios.receipt, android.receipt, legacy]));
  const verification = {
    platformRows: makeRows(),
    candidate: makeCandidate(),
    serverEvidence: signedExport([web.session, ios.session, android.session]),
    serverEvidenceKey: KEY,
    now: NOW,
  };
  const verified = loadWitnessed(dir, verification);
  assert.equal(verified.receiptCount, 4);
  assert.deepEqual([...verified.witnessed].map(([objective, platforms]) => [objective, [...platforms]]), [["obj.math.1.a", ["web"]]]);
  // Without a signed export the same receipts cannot be verified, and with no candidate at all nothing is checked: neither witnesses anything.
  assert.equal(loadWitnessed(dir, { ...verification, serverEvidence: null }).witnessed.size, 0);
  const unverified = loadWitnessed(dir);
  assert.equal(unverified.receiptCount, 4);
  assert.equal(unverified.witnessed.size, 0);
  writeFileSync(join(dir, "b.json"), JSON.stringify({ schema: "aivo.something-else/1", platform: "web" }));
  assert.throws(() => loadWitnessed(dir), /b\.json: unsupported receipt schema/);
});

test("source parsers read registries, dispatch cases and unions", () => {
  assert.deepEqual(registryKeys("const R: X = {\n  a: (p) => <A {...p} />,\n  bee: (p) => ({ nested: 1 }),\n};", "R"), ["a", "bee"]);
  assert.deepEqual(caseLabels('switch (k) { case "mcq": case "teach": break; }'), ["mcq", "teach"]);
  assert.deepEqual(unionMembers('export type K = "tap" | "draw";', "K"), ["draw", "tap"]);
});

test("the Grade 1 body-outline objective is statically bound on every platform through its own lesson, and witnessed on none", () => {
  const shard = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../docs/curriculum/k12-7/objective-delivery-validation/social.json"), "utf8"));
  const o = shard.objectives.find((x) => x.id === "u.social.aivo.self-awareness.1.body-outline-feelings");
  assert.deepEqual(o.modelFreeRoutes, ["lesson_shell_prepare"]);
  for (const p of ["web", "ios", "android"]) {
    assert.deepEqual(o.platforms[p], { staticStatus: "validated", route: "lesson_shell_prepare", item: "harmony.body-clues-outline.v1", gaps: [], witnessed: false }, p);
  }
});

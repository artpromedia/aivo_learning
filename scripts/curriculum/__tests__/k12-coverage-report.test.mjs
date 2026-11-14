/**
 * B08 — the layered coverage record's instruction and scoring classifiers
 * are pure; these cases plant each way a layer could be credited by proxy
 * and prove the classifier refuses:
 *   - a pack loop that binds only at SUPPORTED (no STANDARD loop) is not
 *     instruction;
 *   - PreK is never credited through a K-2 template or a K-group pack
 *     (named fallback, binding "none");
 *   - template and pack credits are DISTINCT values, never merged into a
 *     boolean;
 *   - a self-report exit ticket (no correct choice) is not a graded step and
 *     cannot stand in for scoring, while a keyed step counts once.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { instructionLayerFor, templateFacets, LAYERS } from "../k12-coverage-report.mjs";

const loop = (over = {}) => ({
  packId: "math-prek-fall-2026",
  skillId: "k12w5.prek.math.subitize-to-three",
  plannerLoopLevels: ["STANDARD", "SUPPORTED"],
  plannerStandard: "bound",
  packGradeBand: "PRE_K",
  exactGrade: true,
  ...over,
});
const template = (id, gradeBand = "K-2") => ({ id, gradeBand });

test("the record has ten distinct layers in reporting order", () => {
  assert.deepEqual(LAYERS, [
    "catalogue", "skill", "prerequisites", "instruction", "items",
    "renderer", "scoring", "reviewed", "runtime", "quality",
  ]);
});

test("template-only and pack-only bindings are distinct values; both present is its own value", () => {
  const t = instructionLayerFor({ grade: "3", templates: [template("nova.fractions.v1", "3")], packLoops: [] });
  assert.equal(t.binding, "template");
  assert.equal(t.complete, true);
  assert.deepEqual(t.templateIds, ["nova.fractions.v1"]);
  assert.deepEqual(t.packLoops, []);

  const p = instructionLayerFor({ grade: "3", templates: [], packLoops: [loop({ packGradeBand: "3", packId: "math-3-fall-2026" })] });
  assert.equal(p.binding, "pack_bound");
  assert.equal(p.complete, true);
  assert.deepEqual(p.templateIds, []);
  assert.equal(p.packLoops[0].packId, "math-3-fall-2026");

  const both = instructionLayerFor({ grade: "3", templates: [template("nova.fractions.v1", "3")], packLoops: [loop({ packGradeBand: "3" })] });
  assert.equal(both.binding, "template_and_pack");
});

test("a bound pack without a STANDARD planner loop is not instruction (reason names the planner verdict)", () => {
  const layer = instructionLayerFor({
    grade: "6",
    templates: [],
    packLoops: [loop({ packGradeBand: "6", plannerLoopLevels: ["SUPPORTED"], plannerStandard: "no_usable_content", packId: "life-skills-6-plus" })],
  });
  assert.equal(layer.binding, "none");
  assert.equal(layer.complete, false);
  assert.match(layer.reason, /life-skills-6-plus:no_usable_content/);
});

test("PreK is never credited through a K-2 template or a K-group pack", () => {
  const viaTemplate = instructionLayerFor({ grade: "PreK", templates: [template("nova.k2-entry.v1", "K-2")], packLoops: [] });
  assert.equal(viaTemplate.binding, "none");
  assert.equal(viaTemplate.complete, false);
  assert.deepEqual(viaTemplate.fallbackOnly, ["template_k_fallback"]);

  const viaKPack = instructionLayerFor({
    grade: "PreK",
    templates: [],
    packLoops: [loop({ packGradeBand: "K", exactGrade: false, packId: "math-k-fall-2026" })],
  });
  assert.equal(viaKPack.binding, "none");
  assert.deepEqual(viaKPack.fallbackOnly, ["pack_k_fallback"]);
  assert.match(viaKPack.reason, /no PRE_K-labelled pack/);

  const exact = instructionLayerFor({ grade: "PreK", templates: [template("nova.k2-entry.v1", "K-2")], packLoops: [loop()] });
  assert.equal(exact.binding, "pack_bound", "a PRE_K-labelled pack loop credits PreK; the K-2 template is named as fallback only");
  assert.deepEqual(exact.templateIds, []);
  assert.deepEqual(exact.fallbackOnly, ["template_k_fallback"]);
});

test("a self-report exit ticket is not a graded step and cannot stand in for scoring", () => {
  const isScoredKind = (kind) => ["mcq", "guided", "order", "speak", "exit", "manipulate"].includes(kind);
  const isGradedStep = (step) => !(step.kind === "exit" && !(step.choices ?? []).some((c) => c.correct));
  const shell = { scoringMode: "standard" };
  const selfReportOnly = templateFacets(
    { lesson: { steps: [{ id: "w", kind: "welcome" }, { id: "x", kind: "exit", choices: [{ t: "Calmer" }, { t: "The same" }] }] } },
    { isGradedStep, isScoredKind, shell },
  );
  assert.equal(selfReportOnly.gradedSteps, 0);
  assert.equal(selfReportOnly.selfReportSteps, 1);
  assert.equal(selfReportOnly.keyedSteps, 0);

  const keyed = templateFacets(
    { lesson: { steps: [
      { id: "m", kind: "mcq", choices: [{ t: "2/4", correct: true }, { t: "1/3" }] },
      { id: "o", kind: "order", answer: [1, 0, 2] },
      { id: "x", kind: "exit", choices: [{ t: "Calmer" }] },
    ] } },
    { isGradedStep, isScoredKind, shell },
  );
  assert.equal(keyed.gradedSteps, 2);
  assert.equal(keyed.keyedSteps, 2);
  assert.equal(keyed.selfReportSteps, 1);
  assert.deepEqual(keyed.modes, ["exit", "mcq", "order"]);

  const unkeyed = templateFacets(
    { lesson: { steps: [{ id: "m", kind: "mcq", choices: [{ t: "a" }, { t: "b" }] }] } },
    { isGradedStep, isScoredKind, shell },
  );
  assert.equal(unkeyed.gradedSteps, 1, "an mcq without a correct choice is still graded by kind");
  assert.equal(unkeyed.keyedSteps, 0, "…but carries no key, so the scoring layer must fail it");
});

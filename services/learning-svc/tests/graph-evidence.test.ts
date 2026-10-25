/**
 * BX01 — graph-skill evidence keying (pure resolution rules).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveGraphEvidenceKeying } from "../src/services/graph-evidence.js";
import { getTemplateById } from "@aivo/lesson-shell";

const LESSON = {
  title: "t", objective: "o", why: "w", already: [], byEnd: "b",
  skillCode: "3.NF.d",
  steps: [
    { id: "s1", stage: "practice", kind: "mcq", prompt: "p", hints: [] },
    { id: "s2", stage: "practice", kind: "mcq", prompt: "p", hints: [], constructId: "ccss-math.2.NF.bridge", objectiveRole: "bridge" },
    { id: "s3", stage: "reflect", kind: "reflect", prompt: "p", hints: [] },
  ],
  nextUp: "n", homeworkTie: null,
} as never;

test("keys outcomes on the template's primary graph skill; bridge steps key their own constructId", () => {
  const k = resolveGraphEvidenceKeying({
    lesson: LESSON,
    templateId: "x.custom.v1",
    graphSkillIds: ["ccss-math.3.NF.A.1"],
    evidenceRole: "graph",
  });
  assert.equal(k.practiceOnly, false);
  assert.equal(k.primaryGraphSkillId, "ccss-math.3.NF.A.1");
  assert.equal(k.keyOf({ stepId: "s1", skillCode: "3.NF.d" }), "ccss-math.3.NF.A.1");
  assert.equal(k.keyOf({ stepId: "s2", skillCode: "3.NF.d" }), "ccss-math.2.NF.bridge");
  assert.deepEqual(k.masteryAfterKeys, ["ccss-math.3.NF.A.1"]);
});

test("practice_only emits no graph keys and keeps legacy display keying", () => {
  const k = resolveGraphEvidenceKeying({
    lesson: LESSON,
    templateId: "homework.guided-support.v2",
    graphSkillIds: [],
    evidenceRole: "practice_only",
  });
  assert.equal(k.practiceOnly, true);
  assert.equal(k.primaryGraphSkillId, null);
  assert.deepEqual(k.graphSkillIds, []);
  assert.equal(k.keyOf({ stepId: "s1", skillCode: "HW.x" }), "HW.x");
  assert.deepEqual(k.masteryAfterKeys, ["3.NF.d"]);
});

test("a pre-BX01 session (no persisted fields) falls back to the template registry", () => {
  const nova = getTemplateById("nova.comparing-fractions.v1");
  assert.ok(nova?.graphSkillIds?.length);
  const k = resolveGraphEvidenceKeying({
    lesson: LESSON,
    templateId: "nova.comparing-fractions.v1",
    // persisted fields absent (session prepared before BX01)
  });
  assert.equal(k.primaryGraphSkillId, nova!.graphSkillIds![0]);
});

test("no annotation anywhere → legacy display keying survives byte-identically", () => {
  const k = resolveGraphEvidenceKeying({ lesson: LESSON, templateId: "gen-nova-x-g3-d3" });
  assert.equal(k.practiceOnly, false);
  assert.equal(k.keyOf({ stepId: "s1", skillCode: "" }), "3.NF.d");
  assert.equal(k.keyOf({ stepId: "s1", skillCode: "custom" }), "custom");
  assert.deepEqual(k.masteryAfterKeys, ["3.NF.d"]);
});

test("homework registry fallback marks practice_only", () => {
  const k = resolveGraphEvidenceKeying({ lesson: LESSON, templateId: "homework.guided-support.v2" });
  assert.equal(k.practiceOnly, true);
});

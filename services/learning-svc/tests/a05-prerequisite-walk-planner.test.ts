/**
 * A05 / J3 (Child-Profile Adaptive Teaching pack, Oct 2026): broad placement
 * must not mask an earlier concept gap.
 *
 *   - a below-window prerequisite is only PROVISIONALLY satisfied: gap
 *     evidence on it blocks the dependent skill, and the decision record
 *     says the assumption was made;
 *   - a prerequisite id missing from every graph is unresolved, never met;
 *   - the planner walks ancestors on evidence of need — including below the
 *     reported band — bridges foundations first, records the full frontier
 *     with return paths, and terminates on cycles.
 *
 * Synthetic learner only; graph ids are the real seed ids or the cells
 * bundle overlay (draft, pending review).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideNextSkill, graphsForSubject } from "../src/services/skill-sequencer.js";
import { planAdaptiveLesson, walkGraphFor } from "../src/services/adaptive-lesson-planner.js";
import { SCIENCE_CELLS_BUNDLE } from "../src/services/concepts/science-cells-bundle.js";

const BASE = {
  learnerId: "synthetic-learner-1",
  tenantId: "synthetic-tenant-1",
  tutorSlug: "spark",
  subject: "Science",
  learnerGradeLevel: "7",
  functioningLevel: "STANDARD",
  activeAccommodations: [] as string[],
  scaffoldLevels: null,
  masteredSkillIds: new Set<string>(),
  recentSkillIds: new Set<string>(),
};

const cellsConcept = {
  conceptId: SCIENCE_CELLS_BUNDLE.conceptId,
  label: "Plant and animal cells",
  bundleId: SCIENCE_CELLS_BUNDLE.bundleId,
  skill: (() => {
    const n = SCIENCE_CELLS_BUNDLE.overlayNodes.find((x) => x.id === SCIENCE_CELLS_BUNDLE.targetSkillId)!;
    return { id: n.id, title: n.title, gradeBand: n.gradeBand, prerequisites: n.prerequisites, standardCode: null };
  })(),
  overlayNodes: SCIENCE_CELLS_BUNDLE.overlayNodes,
  overlayEdges: SCIENCE_CELLS_BUNDLE.overlayEdges,
};

test("sequencer: a below-window prerequisite with gap evidence blocks its dependent skill", () => {
  const all = graphsForSubject("Science").flatMap((g) => g.skills);
  const dependent = all.find((s) => s.id === "ngss.MS-LS1-1.g6")!;
  assert.deepEqual(dependent.prerequisites, ["ngss.3-LS1-1"]);
  const base = { subject: "Science", deliveryLevel: "5", gradeTarget: "7", masteredSkillIds: new Set<string>() };
  const assumed = decideNextSkill(base);
  const withGap = decideNextSkill({ ...base, gapSkillIds: new Set(["ngss.3-LS1-1"]) });
  const assumedIds = assumed.candidates.map((c) => c.skillId);
  if (assumedIds.includes(dependent.id)) {
    const c = assumed.candidates.find((x) => x.skillId === dependent.id)!;
    assert.ok(c.reasonCodes.includes("prerequisite-assumed-provisional"), "the band assumption is recorded on the candidate");
  }
  assert.ok(!withGap.candidates.some((c) => c.skillId === dependent.id), "gap evidence overturns the band assumption");
  assert.ok((withGap.excludedCounts["prerequisite-gap-evidence"] ?? 0) >= 1);
});

test("planner J1/J3: a reported grade-5 band does not hide a missing earlier building block", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "7", delivery_level: "5" },
    conceptTarget: cellsConcept,
    prerequisiteEvidence: new Map([
      ["ngss.MS-LS1-1.g6", "gap"],
      ["aivo.sci.living-things", "gap"],
      ["aivo.sci.structure-function", "met"],
      ["aivo.sci.boundary-idea", "met"],
    ]),
  });
  assert.ok(plan && plan.prerequisiteWalk);
  assert.equal(plan.skill?.skillId, SCIENCE_CELLS_BUNDLE.targetSkillId);
  assert.deepEqual(plan.skillDecision.selectionReasonCodes.slice(0, 1), ["concept-request-target"]);
  const walk = plan.prerequisiteWalk!;
  assert.equal(walk.status, "teach_prerequisite");
  // Grade-1 "what makes something alive" sits far below the reported band,
  // yet the gap chain reaches it and it is taught FIRST.
  const teach = walk.frontier.filter((f) => f.action === "teach").map((f) => f.skillId);
  assert.equal(teach[0], "aivo.sci.living-things");
  assert.ok(teach.includes("ngss.MS-LS1-1.g6"));
  assert.deepEqual(walk.frontier[0]!.returnPath.at(-1), SCIENCE_CELLS_BUNDLE.targetSkillId, "every frontier item climbs back to cells");
  assert.equal(plan.prerequisiteBridge[0]!.skillId, "aivo.sci.living-things");
  assert.ok(plan.prerequisiteBridge.length <= 2, "a bridge inside the lesson, not a detour");
  // The objective is preserved: the concept target, labelled as a supplemental goal.
  assert.match(plan.explanations[0]!.decision, /concept request/);
});

test("planner: no gap evidence and the concept's prerequisites unknown → nearest prerequisites are checked, not assumed", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "7", delivery_level: "5" },
    conceptTarget: cellsConcept,
  });
  const walk = plan!.prerequisiteWalk!;
  assert.equal(walk.status, "diagnose");
  assert.ok(walk.frontier.every((f) => f.action === "probe"));
  // In-band (grade 6) before below-band (grades 3/4) at the same depth.
  assert.equal(walk.frontier[0]!.skillId, "ngss.MS-LS1-1.g6");
});

test("planner: an unresolved prerequisite reference is recorded and explained, never bridged as met", () => {
  const ghostConcept = {
    ...cellsConcept,
    conceptId: "synthetic.ghost",
    bundleId: null,
    skill: { ...cellsConcept.skill, id: "synthetic.ghost.target", prerequisites: ["synthetic.ghost.missing"] },
    overlayNodes: [{ id: "synthetic.ghost.target", title: "Ghost target", gradeBand: "7", prerequisites: ["synthetic.ghost.missing"], standardCode: null }],
    overlayEdges: {},
  };
  const plan = planAdaptiveLesson({ ...BASE, alignment: { grade_band: "7", delivery_level: "7" }, conceptTarget: ghostConcept });
  const walk = plan!.prerequisiteWalk!;
  assert.equal(walk.status, "unresolved");
  assert.deepEqual(walk.unresolvedReferences, [{ skillId: "synthetic.ghost.missing", requiredBy: "synthetic.ghost.target" }]);
  assert.equal(plan!.prerequisiteBridge.length, 0);
  assert.ok(plan!.explanations.some((e) => /unresolved prerequisite/.test(e.decision)));
});

test("planner: a cyclic overlay terminates and reports the cycle", () => {
  const cyclic = {
    ...cellsConcept,
    conceptId: "synthetic.cycle",
    bundleId: null,
    skill: { ...cellsConcept.skill, id: "cyc.t", prerequisites: ["cyc.a"] },
    overlayNodes: [
      { id: "cyc.t", title: "T", gradeBand: "7", prerequisites: ["cyc.a"], standardCode: null },
      { id: "cyc.a", title: "A", gradeBand: "6", prerequisites: ["cyc.b"], standardCode: null },
      { id: "cyc.b", title: "B", gradeBand: "5", prerequisites: ["cyc.a"], standardCode: null },
    ],
    overlayEdges: {},
  };
  const plan = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "7", delivery_level: "7" },
    conceptTarget: cyclic,
    prerequisiteEvidence: new Map([["cyc.a", "gap"], ["cyc.b", "gap"]]),
  });
  assert.deepEqual(plan!.prerequisiteWalk!.cyclesDetected, [["cyc.a", "cyc.b", "cyc.a"]]);
});

test("walkGraphFor: overlay edges extend an existing graph node without dropping its own edges", () => {
  const g = walkGraphFor("Science", { nodes: SCIENCE_CELLS_BUNDLE.overlayNodes, edges: SCIENCE_CELLS_BUNDLE.overlayEdges });
  assert.deepEqual(g.get("ngss.MS-LS1-1.g6")!.prerequisites, ["ngss.3-LS1-1", "aivo.sci.living-things"]);
  assert.ok(g.has(SCIENCE_CELLS_BUNDLE.targetSkillId));
});

test("the planner's skill walk (no concept) still sequences every tutor domain", () => {
  const plan = planAdaptiveLesson({ ...BASE, tutorSlug: "nova", subject: "Mathematics", alignment: { grade_band: "4", delivery_level: "2" } });
  assert.ok(plan?.skill);
  assert.ok(plan!.prerequisiteWalk);
  assert.equal(plan!.conceptTarget, null);
});

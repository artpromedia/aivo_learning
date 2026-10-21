/**
 * Bounded prerequisite walk (A05 / B3 / J3): a reported band is a
 * hypothesis, a missing node is unresolved, cycles terminate, budgets carry
 * across sessions, and the frontier always carries a path back to target.
 */
import { describe, it, expect } from "vitest";
import {
  PREREQUISITE_WALK_POLICY,
  walkPrerequisites,
  type PrerequisiteEvidenceStatus,
  type PrerequisiteGraphNode,
} from "../adaptive/prerequisite-walk.js";

const band = (b: string): number | null => (b === "K" ? 0 : /^\d+$/.test(b) ? Number(b) : null);

function graphOf(nodes: PrerequisiteGraphNode[]): Map<string, PrerequisiteGraphNode> {
  return new Map(nodes.map((n) => [n.id, n]));
}

// Synthetic science chain (ids are fixtures, not curriculum claims).
const CELLS = graphOf([
  { id: "sci.cells.parts", title: "Plant and animal cell parts", gradeBand: "7", prerequisites: ["sci.cells.building-blocks", "sci.structure-function"] },
  { id: "sci.cells.building-blocks", title: "Living things are made of cells", gradeBand: "6", prerequisites: ["sci.living-nonliving"] },
  { id: "sci.structure-function", title: "A part can have a job", gradeBand: "4", prerequisites: [] },
  { id: "sci.living-nonliving", title: "Living vs non-living", gradeBand: "1", prerequisites: [] },
]);

const ev = (entries: Record<string, PrerequisiteEvidenceStatus>) => new Map(Object.entries(entries));

describe("walkPrerequisites", () => {
  it("is clear when the target shows no need and no gap is recorded", () => {
    const r = walkPrerequisites({ targetSkillId: "sci.cells.parts", graph: CELLS, evidence: ev({}) });
    expect(r.status).toBe("clear");
    expect(r.frontier).toEqual([]);
    // Unknown direct prerequisites are still visible to adults — never "met".
    expect(r.nodes.find((n) => n.skillId === "sci.structure-function")?.classification).toBe("probe");
  });

  it("a reported band is provisional: below-band unknowns are assumed, never mastered", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({}),
      reportedFloorIndex: 5,
      bandIndexOf: band,
    });
    const sf = r.nodes.find((n) => n.skillId === "sci.structure-function")!;
    expect(sf.classification).toBe("assumed_provisional");
    expect(sf.evidence).toBe("unknown");
    expect(r.reasonCodes).toContain("below-band-assumed-provisional");
  });

  it("J3: evidence of need drills BELOW the reported band and teaches foundations first", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({ "sci.cells.building-blocks": "gap", "sci.living-nonliving": "gap", "sci.structure-function": "met" }),
      reportedFloorIndex: 5,
      bandIndexOf: band,
    });
    expect(r.status).toBe("teach_prerequisite");
    // Grade-1 node below the grade-5 report is examined because a gap chain reaches it.
    const teach = r.frontier.filter((f) => f.action === "teach").map((f) => f.skillId);
    expect(teach).toEqual(["sci.living-nonliving", "sci.cells.building-blocks"]);
    expect(r.frontier[0]!.returnPath).toEqual(["sci.living-nonliving", "sci.cells.building-blocks", "sci.cells.parts"]);
    expect(r.reasonCodes).toContain("below-band-node-examined-on-need");
  });

  it("with no established gap, a target needing diagnosis probes nearer and in-band prerequisites first", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({}),
      targetNeedsDiagnosis: true,
      reportedFloorIndex: 5,
      bandIndexOf: band,
    });
    expect(r.status).toBe("diagnose");
    expect(r.frontier.map((f) => [f.skillId, f.action])).toEqual([
      ["sci.cells.building-blocks", "probe"],
      ["sci.structure-function", "probe"],
    ]);
    // Probes do not descend before their result is known.
    expect(r.visited).not.toContain("sci.living-nonliving");
    expect(r.inLessonBridge).toHaveLength(PREREQUISITE_WALK_POLICY.maxInLessonBridge);
  });

  it("a missing graph reference is unresolved, never satisfied", () => {
    const g = graphOf([
      { id: "t", title: "Target", gradeBand: "7", prerequisites: ["ghost.node"] },
    ]);
    const r = walkPrerequisites({ targetSkillId: "t", graph: g, evidence: ev({}), targetNeedsDiagnosis: true });
    expect(r.status).toBe("unresolved");
    expect(r.unresolvedReferences).toEqual([{ skillId: "ghost.node", requiredBy: "t" }]);
    expect(r.nodes[0]!.classification).toBe("unresolved_reference");
  });

  it("an unknown target is unresolved", () => {
    const r = walkPrerequisites({ targetSkillId: "nope", graph: CELLS, evidence: ev({}) });
    expect(r.status).toBe("unresolved");
    expect(r.targetFound).toBe(false);
  });

  it("terminates on a cycle and reports it", () => {
    const g = graphOf([
      { id: "t", title: "T", gradeBand: "7", prerequisites: ["a"] },
      { id: "a", title: "A", gradeBand: "6", prerequisites: ["b"] },
      { id: "b", title: "B", gradeBand: "5", prerequisites: ["a"] },
    ]);
    const r = walkPrerequisites({ targetSkillId: "t", graph: g, evidence: ev({ a: "gap", b: "gap" }) });
    expect(r.cyclesDetected).toEqual([["a", "b", "a"]]);
    expect(r.reasonCodes).toContain("cycle-detected");
    expect(r.frontier.map((f) => f.skillId)).toEqual(["b", "a"]);
  });

  it("bounds depth on a long gap chain and persists the rest for later sessions", () => {
    const chain: PrerequisiteGraphNode[] = [];
    for (let i = 0; i < 12; i++) {
      chain.push({ id: `n${i}`, title: `N${i}`, gradeBand: "5", prerequisites: i < 11 ? [`n${i + 1}`] : [] });
    }
    const evidence = ev(Object.fromEntries(chain.slice(1).map((n) => [n.id, "gap" as const])));
    const r = walkPrerequisites({ targetSkillId: "n0", graph: graphOf(chain), evidence });
    expect(r.budget.exhausted).toBe(true);
    expect(r.budget.depthReached).toBe(PREREQUISITE_WALK_POLICY.maxDepth);
    expect(r.reasonCodes).toContain("max-depth-reached");
    // Only a short prefix is bridged inside the lesson; the full frontier persists.
    expect(r.inLessonBridge.length).toBeLessThan(r.frontier.length);
  });

  it("budgets carry across sessions: spent probes and sessions are not reset by a restart", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({}),
      targetNeedsDiagnosis: true,
      prior: { targetSkillId: "sci.cells.parts", probesUsed: PREREQUISITE_WALK_POLICY.maxProbesTotal, sessionsUsed: 1 },
    });
    expect(r.frontier).toEqual([]);
    expect(r.status).toBe("adult_review_recommended");
    expect(r.reasonCodes).toContain("probe-budget-exhausted");

    const late = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({ "sci.cells.building-blocks": "gap" }),
      prior: { targetSkillId: "sci.cells.parts", probesUsed: 0, sessionsUsed: PREREQUISITE_WALK_POLICY.maxSessionsBeforeAdultReview },
    });
    expect(late.status).toBe("adult_review_recommended");
  });

  it("established gaps are taught before unknown prerequisites are probed", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({ "sci.cells.building-blocks": "gap", "sci.living-nonliving": "met" }),
      targetNeedsDiagnosis: true,
    });
    expect(r.status).toBe("teach_prerequisite");
    expect(r.frontier.map((f) => [f.skillId, f.action])).toEqual([
      ["sci.cells.building-blocks", "teach"],
      ["sci.structure-function", "probe"],
    ]);
  });

  it("keeps supported-only, stale and conflicting evidence distinct from met", () => {
    const r = walkPrerequisites({
      targetSkillId: "sci.cells.parts",
      graph: CELLS,
      evidence: ev({ "sci.cells.building-blocks": "supported_only", "sci.structure-function": "stale" }),
      targetNeedsDiagnosis: true,
    });
    for (const id of ["sci.cells.building-blocks", "sci.structure-function"]) {
      expect(r.nodes.find((n) => n.skillId === id)!.classification).toBe("probe");
    }
  });

  it("is deterministic", () => {
    const input = { targetSkillId: "sci.cells.parts", graph: CELLS, evidence: ev({ "sci.cells.building-blocks": "gap" as const }) };
    expect(walkPrerequisites(input)).toEqual(walkPrerequisites(input));
  });
});

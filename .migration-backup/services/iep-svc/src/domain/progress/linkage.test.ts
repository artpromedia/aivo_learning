import { describe, expect, it } from "vitest";
import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";
import { resolveGoalLinks } from "./linkage.js";

function goal(id: string, skills: string[]): IepGoal {
  return {
    id,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    planId: "p1",
    versionId: "v1",
    statement: `Goal ${id}`,
    domain: "reading", // display metadata only — matching must never use it
    standardRefs: [],
    skillRefs: skills.map((s) => ({ skillGraphId: "ela", skillId: s })),
    baselineStatement: "",
    targetStatement: "",
    objectivesRequired: false,
    evidence: [],
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: "2026-09-01T00:00:00Z",
    createdBy: "u1",
    source: "human_entry",
  };
}

function planFor(goalId: string, skills: string[] = []): IepGoalMeasurementPlan {
  return {
    id: `plan-${goalId}`,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    planId: "p1",
    versionId: "v1",
    goalId,
    planVersion: 1,
    skillRefs: skills.map((s) => ({ skillGraphId: "ela", skillId: s })),
    standardRefs: [],
    instrument: "probe",
    metricType: "percent_correct",
    unit: "%",
    direction: "increase",
    baseline: { value: 40, asOf: "2026-09-01" },
    target: { value: 80, by: "2026-12-01" },
    expectedTrajectory: [],
    decisionRule: { kind: "consecutive_vs_aimline", params: {} },
    cadence: { period: "weekly", perPeriod: 1 },
    settings: [],
    responsibleCollector: { role: "special_education_teacher" },
    minimumObservations: 4,
    channels: ["independent"],
    generalizationSettings: [],
    dataQualityRules: [],
    effectivePeriod: { start: "2026-09-01" },
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: "2026-09-01T00:00:00Z",
    createdBy: "u1",
    source: "human_entry",
  };
}

describe("resolveGoalLinks", () => {
  it("links through explicit goal id", () => {
    const g = goal("g1", ["inferential-comprehension"]);
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [], explicitGoalId: "g1" },
      [g],
      new Map([["g1", planFor("g1")]]),
    );
    expect(r.outcome).toBe("linked");
    if (r.outcome === "linked") expect(r.links[0].via).toBe("explicit_goal_id");
  });

  it("links through goal-skill overlap", () => {
    const g = goal("g1", ["inferential-comprehension"]);
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [{ skillGraphId: "ela", skillId: "inferential-comprehension" }] },
      [g],
      new Map([["g1", planFor("g1")]]),
    );
    expect(r.outcome).toBe("linked");
  });

  it("links to EVERY matching goal, never first-hit", () => {
    const g1 = goal("g1", ["decoding"]);
    const g2 = goal("g2", ["decoding"]);
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [{ skillGraphId: "ela", skillId: "decoding" }] },
      [g1, g2],
      new Map([
        ["g1", planFor("g1")],
        ["g2", planFor("g2")],
      ]),
    );
    expect(r.outcome).toBe("linked");
    if (r.outcome === "linked") expect(r.links.map((l) => l.goalId).sort()).toEqual(["g1", "g2"]);
  });

  it("never matches on names or domains — 'art' evidence cannot reach a Language Arts goal", () => {
    const g = goal("g1", ["inferential-comprehension"]);
    g.domain = "Language Arts";
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [{ skillGraphId: "arts", skillId: "art" }] },
      [g],
      new Map([["g1", planFor("g1")]]),
    );
    expect(r.outcome).toBe("unlinked");
    if (r.outcome === "unlinked") expect(r.reason).toBe("no_matching_goal");
  });

  it("reports goal_has_no_active_plan distinctly", () => {
    const g = goal("g1", ["decoding"]);
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [{ skillGraphId: "ela", skillId: "decoding" }] },
      [g],
      new Map(),
    );
    expect(r.outcome).toBe("unlinked");
    if (r.outcome === "unlinked") expect(r.reason).toBe("goal_has_no_active_plan");
  });

  it("unknown explicit goal is unlinked, not guessed", () => {
    const r = resolveGoalLinks(
      { sourceEventId: "e1", skillRefs: [], explicitGoalId: "missing" },
      [goal("g1", ["decoding"])],
      new Map([["g1", planFor("g1")]]),
    );
    expect(r.outcome).toBe("unlinked");
    if (r.outcome === "unlinked") expect(r.reason).toBe("explicit_goal_unknown");
  });
});

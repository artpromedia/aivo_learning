import { describe, it, expect } from "vitest";
import {
  ccssMathKindergarten,
  ngssK2PhysicalScience,
  SEED_GRAPHS,
  SERVING_GRAPHS,
  isServableGraph,
  getSeedGraph,
  validateGraph,
  indexGraph,
  topologicalSort,
  findByFrameworkCode,
  prerequisiteClosure,
} from "../index.js";
import type { SkillGraph } from "../index.js";

describe("seed graphs", () => {
  it("exposes both CCSS-Math K and NGSS K-2 Physical Science", () => {
    expect(SEED_GRAPHS.length).toBeGreaterThanOrEqual(2);
    expect(getSeedGraph("ccss-math-k")).toBe(ccssMathKindergarten);
    expect(getSeedGraph("ngss-k2-physical-science")).toBe(ngssK2PhysicalScience);
    expect(getSeedGraph("nope")).toBeUndefined();
  });

  it("CCSS-Math K seed validates clean", () => {
    expect(validateGraph(ccssMathKindergarten)).toEqual([]);
  });

  it("NGSS K-2 Physical Science seed validates clean", () => {
    expect(validateGraph(ngssK2PhysicalScience)).toEqual([]);
  });

  it("every seed graph validates clean (no duplicate ids, no cycles, prereqs resolve)", () => {
    for (const seed of SEED_GRAPHS) {
      expect(validateGraph(seed), `seed "${seed.id}" has issues`).toEqual([]);
    }
  });

  it("every seed graph is registered under its own id and is unique", () => {
    const ids = SEED_GRAPHS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const seed of SEED_GRAPHS) {
      expect(getSeedGraph(seed.id)).toBe(seed);
    }
  });

  it("serves every Wave 1/2 expansion since the 2026-11-06 owner approval", () => {
    // The Wave 1/2 graphs were authored draft and held behind the serving
    // boundary until reviewed. On 2026-11-06 the project owner recorded the
    // review decision ("all approved") and the graphs were promoted
    // draft → reviewed, so the boundary now ADMITS them. This pins the
    // promoted state: a regression back to draft would silently pull 1,400+
    // skills out of serving.
    const wave2 = SEED_GRAPHS.filter((graph) => graph.id.startsWith("k12w2-"));
    // Ten K–8 subjects and all sixteen high-school subjects are registered.
    expect(wave2).toHaveLength(26);
    const wave1 = SEED_GRAPHS.filter((graph) => graph.id.startsWith("k12w1-"));
    expect(wave1).toHaveLength(6);
    for (const graph of [...wave1, ...wave2]) {
      expect(graph.status, graph.id).toBe("reviewed");
      expect(isServableGraph(graph), graph.id).toBe(true);
      expect(SERVING_GRAPHS, graph.id).toContain(graph);
    }
    // The boundary must still retain inherited, servable curriculum…
    expect(SERVING_GRAPHS).toContain(ccssMathKindergarten);
    // …and still exclude anything that IS draft (the gate itself is intact).
    expect(isServableGraph({ ...ccssMathKindergarten, status: "draft" })).toBe(false);
  });

  it("CCSS-Math K seed topo-sorts (no cycles)", () => {
    const ordered = topologicalSort(ccssMathKindergarten);
    expect(ordered.length).toBe(ccssMathKindergarten.skills.length);
    // K.CC.A.1 is foundational => it must precede K.CC.B.4 in the topo order.
    const idxOf = (id: string) => ordered.findIndex((s) => s.id === id);
    expect(idxOf("ccss-math.K.CC.A.1")).toBeLessThan(idxOf("ccss-math.K.CC.B.4"));
    expect(idxOf("ccss-math.K.CC.B.4")).toBeLessThan(idxOf("ccss-math.K.CC.B.5"));
  });

  it("findByFrameworkCode returns the matching skill", () => {
    const hits = findByFrameworkCode(ccssMathKindergarten, "CCSS-Math", "K.CC.A.1");
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe("ccss-math.K.CC.A.1");
  });

  it("prerequisiteClosure returns transitive prereqs (sorted)", () => {
    // K.CC.B.5 -> K.CC.B.4 -> K.CC.A.1
    const closure = prerequisiteClosure(ccssMathKindergarten, "ccss-math.K.CC.B.5");
    expect(closure).toEqual(["ccss-math.K.CC.A.1", "ccss-math.K.CC.B.4"]);
  });
});

describe("validateGraph", () => {
  function graphOf(skills: SkillGraph["skills"]): SkillGraph {
    return {
      id: "test",
      title: "test",
      version: "0",
      source: "test",
      framework: "CCSS-Math",
      subject: "math",
      gradeBand: "K",
      skills,
    };
  }

  it("flags duplicate ids", () => {
    const issues = validateGraph(
      graphOf([
        {
          id: "a",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: [],
        },
        {
          id: "a",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: [],
        },
      ]),
    );
    expect(issues.some((i) => i.code === "duplicate_skill_id")).toBe(true);
  });

  it("flags missing prereq", () => {
    const issues = validateGraph(
      graphOf([
        {
          id: "a",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: ["nope"],
        },
      ]),
    );
    expect(issues.some((i) => i.code === "missing_prerequisite")).toBe(true);
  });

  it("flags self-prereq", () => {
    const issues = validateGraph(
      graphOf([
        {
          id: "a",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: ["a"],
        },
      ]),
    );
    expect(issues.some((i) => i.code === "self_prerequisite")).toBe(true);
  });

  it("detects a 2-cycle", () => {
    const issues = validateGraph(
      graphOf([
        {
          id: "a",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: ["b"],
        },
        {
          id: "b",
          title: "",
          description: "",
          subject: "math",
          gradeBand: "K",
          frameworkRefs: [],
          prerequisites: ["a"],
        },
      ]),
    );
    expect(issues.some((i) => i.code === "cycle_detected")).toBe(true);
  });
});

describe("indexGraph / getSkill", () => {
  it("indexes by id", () => {
    const idx = indexGraph(ccssMathKindergarten);
    expect(idx.size).toBe(ccssMathKindergarten.skills.length);
    expect(idx.get("ccss-math.K.CC.A.1")?.title).toMatch(/Count to 100/);
  });
});

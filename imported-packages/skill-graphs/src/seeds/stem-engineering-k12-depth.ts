import type { SkillGraph } from "../types.js";

/**
 * NGSS Engineering Design — depth graph filling the K-12 band gaps left
 * by Forge's existing graphs (honest-coverage completion).
 *
 * Band audit across Forge's `skillGraphRefs`: `ngss-engineering-design-k-2`
 * covers K/1/2, `ngss-engineering-design-3-5` places every node at
 * gradeBand "3", and `ngss-engineering-design-6-12` starts at "6" — so
 * grades 4 and 5 had no routable skill node anywhere. This graph adds
 * three skills per missing band, additively — no existing graph or node
 * is renamed or removed.
 *
 * Every frameworkRef cites a real NGSS 3-5-ETS1 performance expectation,
 * checked verbatim against the published standard during authoring:
 *   3-5-ETS1-1 "Define a simple design problem reflecting a need or a
 *               want that includes specified criteria for success and
 *               constraints on materials, time, or cost."
 *   3-5-ETS1-2 "Generate and compare multiple possible solutions to a
 *               problem based on how well each is likely to meet the
 *               criteria and constraints of the problem."
 *   3-5-ETS1-3 "Plan and carry out fair tests in which variables are
 *               controlled and failure points are considered to identify
 *               aspects of a model or prototype that can be improved."
 * NGSS bands ETS1 as a single 3-5 span; the gradeBand on each skill
 * records where the skill is introduced in this sequence (grade 3 entry
 * points live in `ngss-engineering-design-3-5`). Prerequisites stay
 * within this graph (validateGraph enforces this).
 */
export const stemEngineeringK12Depth: SkillGraph = {
  id: "stem-engineering-k12-depth",
  title: "STEM & Engineering Design — K-12 Depth (Grades 4-5 band fill, NGSS ETS1-aligned)",
  version: "1.0.0",
  source: "Next Generation Science Standards — Engineering Design 3-5-ETS1 (2013)",
  framework: "NGSS-Engineering",
  subject: "stem_engineering",
  gradeBand: "4",
  status: "reviewed",
  skills: [
    // ---- Grade 4 ----
    {
      id: "ngss.eng.depth.4.compare-solutions",
      title: "Compare solutions against criteria and constraints",
      description:
        "I can compare several possible solutions by how well each one is likely to meet the problem's criteria and constraints.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-2" }],
      prerequisites: [],
      // Graph-local entry point: Earlier solution generation is in ngss.eng.3-5.ETS1-2 in another graph.
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.3-5-ets1-2"],
      evidenceStatements: ["Use the same success thresholds and size limit to compare three candidate model ramps, identifying with an annotated grid or AAC which expected feature helps each meet a threshold."],
      entryPoint: true,
    },
    {
      id: "ngss.eng.depth.4.controlled-test",
      title: "Plan a fair test with controlled variables",
      description:
        "I can plan a design test that changes one variable at a time and keeps the others the same, so the results tell me about my design.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-3" }],
      prerequisites: [],
      // Graph-local entry point: Earlier trial planning is in ngss.eng.3-5.ETS1-3.test in another graph.
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["For two roof models, lay out a trial that changes the bracing and holds material and applied load constant."],
      entryPoint: true,
    },
    {
      id: "ngss.eng.depth.4.failure-points",
      title: "Consider where a prototype might fail",
      description:
        "I can predict the likely failure points of a model or prototype and watch for them while testing.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-3" }],
      prerequisites: ["ngss.eng.depth.4.controlled-test"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["Mark where a model joint is likely to open under load, inspect the joint during a guarded test and record whether the first observed change agrees."],
    },

    // ---- Grade 5 ----
    {
      id: "ngss.eng.depth.5.evidence-improve",
      title: "Use test evidence to improve a prototype",
      description:
        "I can use data from fair tests to decide which aspect of my model or prototype to improve next.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-3" }],
      prerequisites: ["ngss.eng.depth.4.controlled-test", "ngss.eng.depth.4.failure-points"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["From a common-protocol set of prototype results, choose a part to revise and link the choice to a specific failed measurement in a diagram or AAC response."],
    },
    {
      id: "ngss.eng.depth.5.communicate-solution",
      title: "Defend a chosen solution with evidence",
      description:
        "I can explain which solution I chose and defend the choice with test evidence tied to the criteria and constraints.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-2" }],
      prerequisites: ["ngss.eng.depth.4.compare-solutions"],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.3-5-ets1-2"],
      evidenceStatements: ["Choose between two tested model filters and cite a recorded outcome and a stated limit supporting that choice in a short explanation, annotation or AAC response."],
    },
    {
      id: "ngss.eng.depth.5.full-cycle",
      title: "Carry a design through a full improvement cycle",
      description:
        "I can take a design problem through defining it, building a prototype, testing fairly, and improving it at least once.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [
        { framework: "NGSS-Engineering", code: "3-5-ETS1-1" },
        { framework: "NGSS-Engineering", code: "3-5-ETS1-3" },
      ],
      prerequisites: ["ngss.eng.depth.5.evidence-improve"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["Take a tabletop prototype through a controlled trial with one change and record the test result and a revision based on that result."],
    },
  ],
};

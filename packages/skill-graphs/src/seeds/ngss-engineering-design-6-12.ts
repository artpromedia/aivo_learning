import type { SkillGraph } from "../types.js";

/**
 * NGSS Engineering Design — Middle School and High School (Grades 6–12).
 * Source: https://www.nextgenscience.org/ ETS1 standards (CC BY-NC-SA).
 *
 * AI-DRAFT — anchored to real NGSS ETS1 performance expectations across
 * MS-ETS1 (grades 6–8) and HS-ETS1 (grades 9–12). NOT YET reviewed by a
 * credentialed engineering / STEM educator; runtime should treat skills
 * as `scaffold` quality (see `forge.coverageMatrix`) until SME sign-off.
 *
 * Extends `ngss-engineering-design-3-5` upward through the engineering-
 * design loop (Define → Design → Optimize). Prerequisites are within
 * this graph.
 */
export const ngssEngineeringDesign6To12: SkillGraph = {
  id: "ngss-engineering-design-6-12",
  title: "STEM & Engineering Design — Grades 6–12 (NGSS ETS1, AI-draft)",
  version: "1.0.0",
  source: "Next Generation Science Standards, Engineering Design (ETS1), grades 6–12 (2013)",
  framework: "NGSS-Engineering",
  subject: "stem_engineering",
  gradeBand: "6",
  skills: [
    // ---- MS-ETS1 (grades 6–8) ----
    {
      id: "ngss.MS-ETS1-1",
      title: "Define the criteria and constraints of a design problem",
      description:
        "I can define a design problem with precision, including criteria for success and the constraints I must work within.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "MS-ETS1-1" }],
      prerequisites: [],
      // Graph-local entry point: Earlier constraints work is in ngss.eng.3-5.ETS1-1 in another graph.
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.ngss.ms-ets1-1"],
      evidenceStatements: ["Turn a tabletop rainwater-collection brief into one measurable performance threshold and two enforceable limits, distinguished in an annotated specification."],
      entryPoint: true,
    },
    {
      id: "ngss.MS-ETS1-2",
      title: "Evaluate competing design solutions",
      description:
        "I can evaluate competing design solutions using a systematic process to decide how well they meet the criteria.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "MS-ETS1-2" }],
      prerequisites: ["ngss.MS-ETS1-1"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.ms-ets1-2"],
      evidenceStatements: ["Compare two roof layouts by filling the same scoring grid for load capacity and stability and use the totals to explain a relative ranking by annotation or AAC."],
    },
    {
      id: "ngss.MS-ETS1-3",
      title: "Analyze data from tests to identify best features",
      description:
        "I can analyze test data to identify the best features of several solutions and combine them into a new solution.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "MS-ETS1-3" }],
      prerequisites: ["ngss.MS-ETS1-2"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.ms-ets1-3"],
      evidenceStatements: ["From a table comparing three tabletop heat shields, select separately the features most strongly supported for strength and insulation, then combine the features and predict whether the new configuration can meet both targets."],
    },
    {
      id: "ngss.MS-ETS1-4",
      title: "Iteratively test a model and modify based on data",
      description:
        "I can use an iterative process to test a model, gather data, and modify to improve performance.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "MS-ETS1-4" }],
      prerequisites: ["ngss.MS-ETS1-3"],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.ms-ets1-4"],
      evidenceStatements: ["Run successive trials with an existing catchment model, change one feature after the first result, and record whether the revision meets the performance target under the same conditions."],
    },

    // ---- HS-ETS1 (grades 9–12) ----
    {
      id: "ngss.HS-ETS1-1.stem",
      title: "Analyze a global challenge for major problems",
      description:
        "I can analyze a major global challenge to specify qualitative and quantitative criteria and constraints.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-1" }],
      prerequisites: ["ngss.MS-ETS1-1"],
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.ngss.hs-ets1-1"],
      evidenceStatements: ["From a packet on drinking-water access, write a measurable capacity target, a maintainability requirement, a fixed resource cap and a limit on specialized training. Annotate which documented community need supports each choice."],
    },
    {
      id: "ngss.HS-ETS1-2.stem",
      title: "Decompose a complex problem into solvable parts",
      description:
        "I can decompose a major global challenge into smaller, solvable engineering problems.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-2" }],
      prerequisites: ["ngss.HS-ETS1-1.stem"],
      subDomain: "developing-solutions",
      // Full universe coverage remains open in the SME sheet.
      evidenceStatements: ["For a distributed flood warning problem, draw a task map separating measurement, message transmission and delivery, stating the required input and output for each subproblem."],
    },
    {
      id: "ngss.HS-ETS1-3.stem",
      title: "Evaluate a solution to a complex problem",
      description:
        "I can evaluate a solution against criteria including cost, safety, reliability, aesthetics, and impact.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-3" }],
      prerequisites: ["ngss.HS-ETS1-2.stem"],
      subDomain: "testing-optimizing",
      // Shared science and engineering performance expectation. See the K12-2 SME sheets.
      universeRefs: ["u.engineering.ngss.hs-ets1-3", "u.science.ngss.hs-ets1-3"],
      evidenceStatements: ["Use a ranked rubric to evaluate a rural transport proposal against cost, safety, reliability, appearance and documented community, cultural and environmental priorities, explaining which trade-off most affects the recommendation by annotation or AAC."],
    },
    {
      id: "ngss.HS-ETS1-4.stem",
      title: "Use a computer simulation to model a complex system",
      description:
        "I can use a computer simulation to model how a complex system responds to design changes.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-4" }],
      prerequisites: ["ngss.HS-ETS1-3.stem", "ngss.MS-ETS1-4"],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.hs-ets1-4"],
      evidenceStatements: ["In a coupled runoff and traffic simulation, change one drainage feature and compare each system’s outputs before and after the change. Trace how modeled road closures alter travel, then check the new result against the stated performance and cost limits."],
    },

    // ---- Capstone / cross-cutting ----
    {
      id: "ngss.stem.capstone",
      title: "Carry a design project from problem to prototype",
      description:
        "I can carry a self-defined design project from defining the problem through prototyping and iteration.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1 capstone" }],
      prerequisites: ["ngss.HS-ETS1-4.stem"],
    },
  ],
};

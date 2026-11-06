import type { SkillGraph } from "../types.js";

/**
 * NGSS Engineering Design — Grades 3–5 starter slice for Forge.
 * Source: Next Generation Science Standards, Engineering Design strand
 * (3-5-ETS1). Forge's tutor catalog gates this tutor to MIDDLE+HIGH
 * tiers; this graph anchors the entry-level engineering-design loop
 * (define → plan → test → improve) used across the catalog's projects.
 */
export const ngssEngineeringDesign35: SkillGraph = {
  id: "ngss-engineering-design-3-5",
  title: "STEM & Engineering Design — Grades 3–5 (NGSS-aligned)",
  version: "1.0.0",
  source: "Next Generation Science Standards — Engineering Design 3-5 (2013)",
  framework: "NGSS-Engineering",
  subject: "stem_engineering",
  gradeBand: "3",
  skills: [
    {
      id: "ngss.eng.3-5.ETS1-1",
      title: "Define a design problem with constraints",
      description: "I can describe a problem to solve and the rules I have to follow.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-1" }],
      prerequisites: [],
      // Graph-local entry point: The earlier tool-purpose skill ngss.engineering.K.ETS1 is in a different graph.
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.ngss.3-5-ets1-1"],
      evidenceStatements: ["Given a play-space user request, state the specific obstacle and distinguish a workable condition from a limit on materials or cost using a labeled brief or AAC."],
      entryPoint: true,
    },
    {
      id: "ngss.eng.3-5.ETS1-2",
      title: "Generate and compare possible solutions",
      description: "I can think of more than one way to solve a problem and compare them.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-2" }],
      prerequisites: ["ngss.eng.3-5.ETS1-1"],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.3-5-ets1-2"],
      evidenceStatements: ["Develop two solutions for protecting a model object in transit, then compare the designs using the same two given success measures and a material limit in an annotated chart or AAC response."],
    },
    {
      id: "ngss.eng.3-5.ETS1-3.test",
      title: "Plan and run a fair test",
      description: "I can plan a test that changes one thing at a time.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-3" }],
      prerequisites: ["ngss.eng.3-5.ETS1-2"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["Plan a comparison of two deck thicknesses with equal span and load placement; identify thickness as the only planned change."],
    },
    {
      id: "ngss.eng.3-5.ETS1-3.iterate",
      title: "Improve a design from test results",
      description: "I can use what I learned to make my design better.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-3" }],
      prerequisites: ["ngss.eng.3-5.ETS1-3.test"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3"],
      evidenceStatements: ["From two supplied bridge test records, choose one revision tied to the recorded weak spot and sketch how the change addresses it."],
    },
    {
      id: "ngss.eng.3-5.notebook",
      title: "Document my work in an engineering notebook",
      description: "I can sketch and write what I tried and what happened.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "3-5-ETS1-2" }],
      prerequisites: ["ngss.eng.3-5.ETS1-1"],
    },
  ],
};

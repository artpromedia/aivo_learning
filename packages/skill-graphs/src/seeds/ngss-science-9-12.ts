import type { SkillGraph } from "../types.js";

/**
 * Next Generation Science Standards — High School (Grades 9–12).
 * Source: https://www.nextgenscience.org/ (NGSS Lead States 2013, CC BY-NC-SA).
 *
 * Anchored to real NGSS HS performance-expectation codes across the four
 * NGSS domains: Physical Sciences (HS-PS), Life Sciences (HS-LS), Earth &
 * Space Sciences (HS-ESS), and Engineering Design (HS-ETS). NGSS does not
 * partition HS PEs to single grades; the per-grade anchoring here follows
 * a conventional course sequence (9: intro chem/physics/bio; 10:
 * quantitative chem, energy, ecology, climate; 11: waves, genetics,
 * evolution; 12: capstone nuclear/Earth-systems/engineering modeling).
 *
 * Review state: session-conducted K-12 coverage-program review
 * (standards-code spot-checks, prerequisite sanity, band assignment);
 * operator ratification pending — see the recorded attestation in
 * `attestations.ts`, which alone gates production readiness.
 *
 * NGSS PEs are three-dimensional (Science & Engineering Practices ×
 * Disciplinary Core Ideas × Crosscutting Concepts). Each skill below
 * captures the disciplinary anchor; the runtime planner layers SEPs and
 * CCs at session-plan time. Prerequisites are within this graph.
 */
export const ngssScience9To12: SkillGraph = {
  id: "ngss-science-9-12",
  title: "Science — Grades 9–12 (NGSS HS)",
  version: "1.1.0",
  source: "Next Generation Science Standards, High School performance expectations (2013)",
  framework: "NGSS",
  subject: "science",
  gradeBand: "9",
  status: "reviewed",
  skills: [
    // ---- Physical Sciences (HS-PS) ----
    {
      id: "ngss.HS-PS1-1",
      title: "Use the periodic table to predict properties",
      description:
        "I can use the patterns of the periodic table to predict the relative properties of elements.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS1-1" }],
      prerequisites: [],
      subDomain: "chemistry",
      universeRefs: ["u.science.ngss.hs-ps1-1"],
      evidenceStatements: [
        "Uses a supplied periodic table and outer-electron models to compare likely relative properties of selected main-group elements, citing the relevant row or column pattern.",
        "Predicts a property comparison for a new set of elements and explains the pattern through an annotated table, text, sign, or AAC.",
      ],
      // Graph-local entry point: Periodic-table patterns build on earlier atom and element work in K–8 science; the existing graph has no internal predecessor for this strand.
      entryPoint: true,
    },
    {
      id: "ngss.HS-PS1-7",
      title: "Use mathematical representations to show conservation of mass",
      description:
        "I can show, using equations, that the total mass of atoms doesn't change in a chemical reaction.",
      subject: "science",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS1-7" }],
      prerequisites: ["ngss.HS-PS1-1"],
      subDomain: "chemistry",
      universeRefs: ["u.science.ngss.hs-ps1-7"],
      evidenceStatements: [
        "Balances a supplied chemical equation by counting each kind of atom and uses the coefficients and supplied quantities to compare total reactant and product mass.",
        "Explains an apparent mass discrepancy by identifying material crossing the measured boundary or a measurement issue, using an atom-accounting display, text, sign, or AAC.",
      ],
    },
    {
      id: "ngss.HS-PS2-1",
      title: "Analyze motion using Newton's second law",
      description: "I can use F = ma to analyze the motion of an object under different forces.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS2-1" }],
      prerequisites: [],
      subDomain: "physics",
      universeRefs: ["u.science.ngss.hs-ps2-1"],
      evidenceStatements: [
        "Analyzes supplied net-force, mass, and acceleration data using F = ma, with consistent units and a stated positive direction.",
        "Predicts a motion change when net force or mass changes and checks the prediction against supplied data or a graph, explaining the relationship with text, annotations, sign, or AAC.",
      ],
      // Graph-local entry point: K–8 force and motion models are external foundations; the attested graph deliberately starts its quantitative motion strand here.
      entryPoint: true,
    },
    {
      id: "ngss.HS-PS3-1",
      title: "Quantify energy changes in a closed system",
      description:
        "I can create a model to calculate how energy moves between objects in a closed system.",
      subject: "science",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS3-1" }],
      prerequisites: ["ngss.HS-PS2-1"],
      subDomain: "physics",
      universeRefs: ["u.science.ngss.hs-ps3-1"],
      evidenceStatements: [
        "Defines the objects inside a supplied closed-to-matter system and creates a quantitative model of energy transferred between those included objects, accounting for the relevant energy components.",
        "Calculates an internal energy transfer or missing component change under explicitly stated boundary-energy conditions and checks the energy account with consistent units.",
      ],
    },
    {
      id: "ngss.HS-PS4-1",
      title: "Apply the wave equation to mechanical and electromagnetic waves",
      description:
        "I can use the relationship v = fλ to analyze waves traveling through different media.",
      subject: "science",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS4-1" }],
      prerequisites: ["ngss.HS-PS3-1"],
      subDomain: "physics",
      universeRefs: ["u.science.ngss.hs-ps4-1"],
      evidenceStatements: [
        "Uses v = fλ with supplied wave measurements to calculate a missing speed, frequency, or wavelength and compares the wave in two specified media.",
        "Explains the supported relationship with units and a labeled representation, text, sign, or AAC, keeping a source frequency fixed when the stated boundary-crossing case requires it.",
      ],
    },
    {
      id: "ngss.HS-PS1-8",
      title: "Model fission, fusion, and radioactive decay",
      description:
        "I can develop models showing how the nucleus changes and energy is released during fission, fusion, and radioactive decay.",
      subject: "science",
      gradeBand: "12",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS1-8" }],
      prerequisites: ["ngss.HS-PS1-1"],
      subDomain: "chemistry",
      universeRefs: ["u.science.ngss.hs-ps1-8"],
      evidenceStatements: [
        "Builds labeled models for supplied energy-releasing fission, fusion, and radioactive-decay cases, tracking the nuclei and emitted particles with charge and nucleon accounting appropriate to each case.",
        "Compares the nuclear changes and represented energy release through diagrams, text, sign, or AAC, distinguishing nuclear transformations from chemical rearrangements.",
      ],
    },

    // ---- Life Sciences (HS-LS) ----
    {
      id: "ngss.HS-LS1-1",
      title: "Explain how DNA codes for proteins",
      description:
        "I can explain how the structure of DNA determines the proteins that carry out life functions.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-LS1-1" }],
      prerequisites: [],
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls1-1"],
      evidenceStatements: [
        "Uses supplied DNA, RNA, and amino-acid sequence information to explain how a gene’s sequence relates to a protein’s structure and a specified cellular function.",
        "Connects a supported sequence or expression difference to a protein-function consequence, using a labeled model, text, sign, or AAC and identifying what the supplied evidence does not establish.",
      ],
      // Graph-local entry point: Earlier cell and inheritance foundations occur in K–8 science; the existing graph starts its local DNA-to-protein strand here.
      entryPoint: true,
    },
    {
      id: "ngss.HS-LS1-5",
      title: "Model photosynthesis as energy capture",
      description: "I can model how plants capture light energy and store it in chemical bonds.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-LS1-5" }],
      prerequisites: ["ngss.HS-LS1-1"],
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls1-5"],
      evidenceStatements: [
        "Develops a photosynthesis model that labels light input and the transformation of carbon dioxide and water into carbohydrate and oxygen, with the source of the carbohydrate carbon identified.",
        "Explains how the overall process stores transferred energy in the chemical system represented by its products, using an annotated model, text, sign, or AAC rather than claiming that breaking a bond by itself releases energy.",
      ],
    },
    {
      id: "ngss.HS-LS2-4",
      title: "Use mathematical reasoning for ecosystem matter and energy flow",
      description:
        "I can use math to show how matter and energy move through an ecosystem at trophic levels.",
      subject: "science",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS", code: "HS-LS2-4" }],
      prerequisites: ["ngss.HS-LS1-5"],
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls2-4"],
      evidenceStatements: [
        "Uses supplied quantities to account for biomass or matter transfers and available energy across trophic levels, identifying the stated inputs, outputs, and units.",
        "Calculates a transfer fraction from the given data and explains why matter can cycle while energy is transferred and dispersed, using a flow diagram, text, sign, or AAC.",
      ],
    },
    {
      id: "ngss.HS-LS3-2",
      title: "Explain causes of genetic variation",
      description:
        "I can explain how genetic variation arises from mutations, meiosis, and sexual reproduction.",
      subject: "science",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS", code: "HS-LS3-2" }],
      prerequisites: ["ngss.HS-LS1-1"],
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls3-2"],
      evidenceStatements: [
        "Uses supplied chromosome and DNA models to distinguish new allele combinations from meiosis and fertilization from new variants arising through DNA changes.",
        "For supplied viable replication-error and environmentally induced mutation examples, explains which genetic changes could pass to offspring under the stated reproductive conditions, using a model, text, sign or AAC without assuming every body-cell mutation is inherited.",
      ],
    },
    {
      id: "ngss.HS-LS4-2",
      title: "Construct an explanation of evolution by natural selection",
      description:
        "I can construct an evidence-based explanation of how natural selection leads to adaptation.",
      subject: "science",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS", code: "HS-LS4-2" }],
      prerequisites: ["ngss.HS-LS3-2"],
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls4-2"],
      evidenceStatements: [
        "Uses a supplied population case to connect potential population growth, heritable variation, limited resources, and unequal survival or reproduction in an evidence-based natural-selection explanation.",
        "Traces how those conditions can change a population’s trait frequencies across generations and evaluates a counterclaim through an annotated model, text, sign, or AAC.",
      ],
    },

    // ---- Earth & Space Sciences (HS-ESS) ----
    {
      id: "ngss.HS-ESS1-1",
      title: "Develop a model of the Sun's energy from fusion",
      description:
        "I can develop a model showing how the Sun releases energy through nuclear fusion.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ESS1-1" }],
      prerequisites: [],
      subDomain: "earth-space-hs",
      universeRefs: ["u.science.ngss.hs-ess1-1"],
      evidenceStatements: [
        "Develops a model using supplied nuclear-process evidence to show hydrogen nuclei participating in fusion that produces helium and releases energy in the Sun’s core.",
        "Explains the model’s energy-production mechanism with labeled particles, text, sign, or AAC, distinguishing nuclear fusion from burning ordinary fuel in oxygen.",
      ],
      // Graph-local entry point: Earlier atom, energy, and star observations occur in K–8 science; the existing graph opens this local stellar-energy strand here.
      entryPoint: true,
    },
    {
      id: "ngss.HS-ESS2-4",
      title: "Use a model to analyze Earth's climate system",
      description:
        "I can use a model to analyze how Earth's energy flows drive changes in climate.",
      subject: "science",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ESS2-4" }],
      prerequisites: ["ngss.HS-PS3-1"],
      subDomain: "earth-space-hs",
      universeRefs: ["u.science.ngss.hs-ess2-4"],
      evidenceStatements: [
        "Uses a model with incoming and outgoing energy flows to analyze a supplied change in Earth’s climate system, keeping the modeled boundary and relevant timescale explicit.",
        "Varies a stated factor, compares the resulting energy imbalance and climate response, and explains the causal relationship and a model limitation through text, a diagram, sign, or AAC.",
      ],
    },
    {
      id: "ngss.HS-ESS3-5",
      title: "Analyze evidence of human impact on climate",
      description:
        "I can analyze geoscience data and model results to make a forecast about climate change.",
      subject: "science",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ESS3-5" }],
      prerequisites: ["ngss.HS-ESS2-4"],
      subDomain: "environmental-science",
      universeRefs: ["u.science.ngss.hs-ess3-5"],
      evidenceStatements: [
        "Analyzes supplied geoscience records and climate-model output to estimate a change rate over a stated interval and construct a conditional forecast with an uncertainty range.",
        "Uses the forecast to describe a supported future effect on an Earth-system component and explains which scenario assumptions or model limits could change the result through text, annotations, sign, or AAC.",
      ],
    },
    {
      id: "ngss.HS-ESS3-6",
      title: "Use computational representations of Earth-system relationships",
      description:
        "I can use a computational representation to show how Earth's systems interact and how human activity modifies those relationships.",
      subject: "science",
      gradeBand: "12",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ESS3-6" }],
      prerequisites: ["ngss.HS-ESS2-4", "ngss.HS-ESS3-5"],
      subDomain: "environmental-science",
      universeRefs: ["u.science.ngss.hs-ess3-6"],
      evidenceStatements: [
        "Uses a supplied computational Earth-system representation to trace interactions among specified components, records a baseline, and compares a run with a defined human-activity input changed.",
        "Explains how the changed input modifies a modeled relationship or outcome and identifies an assumption or omitted process through annotated outputs, text, sign, or AAC.",
      ],
    },

    // ---- Engineering Design (HS-ETS) ----
    {
      id: "ngss.HS-ETS1-2",
      title: "Break a complex design problem into solvable parts",
      description:
        "I can break a major global challenge into smaller engineering problems I can solve.",
      subject: "science",
      gradeBand: "10",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-2" }],
      prerequisites: [],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.hs-ets1-2", "u.science.ngss.hs-ets1-2"],
      evidenceStatements: ["For a supplied global design challenge, divides the challenge into smaller engineering questions and identifies what each part would need to accomplish, using an annotated diagram, text or AAC.", "Checks whether the listed subproblems together address the stated challenge and identifies a missing or overlapping part."],
      // Graph-local entry point: External foundations: ngss.MS-ETS1-1.g6 and ngss.MS-ETS1-2.g6 in the K–8 science graph; no cross-graph edge is added.
      entryPoint: true,
    },
    {
      id: "ngss.HS-ETS1-3",
      title: "Evaluate a solution against criteria and constraints",
      description:
        "I can evaluate a solution based on cost, safety, reliability, and environmental impact.",
      subject: "science",
      gradeBand: "11",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-3" }],
      prerequisites: ["ngss.HS-ETS1-2"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.hs-ets1-3", "u.science.ngss.hs-ets1-3"],
      evidenceStatements: ["Using supplied results for a proposed solution, evaluates its cost, safety, reliability and environmental impact against the stated requirements, marking evidence for each judgment.", "Identifies a limit in the evaluation when a required measurement or impact estimate is unavailable, using text, an annotated table, sign or AAC."],
    },
    {
      id: "ngss.HS-ETS1-4",
      title: "Use a computer simulation to model a complex system",
      description:
        "I can use a computer simulation to model a complex real-world system to test design solutions.",
      subject: "science",
      gradeBand: "12",
      frameworkRefs: [{ framework: "NGSS-Engineering", code: "HS-ETS1-4" }],
      prerequisites: ["ngss.HS-ETS1-3"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.hs-ets1-4", "u.science.ngss.hs-ets1-4"],
      evidenceStatements: ["Sets up or interprets a computer simulation of a stated complex system, changes a design feature and records the modeled outcome under controlled input conditions.", "Compares the modeled result with the intended design goal and identifies one limitation or assumption of the simulation through an annotated display, text or AAC."],
    },
  ],
};

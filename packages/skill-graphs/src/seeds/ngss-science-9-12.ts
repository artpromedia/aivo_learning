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
      // Graph-local entry point: Middle-grade atomic composition in ngss.MS-PS1-1.g6 is in another graph.
      subDomain: "chemistry",
      universeRefs: ["u.science.ngss.hs-ps1-1"],
      evidenceStatements: ["Use a main-group element's position on a periodic table and supplied data from its group to predict which of two elements is more likely to share the demonstrated reaction behavior."],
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
      evidenceStatements: ["Balance a supplied reaction equation, tally atoms of each element before and after, and check that reactant and product mass totals match using given molar masses."],
    },
    {
      id: "ngss.HS-PS2-1",
      title: "Analyze motion using Newton's second law",
      description: "I can use F = ma to analyze the motion of an object under different forces.",
      subject: "science",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-PS2-1" }],
      prerequisites: [],
      // Graph-local entry point: Prior force and motion work is in ngss.MS-PS2-2.g7 in another graph.
      subDomain: "physics",
      universeRefs: ["u.science.ngss.hs-ps2-1"],
      evidenceStatements: ["With data from carts with varied masses and forces, calculate predicted accelerations, compare predicted and measured values and determine whether the data support the expected net force-to-mass relationship within uncertainty."],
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
      evidenceStatements: ["Use a spreadsheet to calculate the change in one component of a system from the measured energy changes of other components when no energy crosses the system boundary."],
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
      evidenceStatements: ["Use measured frequency and wavelength to calculate speed for two supplied media and use the results to check a claim about how a wave changes when it crosses their boundary."],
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
      evidenceStatements: ["Given three supplied nuclear examples, use nuclide tiles to model a fission, a fusion and a decay, checking charge and nucleon totals and labeling where released energy is transferred in each example."],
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
      // Graph-local entry point: Cell components and their roles were introduced in ngss.MS-LS1-2.g6 in another graph.
      subDomain: "biology",
      universeRefs: ["u.science.ngss.hs-ls1-1"],
      evidenceStatements: ["Use a supplied DNA-to-protein model and data on a membrane transport protein to connect an example sequence change to an amino-acid change and a measured effect on cell transport, using annotation or AAC."],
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
      evidenceStatements: ["Use a supplied illuminated plant-cell diagram to trace light input and the production of sugar, identifying sugar as matter that stores chemical energy for subsequent transfers."],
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
      evidenceStatements: ["Use trophic-level mass and energy data to calculate transfer fractions between levels, distinguish carbon recycling through decomposers from energy transfer to surroundings, and label both pathways in a model."],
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
      evidenceStatements: ["Use chromosome diagrams to trace an example new allele combination through meiosis and fertilization, then compare data for a viable inherited replication change and an environmentally induced change in a germ cell to distinguish how each arose."],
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
      evidenceStatements: ["Using supplied seed abundance and offspring data for a simulated plant population, connect potential offspring, heritable differences, competition for a limited resource and differential reproduction to a change in the relative frequency of a trait."],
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
      // Graph-local entry point: The middle-grade Earth-Sun system in ngss.MS-ESS1-1.g8 is in another graph.
      subDomain: "earth-space-hs",
      universeRefs: ["u.science.ngss.hs-ess1-1"],
      evidenceStatements: ["Given a supplied model of the solar core, label hydrogen nuclei, resulting helium and energy transferred outward from the fusion region."],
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
      evidenceStatements: ["Use a supplied energy-balance model to change reflected sunlight and outgoing infrared energy separately, comparing the sign of the energy imbalance and the resulting warming or cooling trend."],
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
      evidenceStatements: ["Compare a historical temperature record with two modeled projections and calculate projected change per decade over a common interval, identifying the scenario and uncertainty for each."],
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
      evidenceStatements: ["In a supplied coupled atmosphere-ocean model, change a human-emissions input, trace its effect on carbon transfer and identify one result that depends on the modeled exchange assumption."],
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
      // Graph-local entry point: Earlier complex design comparison is in ngss.MS-ETS1-2.g6 in another graph.
      subDomain: "engineering-in-science",
      // Full universe coverage remains open in the SME sheet.
      evidenceStatements: ["From a supplied coastal flood warning challenge, create an annotated dependency map showing separate detection, communication and response subproblems and how one subproblem's output supplies the next."],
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
      // Full universe coverage remains open in the SME sheet.
      evidenceStatements: ["Given costs, safety tests, reliability records and runoff measures for an existing water-treatment proposal, weigh its trade-offs in an annotated grid or AAC response against the four stated criteria."],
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
      universeRefs: ["u.science.ngss.hs-ets1-4"],
      evidenceStatements: ["Run two configurations of a computer model for a flood-control system with a fixed budget and a safety threshold, tracing how a change in a levee component shifts water levels downstream into a connected area."],
    },
  ],
};

import type { SkillGraph } from "../types.js";

/**
 * Next Generation Science Standards — Grades 3–8 cross-domain pack.
 * Source: https://www.nextgenscience.org/ (released 2013, NGSS terms of use).
 *
 * Completes the K-8 coverage required by
 * `scripts/curriculum-coverage-check.mjs`. K-2 Physical Science is
 * covered by `ngss-k2-physical-science.ts`, and grade 3-5 Engineering
 * Design is covered by `ngss-engineering-design-3-5.ts`. This pack adds
 * representative Life, Earth/Space, and Physical Science performance
 * expectations for grades 3, 4, 5 (filling gaps left by the engineering
 * pack), and the canonical middle-school (MS) PEs which apply across
 * grades 6, 7, and 8.
 *
 * Middle-school PEs are not partitioned to a single grade by NGSS; we
 * stamp them across grades 6, 7, 8 so the coverage check sees each
 * grade band populated. Where a PE could reasonably anchor multiple
 * grades, we duplicate the code with a per-grade skill id suffix.
 */
export const ngssScience3To8: SkillGraph = {
  id: "ngss-science-3-8",
  title: "Science — Grades 3–8 (NGSS-aligned)",
  version: "1.0.0",
  source: "Next Generation Science Standards, Grades 3–8 (2013)",
  framework: "NGSS",
  subject: "science",
  gradeBand: "3",
  skills: [
    // ---- Grade 3 ----
    {
      id: "ngss.3-LS1-1",
      title: "Life cycles of organisms",
      description:
        "I can describe that living things have unique life cycles but go through birth, growth, reproduction, and death.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS1-1" }],
      prerequisites: [],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls1-1"],
      evidenceStatements: [
        "Builds or completes a life-cycle diagram for a chosen plant or animal, placing birth, growth, reproduction, and death stages in order",
        "Compares the life-cycle diagrams of two organisms, such as a butterfly and a bean plant, pointing out stages that look different but serve the same step",
      ],
      // Graph-local entry point: this graph has no earlier life-science
      // skill; the K-2 grounding (K-LS1-1 and peers) lives in the
      // k12w1-science-k-8 expansion graph, which cannot be referenced
      // cross-graph.
      entryPoint: true,
    },
    {
      id: "ngss.3-PS2-1",
      title: "Balanced and unbalanced forces on motion",
      description:
        "I can investigate how balanced and unbalanced forces affect an object's motion.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-PS2-1" }],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.3-ps2-1"],
      evidenceStatements: [
        "Plans and runs a test, such as a tug-of-war or a rolling cart, that shows an object staying still when forces balance and moving when they do not",
        "Records what happened to the object's motion in each trial and states, writes, or selects which trials had unbalanced forces",
      ],
      // Graph-local entry point: the K-2 forces grounding (K-PS2-1/2)
      // lives in the attested ngss-k2-physical-science graph, which
      // cannot be referenced cross-graph.
      entryPoint: true,
    },

    // ---- Grade 4 ----
    {
      id: "ngss.4-PS3-1",
      title: "Energy and motion",
      description: "I can explain that the faster an object moves, the more energy it has.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS3-1" }],
      prerequisites: ["ngss.3-PS2-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps3-1"],
      evidenceStatements: [
        "Explains, after rolling the same ball at different speeds into a cup or block, that the faster ball moved the target farther because it carried more energy",
        "Uses observations from two collisions to state, write, or select which moving object had more energy and the evidence for it",
      ],
    },
    {
      id: "ngss.4-ESS2-1",
      title: "Weathering and erosion",
      description:
        "I can make observations and measurements to show how rocks change over time due to weathering.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS2-1" }],
      prerequisites: [],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess2-1"],
      evidenceStatements: [
        "Observes rock or mineral samples before and after freeze-thaw cycles, shaking in a jar, or dripping weak acid, and records how the pieces cracked, crumbled, or wore down",
        "Measures or compares the size, mass, or surface of samples before and after a weathering test and matches each change to its cause",
      ],
      // Graph-local entry point: the K-2 earth-change grounding
      // (2-ESS1-1 and peers) lives in the k12w1-science-k-8 expansion
      // graph, which cannot be referenced cross-graph.
      entryPoint: true,
    },

    // ---- Grade 5 ----
    {
      id: "ngss.5-PS1-1",
      title: "Particle model of matter",
      description:
        "I can use a model to show that matter is made of particles too small to be seen.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS1-1" }],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps1-1"],
      evidenceStatements: [
        "Builds or draws a model with dots or beads showing that a smell spreading, sugar dissolving, or a balloon inflating is explained by particles too small to see",
        "Uses the model to explain, in speech, writing, or selection, where the 'invisible' matter is in a named everyday case",
      ],
      // Graph-local entry point: the K-2 matter grounding (2-PS1-1/4)
      // lives in the attested ngss-k2-physical-science graph, which
      // cannot be referenced cross-graph.
      entryPoint: true,
    },
    {
      id: "ngss.5-ESS1-1",
      title: "Stars and the Sun",
      description:
        "I can explain that the Sun is a star and looks brighter than other stars because it is closer to Earth.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-ESS1-1" }],
      prerequisites: [],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.5-ess1-1"],
      evidenceStatements: [
        "States the claim that the sun looks brightest because it is the closest star and supports it with a distance comparison, such as identical flashlights viewed near and far",
        "Tells, writes, or selects why the sun looks far brighter than other stars even though many of those stars give off more light: the sun is enormously closer to Earth",
      ],
      // Graph-local entry point: the grade-1 sky-patterns grounding
      // (1-ESS1-1/2) lives in the k12w1-science-k-8 expansion graph,
      // which cannot be referenced cross-graph.
      entryPoint: true,
    },

    // ---- Grade 6 (MS- pack, anchored to grade 6) ----
    {
      id: "ngss.MS-PS1-1.g6",
      title: "Molecular models of substances",
      description:
        "I can build a model that shows how atoms join to form molecules of a substance.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-1" }],
      prerequisites: ["ngss.5-PS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-1"],
      evidenceStatements: [
        "Builds ball-and-stick or drawn models of simple molecules such as water or carbon dioxide, showing which atoms each contains",
        "Names the kind and number of each atom in a modeled simple molecule and shows how the model represents the atoms joined together",
      ],
    },
    {
      id: "ngss.MS-LS1-1.g6",
      title: "Cells are the building blocks of life",
      description:
        "I can use evidence to show that all living things are made of one or more cells.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-1" }],
      prerequisites: ["ngss.3-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-1"],
      evidenceStatements: [
        "Examines prepared slides or micrograph images and records whether each specimen shows cells",
        "Uses the observations to argue that living things are made of one or more cells, addressing one non-living counterexample",
      ],
    },

    // ---- Grade 7 (MS- pack, anchored to grade 7) ----
    {
      id: "ngss.MS-PS2-2.g7",
      title: "Forces between interacting objects",
      description:
        "I can plan an investigation showing that the motion of an object depends on the sum of forces on it and its mass.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS2-2" }],
      prerequisites: ["ngss.4-PS3-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps2-2"],
      evidenceStatements: [
        "Plans an investigation varying force or mass on a cart and measuring the change in motion, with controlled variables identified",
        "Uses the collected data to state how the object's change in motion depends on both the total force and the object's mass",
      ],
    },
    {
      id: "ngss.MS-LS2-4.g7",
      title: "Ecosystem disruption",
      description:
        "I can argue from evidence that changes to physical or biological parts of an ecosystem affect its populations.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS2-4" }],
      prerequisites: [],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls2-4"],
      evidenceStatements: [
        "Constructs an argument from a data set, such as a stream study before and after a drought, that a physical or biological change shifted the ecosystem's populations",
        "Distinguishes the empirical evidence in the argument from the reasoning that connects it to the claim",
      ],
      // Graph-local entry point: the elementary ecosystems grounding
      // (3-LS4-3, 5-LS2-1 and peers) lives in the k12w1-science-k-8
      // expansion graph, which cannot be referenced cross-graph.
      entryPoint: true,
    },

    // ---- Grade 8 (MS- pack, anchored to grade 8) ----
    {
      id: "ngss.MS-ESS1-1.g8",
      title: "Earth, Sun, and Moon system",
      description:
        "I can use a model of the Earth-Sun-Moon system to explain lunar phases, eclipses, and seasons.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS1-1" }],
      prerequisites: ["ngss.5-ESS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess1-1"],
      evidenceStatements: [
        "Uses a lamp-and-globe or orbit-diagram model to reproduce the repeating cycle of moon phases",
        "Uses the model to explain why the Moon's tilted orbit lets eclipses happen only at some alignments, and why seasons follow the tilt of Earth's rotation axis relative to its orbital plane",
      ],
    },
    {
      id: "ngss.MS-PS3-1.g8",
      title: "Kinetic energy and mass",
      description:
        "I can construct and interpret graphs to describe the relationships of kinetic energy to mass and speed.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS3-1" }],
      prerequisites: ["ngss.MS-PS2-2.g7"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps3-1"],
      evidenceStatements: [
        "Constructs graphs from given or collected data relating kinetic energy to mass and to speed",
        "Interprets the graphs to state that kinetic energy grows in proportion to mass and much faster with speed, citing data points",
      ],
    },
  ],
};

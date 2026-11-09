import type { SkillGraph } from "../types.js";

/**
 * Creative Arts — K-12 depth completion graph for Muse.
 * Source: National Core Arts Standards — Visual Arts, grades 1-2
 * (NCCAS 2014).
 *
 * The existing Muse graphs leave grades 1 and 2 without any skill node:
 * `ncas-creative-arts-k2` places all five of its skills at gradeBand
 * "K", and `ncas-creative-arts-3-12` starts at grade 3. This graph
 * fills exactly those two missing bands — additively, never renaming
 * or replacing existing nodes.
 *
 * Framework codes are verbatim published NCAS Visual Arts grade-level
 * performance-standard codes (`VA:<process><anchor>.<grade><indicator>`),
 * unlike the anchor-level handles used in the 3-12 starter graph.
 */
export const creativeArtsK12Depth: SkillGraph = {
  id: "creative-arts-k12-depth",
  title: "Creative Arts — K-12 Depth Completion (Grades 1-2, NCAS-aligned)",
  version: "1.0.0",
  source: "National Core Arts Standards — Visual Arts, grades 1-2 (NCCAS 2014)",
  framework: "NCAS",
  subject: "creative_arts",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "ncas.arts.depth.1.investigate-ideas",
      title: "Use observation to prepare for art-making",
      description:
        "I can look closely at things around me and investigate them to get ready to make a work of art.",
      subject: "creative_arts",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Cr1.2.1a",
          label:
            "Use observation and investigation in preparation for making a work of art.",
        },
      ],
      prerequisites: [],
    },
    {
      id: "ncas.arts.depth.1.explore-tools",
      title: "Explore uses of art materials and tools",
      description:
        "I can try out different art materials and tools to discover what each one can do.",
      subject: "creative_arts",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Cr2.1.1a",
          label: "Explore uses of materials and tools to create works of art or design.",
        },
      ],
      prerequisites: [],
    },
    {
      id: "ncas.arts.depth.1.compare-images",
      title: "Compare images of the same subject",
      description:
        "I can compare two images that show the same subject and tell how they are alike and different.",
      subject: "creative_arts",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Re7.2.1a",
          label: "Compare images that represent the same subject.",
        },
      ],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "ncas.arts.depth.2.brainstorm-approaches",
      title: "Brainstorm approaches to an art problem",
      description:
        "I can brainstorm with others to find more than one way to solve an art or design problem.",
      subject: "creative_arts",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Cr1.1.2a",
          label: "Brainstorm collaboratively multiple approaches to an art or design problem.",
        },
      ],
      prerequisites: ["ncas.arts.depth.1.investigate-ideas"],
    },
    {
      id: "ncas.arts.depth.2.experiment-materials",
      title: "Experiment with materials to explore interests",
      description:
        "I can experiment with different materials and tools to explore my own interests in a work of art or design.",
      subject: "creative_arts",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Cr2.1.2a",
          label:
            "Experiment with various materials and tools to explore personal interests in a work of art or design.",
        },
      ],
      prerequisites: ["ncas.arts.depth.1.explore-tools"],
    },
    {
      id: "ncas.arts.depth.2.discuss-choices",
      title: "Discuss and reflect on artistic choices",
      description:
        "I can talk with classmates about the choices I made while creating my artwork and think about what I might change.",
      subject: "creative_arts",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "VA:Cr3.1.2a",
          label: "Discuss and reflect with peers about choices made in creating artwork.",
        },
      ],
      prerequisites: ["ncas.arts.depth.2.experiment-materials"],
    },
  ],
};

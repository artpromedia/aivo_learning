import type { SkillGraph } from "../types.js";

/**
 * Music — K-12 depth completion graph for Cadence.
 * Source: National Core Arts Standards — Music, PK-8 General Music
 * strand (NCAS / NAfME, 2014).
 *
 * The existing Cadence graphs leave grades 1 and 2 without any skill
 * node: `ncas-music-k2` places all five of its skills at gradeBand "K",
 * `ncas-music-3-8` starts at grade 3, and `ncas-music-9-12` covers high
 * school. This graph fills exactly those two missing bands — additively,
 * never renaming or replacing existing nodes.
 *
 * Framework codes are verbatim published NCAS general-music grade-level
 * codes (`MU:<process><anchor>.<grade><indicator>`), unlike the
 * approximate anchor-level handles used in the earlier starter graphs.
 */
export const musicK12Depth: SkillGraph = {
  id: "music-k12-depth",
  title: "Music — K-12 Depth Completion (Grades 1-2, NCAS-aligned)",
  version: "1.0.0",
  source: "National Core Arts Standards — Music, General Music grades 1-2 (NAfME 2014)",
  framework: "NCAS",
  subject: "music",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "ncas.music.depth.1.create-ideas",
      title: "Create a short musical idea for a purpose",
      description:
        "I can make up a short musical idea, like an answer to a musical question, with limited guidance.",
      subject: "music",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Cr1.1.1a",
          label:
            "With limited guidance, create musical ideas (such as answering a musical question) for a specific purpose.",
        },
      ],
      prerequisites: [],
    },
    {
      id: "ncas.music.depth.1.read-rhythm-notation",
      title: "Read and perform rhythm patterns from notation",
      description:
        "I can read short rhythm patterns written in iconic or standard notation and perform them.",
      subject: "music",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Pr4.2.1b",
          label:
            "When analyzing selected music, read and perform rhythmic patterns using iconic or standard notation.",
        },
      ],
      prerequisites: [],
    },
    {
      id: "ncas.music.depth.1.identify-concepts",
      title: "Identify beat and pitch in different music",
      description:
        "I can point out how beat and pitch are used in different styles of music, with limited guidance.",
      subject: "music",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Re7.2.1a",
          label:
            "With limited guidance, demonstrate and identify how specific music concepts (such as beat or pitch) are used in various styles of music for a purpose.",
        },
      ],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "ncas.music.depth.2.improvise-patterns",
      title: "Improvise rhythmic and melodic patterns",
      description:
        "I can improvise short rhythmic and melodic patterns and musical ideas for a specific purpose.",
      subject: "music",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Cr1.1.2a",
          label: "Improvise rhythmic and melodic patterns and musical ideas for a specific purpose.",
        },
      ],
      prerequisites: ["ncas.music.depth.1.create-ideas"],
    },
    {
      id: "ncas.music.depth.2.read-melodic-notation",
      title: "Read rhythmic and melodic patterns from notation",
      description:
        "I can read and perform rhythmic AND melodic patterns using iconic or standard notation.",
      subject: "music",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Pr4.2.2b",
          label:
            "When analyzing selected music, read and perform rhythmic and melodic patterns using iconic or standard notation.",
        },
      ],
      prerequisites: ["ncas.music.depth.1.read-rhythm-notation"],
    },
    {
      id: "ncas.music.depth.2.describe-concept-purpose",
      title: "Describe how music concepts support a purpose",
      description:
        "I can describe how concepts like tempo, dynamics, or melody support what a piece of music is for.",
      subject: "music",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NCAS",
          code: "MU:Re7.2.2a",
          label:
            "Describe how specific music concepts are used to support a specific purpose in music.",
        },
      ],
      prerequisites: ["ncas.music.depth.1.identify-concepts"],
    },
  ],
};

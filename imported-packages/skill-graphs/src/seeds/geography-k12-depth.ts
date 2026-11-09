import type { SkillGraph } from "../types.js";

/**
 * NCGE Geography — depth graph filling the K-12 band gaps left by
 * Atlas's existing graphs (honest-coverage sprint).
 *
 * `ncge-geography-k2` carries skill nodes only at gradeBand "K", and
 * `ncge-geography-3-12` covers exactly one node per band 3-12, so
 * grades 1 and 2 had no routable skill node anywhere in Atlas's
 * `skillGraphRefs` (`prek-geography-foundations` covers PRE_K only).
 * This graph adds three skills per missing band, additively — no
 * existing graph or node is renamed or removed.
 *
 * Every frameworkRef cites one of the 18 National Geography Standards
 * from "Geography for Life" (NCGE/NGS/AAG, 2nd ed. 2012), using the
 * same "Standard N" code convention as the existing NCGE seeds:
 *   Standard 1   Use maps and other geographic representations,
 *                geospatial technologies, and spatial thinking to
 *                understand and communicate information.
 *   Standard 3   Analyze the spatial organization of people, places,
 *                and environments on Earth's surface.
 *   Standard 4   The physical and human characteristics of places.
 *   Standard 12  The processes, patterns, and functions of human
 *                settlement.
 * Geography for Life bands its expectations K-4; the gradeBand on each
 * skill records where the skill is introduced in this sequence.
 * Prerequisites stay within this graph (validateGraph enforces this).
 */
export const geographyK12Depth: SkillGraph = {
  id: "geography-k12-depth",
  title: "Geography — K-12 Depth (Grades 1-2 band fill, NCGE-aligned)",
  version: "1.0.0",
  source: "Geography for Life: National Geography Standards (NCGE, 2nd ed. 2012), K-4 band",
  framework: "NCGE",
  subject: "geography",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "ncge.depth.1.S1.symbols",
      title: "Read map symbols using a map key",
      description:
        "I can use a map key to tell what the symbols and colors on a simple map stand for.",
      subject: "geography",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 1" }],
      prerequisites: [],
    },
    {
      id: "ncge.depth.1.S3.position",
      title: "Describe where places are with position words",
      description:
        "I can use words like near, far, next to, and between to tell where places are on a map.",
      subject: "geography",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 3" }],
      prerequisites: ["ncge.depth.1.S1.symbols"],
    },
    {
      id: "ncge.depth.1.S4.community",
      title: "Name physical and human features of my community",
      description:
        "I can point out natural features like hills and streams and people-made features like roads and schools in my community.",
      subject: "geography",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 4" }],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "ncge.depth.2.S1.directions",
      title: "Use cardinal directions on maps",
      description:
        "I can use north, south, east, and west with a compass rose to find and describe places on a map.",
      subject: "geography",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 1" }],
      prerequisites: ["ncge.depth.1.S1.symbols"],
    },
    {
      id: "ncge.depth.2.S4.compare-places",
      title: "Compare the features of different places",
      description:
        "I can compare two places by their land, water, weather, and the ways people live there.",
      subject: "geography",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 4" }],
      prerequisites: ["ncge.depth.1.S4.community"],
    },
    {
      id: "ncge.depth.2.S12.settlement",
      title: "Explain why people settle where they do",
      description:
        "I can explain why towns often grow near rivers, farmland, or crossroads.",
      subject: "geography",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NCGE", code: "Standard 12" }],
      prerequisites: ["ncge.depth.1.S4.community"],
    },
  ],
};

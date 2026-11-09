import type { SkillGraph } from "../types.js";

/**
 * SHAPE America PE & Health — depth graph filling the K-12 band gaps
 * left by Vigor's existing graphs (honest-coverage sprint).
 *
 * `shape-pe-health-k2` carries skill nodes only at gradeBand "K", so
 * grades 1 and 2 had no skill node anywhere in Vigor's
 * `skillGraphRefs` (`prek-pe-health-foundations` covers PRE_K only).
 * `shape-pe-health-3-12` declares gradeBand "3" at the graph level but
 * its member skills start at grade 4, so grade 3 had no skill-level
 * node either. This graph adds skills at bands 1, 2, and 3,
 * additively — no existing graph or node is renamed or removed.
 *
 * Every frameworkRef cites a SHAPE America Grade-Level Outcome from
 * the National Standards & Grade-Level Outcomes for K-12 Physical
 * Education (2014), using the document's own `S<std>.E<outcome>.<grade>`
 * elementary code convention:
 *   S1.E1   Locomotor: hopping, galloping, running, sliding, skipping
 *   S1.E27  Jumping rope
 *   S2.E1   Movement concepts: space
 *   S2.E2   Movement concepts: pathways, shapes, levels
 *   S3.E3   Fitness knowledge
 *   S3.E6   Nutrition
 *   S4.E6   Safety
 * Prerequisites stay within this graph (validateGraph enforces this)
 * and only run from lower to higher grades. DAPE adaptations are
 * applied at session-plan time from the learner's `dape_profile`, per
 * Vigor's adapted-PE track.
 */
export const peHealthK12Depth: SkillGraph = {
  id: "pe-health-k12-depth",
  title: "PE & Health — K-12 Depth (Grades 1-3 band fill, SHAPE-aligned)",
  version: "1.0.0",
  source: "SHAPE America National Standards & Grade-Level Outcomes for K-12 PE (2014)",
  framework: "SHAPE",
  subject: "pe_health",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "shape.depth.1.s1.locomotor-mature",
      title: "Hop, gallop, jog, and slide with a mature pattern",
      description:
        "I can hop, gallop, jog, and slide smoothly, using the full movement pattern for each skill.",
      subject: "pe_health",
      gradeBand: "1",
      frameworkRefs: [{ framework: "SHAPE", code: "S1.E1.1" }],
      prerequisites: [],
    },
    {
      id: "shape.depth.1.s2.space-awareness",
      title: "Move safely in self-space and general space",
      description:
        "I can tell the difference between my own space and shared space, and move through both without collisions.",
      subject: "pe_health",
      gradeBand: "1",
      frameworkRefs: [{ framework: "SHAPE", code: "S2.E1.1" }],
      prerequisites: [],
    },
    {
      id: "shape.depth.1.s3.heart-muscle",
      title: "Know the heart is a muscle that grows stronger with activity",
      description:
        "I can explain that my heart is a muscle and that active play makes it stronger.",
      subject: "pe_health",
      gradeBand: "1",
      frameworkRefs: [{ framework: "SHAPE", code: "S3.E3.1" }],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "shape.depth.2.s1.jump-rope",
      title: "Jump a self-turned rope with a consistent rhythm",
      description:
        "I can jump a self-turned rope several times in a row, forward and backward.",
      subject: "pe_health",
      gradeBand: "2",
      frameworkRefs: [{ framework: "SHAPE", code: "S1.E27.2" }],
      prerequisites: ["shape.depth.1.s1.locomotor-mature"],
    },
    {
      id: "shape.depth.2.s2.pathways-levels",
      title: "Combine shapes, levels, and pathways while traveling",
      description:
        "I can travel along straight, curved, and zigzag pathways at different levels in a movement sequence.",
      subject: "pe_health",
      gradeBand: "2",
      frameworkRefs: [{ framework: "SHAPE", code: "S2.E2.2" }],
      prerequisites: ["shape.depth.1.s2.space-awareness"],
    },
    {
      id: "shape.depth.2.s3.nutrition-balance",
      title: "Recognize the balance of good nutrition and physical activity",
      description:
        "I can explain that food is fuel and that healthy eating and being active work together to keep me healthy.",
      subject: "pe_health",
      gradeBand: "2",
      frameworkRefs: [{ framework: "SHAPE", code: "S3.E6.2" }],
      prerequisites: ["shape.depth.1.s3.heart-muscle"],
    },

    // ---- Grade 3 ----
    {
      id: "shape.depth.3.s3.fitness-concept",
      title: "Describe fitness and activities that build it",
      description:
        "I can describe what physical fitness means and give examples of activities that improve it.",
      subject: "pe_health",
      gradeBand: "3",
      frameworkRefs: [{ framework: "SHAPE", code: "S3.E3.3" }],
      prerequisites: ["shape.depth.2.s3.nutrition-balance"],
    },
    {
      id: "shape.depth.3.s4.safe-independent",
      title: "Work independently and safely in activity settings",
      description:
        "I can follow safety rules and use equipment responsibly without constant reminders.",
      subject: "pe_health",
      gradeBand: "3",
      frameworkRefs: [{ framework: "SHAPE", code: "S4.E6.3" }],
      prerequisites: ["shape.depth.1.s2.space-awareness"],
    },
  ],
};

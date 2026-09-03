import type { SkillGraph } from "../types.js";

/**
 * C3 Framework — Social Studies depth graph filling the K-12 band gaps
 * left by Chrono's three existing graphs (honest-coverage sprint).
 *
 * `c3-social-studies-k2` carries skill nodes only at gradeBand "K", and
 * `c3-social-studies-3-8` / `c3-social-studies-9-12` cover 3-8 and 9-12,
 * so grades 1 and 2 had no routable skill node anywhere in Chrono's
 * `skillGraphRefs`. This graph adds three skills per missing band,
 * additively — no existing graph or node is renamed or removed.
 *
 * Every frameworkRef cites a real NCSS C3 (2013) K-2 band indicator:
 *   D2.His.1.K-2  "Create a chronological sequence of multiple events."
 *   D2.His.2.K-2  "Compare life in the past to life today."
 *   D2.Geo.1.K-2  "Construct maps, graphs, and other representations of
 *                  familiar places."
 *   D2.Geo.2.K-2  "Use maps, globes, and other simple geographic models
 *                  to identify cultural and environmental characteristics
 *                  of places."
 *   D2.Civ.1.K-2  "Describe roles and responsibilities of people in
 *                  authority."
 *   D2.Eco.1.K-2  "Explain how scarcity necessitates decision making."
 * The C3 framework bands these indicators as K-2; the gradeBand on each
 * skill records where the skill is introduced in this sequence.
 * Prerequisites stay within this graph (validateGraph enforces this).
 */
export const socialStudiesK12Depth: SkillGraph = {
  id: "social-studies-k12-depth",
  title: "Social Studies — K-12 Depth (Grades 1-2 band fill, C3-aligned)",
  version: "1.0.0",
  source: "NCSS C3 Framework for Social Studies State Standards (2013), K-2 band indicators",
  framework: "C3",
  subject: "social_studies",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "c3.depth.1.His.1",
      title: "Put familiar events in time order",
      description:
        "I can put events from my family, school, or community in the order they happened.",
      subject: "social_studies",
      gradeBand: "1",
      frameworkRefs: [{ framework: "C3", code: "D2.His.1.K-2" }],
      prerequisites: [],
    },
    {
      id: "c3.depth.1.Geo.1",
      title: "Make a simple map of a familiar place",
      description: "I can draw and label a simple map of my classroom, home, or neighborhood.",
      subject: "social_studies",
      gradeBand: "1",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.1.K-2" }],
      prerequisites: [],
    },
    {
      id: "c3.depth.1.Eco.1",
      title: "Tell needs from wants",
      description:
        "I can tell the difference between things people need and things people want, and explain why we cannot have everything.",
      subject: "social_studies",
      gradeBand: "1",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.1.K-2" }],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "c3.depth.2.Civ.1",
      title: "Describe what leaders and people in authority do",
      description:
        "I can describe the jobs of leaders like teachers, principals, and mayors, and explain why communities give them those roles.",
      subject: "social_studies",
      gradeBand: "2",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.1.K-2" }],
      prerequisites: [],
    },
    {
      id: "c3.depth.2.His.2",
      title: "Compare life in the past with life today",
      description:
        "I can compare how people lived long ago with how we live today, using examples like school, travel, and communication.",
      subject: "social_studies",
      gradeBand: "2",
      frameworkRefs: [{ framework: "C3", code: "D2.His.2.K-2" }],
      prerequisites: ["c3.depth.1.His.1"],
    },
    {
      id: "c3.depth.2.Geo.2",
      title: "Use maps and globes to describe places",
      description:
        "I can use simple maps and globes to name and describe the features of places near me and far away.",
      subject: "social_studies",
      gradeBand: "2",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.2.K-2" }],
      prerequisites: ["c3.depth.1.Geo.1"],
    },
  ],
};

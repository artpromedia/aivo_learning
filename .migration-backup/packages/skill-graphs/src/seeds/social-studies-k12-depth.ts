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
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-1-k-2"],
      evidenceStatements: [
        "Places three or more event cards on a timeline strip in the order the events happened",
        "Tells or shows which event came first and which came last after sequencing",
      ],
      // Deliberate progression start: opens this graph's history strand.
      entryPoint: true,
    },
    {
      id: "c3.depth.1.Geo.1",
      title: "Make a simple map of a familiar place",
      description: "I can draw and label a simple map of my classroom, home, or neighborhood.",
      subject: "social_studies",
      gradeBand: "1",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.1.K-2" }],
      prerequisites: [],
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.c3.d2-geo-1-k-2"],
      evidenceStatements: [
        "Draws or builds a simple map of a familiar place with at least three labeled or pictured features",
        "Places picture labels on the map spots that match where the real things are",
      ],
      // Deliberate progression start: opens this graph's geography strand.
      entryPoint: true,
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
      subDomain: "economics",
      universeRefs: ["u.social-studies.c3.d2-eco-1-k-2"],
      evidenceStatements: [
        "Shows what to do when there are fewer items than people, such as sharing or taking turns, in an acted-out scenario",
        "Tells or selects why a choice was needed when not everyone could have one",
      ],
      // Deliberate progression start: opens this graph's economics strand.
      entryPoint: true,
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
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-1-k-2"],
      evidenceStatements: [
        "Matches people in authority, like teacher, principal, and crossing guard, to the job each is responsible for",
        "Tells or shows which person to go to for a named problem at school, and why that person",
      ],
      // Deliberate progression start: opens this graph's civics strand.
      entryPoint: true,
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
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-2-k-2"],
      evidenceStatements: [
        "Sorts then-and-now picture pairs for school, travel, and communication and names one difference",
        "Tells or shows one thing from daily life that has stayed the same from long ago to today",
      ],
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
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.c3.d2-geo-2-k-2"],
      evidenceStatements: [
        "Uses a simple map or globe to tell or show two things about a named place, such as its land, water, or buildings",
        "Points to one place near home and one far away on a map or globe and names or selects a feature of each",
      ],
      // Evidence stays within the attested maps-and-globes description; the
      // entry's photograph modality is the draft remainder skill
      // c3.depth.2.Geo.2.photographs in k12w1-social-studies-k-8
      // (scope_conflict in the SME sheet).
    },
  ],
};

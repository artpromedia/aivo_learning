import type { SkillGraph } from "../types.js";

/**
 * C3 Framework — Social Studies, Grades 3–8.
 *
 * AI-DRAFT — anchored to public-domain NCSS C3 Framework (2013) indicator
 * codes (D1.1.3-5, D2.His.1.3-5, etc.). NOT YET reviewed by a credentialed
 * social-studies curriculum designer; the runtime should treat skills from
 * this graph as `scaffold` quality (see `chrono.coverageMatrix`) until SME
 * sign-off lands. The pattern mirrors `c3-social-studies-k2.ts`: skills
 * thread the four C3 dimensions (questions → concepts → sources →
 * communication) across the History, Civics, Geography, and Economics
 * strands.
 *
 * Each grade contributes a small spine — one or two skills per strand —
 * deliberately *not* exhaustive. The intent is to give the planner a
 * routable surface at every grade, with prerequisites that ladder cleanly
 * from K–2 (within this graph; cross-graph refs would fail validateGraph).
 */
export const c3SocialStudies3To8: SkillGraph = {
  id: "c3-social-studies-3-8",
  title: "Social Studies & History — Grades 3–8 (C3 / NCSS-aligned)",
  version: "1.0.0",
  source: "NCSS C3 Framework for Social Studies State Standards (2013), grades 3–8 indicators",
  framework: "C3",
  subject: "social_studies",
  gradeBand: "3",
  skills: [
    // ---- Grade 3: Local communities ----
    {
      id: "c3.3.D1.Q1",
      title: "Ask focused questions about a community",
      description: "I can ask a focused question about how people live and work in my community.",
      subject: "social_studies",
      gradeBand: "3",
      frameworkRefs: [{ framework: "C3", code: "D1.1.3-5" }],
      prerequisites: [],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d1-1-3-5"],
      evidenceStatements: [
        "Writes or dictates a focused question about how people live or work in a community",
        "Tells or writes why classmates or adults would also want the question answered",
      ],
      // Graph-local entry point: the true prerequisite (D1.1.K-2's skill)
      // lives in the attested c3-social-studies-k2 graph.
      entryPoint: true,
    },
    {
      id: "c3.3.D2.His.1",
      title: "Identify change and continuity over time",
      description: "I can describe how my community has changed and what has stayed the same.",
      subject: "social_studies",
      gradeBand: "3",
      frameworkRefs: [{ framework: "C3", code: "D2.His.1.3-5" }],
      prerequisites: [],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-1-3-5"],
      evidenceStatements: [
        "Orders pictures or notes of a community's changes in time order and marks one thing that stayed the same across them",
        "Describes one change in the community and roughly when it happened",
      ],
      // Graph-local entry point: the true prerequisite (D2.His.1.K-2's
      // skill) lives in the attested social-studies-k12-depth graph.
      entryPoint: true,
    },
    {
      id: "c3.3.D2.Geo.2",
      title: "Read a map of a region",
      description: "I can use a map's key, scale, and directions to describe a place near me.",
      subject: "social_studies",
      gradeBand: "3",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.2.3-5" }],
      prerequisites: [],
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.c3.d2-geo-2-3-5"],
      evidenceStatements: [
        "Uses a map's key, scale markings, and compass directions to describe where a nearby place is",
        "Answers location questions, such as what lies north of the park, from the map",
      ],
      // Graph-local entry point: the true prerequisite (D2.Geo.2.K-2's
      // skill) lives in the attested social-studies-k12-depth graph.
      entryPoint: true,
    },
    {
      id: "c3.3.D2.Civ.6",
      title: "Explain roles of community workers and leaders",
      description: "I can name jobs in my community and explain how leaders are chosen.",
      subject: "social_studies",
      gradeBand: "3",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.6.3-5" }],
      prerequisites: [],
      subDomain: "civics",
      // Covers the organizational-roles side of the entry; the entry's
      // benefits/challenges analysis is the draft remainder skill
      // c3.3.D2.Civ.6.benefits-challenges in k12w1-social-studies-k-8.
      universeRefs: ["u.social-studies.c3.d2-civ-6-3-5"],
      evidenceStatements: [
        "Names several community jobs and the shared need each one serves",
        "Explains one way local leaders are chosen, such as by election or appointment",
      ],
      // Graph-local entry point: the true prerequisites (K-2 civics
      // skills) live in the attested K-2 graphs.
      entryPoint: true,
    },

    // ---- Grade 4: State / region history & geography ----
    {
      id: "c3.4.D2.His.2",
      title: "Compare perspectives on a historical event",
      description: "I can compare how different people remembered or experienced the same event.",
      subject: "social_studies",
      gradeBand: "4",
      frameworkRefs: [{ framework: "C3", code: "D2.His.4.3-5" }],
      prerequisites: ["c3.3.D2.His.1"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-4-3-5"],
      evidenceStatements: [
        "Retells one event from two participants' viewpoints, keeping the facts the same",
        "Explains one reason the two people experienced or remembered the event differently",
      ],
    },
    {
      id: "c3.4.D2.Geo.6",
      title: "Explain how geography shapes settlement",
      description: "I can explain why people settle near rivers, mountains, or coasts.",
      subject: "social_studies",
      gradeBand: "4",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.6.3-5" }],
      prerequisites: ["c3.3.D2.Geo.2"],
      subDomain: "geography-in-social-studies",
      // Covers the entry's environmental settlement reasons; the cultural
      // pull factors are the draft remainder skill
      // c3.3.D2.Geo.6.cultural-reasons in k12w1-social-studies-k-8.
      universeRefs: ["u.social-studies.c3.d2-geo-6-3-5"],
      evidenceStatements: [
        "Explains why people settled near a river, coast, or mountain pass in a mapped example",
        "Predicts which of two mapped sites more people would settle at and gives an environmental reason",
      ],
    },
    {
      id: "c3.4.D2.Eco.1",
      title: "Describe scarcity and choice",
      description: "I can explain why people can't have everything they want and how they decide.",
      subject: "social_studies",
      gradeBand: "4",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.1.3-5" }],
      prerequisites: [],
      subDomain: "economics",
      universeRefs: ["u.social-studies.c3.d2-eco-1-3-5"],
      evidenceStatements: [
        "Lists one benefit and one cost for each of two options before picking one",
        "Explains a decision by comparing what is gained with what is given up",
      ],
      // Graph-local entry point: the true prerequisite (D2.Eco.1.K-2's
      // skill) lives in the attested social-studies-k12-depth graph.
      entryPoint: true,
    },

    // ---- Grade 5: US history foundations ----
    {
      id: "c3.5.D2.His.3",
      title: "Order key events in early US history",
      description:
        "I can place major events from indigenous societies through the founding era on a timeline.",
      subject: "social_studies",
      gradeBand: "5",
      frameworkRefs: [{ framework: "C3", code: "D2.His.1.3-5" }],
      prerequisites: ["c3.4.D2.His.2"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-1-3-5"],
      evidenceStatements: [
        "Places major early-American events in order on a timeline with era labels",
        "Uses the finished timeline to tell which of two developments came first",
      ],
    },
    {
      id: "c3.5.D2.Civ.2",
      title: "Explain rights and responsibilities of citizens",
      description:
        "I can name rights citizens have and responsibilities they share, and give examples.",
      subject: "social_studies",
      gradeBand: "5",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.2.3-5" }],
      prerequisites: ["c3.3.D2.Civ.6"],
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-2-3-5"],
      evidenceStatements: [
        "Names rights community members hold and responsibilities that go with them, with an everyday example of each",
        "Matches scenarios to the right or the responsibility each one shows",
      ],
    },
    {
      id: "c3.5.D3.Src.1",
      title: "Evaluate sources for relevance and accuracy",
      description: "I can decide which sources help answer my question and which might be biased.",
      subject: "social_studies",
      gradeBand: "5",
      frameworkRefs: [{ framework: "C3", code: "D3.1.3-5" }],
      prerequisites: ["c3.3.D1.Q1"],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d3-1-3-5"],
      evidenceStatements: [
        "Sorts provided sources into helps-my-question and does-not-help piles and explains one sorting decision",
        "Points out who made a source and when, and tells how that affects whether to trust it for the question",
      ],
    },

    // ---- Grade 6: Ancient & classical civilizations ----
    {
      id: "c3.6.D2.His.2",
      title: "Analyze causes and effects in ancient societies",
      description:
        "I can explain why an ancient society rose or fell and what changed because of it.",
      subject: "social_studies",
      gradeBand: "6",
      frameworkRefs: [{ framework: "C3", code: "D2.His.14.6-8" }],
      prerequisites: ["c3.5.D2.His.3"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-14-6-8"],
      evidenceStatements: [
        "Explains at least two causes behind an ancient society's rise or fall, citing the provided materials",
        "Describes one effect that followed the change and who felt it",
      ],
    },
    {
      id: "c3.6.D2.Geo.4",
      title: "Use thematic maps to compare regions",
      description:
        "I can use climate, population, or resource maps to compare regions of the ancient world.",
      subject: "social_studies",
      gradeBand: "6",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.4.6-8" }],
      prerequisites: ["c3.4.D2.Geo.6"],
    },
    {
      id: "c3.6.D2.Eco.3",
      title: "Explain trade and exchange",
      description:
        "I can explain how trade spread goods, people, and ideas across ancient societies.",
      subject: "social_studies",
      gradeBand: "6",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.3.6-8" }],
      prerequisites: ["c3.4.D2.Eco.1"],
    },

    // ---- Grade 7: World history / world geography ----
    {
      id: "c3.7.D2.His.4",
      title: "Explain multiple causes of historical events",
      description:
        "I can identify several causes — political, economic, social — that led to a major change.",
      subject: "social_studies",
      gradeBand: "7",
      frameworkRefs: [{ framework: "C3", code: "D2.His.14.6-8" }],
      prerequisites: ["c3.6.D2.His.2"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-14-6-8"],
      evidenceStatements: [
        "Identifies political, economic, and social causes of one major historical change, at least one of each",
        "Explains which effects of the change followed from which causes, for two cause-effect pairs",
      ],
    },
    {
      id: "c3.7.D2.Geo.9",
      title: "Explain global interconnections",
      description: "I can explain how migration, trade, and conflict link distant places.",
      subject: "social_studies",
      gradeBand: "7",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.9.6-8" }],
      prerequisites: ["c3.6.D2.Geo.4"],
    },
    {
      id: "c3.7.D3.Src.2",
      title: "Corroborate evidence across sources",
      description:
        "I can compare two or more sources and explain where they agree and where they differ.",
      subject: "social_studies",
      gradeBand: "7",
      frameworkRefs: [{ framework: "C3", code: "D3.2.6-8" }],
      prerequisites: ["c3.5.D3.Src.1"],
      subDomain: "inquiry-and-sources",
      // Covers the entry's corroboration side; the relevance-and-
      // intended-use credibility test is the draft skill c3.6.D3.Src.2
      // in k12w1-social-studies-k-8.
      universeRefs: ["u.social-studies.c3.d3-2-6-8"],
      evidenceStatements: [
        "Compares two or more sources on the same event and lists where they agree and where they differ",
        "Uses a disagreement between the sources to say which point needs more checking before it is believed",
      ],
    },

    // ---- Grade 8: US history (1763–present) ----
    {
      id: "c3.8.D2.His.5",
      title: "Analyze the founding documents",
      description:
        "I can explain the ideas in the Declaration, Constitution, and Bill of Rights using evidence.",
      subject: "social_studies",
      gradeBand: "8",
      frameworkRefs: [{ framework: "C3", code: "D2.His.5.6-8" }],
      prerequisites: ["c3.5.D2.Civ.2"],
    },
    {
      id: "c3.8.D2.Civ.4",
      title: "Explain how the branches of government check power",
      description:
        "I can explain how the legislative, executive, and judicial branches limit each other.",
      subject: "social_studies",
      gradeBand: "8",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.4.6-8" }],
      prerequisites: ["c3.5.D2.Civ.2"],
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-4-6-8"],
      evidenceStatements: [
        "Explains one real example of each branch limiting another, such as a veto, an override, and judicial review",
        "Names which branch is being checked and which is checking in provided scenarios",
      ],
    },
    {
      id: "c3.8.D2.Eco.6",
      title: "Explain how markets allocate resources",
      description:
        "I can explain how prices and incentives guide what is produced and who gets it.",
      subject: "social_studies",
      gradeBand: "8",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.6.6-8" }],
      prerequisites: ["c3.6.D2.Eco.3"],
      subDomain: "economics",
      // Covers the entry's price-as-allocation-signal side; the
      // supply-and-demand shift mechanics are the draft remainder skill
      // c3.6.D2.Eco.6.supply-demand-shifts in k12w1-social-studies-k-8.
      universeRefs: ["u.social-studies.c3.d2-eco-6-6-8"],
      evidenceStatements: [
        "Explains how a price change steers producers toward or away from making a good, using a provided case",
        "Explains how prices and incentives decide who ends up with a scarce good in that case",
      ],
    },
    {
      id: "c3.8.D4.Com.2",
      title: "Construct an evidence-based argument",
      description:
        "I can build an argument about a historical question using evidence from multiple sources.",
      subject: "social_studies",
      gradeBand: "8",
      frameworkRefs: [{ framework: "C3", code: "D4.2.6-8" }],
      prerequisites: ["c3.7.D3.Src.2", "c3.7.D2.His.4"],
    },
  ],
};

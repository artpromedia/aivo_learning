import type { SkillGraph } from "../types.js";

/**
 * CASEL SEL — K-12 depth expansion for Harmony (coverage program).
 *
 * The existing `casel-sel-k2` graph titles itself K-2 but places every
 * skill node at gradeBand "K", leaving bands 1 and 2 with no node in any
 * graph Harmony references; `casel-sel-3-12` covers 3-12. This graph
 * fills exactly those two missing bands, additively — it renames or
 * removes nothing.
 *
 * Source: CASEL Framework for Social and Emotional Learning (2020
 * update). CASEL publishes five named core competencies rather than
 * numeric codes, so `frameworkRefs.code` carries the published
 * competency names verbatim: Self-Awareness, Self-Management, Social
 * Awareness, Relationship Skills, Responsible Decision-Making.
 */
export const selK12Depth: SkillGraph = {
  id: "sel-k12-depth",
  title: "Social-Emotional Learning — K-12 Depth (Grades 1-2)",
  version: "1.0.0",
  source: "CASEL Framework for Social and Emotional Learning (2020) — five core competencies",
  framework: "CASEL",
  subject: "sel",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "casel.g1.self_awareness.body_clues",
      title: "Notice body clues for feelings",
      description:
        "I can notice what my body does (fast heartbeat, tight fists, fluttery tummy) and match it to a feeling word.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CASEL", code: "Self-Awareness" }],
      prerequisites: [],
      // K12-2 completion — annotation fields only (id, title, description,
      // frameworkRefs and prerequisites untouched).
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.1.body-outline-feelings"],
      evidenceStatements: [
        "Marks or places stickers on a body outline to show where a named feeling shows up (tight fists, fast heart, wiggly legs)",
        "Matches a body clue that is named or shown to the feeling word it signals",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.self_awareness.feelings) lives in the casel-sel-k2
      // graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "casel.g1.self_management.calm_choice",
      title: "Pick a calm-down strategy that fits",
      description:
        "I can choose a strategy that fits the moment — deep breaths, counting, or asking for a break — when a feeling gets big.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CASEL", code: "Self-Management" }],
      prerequisites: ["casel.g1.self_awareness.body_clues"],
      // K12-2 completion — annotation fields only.
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.1.three-step-calming"],
      evidenceStatements: [
        "When upset, follows the posted notice-breathe-choose visual and completes all three steps",
        "Points to or names the strategy picked at the 'choose' step and tries it",
      ],
    },
    {
      id: "casel.g1.social_awareness.friend_feelings",
      title: "Listen for a friend's feelings",
      description:
        "I can listen to a friend's words and voice and tell how they are feeling, even when they don't say the feeling word.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CASEL", code: "Social Awareness" }],
      prerequisites: ["casel.g1.self_awareness.body_clues"],
    },

    // ---- Grade 2 ----
    {
      id: "casel.g2.relationship.kind_words",
      title: "Use kind words to solve small problems",
      description:
        "I can use kind, clear words to work out a small problem with a classmate instead of grabbing, yelling, or walking away.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CASEL", code: "Relationship Skills" }],
      prerequisites: [
        "casel.g1.self_management.calm_choice",
        "casel.g1.social_awareness.friend_feelings",
      ],
      // K12-2 completion — annotation fields only.
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.2.dispute-script"],
      evidenceStatements: [
        "In a small dispute, works through the taught script: states the problem, listens to the other side, and picks a fix together",
        "Uses calm, clear words or symbol supports through the whole script instead of grabbing, yelling, or walking away",
      ],
    },
    {
      id: "casel.g2.decision.stop_think",
      title: "Stop and think before choosing",
      description:
        "I can stop, think about what could happen next, and pick the choice that is safe and fair before I act.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CASEL", code: "Responsible Decision-Making" }],
      prerequisites: ["casel.g1.self_management.calm_choice"],
      // K12-2 completion — annotation fields only.
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.2.stop-think-choose"],
      evidenceStatements: [
        "When a small problem comes up, runs the stop-think-choose routine from the visual card, pausing before acting",
        "Tells or shows what could happen next for an option before picking it",
      ],
    },
  ],
};

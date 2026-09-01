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
    },
  ],
};

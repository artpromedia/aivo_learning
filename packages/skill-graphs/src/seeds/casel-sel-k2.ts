import type { SkillGraph } from "../types.js";

/**
 * CASEL 5 — Social-Emotional Learning starter graph for Harmony.
 * Source: CASEL (Collaborative for Academic, Social, and Emotional
 * Learning) Framework, 2020 update.
 *
 * One skill per CASEL competency: Self-Awareness, Self-Management,
 * Social Awareness, Relationship Skills, Responsible Decision-Making.
 * Grade-banded examples are introduced through the K–2 lens.
 */
export const caselSelK2: SkillGraph = {
  id: "casel-sel-k2",
  title: "Social-Emotional Learning — Grades K–2 (CASEL 5)",
  version: "1.0.0",
  source: "CASEL Framework — 5 SEL Competencies (2020)",
  framework: "CASEL",
  subject: "sel",
  gradeBand: "K",
  skills: [
    {
      id: "casel.k2.self_awareness.feelings",
      title: "Name feelings in myself",
      description: "I can name how I feel using words or pictures.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CASEL", code: "Self-Awareness" }],
      prerequisites: [],
      // K12-2 completion — annotation fields only (id, title, description,
      // frameworkRefs and prerequisites untouched).
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.k.five-feeling-checkin"],
      evidenceStatements: [
        "At daily check-in, chooses among five feeling symbols (happy, sad, mad, scared, excited) to show own current feeling",
        "Names, signs, or points to the feeling word that matches own face in a mirror or photo during a feelings game",
      ],
      // Deliberate K strand opener for the self-awareness competency.
      entryPoint: true,
    },
    {
      id: "casel.k2.self_management.calm",
      title: "Use a calm-down strategy",
      description:
        "I can pick a strategy (deep breath, count, take a break) when I feel big feelings.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CASEL", code: "Self-Management" }],
      prerequisites: ["casel.k2.self_awareness.feelings"],
      // K12-2 completion — annotation fields only.
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.k.pick-from-calm-menu"],
      evidenceStatements: [
        "When a feeling gets big, picks one calming step from a visual menu (breaths, water, squeeze, quiet corner) and does it, with an adult reminder as needed",
        "Matches calm-down picture cards to moments when each one would help",
      ],
    },
    {
      id: "casel.k2.social_awareness.perspective",
      title: "Notice how someone else feels",
      description: "I can look at a face or a story and tell how a friend feels.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CASEL", code: "Social Awareness" }],
      prerequisites: ["casel.k2.self_awareness.feelings"],
      // K12-2 completion — annotation fields only.
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.k.match-classmate-feeling"],
      evidenceStatements: [
        "During a circle-time feelings game, matches a feeling card to a classmate's real face or body",
        "Points to the feeling face that fits a character after watching a short acted scene",
      ],
    },
    {
      id: "casel.k2.relationship.share",
      title: "Take turns and share",
      description: "I can take turns and share with a partner during play.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CASEL", code: "Relationship Skills" }],
      prerequisites: ["casel.k2.social_awareness.perspective"],
      // K12-2 completion — annotation fields only. One lesson honestly
      // teaches both turn-taking entries: the skill's own description is
      // "take turns and share".
      subDomain: "relationship-skills",
      universeRefs: [
        "u.social.aivo.relationship-skills.k.follow-turn-cards",
        "u.social.aivo.relationship-skills.k.share-with-timer",
      ],
      evidenceStatements: [
        "Takes own turn and waits through others' turns in a small-group game, following the visual turn-order cards",
        "Shares or trades a wanted material during a joint activity, using a sand timer when both children want the same item",
      ],
    },
    {
      id: "casel.k2.decision.safe",
      title: "Choose a safe and kind option",
      description: "I can stop and pick a choice that is safe and kind.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CASEL", code: "Responsible Decision-Making" }],
      prerequisites: ["casel.k2.self_management.calm", "casel.k2.relationship.share"],
      // K12-2 completion — annotation fields only.
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.k.sort-safe-not-safe"],
      evidenceStatements: [
        "Sorts picture cards into safe and not-safe piles",
        "Takes a not-safe card to an adult, or points to the adult who should see it",
      ],
    },
  ],
};

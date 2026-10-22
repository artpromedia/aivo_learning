/**
 * Chrono (history & social studies) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Two unrelated objectives in the K–2 starter pack, neither a prerequisite
 * of the other in the c3-social-studies-k2 graph:
 *   - D2.His.1 (sequence past, present, future): the reviewed arc lacks only
 *     a transfer item — added in a new context (a growing bean plant);
 *   - D2.Civ.1 (rules and roles in a community): instruction, a low-verbal
 *     independent item, transfer, and a summative rules-vs-roles sort.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_STD_TO_NV, criterion, levels, rubric } from "./helpers.js";

const chronoStarter: DraftPackSupplement = {
  packId: "chrono-history-k2-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "D2.His.1 lacks only a transfer item at every level; D2.Civ.1 lacks instruction and reflection evidence at every level plus low-verbal and non-verbal independent/transfer items. History sequencing and civic rules/roles give Chrono two unrelated objectives.",
  activities: [
    {
      id: "draft-chrono-his-trans-01",
      title: "Yesterday, today, tomorrow in the bean garden",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your class is growing beans! YESTERDAY you pressed a bean seed into a cup of soil. TODAY you see a tiny green sprout poking up. Which picture shows what will happen in the FUTURE, after today?",
      difficulty: "stretch",
      tags: ["context:class-garden"],
      choices: [
        { id: "taller-plant", label: "A taller bean plant with leaves", correct: true },
        { id: "seed-again", label: "The sprout shrinking back into a seed", correct: false },
        { id: "empty-cup", label: "A cup with no soil and no seed", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Seed was yesterday. Sprout is today. Tap what comes tomorrow.",
            responseMode: "pointing",
            supports: ["yesterday/today/tomorrow strip above the choices", "choices named aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The seed card and the sprout card sit on the timeline. Tap the picture that goes in the empty spot after the sprout.",
            responseMode: "selection",
            supports: ["timeline strip with an empty future slot", "picture choices with large targets"],
          },
        },
      },
    },
    {
      id: "draft-chrono-civ-inst-01",
      title: "Rules and roles help a community",
      skillId: "c3.k2.D2.Civ.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A community is a group of people who live, learn, or work together — your class, your family, your town. Communities have RULES that keep people safe and fair, like stopping at a stop sign or taking turns on the slide. Communities also have ROLES — jobs people do to help everyone: the firefighter puts out fires, the mail carrier brings letters, the doctor helps sick people get well. Rules tell us WHAT to do. Roles tell us WHO helps.",
      difficulty: "intro",
      assetRefs: ["img-stop-sign", "img-community-helpers"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Rule: stop at the sign. Role: the firefighter helps. Point to the rule. Point to the helper.",
            responseMode: "pointing",
            supports: ["one picture shown at a time", "the words 'rule' and 'helper' spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "The stop sign glows while 'rule' plays; each helper glows while 'helper' plays. Tap the picture that glows.",
            responseMode: "pointing",
            supports: ["tap-along picture highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-chrono-civ-ind-01",
      title: "A classroom rule that helps everyone learn",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your classroom is a community too. Which of these is a classroom RULE that helps everyone learn?",
      difficulty: "core",
      choices: [
        { id: "raise-hand", label: "Raise your hand and wait for your turn to talk", correct: true },
        { id: "shout", label: "Shout your answer over your friends", correct: false },
        { id: "grab", label: "Take a friend's crayons without asking", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Which one is a good class rule? Tap it.",
            responseMode: "pointing",
            supports: ["each choice shown as a picture card", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child following the class rule.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-chrono-civ-trans-01",
      title: "Rules on the school bus",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Now think about a new place in your community: the school bus. The bus driver's role is to drive everyone safely. Which bus RULE helps the driver keep riders safe?",
      difficulty: "stretch",
      tags: ["context:school-bus"],
      choices: [
        { id: "stay-seated", label: "Stay in your seat while the bus is moving", correct: true },
        { id: "stand-seats", label: "Stand on the seat to see out the window", correct: false },
        { id: "bags-aisle", label: "Leave your backpack in the middle of the aisle", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "On the bus: which rule is safe? Tap it.",
            responseMode: "pointing",
            supports: ["bus pictures for each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the bus rider who is being safe.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-chrono-civ-summ-01",
      title: "Sort it: rule or role?",
      skillId: "c3.k2.D2.Civ.1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know about communities! Drag each card to RULES or to ROLES (helpers): 'Wait your turn on the slide', 'Crossing guard', 'Wash your hands before lunch', and 'Librarian'.",
      difficulty: "core",
      choices: [
        { id: "wait-turn", label: "Wait your turn on the slide", value: "zone-rules" },
        { id: "crossing-guard", label: "Crossing guard", value: "zone-roles" },
        { id: "wash-hands", label: "Wash your hands before lunch", value: "zone-rules" },
        { id: "librarian", label: "Librarian", value: "zone-roles" },
      ],
      rubric: rubric(
        criterion(
          "rules-vs-roles",
          "Distinguishes a rule (what to do) from a role (who helps)",
          "Sorts one card or fewer correctly, or places cards only with full modeling.",
          "Sorts two or three cards correctly, or all four after one hint.",
          "Independently sorts all four cards into rules and roles.",
        ),
        criterion(
          "purpose",
          "Explains why a rule or role helps the community (follow-up turn: say, point, or tap a reason)",
          "Gives no reason, or a reason unrelated to safety, fairness, or helping.",
          "Gives a reason for one card with prompting (e.g., 'so nobody gets hurt').",
          "Gives a fitting reason for a rule AND for a role without prompting.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Rule or helper? Drag each card to its side.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card onto the rule side (stop-sign icon) or the helper side (helper icon).",
            responseMode: "manipulation",
            supports: ["icon-labelled sorting zones", "snap-to-zone assistance"],
          },
        },
      },
    },
  ],
};

/** Chrono supplements (one per pack version). */
export const CHRONO_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [chronoStarter];

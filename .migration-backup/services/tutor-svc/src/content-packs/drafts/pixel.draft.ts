/**
 * Pixel (coding) — draft supplements, PENDING HUMAN REVIEW.
 *
 * `csta.1A.CS.1` (identify computing devices — Computing Systems) lacks a
 * transfer item at every level Pixel declares, and reflection evidence a
 * low-verbal learner can give. With the reviewed `csta.1A.AP.8` loop
 * (sequencing — Algorithms & Programming, no prerequisite link) Pixel gets
 * two unrelated K–2 objectives at STANDARD, SUPPORTED and LOW_VERBAL.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_STD_TO_LV, criterion, levels, rubric } from "./helpers.js";

const codingK2: DraftPackSupplement = {
  packId: "coding-k2-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "csta.1A.CS.1 has reviewed instruction, guided, independent and summative items but no transfer item, and no reflection evidence at LOW_VERBAL. A kitchen-devices transfer item and a multi-select summative close the loop.",
  activities: [
    {
      id: "draft-code-k2-cs-trans-01",
      title: "Computer detectives in the kitchen",
      skillId: "csta.1A.CS.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Computers hide in the kitchen too! Use our test: can you give it instructions, and does it do something back? Which kitchen thing has a computer inside?",
      difficulty: "stretch",
      tags: ["context:kitchen"],
      choices: [
        { id: "microwave", label: "A microwave — you press buttons to set the time and it beeps when done", correct: true },
        { id: "spoon", label: "A wooden spoon", correct: false },
        { id: "cup", label: "A paper cup", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_LV),
        variants: {
          LOW_VERBAL: {
            prompt: "Kitchen things. Which one has a computer inside? Tap it.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices named aloud on touch"],
          },
        },
      },
    },
    {
      id: "draft-code-k2-cs-summ-01",
      title: "Computer detective badge",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "summative",
      prompt: "Computer detective badge! Tap EVERY card that has a computer inside: a smartwatch, a tablet, a teddy bear, and a crayon.",
      difficulty: "core",
      choices: [
        { id: "smartwatch", label: "Smartwatch", correct: true },
        { id: "tablet", label: "Tablet", correct: true },
        { id: "teddy", label: "Teddy bear", correct: false },
        { id: "crayon", label: "Crayon", correct: false },
      ],
      rubric: rubric(
        criterion(
          "identifies-devices",
          "Selects every computing device and no non-computing object",
          "Selects a non-computing object, or misses both devices.",
          "Selects one device correctly, or both devices plus one non-computing object.",
          "Selects exactly the smartwatch and the tablet.",
        ),
        criterion(
          "applies-test",
          "Uses the 'takes instructions and does something back' test (follow-up turn: say, point, or tap the test card)",
          "Gives no reason, or a reason about looks ('it is shiny').",
          "Names the test for one device with prompting.",
          "Uses the instructions test to justify a device AND a non-device.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_LV),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap every computer. Then tap done.",
            responseMode: "pointing",
            supports: ["cards named aloud on touch", "selected cards stay highlighted"],
          },
        },
      },
    },
  ],
};

/** Pixel supplements (one per pack version). */
export const PIXEL_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [codingK2];

/**
 * Compass (life skills & executive function) — draft supplements, PENDING
 * HUMAN REVIEW.
 *
 * Two unrelated K objectives from different graphs, both complete at
 * STANDARD/SUPPORTED in the reviewed packs and extended here to the
 * higher-support levels:
 *   - `executive-function.K.sequence` (follow a short sequence —
 *     cec-executive-function-k-12): transfer at LOW_VERBAL / NON_VERBAL and
 *     pre-symbolic independent, transfer and reflection routines built on
 *     real-object first-then schedules;
 *   - `life-skills.1.independence` (practice personal safety —
 *     cec-life-skills-k-5): the missing guided, independent, transfer and
 *     reflection items, with the reviewed pack's walk-and-stop routine for
 *     pre-symbolic learners.
 * Compass declares no drawing capability, so no item relies on drawing.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, criterion, levels, rubric } from "./helpers.js";

const efK: DraftPackSupplement = {
  packId: "executive-function-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K.sequence is complete at STANDARD/SUPPORTED but lacks transfer at LOW_VERBAL and NON_VERBAL, and independent, transfer and reflection evidence at PRE_SYMBOLIC. These three activities complete it at every level.",
  activities: [
    {
      id: "draft-ef-k-seq-ind-01",
      title: "Toothbrushing in order",
      skillId: "executive-function.K.sequence",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "All by yourself: put the toothbrushing steps in order. Drag 'toothpaste on the brush' to 1, 'brush all your teeth' to 2, and 'rinse and spit' to 3.",
      difficulty: "core",
      choices: [
        { id: "paste", label: "Toothpaste on the brush", value: "slot-1" },
        { id: "brush", label: "Brush all your teeth", value: "slot-2" },
        { id: "rinse", label: "Rinse and spit", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Toothbrush steps: drag 1, 2, 3.",
            responseMode: "manipulation",
            supports: ["picture on each step card", "slots numbered and spoken"],
          },
          NON_VERBAL: {
            prompt: "Drag each toothbrushing picture onto spots 1, 2, and 3.",
            responseMode: "manipulation",
            supports: ["picture cards replace words", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a two-object first-then schedule at the sink: the toothpaste tube (first) and the cup (then). Hand the learner the schedule; after each step, help them drop that object into the 'finished' box. Record whether the learner reaches for the 'then' object next on their own.",
            responseMode: "manipulation",
            supports: ["real-object first-then schedule", "'finished' box for completed steps"],
          },
        },
      },
    },
    {
      id: "draft-ef-k-seq-trans-01",
      title: "Planting a flower at home",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: home! You are helping plant a flower. FIRST dig a hole, NEXT put the seed in, LAST cover it with soil. You just dug the hole. What do you do NEXT?",
      difficulty: "stretch",
      tags: ["context:home-garden"],
      choices: [
        { id: "seed-in", label: "Put the seed in the hole", correct: true },
        { id: "cover-empty", label: "Cover the empty hole with soil", correct: false },
        { id: "dig-again", label: "Dig a brand-new hole somewhere else", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Hole is dug. Tap what comes next.",
            responseMode: "pointing",
            supports: ["three-step picture strip with step 1 checked", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Step 1 is checked on the planting strip. Tap the picture for step 2.",
            responseMode: "selection",
            supports: ["picture strip with a check on step 1", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at home or in a new room, use a two-object first-then schedule for a real routine (shoe, then coat for going outside). After the first step, pause and observe whether the learner reaches for or moves toward the second object.",
            responseMode: "manipulation",
            supports: ["real-object first-then schedule in a new setting", "pause-and-wait observation"],
          },
        },
      },
    },
    {
      id: "draft-ef-k-seq-summ-01",
      title: "Get ready for lunch",
      skillId: "executive-function.K.sequence",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Put the get-ready-for-lunch routine in order: wash hands, get your lunchbox, sit at the table, then eat.",
      difficulty: "core",
      choices: [
        { id: "wash", label: "Wash hands", value: "slot-1" },
        { id: "lunchbox", label: "Get your lunchbox", value: "slot-2" },
        { id: "sit", label: "Sit at the table", value: "slot-3" },
        { id: "eat", label: "Eat", value: "slot-4" },
      ],
      rubric: rubric(
        criterion(
          "orders-steps",
          "Puts the routine's steps in a working order",
          "Places one step or none in order.",
          "Places two or three steps in order, or all four after one hint.",
          "Independently places all four steps in order.",
        ),
        criterion(
          "follows-routine",
          "Follows the ordered routine in real life (observed at the next lunch)",
          "Does not follow the order even with an adult leading each step.",
          "Follows the order with a picture or object cue at each step.",
          "Follows the order with no more than one cue.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Lunch steps: drag 1, 2, 3, 4.",
            responseMode: "manipulation",
            supports: ["picture on each step card", "slots numbered and spoken"],
          },
          NON_VERBAL: {
            prompt: "Drag the lunch pictures onto spots 1 to 4.",
            responseMode: "manipulation",
            supports: ["picture cards replace words", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a real-object schedule (soap, then lunchbox) before lunch for five days. Each day, record whether the learner moves each finished object to the 'finished' box and reaches for the next one without hand-under-hand help.",
            responseMode: "manipulation",
            supports: ["real-object lunch schedule", "five-day independence record"],
          },
        },
      },
    },
  ],
};

const lifeSkillsK: DraftPackSupplement = {
  packId: "life-skills-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "life-skills.1.independence (personal safety) is complete at STANDARD/SUPPORTED but lacks guided, independent and reflection items at LOW_VERBAL, transfer at NON_VERBAL, and most of the loop at PRE_SYMBOLIC. These four activities complete it at every level.",
  activities: [
    {
      id: "draft-life-k-safe-guided-01",
      title: "Medicine on the counter",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's decide together. You see medicine bottles on the kitchen counter. Remember: stop, stay back, tell a trusted grown-up. What is the safe choice?",
      difficulty: "intro",
      choices: [
        { id: "tell", label: "Don't touch — tell a grown-up", correct: true },
        { id: "open", label: "Open one to see what is inside", correct: false },
        { id: "taste", label: "Taste one — it might be candy", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Medicine bottles. Tap the safe choice.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "STOP-hand icon on the safe choice"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child who stops and gets a grown-up.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "grown-up figure highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place an empty, closed bottle with a red 'no' sticker on the table. When the learner reaches toward it, show the flat-hand stop cue and say 'stop — get help', then guide the learner's hand to yours. Praise any pause or hand-to-adult response.",
            responseMode: "gesture",
            supports: ["flat-hand stop cue with the spoken word", "hand-to-adult help routine"],
          },
        },
      },
    },
    {
      id: "draft-life-k-safe-ind-01",
      title: "Waiting at the pool edge",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself: at the swimming pool, your grown-up has gone to get the towels. You want to jump into the deep water. What is the safe choice?",
      difficulty: "core",
      choices: [
        { id: "wait-edge", label: "Wait at the edge until your grown-up is with you", correct: true },
        { id: "jump-alone", label: "Jump in alone right now", correct: false },
        { id: "run-edge", label: "Run around the wet pool edge", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Grown-up is away. Deep water. Tap the safe choice.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child waiting safely at the pool edge.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice the walk-and-stop routine at a doorway or the edge of a play mat. Walk together; at the edge, show the flat-hand cue and say 'stop'. Record whether the learner pauses at the edge before you take their hand.",
            responseMode: "gesture",
            supports: ["walk-and-stop routine at an edge", "pause observation record"],
          },
        },
      },
    },
    {
      id: "draft-life-k-safe-trans-01",
      title: "The hot grill at a picnic",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: a family picnic! The grill is sizzling and smoky while the burgers cook. What is the safe choice?",
      difficulty: "stretch",
      tags: ["context:family-picnic"],
      choices: [
        { id: "stay-back", label: "Stay back from the grill and let the grown-up cook", correct: true },
        { id: "touch-grill", label: "Touch the grill to see how hot it is", correct: false },
        { id: "run-circles", label: "Run circles around the grill", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Hot grill. Tap the safe choice.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child staying back from the hot grill.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "heat lines on the grill picture"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice the stop routine in a new place (the parking-lot edge or a playground gate), holding hands. Show the flat-hand cue and say 'stop'; record whether the learner pauses or squeezes your hand at the cue.",
            responseMode: "gesture",
            supports: ["stop routine in a new setting", "pause or hand-squeeze observation"],
          },
        },
      },
    },
    {
      id: "draft-life-k-safe-summ-01",
      title: "Safe or not safe?",
      skillId: "life-skills.1.independence",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each picture to SAFE or NOT SAFE: holding hands at the crosswalk, touching a hot stove, telling a grown-up about broken glass, and running into the street after a ball.",
      difficulty: "core",
      choices: [
        { id: "hold-hands", label: "Holding hands at the crosswalk", value: "zone-safe" },
        { id: "hot-stove", label: "Touching a hot stove", value: "zone-not-safe" },
        { id: "tell-glass", label: "Telling a grown-up about broken glass", value: "zone-safe" },
        { id: "street-ball", label: "Running into the street after a ball", value: "zone-not-safe" },
      ],
      rubric: rubric(
        criterion(
          "safe-choices",
          "Sorts safe and unsafe choices",
          "Sorts one picture or none correctly.",
          "Sorts two or three pictures correctly, or all four after one hint.",
          "Independently sorts all four pictures correctly.",
        ),
        criterion(
          "trusted-adult",
          "Names or shows who to get help from (follow-up turn: say, point, or tap)",
          "Does not identify a trusted grown-up.",
          "Identifies a trusted grown-up with a picture prompt.",
          "Identifies a trusted grown-up (teacher, family, nurse) without prompting.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Safe or not safe? Drag each picture.",
            responseMode: "manipulation",
            supports: ["green check and red stop icons on the zones", "pictures read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture to the green check (safe) or the red stop hand (not safe).",
            responseMode: "manipulation",
            supports: ["icon-labelled zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: over one week, run the stop routine in three real settings (hallway, doorway, outdoor edge). Record on the checklist whether the learner pauses at the stop cue and reaches for your hand.",
            responseMode: "gesture",
            supports: ["stop routine in three settings", "weekly safety-routine checklist"],
          },
        },
      },
    },
  ],
};

/** Compass supplements (one per pack version). */
export const COMPASS_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [efK, lifeSkillsK];

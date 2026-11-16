/**
 * Nova (math) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Closes objective loops the reviewed math packs leave open, without
 * touching the sealed packs (see ../draft-supplements.ts):
 *   - math-k  K.CC.B.5 (count to tell how many): instruction, a low-verbal
 *     independent item, transfer;
 *   - math-k  K.G.A.1 (identify and name shapes): instruction, guided and
 *     independent practice.
 * Counting/operations and geometry are separate CCSS domains with no
 * prerequisite link in the skill graphs.
 *
 * Promoted (K12-7): the math-1 supplement (1.OA.A.1 independent + transfer)
 * and the math-2 supplement (2.G.A.1 instruction + guided practice) moved
 * into the sealed pack sources at math-1-fall-2026@2.1.0 and
 * math-2-fall-2026@2.1.0, each with a new review block, and were deleted
 * here — the promotion path documented in ../draft-supplements.ts.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_STD_TO_NV, levels } from "./helpers.js";

const mathK: DraftPackSupplement = {
  packId: "math-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "The kindergarten pack has no skill with a complete loop. K.CC.B.5 (count to tell how many) lacks instruction and transfer, and a low-verbal independent item; K.G.A.1 (identify and name shapes) lacks instruction, guided and independent practice. These items close both loops; counting and shapes are separate CCSS domains.",
  activities: [
    {
      id: "draft-math-k-count-inst-01",
      title: "Touch, count, and tell how many",
      skillId: "ccss-math.K.CC.B.5",
      type: "narration",
      phase: "instruction",
      prompt:
        "To find out how many, touch each thing one time and say one number for it. Things in a line? Start at one end and go to the other. Things in a ten frame? Count the top row, then the bottom row. Things all mixed up? Slide each one away as you count it so you never count it twice. The last number you say tells how many — seven counters in this ten frame.",
      difficulty: "intro",
      assetRefs: ["img-ten-frame-7"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Touch one. Say one number. Top row, then bottom row. Last number: seven.",
            responseMode: "pointing",
            supports: ["each counter highlights as it is counted", "single-word count-along"],
          },
          NON_VERBAL: {
            prompt: "Watch each counter light up, top row then bottom row. Tap each counter as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "counted counters dim"],
          },
        },
      },
    },
    {
      id: "draft-math-k-count-ind-01",
      title: "Count every dot",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Count ALL the dots — the orange ones and the blue ones together. How many dots are there in all?",
      difficulty: "core",
      assetRefs: ["img-compare-groups"],
      choices: [
        { id: "six", label: "6", correct: true },
        { id: "four", label: "4", correct: false },
        { id: "five", label: "5", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Count every dot, orange and blue. Say how many.",
            responseMode: "single_word",
            supports: ["touch-to-count highlighting", "number-word audio confirmation"],
          },
          NON_VERBAL: {
            prompt: "Tap each dot once — orange and blue — then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large number answer targets"],
          },
        },
      },
    },
    {
      id: "draft-math-k-count-trans-01",
      title: "Pack the toy-store bag",
      skillId: "ccss-math.K.CC.B.5",
      type: "drag_drop",
      phase: "transfer",
      prompt:
        "You are the helper at the toy store. A customer asks for exactly 6 bouncy balls. Drag balls into the bag one at a time, counting as you go, and stop when there are 6 in the bag.",
      difficulty: "stretch",
      tags: ["context:toy-store"],
      choices: [
        { id: "ball-1", label: "Ball", value: "zone-bag" },
        { id: "ball-2", label: "Ball", value: "zone-bag" },
        { id: "ball-3", label: "Ball", value: "zone-bag" },
        { id: "ball-4", label: "Ball", value: "zone-bag" },
        { id: "ball-5", label: "Ball", value: "zone-bag" },
        { id: "ball-6", label: "Ball", value: "zone-bag" },
        { id: "ball-7", label: "Ball", value: "zone-shelf" },
        { id: "ball-8", label: "Ball", value: "zone-shelf" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Put 6 balls in the bag. Count each one.",
            responseMode: "manipulation",
            supports: ["number spoken as each ball lands", "bag shows a 6-dot target card"],
          },
          NON_VERBAL: {
            prompt: "Drag balls into the bag until it matches the 6-dot card, then tap done.",
            responseMode: "manipulation",
            supports: ["6-dot target card beside the bag", "each ball snaps into its own slot"],
          },
        },
      },
    },
    {
      id: "draft-math-k-shape-inst-01",
      title: "Shapes have names",
      skillId: "ccss-math.K.G.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Shapes have names, and the sides and corners tell us which name. A triangle has 3 straight sides and 3 corners. A square has 4 straight sides that are all the same length and 4 corners. A circle is round all the way around — no sides and no corners. A shape keeps its name when it is big or small, red or blue, or turned a different way.",
      difficulty: "intro",
      assetRefs: ["img-triangle", "img-square", "img-circle"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Triangle: three sides. Square: four sides. Circle: round, no corners.",
            responseMode: "pointing",
            supports: ["shape name spoken on touch", "sides flash as they are counted"],
          },
          NON_VERBAL: {
            prompt: "Watch each shape's sides light up. Tap each shape as its name plays.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-math-k-shape-guided-01",
      title: "Shape detectives: the square",
      skillId: "ccss-math.K.G.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's be shape detectives together. Count the sides with me as each one lights up: one, two, three, four — and every side is the same length. Four equal sides and four corners. What is this shape called?",
      difficulty: "intro",
      assetRefs: ["img-square"],
      choices: [
        { id: "square", label: "Square", correct: true },
        { id: "triangle", label: "Triangle", correct: false },
        { id: "circle", label: "Circle", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Four sides, all the same. Tap its name.",
            responseMode: "pointing",
            supports: ["sides flash one at a time", "names spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap each side as it lights up, then tap the matching shape picture.",
            responseMode: "selection",
            supports: ["picture choices replace word labels", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-math-k-shape-ind-01",
      title: "Is it still a triangle?",
      skillId: "ccss-math.K.G.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the orange triangle. Now imagine turning it upside down so it stands on its point, like a slice of pizza held by the crust. What shape is it after the turn?",
      difficulty: "core",
      assetRefs: ["img-triangle"],
      choices: [
        { id: "still-triangle", label: "Still a triangle — it has 3 sides and 3 corners", correct: true },
        { id: "not-triangle", label: "Not a triangle — triangles must point up", correct: false },
        { id: "a-circle", label: "A circle — it was turned around", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Triangle turned upside down. Count sides: three. Tap its name.",
            responseMode: "pointing",
            supports: ["facilitator turns a paper triangle to show the turn", "names spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "Watch a paper triangle get turned upside down. Tap the shape picture it still matches.",
            responseMode: "selection",
            supports: ["facilitator turns a paper triangle to show the turn", "picture choices replace word labels"],
          },
        },
      },
    },
  ],
};

/** Nova supplements (one per pack version). */
export const NOVA_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [mathK];


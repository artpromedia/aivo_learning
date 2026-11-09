/**
 * Nova (math) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Closes objective loops the reviewed math packs leave open, without
 * touching the sealed packs (see ../draft-supplements.ts):
 *   - math-1  1.OA.A.1 (word problems within 20): transfer + a non-verbal
 *     independent item;
 *   - math-2  2.G.A.1 (shapes by attributes): instruction + guided practice;
 *   - math-k  K.CC.B.5 (count to tell how many): instruction, a low-verbal
 *     independent item, transfer;
 *   - math-k  K.G.A.1 (identify and name shapes): instruction, guided and
 *     independent practice.
 * Counting/operations and geometry are separate CCSS domains with no
 * prerequisite link in the skill graphs.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_STD_TO_NV, levels } from "./helpers.js";

const math1: DraftPackSupplement = {
  packId: "math-1-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "1.OA.A.1 has reviewed instruction, guided, independent and summative items but no transfer item at any level, and no independent item a non-verbal learner can answer. These two items close that loop with a put-together problem and a compare problem in a new context.",
  activities: [
    {
      id: "draft-math-1-oa-ind-01",
      title: "Ducks on the pond",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "There are 7 ducks on the pond. Then 6 more ducks fly down and join them. How many ducks are on the pond now?",
      difficulty: "core",
      choices: [
        { id: "thirteen", label: "13", correct: true },
        { id: "twelve", label: "12", correct: false },
        { id: "one", label: "1", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "7 ducks. 6 more fly in. Say how many ducks now.",
            responseMode: "single_word",
            supports: ["ducks shown as counters on request", "single-number answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Seven ducks float on the pond. Tap each duck that flies in while the count goes on from seven, then tap the number that tells how many ducks in all.",
            responseMode: "selection",
            supports: ["count-on highlighting from seven", "large number answer targets"],
          },
        },
      },
    },
    {
      id: "draft-math-1-oa-trans-01",
      title: "Board-game points: how many more?",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New kind of problem! In a board game, Zoe has 15 points and Sam has 9 points. How many MORE points does Zoe have than Sam?",
      difficulty: "stretch",
      tags: ["context:board-game"],
      choices: [
        { id: "six", label: "6 more points", correct: true },
        { id: "twentyfour", label: "24 more points", correct: false },
        { id: "five", label: "5 more points", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Zoe 15. Sam 9. How many more for Zoe? Say the number.",
            responseMode: "single_word",
            supports: ["two counter rows lined up to compare", "single-number answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Zoe's 15 counters sit above Sam's 9 counters, lined up one-to-one. Tap each of Zoe's counters that has no partner, then tap how many more.",
            responseMode: "selection",
            supports: ["one-to-one matched counter rows", "unmatched counters glow when tapped"],
          },
        },
      },
    },
  ],
};

const math2: DraftPackSupplement = {
  packId: "math-2-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "2.G.A.1 has reviewed independent, transfer and summative items but no instruction or guided practice on naming shapes by their attributes. This instruction + guided pair teaches counting sides and angles before the reviewed practice.",
  activities: [
    {
      id: "draft-math-2-geo-inst-01",
      title: "Shapes are named by sides and angles",
      skillId: "ccss-math.2.G.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Mathematicians name a shape by its attributes — how many straight sides and how many angles (corners) it has — never by its color or size. A triangle has 3 sides and 3 angles. A quadrilateral has 4 sides and 4 angles; a square is a special quadrilateral. A pentagon has 5 sides and a hexagon has 6. Watch: I trace the orange shape and count its sides — one, two, three, four, five. Five sides means it is a pentagon, even if it is tiny, huge, or turned upside down.",
      difficulty: "intro",
      assetRefs: ["img-shape-set"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Count the sides. Five sides: pentagon. Six sides: hexagon. Four sides: square.",
            responseMode: "pointing",
            supports: ["each side flashes as it is counted", "shape name spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "Watch each side of the orange shape light up as it is counted. Tap each side as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along side highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-math-2-geo-guided-01",
      title: "Count the hexagon together",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's count together. I'll trace each side of the blue hexagon while you count: one, two, three, four, five, six. Now count the corners where two sides meet. Which card describes a hexagon?",
      difficulty: "intro",
      assetRefs: ["img-shape-set"],
      choices: [
        { id: "six-six", label: "6 sides and 6 angles", correct: true },
        { id: "five-five", label: "5 sides and 5 angles", correct: false },
        { id: "six-four", label: "6 sides and 4 angles", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Count the hexagon's sides with me. Tap the card that matches.",
            responseMode: "pointing",
            supports: ["sides flash one at a time", "cards show side and corner pictures"],
          },
          NON_VERBAL: {
            prompt: "Tap each side of the blue shape as it lights up, then tap the card that shows the same number of sides and corners.",
            responseMode: "selection",
            supports: ["tap-each-side counting overlay", "picture cards replace word labels"],
          },
        },
      },
    },
  ],
};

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
export const NOVA_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [math1, math2, mathK];


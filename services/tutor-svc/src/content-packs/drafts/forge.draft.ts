/**
 * Forge (STEM & engineering) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Forge's graphs hold ONE strand (NGSS ETS1 engineering design), and the
 * K–2 graph is a single chain, so "unrelated" here means two different
 * design practices in different graphs with no prerequisite link:
 *   - K pack `ngss.engineering.K.ETS1` (ask about a problem / define what
 *     the fix must do): extended to NON_VERBAL and PRE_SYMBOLIC (noticing
 *     and signalling a problem with real objects) and given transfer at
 *     LOW_VERBAL and above;
 *   - 3–5 starter `ngss.eng.3-5.ETS1-3.test` (plan and run a fair test):
 *     instruction and transfer at every level it serves, plus low-verbal
 *     and non-verbal practice. Planning a controlled comparison needs
 *     symbolic comparison, so it is NOT extended to PRE_SYMBOLIC.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, LEVELS_STD_TO_NV, criterion, levels, rubric } from "./helpers.js";

const stemK: DraftPackSupplement = {
  packId: "stem-engineering-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K.ETS1 is complete at STANDARD/SUPPORTED but lacks transfer at LOW_VERBAL, and guided, independent, transfer and reflection items at NON_VERBAL and PRE_SYMBOLIC. These four activities complete the define-the-problem loop at every level.",
  activities: [
    {
      id: "draft-eng-k-ask-guided-01",
      title: "Ask about the wobbly table",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's ask the engineer questions together about a new problem. The snack table wobbles and the cups keep spilling. WHO needs help? The kids at snack. WHAT is wrong? The table wobbles. Now — what must the fix DO?",
      difficulty: "intro",
      choices: [
        { id: "steady", label: "Make the table stand still and flat", correct: true },
        { id: "color", label: "Make the table a new color", correct: false },
        { id: "taller", label: "Make the table taller than the door", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Wobbly table. Spilled cups. Tap what the fix must do.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the table that does not wobble.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "wobble animation on the problem table"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a block tower on an uneven surface so it keeps falling. Say 'uh oh!' each time and pause. Observe whether the learner looks at the gap, reaches toward it, pushes a block under, or hands you a block — each is the learner noticing the problem.",
            responseMode: "gesture",
            supports: ["block tower on an uneven base", "problem-noticing observation protocol"],
          },
        },
      },
    },
    {
      id: "draft-eng-k-ask-ind-01",
      title: "The plant in the dark corner",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself: the class plant's leaves are drooping because it sits in a dark corner. Ask like an engineer — what must the fix DO?",
      difficulty: "core",
      choices: [
        { id: "light", label: "Get the plant more light", correct: true },
        { id: "name", label: "Give the plant a name", correct: false },
        { id: "cupboard", label: "Hide the plant in a cupboard", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Droopy plant. Dark corner. Tap what the fix must do.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that shows what the droopy plant needs.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: roll a toy car toward its toy garage, but leave a block wall in the way so it stops. Pause. Observe whether the learner looks at the wall, pushes it, vocalizes, or hands you a block — record the signal.",
            responseMode: "gesture",
            supports: ["toy car, garage and block wall", "signal observation record"],
          },
        },
      },
    },
    {
      id: "draft-eng-k-ask-trans-01",
      title: "The tipping dog bowl",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: home! Your dog's water bowl tips over every time he drinks, and water splashes everywhere. Be the family engineer — what must the fix DO?",
      difficulty: "stretch",
      tags: ["context:pet-care"],
      choices: [
        { id: "no-tip", label: "Keep the bowl from tipping over", correct: true },
        { id: "less-water", label: "Make the dog drink less water", correct: false },
        { id: "paint-bowl", label: "Paint the bowl blue", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Bowl tips over. Tap what the fix must do.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the bowl that stays put while the dog drinks.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "tipping animation on the problem bowl"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a new setting (snack table or play area), place a wanted item where it slides or tips out of reach. Pause and observe the learner's signal that something is wrong (look, reach, vocalize, hand-lead); record it.",
            responseMode: "gesture",
            supports: ["problem set-up in a new setting", "signal observation record"],
          },
        },
      },
    },
    {
      id: "draft-eng-k-ask-summ-01",
      title: "Match the problem to what the fix must do",
      skillId: "ngss.engineering.K.ETS1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each fix job to its problem: 'carry Teddy over the water' to the puddle problem, 'close softly' to the slamming door, and 'get more light' to the droopy plant.",
      difficulty: "core",
      choices: [
        { id: "carry", label: "Carry Teddy over the water", value: "zone-puddle" },
        { id: "softly", label: "Close softly", value: "zone-door" },
        { id: "more-light", label: "Get more light", value: "zone-plant" },
      ],
      rubric: rubric(
        criterion(
          "defines-need",
          "Matches each problem to what a fix must do",
          "Matches one problem or none correctly.",
          "Matches two problems correctly, or all three after one hint.",
          "Independently matches all three problems.",
        ),
        criterion(
          "asks-first",
          "Explains or shows that engineers ask before building (follow-up turn)",
          "Starts building or guessing without naming the need.",
          "Names the need for one problem with prompting.",
          "States what the fix must do before suggesting materials.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each fix job to its problem picture.",
            responseMode: "manipulation",
            supports: ["problem pictures on the zones", "cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Drag each fix picture onto the problem picture it solves.",
            responseMode: "manipulation",
            supports: ["picture cards replace sentences", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: across three real problem set-ups this week (falling tower, blocked car, out-of-reach toy), record whether the learner signals the problem and whether they act on it (push, reach, hand over a tool) on the observation checklist.",
            responseMode: "gesture",
            supports: ["three real problem set-ups", "problem-signal observation checklist"],
          },
        },
      },
    },
  ],
};

const forgeStarter: DraftPackSupplement = {
  packId: "forge-engineering-3-5-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "ETS1-3.test (plan and run a fair test) has reviewed guided, formative, independent and summative items but no instruction or transfer, and almost nothing at LOW_VERBAL or NON_VERBAL. These five activities complete the loop at STANDARD through NON_VERBAL; PRE_SYMBOLIC is intentionally not claimed.",
  activities: [
    {
      id: "draft-forge-test-inst-01",
      title: "What makes a test fair",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "narration",
      phase: "instruction",
      prompt:
        "Engineers test designs with FAIR tests. A fair test changes exactly ONE thing — the variable you are curious about — and keeps everything else the same: same gap, same tape, same pennies, added the same way. Then you measure the result, like how many pennies the bridge holds before it collapses, and you repeat the test to be sure. If two things change at once, you can't tell which one caused the result.",
      difficulty: "intro",
      assetRefs: ["img-fair-test"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Change ONE thing. Keep the rest the same. Point to the one thing that is different.",
            responseMode: "pointing",
            supports: ["same/different icons on the test picture", "one idea per screen"],
          },
          NON_VERBAL: {
            prompt: "The parts that stay the same glow green; the one thing that changes glows orange. Tap each part as it glows.",
            responseMode: "pointing",
            supports: ["color-coded same/different highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-forge-test-guided-01",
      title: "Plan a wider-bridge test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's plan together. We want to know whether a WIDER paper bridge holds more pennies. We will change only the bridge's width. What must stay the SAME in both tests?",
      difficulty: "intro",
      assetRefs: ["img-fair-test"],
      choices: [
        { id: "controls", label: "The gap, the paper, the tape, and how we add pennies", correct: true },
        { id: "change-all", label: "Nothing — change everything to make it exciting", correct: false },
        { id: "penny-color", label: "Only the color of the pennies", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Only the width changes. Tap what stays the same.",
            responseMode: "selection",
            supports: ["same/different icons on each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the plan card where everything matches except the bridge width.",
            responseMode: "selection",
            supports: ["side-by-side plan pictures", "same/different icons"],
          },
        },
      },
    },
    {
      id: "draft-forge-test-ind-01",
      title: "Is Jun's test fair?",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself: Jun tested a flat bridge over a 10 cm gap and a folded bridge over a 30 cm gap. The folded bridge held more pennies. Is this a fair test of folding?",
      difficulty: "core",
      choices: [
        { id: "not-fair", label: "No — two things changed: the shape AND the gap", correct: true },
        { id: "same-paper", label: "Yes — both bridges were made of paper", correct: false },
        { id: "held-more", label: "Yes — the folded one held more, so the test was fair", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Shape changed. Gap changed. Fair? Tap yes or no.",
            responseMode: "selection",
            supports: ["the two set-ups shown side by side", "changed parts circled"],
          },
          NON_VERBAL: {
            prompt: "Look at both set-ups. Tap the 'not fair' card if more than one thing changed.",
            responseMode: "selection",
            supports: ["fair/not-fair icon cards", "changed parts highlighted on tap"],
          },
        },
      },
    },
    {
      id: "draft-forge-test-trans-01",
      title: "A fair paper-airplane test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New challenge: paper airplanes! You want to know if a paper clip on the nose makes a plane fly farther. Which test is fair?",
      difficulty: "stretch",
      tags: ["context:paper-airplanes"],
      choices: [
        { id: "fair-planes", label: "Two identical planes, one with a clip, thrown the same way from the same line", correct: true },
        { id: "places", label: "Throw the clip plane outside and the plain plane in the hallway", correct: false },
        { id: "throws", label: "Throw the clip plane hard and the plain plane softly", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Only the clip should change. Tap the fair test.",
            responseMode: "selection",
            supports: ["picture beside each test", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the test picture where the only difference is the paper clip.",
            responseMode: "selection",
            supports: ["side-by-side test pictures", "same/different icons"],
          },
        },
      },
    },
    {
      id: "draft-forge-test-summ-01",
      title: "Plan the ramp test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know! You want to find out whether a heavier ball rolls farther off the end of a ramp. In a fair test, what should change between your two tries?",
      difficulty: "core",
      choices: [
        { id: "weight-only", label: "Only the ball's weight", correct: true },
        { id: "weight-height", label: "The ball's weight and the ramp's height", correct: false },
        { id: "height-only", label: "Only the ramp's height", correct: false },
      ],
      rubric: rubric(
        criterion(
          "one-variable",
          "Identifies the single variable to change",
          "Chooses a plan that changes the wrong variable or more than one.",
          "Chooses the right variable after one hint.",
          "Chooses to change only the ball's weight on the first try.",
        ),
        criterion(
          "controls-and-measure",
          "Names what stays the same and what to measure (follow-up turn: say, point, or tap)",
          "Names no controls and no measurement.",
          "Names one control (e.g., same ramp) or the measurement with prompting.",
          "Names at least two controls and how distance will be measured.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Heavier ball test. Tap what should change.",
            responseMode: "selection",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the plan picture where only the ball is different.",
            responseMode: "selection",
            supports: ["side-by-side plan pictures", "same/different icons"],
          },
        },
      },
    },
  ],
};

/** Forge supplements (one per pack version). */
export const FORGE_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [stemK, forgeStarter];

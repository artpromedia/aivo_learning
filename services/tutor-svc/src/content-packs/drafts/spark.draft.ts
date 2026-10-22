/**
 * Spark (science) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Spark's reviewed loops (K-PS2-1, K-PS2-2) are both pushes-and-pulls
 * (PS2 Forces & Interactions) and stop at SUPPORTED. These items add:
 *   - K-PS3-1 (sunlight warms Earth's surface — PS3 Energy, no prerequisite
 *     link to PS2) in the K–2 starter, complete at every level; warm/cool is
 *     a concrete sensory contrast, so the pre-symbolic variants use real
 *     sun-warmed and shaded objects;
 *   - K-PS2-2 (forces change motion) in the K pack, extended to LOW_VERBAL,
 *     NON_VERBAL and PRE_SYMBOLIC with real-ball push/stop/turn routines.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, criterion, levels, rubric } from "./helpers.js";

const sparkStarter: DraftPackSupplement = {
  packId: "spark-science-k2-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K-PS3-1 has reviewed instruction, guided, transfer and summative items only at STANDARD/SUPPORTED (plus scattered NV/LV items) and no independent practice at all. These five activities complete the sunlight-warming loop at every level, giving Spark an objective unrelated to its forces loops.",
  activities: [
    {
      id: "draft-spark-sun-inst-01",
      title: "The touch test: sun-warm, shade-cool",
      skillId: "ngss.K-PS3-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Scientists use their senses to find out what sunlight does. Here is the touch test: find one spot in bright sunshine and one spot in the shade, like under a tree. Gently touch each one. The sunny spot feels warm; the shady spot feels cool. Same ground, same day — the only difference is the sunlight. So we know: sunlight warms the things it shines on.",
      difficulty: "intro",
      assetRefs: ["img-sun-shade"],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Sun spot: warm. Shade spot: cool. Point to the sun. Point to the shade.",
            responseMode: "pointing",
            supports: ["one spot highlighted at a time", "'warm' and 'cool' spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "The sunny sidewalk glows orange for warm; the shade glows blue for cool. Tap each spot as it glows.",
            responseMode: "pointing",
            supports: ["warm/cool color overlay", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: 30 minutes before the lesson, set one dark beanbag in a sunny window and an identical beanbag in the shade. Place each in the learner's hands in turn, saying 'sun — warm' and 'shade — cool'. Watch for a change in grip, face, or a return to the warm beanbag.",
            responseMode: "manipulation",
            supports: ["matched beanbags warmed in sun and kept in shade", "facilitator warm/cool narration script"],
          },
        },
      },
    },
    {
      id: "draft-spark-sun-guided-01",
      title: "What is the sunlight doing to the ice?",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's look closely together. An ice cube is sitting in bright sunshine, and drips are running off it into a puddle. What is the sunlight doing to the ice cube?",
      difficulty: "intro",
      assetRefs: ["img-melting-ice"],
      choices: [
        { id: "warming", label: "Warming it up, so it melts into water", correct: true },
        { id: "cooling", label: "Making it colder and bigger", correct: false },
        { id: "nothing", label: "Nothing — ice in the sun never changes", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Sun on ice. Melting? Tap the melting picture.",
            responseMode: "selection",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that shows what the sun does to the ice: a puddle, a bigger cube, or the same cube.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set one ice cube on a dish in a sunny window and one on a dish in the shade. Check them together every few minutes; guide the learner's fingers into the growing puddle on the sunny dish and onto the still-hard shady cube.",
            responseMode: "manipulation",
            supports: ["two ice dishes, sun and shade", "hand-under-hand touch guidance"],
          },
        },
      },
    },
    {
      id: "draft-spark-sun-ind-01",
      title: "Two water bottles at lunch",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Two water bottles were filled with the same cool water this morning. One was left on a sunny car seat; the other stayed in the shady garage. Which water will feel warmer at lunch?",
      difficulty: "core",
      choices: [
        { id: "sunny-seat", label: "The bottle on the sunny car seat", correct: true },
        { id: "shady-garage", label: "The bottle in the shady garage", correct: false },
        { id: "same", label: "Both bottles will feel exactly the same", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Sun bottle or shade bottle — which is warm? Tap it.",
            responseMode: "selection",
            supports: ["sun and shade icons on the choices", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the bottle that sat in the sunshine — the warm one.",
            responseMode: "selection",
            supports: ["picture choices with sun and shade backgrounds", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: fill two identical bottles with cool water; leave one in the sun and one in the shade for an hour. Hold both within reach and let the learner touch each, then offer 'warm one?' and observe which bottle the learner reaches for or keeps hold of.",
            responseMode: "gesture",
            supports: ["matched bottles left in sun and shade", "reach-and-hold observation protocol"],
          },
        },
      },
    },
    {
      id: "draft-spark-sun-trans-01",
      title: "Hot sand, cool sand at the beach",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the beach at noon! The sand out in the sunshine is so hot it burns your feet, but the sand under the big umbrella feels cool. What made the sunny sand hot?",
      difficulty: "stretch",
      tags: ["context:beach"],
      choices: [
        { id: "sunlight", label: "Sunlight shining on it all morning", correct: true },
        { id: "waves", label: "The ocean waves splashing it", correct: false },
        { id: "walking", label: "People walking across it", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Hot sand in the sun. What made it hot? Tap it.",
            responseMode: "selection",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that shows what heated the sunny sand.",
            responseMode: "selection",
            supports: ["sun, wave, and footprint picture choices", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: fill a tray with sand and leave half of it in the sun and half covered by a towel. Guide the learner's hands into the sunny half and then the shaded half; observe the learner's reaction and which side they return to.",
            responseMode: "manipulation",
            supports: ["half-shaded sand tray", "facilitator sun/shade narration"],
          },
        },
      },
    },
    {
      id: "draft-spark-sun-summ-01",
      title: "Sort it: sun-warmed or shade-cool?",
      skillId: "ngss.K-PS3-1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each place to SUN-WARMED or SHADE-COOL: the sidewalk in bright sunshine, the grass under a big tree, the slide in the sunshine, and the bench under an umbrella.",
      difficulty: "core",
      choices: [
        { id: "sidewalk", label: "Sidewalk in bright sunshine", value: "zone-sun-warmed" },
        { id: "grass-tree", label: "Grass under a big tree", value: "zone-shade-cool" },
        { id: "slide", label: "Slide in the sunshine", value: "zone-sun-warmed" },
        { id: "bench", label: "Bench under an umbrella", value: "zone-shade-cool" },
      ],
      rubric: rubric(
        criterion(
          "sun-vs-shade",
          "Predicts that sunlit surfaces are warmer than shaded ones",
          "Sorts one place or fewer correctly.",
          "Sorts two or three places correctly, or all four after one hint.",
          "Independently sorts all four places correctly.",
        ),
        criterion(
          "evidence",
          "Names the evidence: the sunlight, observed by touch (follow-up turn: say, point, or show)",
          "Gives no evidence, or an unrelated cause.",
          "Points to the sun or 'touch' with prompting.",
          "Explains that sunlight shone on the warm places and was blocked from the cool ones.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Sun or shade? Drag each place to its side.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture onto the sun side or the shade side.",
            responseMode: "manipulation",
            supports: ["sun and tree icons on the zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a warm basket (in the sun) and a cool basket (in the shade). Hand the learner small objects that sat in the sun or the shade; after the learner touches each, guide it into the basket where it came from and observe whether the learner starts placing them unprompted.",
            responseMode: "manipulation",
            supports: ["sun-warmed and shade-cool object set", "two-basket sorting routine"],
          },
        },
      },
    },
  ],
};

const scienceK: DraftPackSupplement = {
  packId: "science-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K-PS2-2 is complete at STANDARD/SUPPORTED, but the reviewed items stop short at higher-support levels: no low-verbal independent or reflection item, no non-verbal transfer item, and only a guided item at PRE_SYMBOLIC. These four activities complete the loop at LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC.",
  activities: [
    {
      id: "draft-sci-k-force-inst-01",
      title: "Push or pull to change how it moves",
      skillId: "ngss.K-PS2-2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Pushes and pulls can change HOW something moves. Push the wagon harder and it speeds up. Pull its handle to the side and it turns. Put your hands in front of a rolling ball and push against it, and it slows down and stops. Faster, slower, stop, or turn — each change needs a push or a pull.",
      difficulty: "intro",
      assetRefs: ["img-push-cart", "img-pull-rope"],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Big push: faster. Side pull: turn. Hands in front: stop. Point to each arrow.",
            responseMode: "pointing",
            supports: ["arrows highlight one at a time", "single-word motion labels"],
          },
          NON_VERBAL: {
            prompt: "Tap each arrow to watch the wagon speed up, turn, and stop.",
            responseMode: "pointing",
            supports: ["tap-to-animate arrows", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit facing the learner and roll a soft ball back and forth. Guide the learner's hands to give a soft push (slow roll), then a big push (fast roll), then to hold their hands out to stop your roll. Name each change as it happens.",
            responseMode: "manipulation",
            supports: ["soft ball for a rolling exchange", "hand-under-hand push/stop guidance"],
          },
        },
      },
    },
    {
      id: "draft-sci-k-force-ind-01",
      title: "Reach the bowling pins",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You are bowling with a soft ball. Your first roll was so slow it stopped before it reached the pins. What should you change on your next roll?",
      difficulty: "core",
      choices: [
        { id: "harder", label: "Give the ball a harder push", correct: true },
        { id: "softer", label: "Give the ball an even softer push", correct: false },
        { id: "same", label: "Push it exactly the same way", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Too slow! Harder push or softer push? Tap it.",
            responseMode: "selection",
            supports: ["big-arrow and small-arrow icons on the choices", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The ball stopped too soon. Tap the big push arrow or the small push arrow.",
            responseMode: "selection",
            supports: ["arrow-size picture choices", "the slow roll replays on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up three light pins a short distance away. Help the learner push the ball softly (it stops short), then hard (it reaches the pins). Repeat and observe whether the learner starts giving the stronger push without help.",
            responseMode: "manipulation",
            supports: ["soft ball and light pin set", "fading hand-under-hand support"],
          },
        },
      },
    },
    {
      id: "draft-sci-k-force-trans-01",
      title: "Bend the soccer ball into the goal",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New game: soccer! A ball is rolling past the goal and is going to miss it. Look at the picture. Which kick will send the ball into the goal?",
      difficulty: "stretch",
      assetRefs: ["img-ball-kick"],
      tags: ["context:soccer"],
      choices: [
        { id: "side-kick", label: "A kick from the side, toward the goal", correct: true },
        { id: "no-kick", label: "No kick — it will turn by itself", correct: false },
        { id: "down-kick", label: "A kick straight down into the ground", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Ball will miss! Tap the kick that turns it to the goal.",
            responseMode: "selection",
            supports: ["arrow picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the arrow that pushes the ball toward the goal.",
            responseMode: "selection",
            supports: ["arrow answer targets on the picture", "the ball's path replays on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set an open box on its side as a goal, a little to one side of the learner. Roll a ball so it will pass the box; guide the learner's hand or foot to tap it from the side so it turns into the box. Celebrate each turn into the goal.",
            responseMode: "manipulation",
            supports: ["ball and box-goal setup", "hand-under-hand side-tap guidance"],
          },
        },
      },
    },
    {
      id: "draft-sci-k-force-summ-01",
      title: "Match the change to the force",
      skillId: "ngss.K-PS2-2",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each job to the force that does it: make a rolling ball go faster, stop a rolling ball, and make a wagon turn.",
      difficulty: "core",
      choices: [
        { id: "faster", label: "Make a rolling ball go faster", value: "zone-stronger-push" },
        { id: "stop", label: "Stop a rolling ball", value: "zone-push-against" },
        { id: "turn", label: "Make a wagon turn", value: "zone-pull-sideways" },
      ],
      rubric: rubric(
        criterion(
          "force-to-change",
          "Matches each change in motion to the push or pull that causes it",
          "Matches one job or none correctly.",
          "Matches two jobs correctly, or all three after one hint.",
          "Independently matches all three jobs.",
        ),
        criterion(
          "strength-direction",
          "Uses force strength and direction to explain (follow-up turn: say, point, or show with a real ball)",
          "Gives no explanation, or says the object changes by itself.",
          "Mentions strength OR direction for one job with prompting.",
          "Explains a stronger push for faster AND a sideways push or pull for turning.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Faster, stop, turn. Drag each one to its force.",
            responseMode: "manipulation",
            supports: ["force zones show arrow pictures", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each motion picture onto the arrow picture that makes it happen.",
            responseMode: "manipulation",
            supports: ["picture cards replace sentences", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with a real ball and wagon, invite the learner to make the ball go (push), make it stop (hands in front), and make the wagon turn (pull the handle sideways), guiding as needed. Record which changes the learner produces without hand-under-hand help.",
            responseMode: "manipulation",
            supports: ["real ball and pull wagon", "independence observation checklist"],
          },
        },
      },
    },
  ],
};

/** Spark supplements (one per pack version). */
export const SPARK_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [sparkStarter, scienceK];

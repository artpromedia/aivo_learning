/**
 * Muse (creative arts) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Two unrelated objectives in the K–2 starter (no prerequisite link in
 * ncas-creative-arts-k2):
 *   - `create.imagine` (generate ideas — VA:Cr1.1.K, Creating) is complete
 *     at STANDARD through LOW_VERBAL; these items add NON_VERBAL and
 *     PRE_SYMBOLIC guided and independent practice, and pre-symbolic
 *     transfer and reflection (ideas as chosen and combined materials);
 *   - `respond.connect` (feelings and meaning in art — VA:Re7.2.K,
 *     Responding) gets instruction, guided practice, transfer and a
 *     reflection piece at every level; pre-symbolic learners respond with
 *     observed affect and choice between contrasting art.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, criterion, levels, rubric } from "./helpers.js";

const museStarter: DraftPackSupplement = {
  packId: "muse-creative-arts-k2-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "create.imagine stops at LOW_VERBAL for guided and independent practice and lacks pre-symbolic transfer and reflection; respond.connect has formative, independent and summative items but no instruction, guided practice or transfer. These eight activities complete both loops at every level.",
  activities: [
    {
      id: "draft-muse-imagine-guided-01",
      title: "What-if vehicles",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's use the 'what if' trick together to invent a make-believe vehicle. What if a car could float? Which idea comes from imagination?",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      choices: [
        { id: "balloon-car", label: "A car with balloon wheels that floats over the trees", correct: true },
        { id: "parked-car", label: "A red car parked on the street", correct: false },
        { id: "traced-car", label: "Tracing a car from a coloring book", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Which car is make-believe? Tap it.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the make-believe car.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a toy car and a feather. Help the learner hold one in each hand and bring them together, then 'fly' the feathered car while you say 'a flying car — what an idea!' Repeat with another pair and watch which pair the learner reaches for again.",
            responseMode: "manipulation",
            supports: ["object pairs for combining", "facilitator wonder-aloud script"],
          },
        },
      },
    },
    {
      id: "draft-muse-imagine-ind-01",
      title: "A make-believe sky",
      skillId: "ncas.arts.k2.create.imagine",
      type: "tap",
      phase: "independent_practice",
      prompt: "All by yourself: you want an idea for a sky picture. Tap the MAKE-BELIEVE idea.",
      difficulty: "core",
      choices: [
        { id: "dragon-cloud", label: "A cloud shaped like a dragon that breathes rainbows", correct: true },
        { id: "white-cloud", label: "A plain white cloud", correct: false },
        { id: "blue-sky", label: "An empty blue sky", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the make-believe sky idea.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the make-believe sky.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two art materials for a sky picture (glitter glue and cotton balls). Observe which the learner reaches for and explores; that choice is the learner's idea for the picture — name it aloud and start the picture with it.",
            responseMode: "manipulation",
            supports: ["two-material choice tray", "reach-and-explore observation"],
          },
        },
      },
    },
    {
      id: "draft-muse-imagine-trans-01",
      title: "Bath-time bubble ideas",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Ideas hide at bath time too! The bubbles are piling up into a big foamy mountain. Use 'what if': what could the bubble pile become in an artwork?",
      difficulty: "stretch",
      tags: ["context:bath-time"],
      choices: [
        { id: "castle", label: "A bubble castle for a tiny queen", correct: true },
        { id: "just-soap", label: "Just soap — nothing else", correct: false },
        { id: "no-ideas", label: "Nothing — bubbles can't give ideas", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Bubble pile. Tap the make-believe idea.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture showing what the bubbles could become.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during water or foam play, offer two small toys (a boat and a figure). Help the learner place a toy on the foam and narrate the idea ('a boat on a cloud!'). Observe whether the learner combines toys and foam again on their own.",
            responseMode: "manipulation",
            supports: ["foam or water play tray", "two small toys"],
          },
        },
      },
    },
    {
      id: "draft-muse-imagine-summ-01",
      title: "My own what-if idea",
      skillId: "ncas.arts.k2.create.imagine",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt: "Draw one 'what if' idea that is all your own — mix two things that don't usually go together.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "original-idea",
          "Generates an idea of their own rather than copying",
          "Copies a model or makes no idea.",
          "Makes an idea after choosing from offered options.",
          "Makes an idea of their own without options.",
        ),
        criterion(
          "combines",
          "Combines two things in a new way",
          "Shows one ordinary thing.",
          "Combines two things with a prompt ('add an animal').",
          "Combines two things in a new way on their own.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Draw a what-if idea. Mix two things.",
            responseMode: "drawing",
            supports: ["idea-mixer picture menu", "drawing canvas with color palette"],
          },
          NON_VERBAL: {
            prompt: "Drag two stickers together on the canvas to make a brand-new what-if idea.",
            responseMode: "manipulation",
            supports: ["mix-and-match sticker palette", "snap-together stickers"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a collage tray of materials the learner chose this week. Support the learner in placing two materials together on paper; photograph the collage as portfolio evidence.",
            responseMode: "manipulation",
            supports: ["learner-chosen collage materials", "photographed portfolio evidence"],
          },
        },
      },
    },
    {
      id: "draft-muse-respond-inst-01",
      title: "How art shows feelings",
      skillId: "ncas.arts.k2.respond.connect",
      type: "narration",
      phase: "instruction",
      prompt:
        "Artists use colors and lines to show feelings. Bright, warm colors like yellow and orange often feel happy or excited. Gray and dark blue can feel calm, quiet, or sad. Zigzag lines can feel wild; wavy lines feel gentle. When you look at art, ask two questions: How does this make me feel? What did the artist use to make me feel that way?",
      difficulty: "intro",
      assetRefs: ["img-sunny-rainy-cards", "img-line-sampler"],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Sunny painting: happy. Rainy painting: quiet. Point to each one.",
            responseMode: "pointing",
            supports: ["one painting highlighted at a time", "feeling faces beside each painting"],
          },
          NON_VERBAL: {
            prompt: "Each painting glows while its feeling face appears. Tap the painting that glows.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "feeling-face symbols"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show the bright sunny painting with bouncy music, then the gray rainy painting with soft music. Observe the learner's response to each (smile, stillness, reach, look away) and name the feeling aloud.",
            responseMode: "gesture",
            supports: ["two contrasting artworks with music", "affect observation script"],
          },
        },
      },
    },
    {
      id: "draft-muse-respond-guided-01",
      title: "What can a zigzag line feel like?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's look at the line card together. The red zigzag line jumps up-down-up-down, fast and sharp. What feeling could a zigzag line show in a picture?",
      difficulty: "intro",
      assetRefs: ["img-line-sampler"],
      choices: [
        { id: "wild", label: "Excited or wild, like lightning", correct: true },
        { id: "sleepy", label: "Sleepy and calm", correct: false },
        { id: "no-feeling", label: "No feeling — lines can't show feelings", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Zigzag line. Tap the feeling it shows.",
            responseMode: "pointing",
            supports: ["feeling faces beside each choice", "the zigzag line animates on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the feeling face that goes with the zigzag line.",
            responseMode: "selection",
            supports: ["feeling-face symbol cards", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with a chunky crayon, make zigzag marks together with fast, bouncy movements, then wavy marks with slow swaying. Observe and name the learner's response to each ('bouncy!' / 'calm').",
            responseMode: "manipulation",
            supports: ["chunky crayons and large paper", "hand-over-hand movement modeling"],
          },
        },
      },
    },
    {
      id: "draft-muse-respond-trans-01",
      title: "A stormy painting at the museum",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the art museum! You see a painting of a dark, stormy sea with big crashing waves and black clouds. How might it make someone feel, and why?",
      difficulty: "stretch",
      tags: ["context:art-museum"],
      choices: [
        { id: "worried", label: "Scared or worried, because of the dark colors and wild waves", correct: true },
        { id: "sleepy-bed", label: "Sleepy, because it shows a cozy bed", correct: false },
        { id: "hungry", label: "Hungry, because it shows lots of food", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Dark, stormy painting. Tap the feeling.",
            responseMode: "pointing",
            supports: ["feeling faces beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the feeling face that matches the stormy painting.",
            responseMode: "selection",
            supports: ["feeling-face symbol cards", "painting shown beside the choices"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a new place (a hallway art display or the library), show two contrasting pictures — one bright and one dark and stormy. Observe which the learner looks at longer or reaches toward, and their facial response to each.",
            responseMode: "gesture",
            supports: ["two contrasting pictures in a new setting", "look-and-reach observation"],
          },
        },
      },
    },
    {
      id: "draft-muse-respond-summ-01",
      title: "Draw a feeling",
      skillId: "ncas.arts.k2.respond.connect",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt:
        "Make a picture that shows a feeling. Choose colors and lines that match it — happy, calm, wild, or sad — then show which feeling your picture is.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "chooses-elements",
          "Chooses colors or lines that fit the feeling",
          "Colors and lines do not connect to any feeling.",
          "Chooses a fitting color or line after a prompt.",
          "Chooses fitting colors and lines on their own.",
        ),
        criterion(
          "names-feeling",
          "Shows or tells which feeling the picture carries (say, point to a feeling face, or tap)",
          "Does not identify a feeling.",
          "Identifies a feeling from two offered faces.",
          "Identifies the feeling and the color or line that shows it.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a feeling face. Draw with matching colors and lines.",
            responseMode: "drawing",
            supports: ["feeling-face menu", "color and line palette"],
          },
          NON_VERBAL: {
            prompt: "Tap a feeling face, then drag color and line stickers that match it onto the canvas.",
            responseMode: "manipulation",
            supports: ["color and line sticker palette", "feeling-face menu"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play bouncy music and offer bright crayons and dark crayons; support the learner in making marks with the set they choose. Repeat with calm music. Photograph both pieces and note the learner's choices.",
            responseMode: "manipulation",
            supports: ["bright and dark crayon sets", "photographed portfolio evidences"],
          },
        },
      },
    },
  ],
};

/** Muse supplements (one per pack version). */
export const MUSE_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [museStarter];

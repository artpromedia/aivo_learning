/**
 * Harmony (social-emotional learning) — draft supplements, PENDING HUMAN
 * REVIEW.
 *
 *   - sel-k `casel.k2.self_management.calm` (use a calm-down strategy) is
 *     complete at STANDARD/SUPPORTED; these items extend it to LOW_VERBAL,
 *     NON_VERBAL and PRE_SYMBOLIC with the pack's own taught tools (the
 *     flower-candle breath, the pinwheel, the calm corner);
 *   - starter `casel.k2.relationship.share` (take turns and share —
 *     Relationship Skills) gets instruction, guided practice, independent
 *     and transfer items and a reflection check at every level.
 * Calm-down strategies and sharing are different CASEL competencies, and
 * neither skill is a prerequisite of the other.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, LEVELS_STD_TO_NV, criterion, levels, rubric } from "./helpers.js";

const selK: DraftPackSupplement = {
  packId: "sel-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "self_management.calm stops at SUPPORTED for guided and independent practice, transfer (except PRE_SYMBOLIC) and reflection. These four activities let low-verbal, non-verbal and pre-symbolic learners practice and show a calm-down strategy.",
  activities: [
    {
      id: "draft-sel-k-calm-guided-01",
      title: "Pick a tool for the fire-drill line",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's choose a tool together. The fire drill was LOUD, and now Mia's tummy feels tight while she waits in line outside. Which calm-down tool can Mia use right where she is standing?",
      difficulty: "intro",
      assetRefs: ["img-flower-candle"],
      choices: [
        { id: "breath", label: "The flower-candle breath — it works anywhere", correct: true },
        { id: "run-off", label: "Run out of the line to find the calm corner", correct: false },
        { id: "scream", label: "Cover her ears and scream", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Loud drill. Tight tummy. Tap the tool Mia can use in line.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the flower-and-candle card — the tool that works right there in line.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "breathing animation plays on the right choice"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: right after a loud sound in the room, offer the pinwheel and the scented flower card. Smell and blow together, hand over hand if needed, and watch the pinwheel spin.",
            responseMode: "manipulation",
            supports: ["flower-and-pinwheel breathing kit", "hand-over-hand breath modeling"],
          },
        },
      },
    },
    {
      id: "draft-sel-k-calm-ind-01",
      title: "Calm down during a hard puzzle",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You are working on a hard puzzle. Your hands feel tight and your face feels hot. Which calm-down tool will you use all by yourself before you try again?",
      difficulty: "core",
      assetRefs: ["img-feelings-thermometer"],
      choices: [
        { id: "three-breaths", label: "Take three flower-candle breaths, then try again", correct: true },
        { id: "throw", label: "Throw the puzzle pieces on the floor", correct: false },
        { id: "kick", label: "Push the puzzle away and kick the table", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Hot face. Tight hands. Tap your calm tool.",
            responseMode: "pointing",
            supports: ["calm-tool picture cards", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the calm-down tool you will use.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "feelings thermometer shown beside the item"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: keep the pinwheel within reach during a real, slightly hard task. When the learner shows frustration (pushing away, vocalizing), wait a moment, then point to the pinwheel. Record whether the learner reaches for it or blows without hand-over-hand help.",
            responseMode: "manipulation",
            supports: ["pinwheel within reach during real tasks", "independence observation checklist"],
          },
        },
      },
    },
    {
      id: "draft-sel-k-calm-trans-01",
      title: "Calm at the doctor's office",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the doctor's office. You are waiting for a shot and your heart is beating fast. Which calm-down tool can you use in the waiting-room chair?",
      difficulty: "stretch",
      tags: ["context:doctor-visit"],
      choices: [
        { id: "breaths-chair", label: "Flower-candle breaths while sitting in my chair", correct: true },
        { id: "run-away", label: "Run out of the office", correct: false },
        { id: "bite", label: "Bite my sleeve as hard as I can", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Doctor's office. Fast heart. Tap the calm tool.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child calming down in the waiting-room chair.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-sel-k-calm-refl-01",
      title: "My calm-down plan",
      skillId: "casel.k2.self_management.calm",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt:
        "Make your own calm-down plan picture: draw what your body feels like when a feeling gets big, then draw the calm-down tool you will use.",
      difficulty: "core",
      assetRefs: ["img-calm-corner"],
      rubric: rubric(
        criterion(
          "body-signal",
          "Shows a body signal of a big feeling (hot face, tight fists, fast heart)",
          "No body signal shown or chosen.",
          "Shows a body signal after a prompt or picture model.",
          "Shows a fitting body signal independently.",
        ),
        criterion(
          "strategy",
          "Shows a calm-down strategy that fits the feeling",
          "No strategy, or an unsafe one.",
          "Shows a taught strategy with a prompt.",
          "Independently shows a taught strategy (breath, pinwheel, calm corner) and when to use it.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Draw a big-feeling body. Draw your calm tool.",
            responseMode: "drawing",
            supports: ["two-box plan template", "calm-tool picture models"],
          },
          NON_VERBAL: {
            prompt: "Build your plan: drag a body-feeling sticker into box 1 and a calm-tool sticker into box 2.",
            responseMode: "manipulation",
            supports: ["sticker palette replaces freehand drawing", "two-box plan template"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two calming objects (pinwheel and a soft toy) on a choice board. Observe which one the learner reaches for when upset across the week; photograph the chosen object as the learner's plan.",
            responseMode: "manipulation",
            supports: ["two-object calm choice board", "photographed plan for the portfolio"],
          },
        },
      },
    },
  ],
};

const harmonyStarter: DraftPackSupplement = {
  packId: "harmony-sel-k2-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "relationship.share has reviewed independent, transfer and summative items but no instruction or guided practice at any level, and gaps at LOW_VERBAL and NON_VERBAL. These five activities complete the sharing loop at every level.",
  activities: [
    {
      id: "draft-harmony-share-inst-01",
      title: "Three ways to share",
      skillId: "casel.k2.relationship.share",
      type: "narration",
      phase: "instruction",
      prompt:
        "When two friends want the same thing, there are three fair ways to share. TAKE TURNS: my turn, then your turn. SHARE TOGETHER: both build with the blocks at the same time. TRADE: you use mine, I use yours. While we wait for a turn, we keep calm bodies, and when we are done, we say or show 'your turn!'",
      difficulty: "intro",
      assetRefs: ["img-sharing-blocks"],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Take turns. Share together. Trade. Point to the friends sharing the blocks.",
            responseMode: "pointing",
            supports: ["one sharing way shown at a time", "'my turn' / 'your turn' spoken and signed"],
          },
          NON_VERBAL: {
            prompt: "Watch the blocks pass from one friend to the other. Tap the friend whose turn it is.",
            responseMode: "pointing",
            supports: ["animated turn passing", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with one favorite toy, say and sign 'my turn', play briefly, then offer it with 'your turn'. After the learner's turn, hold out your hand and wait; celebrate any release.",
            responseMode: "manipulation",
            supports: ["single favorite toy", "my-turn / your-turn spoken and signed cues"],
          },
        },
      },
    },
    {
      id: "draft-harmony-share-guided-01",
      title: "Both friends can build",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's figure it out together. You and Kai both want to build with the red blocks, and there is one bin. How can you BOTH build?",
      difficulty: "intro",
      assetRefs: ["img-sharing-blocks"],
      choices: [
        { id: "split", label: "Split the blocks so each of you has some", correct: true },
        { id: "take-all", label: "Take all the blocks and build alone", correct: false },
        { id: "knock", label: "Knock down Kai's tower", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "One bin. Two friends. Tap the fair way.",
            responseMode: "pointing",
            supports: ["choices shown as pictures", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture where both friends have blocks.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set one bin of blocks between the learner and a partner. Hand a few blocks to each, building side by side; when the learner reaches into the bin, guide a handful toward the partner and narrate 'blocks for you, blocks for me'.",
            responseMode: "manipulation",
            supports: ["shared block bin", "facilitator sharing narration"],
          },
        },
      },
    },
    {
      id: "draft-harmony-share-ind-01",
      title: "Your turn with the truck",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "It is free play and you have the toy truck. Your friend is waiting and looking at it. What do you do?",
      difficulty: "core",
      choices: [
        { id: "pass", label: "Play a little longer, then say or show 'your turn' and hand it over", correct: true },
        { id: "turn-back", label: "Turn your back so your friend can't see it", correct: false },
        { id: "throw-truck", label: "Throw the truck so nobody gets it", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Friend is waiting. Tap what you do.",
            responseMode: "pointing",
            supports: ["choices shown as pictures", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child handing the truck to the waiting friend.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during real play, after the learner has had a turn with a toy, hold out your hand and sign 'my turn'. Wait. Record whether the learner releases the toy without hand-over-hand help.",
            responseMode: "manipulation",
            supports: ["real play materials", "release observation checklist"],
          },
        },
      },
    },
    {
      id: "draft-harmony-share-trans-01",
      title: "One controller at home",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: home. Your cousin wants to play the same video game you are playing, and there is only one controller. What is a fair plan?",
      difficulty: "stretch",
      tags: ["context:home-game"],
      choices: [
        { id: "levels", label: "Take turns: one level each, then pass the controller", correct: true },
        { id: "keep", label: "Play until bedtime and never pass it", correct: false },
        { id: "unplug", label: "Unplug the game so nobody can play", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "One controller. Two kids. Tap the fair plan.",
            responseMode: "pointing",
            supports: ["choices shown as pictures", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture where the controller passes from one kid to the other.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-harmony-share-summ-01",
      title: "Sharing check",
      skillId: "casel.k2.relationship.share",
      type: "tap",
      phase: "summative",
      prompt:
        "Sharing check! Tap EVERY picture that shows a fair way to share: two kids taking turns on the slide, a kid grabbing a ball from a friend, two kids building one tower together, and a kid hiding all the crayons.",
      difficulty: "core",
      choices: [
        { id: "slide-turns", label: "Two kids taking turns on the slide", correct: true },
        { id: "grab-ball", label: "A kid grabbing a ball from a friend", correct: false },
        { id: "one-tower", label: "Two kids building one tower together", correct: true },
        { id: "hide-crayons", label: "A kid hiding all the crayons", correct: false },
      ],
      rubric: rubric(
        criterion(
          "fair-sharing",
          "Identifies fair sharing (turn-taking, sharing together) and rejects unfair actions",
          "Selects an unfair picture, or misses both fair ones.",
          "Selects one fair picture correctly, or both plus one unfair picture.",
          "Selects exactly the two fair pictures.",
        ),
        criterion(
          "explains",
          "Tells or shows why a choice is fair (follow-up turn: say, sign, or point to 'both get a turn')",
          "Gives no reason.",
          "Gives a reason for one picture with prompting.",
          "Explains that both friends get a turn or get to play.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap every fair picture. Then tap done.",
            responseMode: "pointing",
            supports: ["pictures named aloud on touch", "selected pictures stay highlighted"],
          },
          NON_VERBAL: {
            prompt: "Tap each picture where both kids get to play, then tap done.",
            responseMode: "selection",
            supports: ["large picture targets", "selected pictures stay highlighted"],
          },
        },
      },
    },
  ],
};

/** Harmony supplements (one per pack version). */
export const HARMONY_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [selK, harmonyStarter];

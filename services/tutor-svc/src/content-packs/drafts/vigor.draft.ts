/**
 * Vigor (physical education & health) — draft supplements, PENDING HUMAN
 * REVIEW.
 *
 * Two unrelated K objectives (no prerequisite link in shape-pe-health-k2):
 *   - `s1.locomotor` (move in different ways — SHAPE Standard 1) is complete
 *     at STANDARD/SUPPORTED; these items extend it to LOW_VERBAL (identify
 *     and plan movements by pointing and dragging), NON_VERBAL (perform
 *     picture-cued movements) and PRE_SYMBOLIC (adapted, facilitator-
 *     supported co-movement — the learner moves in their own way);
 *   - `s3.warmup` (get my body ready to move — Standard 3) gains a transfer
 *     item at every level and the missing higher-support items.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, LEVELS_STD_TO_LV, criterion, levels, rubric } from "./helpers.js";

const peK: DraftPackSupplement = {
  packId: "pe-health-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "s1.locomotor lacks low-verbal instruction and transfer, a non-verbal independent item, and pre-symbolic guided, independent and transfer items; s3.warmup lacks transfer at every level plus guided, independent, instruction and reflection items at the higher-support levels. These nine activities complete both loops at every level.",
  activities: [
    {
      id: "draft-pe-k-loco-inst-01",
      title: "Point to the movers",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch the movers. HOPPING: push off and land on the same ONE foot. GALLOPING: one foot stays in front and the back foot chases it, like a horse. Point to the hopper while it bounces, then to the galloper while it gallops. Each move has its own way of using your feet.",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_LV),
        variants: {
          LOW_VERBAL: {
            prompt: "Hop: one foot. Gallop: horse feet. Point to the hopper. Point to the galloper.",
            responseMode: "pointing",
            supports: ["movers animate one at a time", "one movement word per picture"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-loco-guided-01",
      title: "Which move uses one foot?",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's move together first: walk… run… hop. Now think with me — which move pushes off and lands on just ONE foot? Tap its picture.",
      difficulty: "intro",
      assetRefs: ["img-hop-figure"],
      choices: [
        { id: "hop", label: "Hopping on one foot", correct: true },
        { id: "two-foot-jump", label: "Jumping with two feet together", correct: false },
        { id: "walk", label: "Walking", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "One-foot move. Tap it.",
            responseMode: "pointing",
            supports: ["movement pictures animate on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child bouncing on one foot.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands (or support at the trunk) and bounce together to a 'hop, hop, hop' chant on a soft mat. Pause and watch for the learner to start the bounce again on their own.",
            responseMode: "gesture",
            supports: ["soft mat or mini-trampoline", "pause-and-wait continuation check"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-loco-ind-01",
      title: "Plan and move your path",
      skillId: "shape.k2.s1.locomotor",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Plan your own movement path: drag HOP to the first spot, GALLOP to the second spot, and WALK to the last spot. Then move through your path all by yourself!",
      difficulty: "core",
      choices: [
        { id: "hop-card", label: "Hop", value: "spot-1" },
        { id: "gallop-card", label: "Gallop", value: "spot-2" },
        { id: "walk-card", label: "Walk", value: "spot-3" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Drag hop, gallop, walk onto the path. Then move.",
            responseMode: "manipulation",
            supports: ["movement picture on each card", "spots light up in order"],
          },
          NON_VERBAL: {
            prompt: "Watch the path cards glow: hop, gallop, walk. Do each move when its card glows; your facilitator checks each one.",
            responseMode: "gesture",
            supports: ["picture-cued movement path", "facilitator movement checklist"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up a short path with two stations. Support the learner to travel between them in their own way (supported walking, crawling, rolling, or wheeling), adding a bounce or rock at each station. Record which movements the learner starts on their own.",
            responseMode: "gesture",
            supports: ["two-station adapted path", "self-started movement record"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-loco-trans-01",
      title: "Animal moves at the park",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the park! Your friend starts a game of animal moves and calls out, 'Cross the grass like a horse!' Which move do you use?",
      difficulty: "stretch",
      tags: ["context:park-game"],
      choices: [
        { id: "gallop", label: "Gallop — one foot leads and the back foot chases", correct: true },
        { id: "hop-one", label: "Hop on one foot the whole way", correct: false },
        { id: "tiptoe", label: "Tiptoe very slowly", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Move like a horse. Tap the move.",
            responseMode: "pointing",
            supports: ["movement pictures beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The horse card shows. Do the horse move across the space; your facilitator checks it.",
            responseMode: "gesture",
            supports: ["horse picture cue", "facilitator movement check"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at a real park or playground, play a horse song and rock or bounce with the learner in a gallop rhythm, then pause. Observe whether the learner restarts the rocking or bouncing in this new place.",
            responseMode: "gesture",
            supports: ["horse song or chant", "pause-and-wait restart check"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-warm-inst-01",
      title: "Copy the warm-up pictures",
      skillId: "shape.k2.s3.warmup",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before big play, warm up: start slow, then get bigger. Copy each picture as it shows: march in place slowly… roll your shoulders in circles… reach up tall like you are picking apples. When your body feels warm, it is ready to play.",
      difficulty: "intro",
      assetRefs: ["img-stretch-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Copy each warm-up picture as it shows: march, shoulder circles, reach up tall.",
            responseMode: "gesture",
            supports: ["picture-cued warm-up sequence", "facilitator thumbs-up after each move"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-warm-guided-01",
      title: "What comes next in our warm-up?",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's warm up together. First we marched slowly. Next we rolled our shoulders. What should come next, before the running game starts?",
      difficulty: "intro",
      assetRefs: ["img-stretch-figure"],
      choices: [
        { id: "reach-stretch", label: "Reach up tall and stretch", correct: true },
        { id: "sprint-now", label: "Sprint as fast as you can", correct: false },
        { id: "nap", label: "Lie down for a nap", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "March, shoulders, then? Tap the next warm-up move.",
            responseMode: "pointing",
            supports: ["warm-up picture strip", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the next warm-up move.",
            responseMode: "selection",
            supports: ["picture choices replace words", "warm-up strip shown above"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: guide the learner through slow arm swings and shoulder rolls, then a reach-up stretch, narrating 'wake up, arms'. Pause before the stretch and watch for the learner to lift their arms on their own.",
            responseMode: "manipulation",
            supports: ["guided-stretch co-movement", "pause-before-stretch observation"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-warm-ind-01",
      title: "Build your warm-up",
      skillId: "shape.k2.s3.warmup",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build your own warm-up all by yourself, from slow to bigger: drag 'march slowly' to step 1, 'arm circles' to step 2, 'reach up and stretch' to step 3, and 'jog in place' to step 4.",
      difficulty: "core",
      choices: [
        { id: "march", label: "March slowly", value: "step-1" },
        { id: "circles", label: "Arm circles", value: "step-2" },
        { id: "stretch", label: "Reach up and stretch", value: "step-3" },
        { id: "jog", label: "Jog in place", value: "step-4" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_LV),
        variants: {
          LOW_VERBAL: {
            prompt: "Slow to bigger. Drag the warm-up moves into steps 1 to 4.",
            responseMode: "manipulation",
            supports: ["movement picture on each card", "steps numbered and spoken"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-warm-trans-01",
      title: "Warm up before a bike ride",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: home! Before a family bike ride, your legs feel stiff and cold. What is a good way to get your body ready?",
      difficulty: "stretch",
      tags: ["context:bike-ride"],
      choices: [
        { id: "slow-legs", label: "Slow marching and leg swings, then easy pedaling", correct: true },
        { id: "race-hill", label: "Race down the hill as fast as you can right away", correct: false },
        { id: "sit-still", label: "Sit very still until it is time to go", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Bike ride soon. Cold legs. Tap the warm-up.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child warming up before the bike ride.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: before a real active time (swing, scooter, or adapted bike), do the guided warm-up together — slow arm swings, supported leg bends, a reach-up stretch. Record which moves the learner joins or continues.",
            responseMode: "manipulation",
            supports: ["guided warm-up before real play", "participation record"],
          },
        },
      },
    },
    {
      id: "draft-pe-k-warm-summ-01",
      title: "My warm-up plan",
      skillId: "shape.k2.s3.warmup",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt: "Draw your warm-up plan: draw two slow moves you will do before big play, and show which one comes first.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "warmup-moves",
          "Chooses moves that are slow, gentle warm-ups (not the big play itself)",
          "Shows no warm-up move, or only fast play.",
          "Shows one warm-up move, or two after a model.",
          "Shows two fitting warm-up moves on their own.",
        ),
        criterion(
          "order",
          "Orders the plan from slow to bigger",
          "No order shown.",
          "Shows an order with prompting.",
          "Shows a slow-to-bigger order on their own.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Draw two slow warm-up moves. Number them 1 and 2.",
            responseMode: "drawing",
            supports: ["two-box drawing template", "warm-up picture models"],
          },
          NON_VERBAL: {
            prompt: "Drag two warm-up move stickers into boxes 1 and 2, slow move first.",
            responseMode: "manipulation",
            supports: ["warm-up sticker palette", "numbered plan boxes"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run the guided warm-up routine before three play times this week. Record on the checklist which warm-up moves the learner joins, continues, or starts on their own.",
            responseMode: "gesture",
            supports: ["repeated guided warm-up routine", "participation checklist as portfolio evidence"],
          },
        },
      },
    },
  ],
};

/** Vigor supplements (one per pack version). */
export const VIGOR_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [peK];

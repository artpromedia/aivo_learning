/**
 * Science, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence for the `spark` science tutor,
 * anchored on the NGSS kindergarten physical-science performance
 * expectations from `@aivo/skill-graphs/seeds/ngss-k2-physical-science`:
 * pushes and pulls (K-PS2-1, K-PS2-2) and sunlight's warming effect with
 * shade design (K-PS3-1, K-PS3-2). The arc runs playground-force and
 * sunshine investigations: direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * Inline-SVG assets (push and pull diagrams, two ramps, sun-and-shade
 * mats, an umbrella shading an ice pop, a direction-change diagram) keep
 * the pack self-contained; every asset is checksum-verified by the
 * publish floor. Every activity declares its functioning levels
 * explicitly, and every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim
 * carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const PUSH_CART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 105'><rect x='14' y='50' width='48' height='13' rx='6' fill='#f2c9a0' stroke='#c99b6a' stroke-width='2'/><circle cx='68' cy='56' r='11' fill='#f2c9a0' stroke='#c99b6a' stroke-width='2'/><rect x='84' y='38' width='72' height='34' rx='4' fill='#c0392b' stroke='#7b241c' stroke-width='2'/><circle cx='100' cy='80' r='9' fill='#333'/><circle cx='140' cy='80' r='9' fill='#333'/><line x1='165' y1='55' x2='192' y2='55' stroke='#2c3e50' stroke-width='5'/><polygon points='192,47 206,55 192,63' fill='#2c3e50'/></svg>`;
const PULL_ROPE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 105'><rect x='14' y='42' width='58' height='32' rx='4' fill='#6ba24a' stroke='#3c6423' stroke-width='2'/><circle cx='28' cy='82' r='8' fill='#333'/><circle cx='58' cy='82' r='8' fill='#333'/><line x1='72' y1='58' x2='142' y2='58' stroke='#a67c52' stroke-width='4'/><circle cx='152' cy='58' r='11' fill='#f2c9a0' stroke='#c99b6a' stroke-width='2'/><rect x='160' y='52' width='38' height='13' rx='6' fill='#f2c9a0' stroke='#c99b6a' stroke-width='2'/><line x1='84' y1='24' x2='120' y2='24' stroke='#2c3e50' stroke-width='5'/><polygon points='120,16 134,24 120,32' fill='#2c3e50'/></svg>`;
const TWO_RAMPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><line x1='5' y1='104' x2='235' y2='104' stroke='#7f8c8d' stroke-width='3'/><polygon points='10,86 10,104 110,104' fill='#b08968' stroke='#7a5a3f' stroke-width='2'/><circle cx='17' cy='78' r='8' fill='#e74c3c' stroke='#922b21' stroke-width='2'/><polygon points='130,34 130,104 230,104' fill='#8d6e63' stroke='#5d4636' stroke-width='2'/><circle cx='137' cy='26' r='8' fill='#3498db' stroke='#1b567c' stroke-width='2'/></svg>`;
const SUN_TWO_MATS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 125'><circle cx='42' cy='30' r='16' fill='#ffcc33'/><g stroke='#ffcc33' stroke-width='3'><line x1='42' y1='4' x2='42' y2='12'/><line x1='42' y1='48' x2='42' y2='56'/><line x1='16' y1='30' x2='24' y2='30'/><line x1='60' y1='30' x2='68' y2='30'/><line x1='24' y1='12' x2='30' y2='18'/><line x1='54' y1='42' x2='60' y2='48'/></g><rect x='22' y='100' width='58' height='12' rx='3' fill='#333'/><path d='M34 92 q4 -7 0 -14' stroke='#e67e22' stroke-width='2' fill='none'/><path d='M50 92 q4 -7 0 -14' stroke='#e67e22' stroke-width='2' fill='none'/><path d='M66 92 q4 -7 0 -14' stroke='#e67e22' stroke-width='2' fill='none'/><rect x='176' y='58' width='11' height='44' fill='#8b5a2b'/><circle cx='181' cy='44' r='26' fill='#2e8b57'/><ellipse cx='178' cy='106' rx='46' ry='9' fill='#9aa7b8' opacity='0.6'/><rect x='150' y='100' width='58' height='12' rx='3' fill='#333'/></svg>`;
const SHADE_UMBRELLA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 125'><circle cx='208' cy='26' r='14' fill='#ffcc33'/><g stroke='#ffcc33' stroke-width='3'><line x1='208' y1='4' x2='208' y2='10'/><line x1='208' y1='42' x2='208' y2='48'/><line x1='186' y1='26' x2='192' y2='26'/><line x1='224' y1='26' x2='230' y2='26'/></g><path d='M18 52 Q78 6 138 52 Z' fill='#d35400' stroke='#8e3b00' stroke-width='2'/><line x1='78' y1='52' x2='78' y2='112' stroke='#6e2c00' stroke-width='4'/><ellipse cx='84' cy='114' rx='56' ry='7' fill='#9aa7b8' opacity='0.6'/><rect x='96' y='68' width='20' height='32' rx='9' fill='#ff6f91' stroke='#c2185b' stroke-width='2'/><rect x='104' y='100' width='4' height='12' fill='#c8a165'/></svg>`;
const BALL_KICK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 115'><line x1='10' y1='72' x2='84' y2='72' stroke='#95a5a6' stroke-width='4' stroke-dasharray='9 7'/><polygon points='84,65 96,72 84,79' fill='#95a5a6'/><circle cx='112' cy='72' r='13' fill='#27ae60' stroke='#14602f' stroke-width='2'/><line x1='112' y1='108' x2='112' y2='92' stroke='#c0392b' stroke-width='5'/><polygon points='104,92 112,80 120,92' fill='#c0392b'/><line x1='122' y1='62' x2='174' y2='28' stroke='#2c3e50' stroke-width='4' stroke-dasharray='9 7'/><polygon points='172,20 186,20 176,32' fill='#2c3e50'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "science-k-fall-2026",
  title: "Science · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "K",
  skillGraphRefs: ["ngss-k2-physical-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written prompts with force-and-sunshine visuals; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "arrow overlays showing every force's direction"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked into one observation at a time with a modeled example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Force and warmth items accept a single word ('push', 'warm') or a touch; prompts are re-authored to ask for one word or a tap on the picture instead of a sentence.",
      supports: ["single-word answer stems", "tap-the-picture answering"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by pointing, tapping, or dragging; force evidence comes from tapping the arrow or dragging the object, and warmth evidence from tapping the sunny or shady spot, never from speech.",
      supports: ["tap-the-arrow force answering", "drag-to-sort push and pull boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object force play and joint attention: the facilitator presents a toy cart to push, a rope to pull, a ramp to release balls down, and sun-warmed versus shaded objects to touch; understanding is observed from the learner's pushes, pulls, releases, and reaches rather than symbol selection.",
      supports: ["cart, rope, and ramp kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-push-cart",
      kind: "inline_svg",
      src: PUSH_CART_SVG,
      alt: "A hand pushing a red wagon from behind, with an arrow showing the wagon moving away to the right.",
    },
    {
      id: "img-pull-rope",
      kind: "inline_svg",
      src: PULL_ROPE_SVG,
      alt: "A hand pulling a rope tied to a green box, with an arrow showing the box sliding toward the hand.",
    },
    {
      id: "img-two-ramps",
      kind: "inline_svg",
      src: TWO_RAMPS_SVG,
      alt: "Two ramps side by side: a low, gentle ramp with a red ball at its top and a tall, steep ramp with a blue ball at its top.",
    },
    {
      id: "img-sun-two-mats",
      kind: "inline_svg",
      src: SUN_TWO_MATS_SVG,
      alt: "A bright sun shining on a black mat in the open with heat squiggles rising from it, and a second black mat lying in the gray shade under a tree.",
    },
    {
      id: "img-shade-umbrella",
      kind: "inline_svg",
      src: SHADE_UMBRELLA_SVG,
      alt: "A bright sun in the sky and a big orange umbrella casting gray shade over a pink ice pop.",
    },
    {
      id: "img-ball-kick",
      kind: "inline_svg",
      src: BALL_KICK_SVG,
      alt: "A rolling ball's dashed path comes in from the left, a red push arrow strikes the ball from below, and the ball's new dashed path bends up to the right.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sci-k-inst-01",
      title: "Pushes and pulls are forces",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Scientists call pushes and pulls FORCES. A push moves something AWAY from you — like pushing this wagon, hands behind it, wagon rolling away. A pull moves something TOWARD you — like pulling this rope, and the box slides closer. Watch the arrows: they always show which way the force moves the object.",
      difficulty: "intro",
      assetRefs: ["img-push-cart", "img-pull-rope"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Push: away. Pull: closer. Point to the push picture. Point to the pull picture.",
            responseMode: "pointing",
            supports: ["one picture shown at a time", "force word spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Each picture lights up while its force word plays. Tap the picture that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a toy cart in front of the learner and a short rope in their hand. Model one push that sends the cart away and one pull that brings the rope close, then invite the learner to push the cart and pull the rope, hand-over-hand if needed.",
            responseMode: "manipulation",
            supports: ["toy cart and rope kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "sci-k-inst-02",
      title: "Forces change speed and direction",
      skillId: "ngss.K-PS2-2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Forces don't just start things moving — they can change HOW things move. A gentle push makes the ball roll slowly; a strong push makes it zoom. And look at this picture: the ball was rolling straight until a push from the side hit it — now its path bends a new way! To change where something goes, give it a push or pull in the new direction.",
      difficulty: "intro",
      assetRefs: ["img-ball-kick"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Soft push: slow. Big push: fast. Side push: new way. Point to the red side-push arrow.",
            responseMode: "pointing",
            supports: ["arrows highlight one at a time", "single-word force labels"],
          },
          NON_VERBAL: {
            prompt: "Tap each arrow to watch the ball follow it — first the straight path, then the bend.",
            responseMode: "pointing",
            supports: ["tap-to-animate arrows", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k-inst-03",
      title: "Sunlight makes things warm",
      skillId: "ngss.K-PS3-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "The sun does more than give us light — sunlight WARMS whatever it touches. Two mats sat outside all morning. The mat in the open sunshine got warm — see the heat squiggles rising? The mat under the tree stayed cool, because the tree's shade blocked the sunlight. Same mats, different warmth: sunshine is the difference!",
      difficulty: "intro",
      assetRefs: ["img-sun-two-mats"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sun touches mat: warm. Shade covers mat: cool. Point to the warm mat.",
            responseMode: "pointing",
            supports: ["mats highlight as they are named", "warm and cool spoken with picture icons"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sci-k-guided-01",
      title: "Tug-of-war force",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's figure this out together. In tug-of-war, your team wants the rope and the other team to come TOWARD you. Which force does your team use?",
      difficulty: "intro",
      assetRefs: ["img-pull-rope"],
      choices: [
        { id: "c1", label: "A pull, dragging the rope toward your team", correct: true },
        { id: "c2", label: "A push, pressing the rope away from you", correct: false },
        { id: "c3", label: "No force at all — just hold still and wish", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rope comes toward you. Push or pull? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture shows the rope's arrow"],
          },
        },
      },
    },
    {
      id: "sci-k-guided-02",
      title: "Pick the faster ramp",
      skillId: "ngss.K-PS2-2",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's test ramps together. The same kind of ball sits at the top of a gentle ramp and a steep ramp. Tap the ramp where the ball will roll down FASTER.",
      difficulty: "core",
      assetRefs: ["img-two-ramps"],
      choices: [
        { id: "steep", label: "The tall, steep ramp", correct: true },
        { id: "gentle", label: "The low, gentle ramp", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the fast ramp.",
            responseMode: "pointing",
            supports: ["ramps replay their roll on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the ramp that makes the ball zoom.",
            responseMode: "pointing",
            supports: ["large ramp targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up a low ramp and a steep ramp from a board and blocks. Let the learner release a ball down each ramp several times and observe which ramp the learner returns the ball to, tracks with their eyes, or reacts to with excitement.",
            responseMode: "manipulation",
            supports: ["real board-and-blocks ramp kit", "release-and-track observation protocol"],
          },
        },
      },
    },
    {
      id: "sci-k-guided-03",
      title: "Which mat is warmer?",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the picture with me. Both black mats sat outside all morning — one in open sunshine, one under the tree. Which mat feels warmer now, and remember why?",
      difficulty: "core",
      assetRefs: ["img-sun-two-mats"],
      choices: [
        { id: "c1", label: "The mat in the sunshine — sunlight warmed it", correct: true },
        { id: "c2", label: "The mat under the shady tree", correct: false },
        { id: "c3", label: "Both mats feel exactly the same", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the warm mat.",
            responseMode: "pointing",
            supports: ["mats outlined as single tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sci-k-form-01",
      title: "Check: the zipper force",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. You zip your coat by dragging the zipper up toward your chin. Which force is that?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "A pull — you drag the zipper toward you", correct: true },
        { id: "c2", label: "A push — you press the zipper flat", correct: false },
        { id: "c3", label: "No force — zippers move on their own", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Zipper comes up toward your chin. Push or pull? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "sci-k-form-02",
      title: "Check: the sunny window bottle",
      skillId: "ngss.K-PS3-1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Your water bottle sat on the sunny windowsill all afternoon. When you touch it, will it feel warm or cool? Say your answer.",
      expectedAnswer: "warm|warmer|hot|warm water|it will be warm",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bottle in sun all day. Warm or cool? One word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "warm and cool picture icons"],
          },
        },
      },
    },
    {
      id: "sci-k-form-03",
      title: "Check: turn the rolling ball",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A ball is rolling straight toward the mud puddle! You want it to go a different way. Which action changes the direction the ball moves?",
      difficulty: "core",
      assetRefs: ["img-ball-kick"],
      choices: [
        { id: "c1", label: "Give the ball a push from the side", correct: true },
        { id: "c2", label: "Shout 'turn!' at the ball", correct: false },
        { id: "c3", label: "Wait — rolling balls turn by themselves when they get tired", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the arrow that would bend the ball's path away from the puddle.",
            responseMode: "selection",
            supports: ["arrow answer targets on the picture", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sci-k-reteach-01",
      title: "Reteach: push and pull with your body",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn push and pull a new way — with your own body! Stand up and press your hands AWAY from your tummy, like closing a big drawer: that's a PUSH, things go away. Now grab pretend rope and bring your hands IN toward your tummy, like putting on socks: that's a PULL, things come closer. Away means push. Toward you means pull. Your tummy is the secret clue!",
      difficulty: "intro",
      assetRefs: ["img-push-cart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hands go out: push. Hands come in: pull. Show me a push. Show me a pull.",
            responseMode: "gesture",
            supports: ["gesture modeling video loop", "one move practiced at a time"],
          },
          NON_VERBAL: {
            prompt: "Copy the motions: press your hands out, then bring your hands in.",
            responseMode: "gesture",
            supports: ["copy-the-motion modeling", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k-reteach-02",
      title: "Reteach: the slide after recess",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's think about sunshine a slower way. All through recess, the sun shone on the metal slide, adding a little warmth every minute — like pulling a blanket over it bit by bit. When you touch the slide after recess, how will it feel?",
      difficulty: "intro",
      choices: [
        { id: "c1", label: "Warm, because sunlight warmed it little by little", correct: true },
        { id: "c2", label: "Freezing cold, because metal is always cold", correct: false },
        { id: "c3", label: "Wet, because sunlight turns into water", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sci-k-ind-01",
      title: "The playdough squish",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself now. You flatten a ball of playdough by pressing your hand down onto it. Which force flattened the playdough?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "A push — your hand pressed down and away from you", correct: true },
        { id: "c2", label: "A pull — your hand dragged it toward you", correct: false },
        { id: "c3", label: "No force — playdough flattens itself", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hand presses playdough flat. Push or pull? One word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture shows the pressing hand"],
          },
        },
      },
    },
    {
      id: "sci-k-ind-02",
      title: "Sort the pushes and pulls",
      skillId: "ngss.K-PS2-1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort these playground actions into the PUSH bin or the PULL bin: kicking a ball, dragging a wagon by its handle, pressing the doorbell, and tugging a sled rope.",
      difficulty: "core",
      assetRefs: ["img-push-cart", "img-pull-rope"],
      choices: [
        { id: "kick", label: "Kicking a ball", value: "bin-push" },
        { id: "wagon", label: "Dragging a wagon by its handle", value: "bin-pull" },
        { id: "doorbell", label: "Pressing the doorbell", value: "bin-push" },
        { id: "sled", label: "Tugging a sled rope", value: "bin-pull" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each card: PUSH bin or PULL bin.",
            responseMode: "manipulation",
            supports: ["bins speak their name on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card into its matching bin — away-arrow bin or toward-arrow bin.",
            responseMode: "manipulation",
            supports: ["arrow icons replace word labels on bins", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the toy cart and the rope, one at a time. Say 'push' and wait for the learner to send the cart away; say 'pull' and wait for the learner to bring the rope in. Accept any purposeful push or pull motion as the response.",
            responseMode: "manipulation",
            supports: ["cart and rope kit", "named-action observation protocol"],
          },
        },
      },
    },
    {
      id: "sci-k-ind-03",
      title: "Pick the slow-and-gentle ramp",
      skillId: "ngss.K-PS2-2",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "The baby chicks' toy ball must roll down slowly so it doesn't scare them. Tap the ramp you would choose for a slow, gentle roll.",
      difficulty: "stretch",
      assetRefs: ["img-two-ramps"],
      choices: [
        { id: "gentle", label: "The low, gentle ramp", correct: true },
        { id: "steep", label: "The tall, steep ramp", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the slow ramp.",
            responseMode: "pointing",
            supports: ["ramps replay their roll on touch", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k-ind-04",
      title: "Save the ice pop",
      skillId: "ngss.K-PS3-2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your ice pop is melting fast on a sunny day! Which spot keeps it frozen the longest?",
      difficulty: "core",
      assetRefs: ["img-shade-umbrella"],
      choices: [
        { id: "c1", label: "In the shade under the big umbrella", correct: true },
        { id: "c2", label: "In the middle of the sunny sidewalk", correct: false },
        { id: "c3", label: "On the hood of a car parked in the sun", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the spot that keeps the ice pop cold.",
            responseMode: "pointing",
            supports: ["spots outlined as tap targets on the picture", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k-ind-05",
      title: "Find a push and a pull",
      skillId: "ngss.K-PS2-1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Look around the room you are in right now. Find one thing you could PUSH and one thing you could PULL. Say both — like 'I push the door, I pull the drawer.'",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "push-example",
            description: "Names a real object and a push action that fits it",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an object but the action named is not a push.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a real push example with adult prompting or gesture support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names an object and a push that genuinely moves it away.",
              },
            ],
          },
          {
            id: "pull-example",
            description: "Names a real object and a pull action that fits it",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Repeats the push example or names an action that is not a pull.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a real pull example after a reminder that pulls come toward you.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names an object and a pull that genuinely brings it closer.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Point to something you push. Point to something you pull. One word for each is great.",
            responseMode: "single_word",
            supports: ["point-plus-word response accepted", "facilitator confirms each find"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sci-k-trans-01",
      title: "Shade for the dog bowl",
      skillId: "ngss.K-PS3-2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Science at home! Your dog's water bowl gets hot sitting in the sunny yard. Using what you know about shade, where should the bowl go so the water stays cool?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Under the porch roof, where the sunlight is blocked", correct: true },
        { id: "c2", label: "In the sunniest middle of the yard", correct: false },
        { id: "c3", label: "On the black driveway where the sun shines all day", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-k-trans-02",
      title: "Make the swing go higher",
      skillId: "ngss.K-PS2-2",
      type: "voice",
      phase: "transfer",
      prompt:
        "At the playground, your little cousin's swing barely moves. You want the swing to go higher. What kind of push should you give it? Say your answer.",
      expectedAnswer: "a harder push|harder push|push harder|a bigger push|bigger push|a stronger push|stronger push|push it harder|push more",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Swing must go higher. Little push or BIG push? One word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "big and little picture icons"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sci-k-summ-01",
      title: "Name that force",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Science show time! The teacher slides a book across the table so it glides AWAY from her hands. Which force did she use, and what is your evidence?",
      difficulty: "core",
      assetRefs: ["img-push-cart"],
      choices: [
        { id: "c1", label: "A push, because the book moved away from her hands", correct: true },
        { id: "c2", label: "A pull, because the book moved at all", correct: false },
        { id: "c3", label: "No force, because books are too heavy to feel forces", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "force-identification",
            description: "Identifies the force from the object's direction of motion",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names push and pull interchangeably regardless of direction.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Identifies the push after acting the motion out or one direction hint.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Identifies the push immediately from the away-from-hands motion.",
              },
            ],
          },
          {
            id: "evidence-language",
            description: "Points to the motion as evidence (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reason, or restates the answer only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the book 'went that way' while gesturing away from the body.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States that moving AWAY from the hands is what shows it was a push.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The book slides away from the teacher's hands. Tap the arrow that shows her force.",
            responseMode: "selection",
            supports: ["away and toward arrow answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k-summ-02",
      title: "Plan the push test",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Be the scientist in charge! You want to find out if a harder push really makes the toy car go farther. Which plan is a fair test?",
      difficulty: "stretch",
      assetRefs: ["img-two-ramps"],
      choices: [
        { id: "c1", label: "Push the SAME car gently, then harder, and compare how far it goes each time", correct: true },
        { id: "c2", label: "Push two different cars one time each and pick your favorite", correct: false },
        { id: "c3", label: "Push the car once and guess what would happen next time", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "comparison-plan",
            description: "Plans to compare a gentle and a strong push on the same object",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Plan changes the object or pushes only once, so nothing can be compared.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Plans both pushes but needs a prompt to keep the same car both times.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Plans gentle-then-hard pushes on the same car without help.",
              },
            ],
          },
          {
            id: "outcome-measure",
            description: "Says what will be observed to decide the answer",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cannot say what to look at after the pushes.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says to watch the car, and names distance when asked 'watch for what?'",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States that comparing how FAR the car went each time gives the answer.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-k-summ-03",
      title: "Design a shade shelter",
      skillId: "ngss.K-PS3-2",
      type: "draw",
      phase: "summative",
      prompt:
        "Design time! Draw a shelter that keeps a puppy cool on a hot sunny day. Show the sun in the sky, your shelter blocking the sunlight, and the puppy resting in the shade underneath.",
      difficulty: "stretch",
      assetRefs: ["img-shade-umbrella"],
      rubric: {
        criteria: [
          {
            id: "blocks-sunlight",
            description: "Drawn structure sits between the sun and the puppy so it blocks light",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Sun, shelter, and puppy are drawn but the shelter does not block the sun's path.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shelter blocks the sun after a prompt to check where the light comes from.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shelter is clearly between sun and puppy, with shade drawn underneath.",
              },
            ],
          },
          {
            id: "design-parts",
            description: "Shelter has parts that could really stand (roof plus supports)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws a floating roof or scribble with no supporting parts.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws a roof and one support; structure would wobble but shows the idea.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws a roof held up by posts, walls, or a tree — a buildable shelter.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag the picture pieces — sun, roof, posts, and puppy — onto the canvas so the roof shades the puppy from the sun.",
            responseMode: "manipulation",
            supports: ["picture-piece palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: shine a small lamp on a toy puppy and offer a cloth and blocks. Invite the learner to put the cloth over the puppy or stack blocks to block the light; photograph the build as the work sample.",
            responseMode: "manipulation",
            supports: ["lamp, cloth, and block kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const scienceKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ngss.K-PS2-1", "ngss.K-PS2-2", "ngss.K-PS3-1", "ngss.K-PS3-2"],
  releaseNotes:
    "Version 2.0.0: replaces the 6-item placeholder with a complete kindergarten instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering pushes and pulls, speed and direction changes, sunlight's warming effect, and shade design; adds explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});

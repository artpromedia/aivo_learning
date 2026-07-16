/**
 * PE and Health, K-2 band — Fall 2026 (second-semester continuation).
 *
 * Complete authored instructional sequence anchored on
 * `shape-pe-health-k2`, positioned as the continuation of
 * `pe-health-k-fall-2026`: where the first pack builds locomotor skills,
 * balance, and warm-up habits, this pack teaches BALL SKILLS (toss and
 * catch with two hands), SAFE PLAY in shared space (spacing, freeze
 * signals, hazards on the field), and NUTRITION CHOICES (go foods vs.
 * whoa treats). Arc: direct instruction → guided practice → formative
 * checks → reteaching → independent practice → transfer → summative
 * evidence.
 *
 * Movement is performed OFF-SCREEN with a beanbag or rolled sock:
 * activities are narrated movement instruction, voice turns scored by
 * movement-observation rubrics, picture selection, and food sorting.
 * No audio/video activity types are used.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

/** Two open hands making a basket shape under a falling ball. */
const CATCH_HANDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 84'><circle cx='40' cy='14' r='9' fill='#e46b5d' stroke='#933527' stroke-width='2'/><path d='M36 10 q4 4 8 0' stroke='#933527' stroke-width='2' fill='none'/><line x1='40' y1='26' x2='40' y2='38' stroke='#aaa' stroke-width='2' stroke-dasharray='3 3'/><g fill='#f4b183' stroke='#7a4a1f' stroke-width='2'><path d='M16 46 q-4 16 10 24 q6 3 14 3 q-14 -6 -14 -20 q0 -5 2 -9 Z'/><path d='M64 46 q4 16 -10 24 q-6 3 -14 3 q14 -6 14 -20 q0 -5 -2 -9 Z'/></g><path d='M26 74 q14 6 28 0' stroke='#7a4a1f' stroke-width='2' fill='none'/></svg>`;
/** A child tossing a beanbag along a dotted arc into a basket. */
const TOSS_ARC_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 84'><circle cx='20' cy='34' r='7' fill='#9dc3e6' stroke='#2e5a86' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='20' y1='41' x2='20' y2='60'/><line x1='20' y1='46' x2='32' y2='28'/><line x1='20' y1='46' x2='10' y2='54'/><line x1='20' y1='60' x2='14' y2='74'/><line x1='20' y1='60' x2='26' y2='74'/></g><path d='M34 26 Q70 -8 106 44' stroke='#999' stroke-width='2' fill='none' stroke-dasharray='5 4'/><rect x='62' y='4' width='12' height='9' rx='3' fill='#e8853d' stroke='#8f4c17' stroke-width='2'/><path d='M92 46 L120 46 L114 70 L98 70 Z' fill='#c9915f' stroke='#7a4a1f' stroke-width='2'/><line x1='96' y1='52' x2='116' y2='52' stroke='#7a4a1f' stroke-width='2'/><line x1='6' y1='77' x2='124' y2='77' stroke='#7fb069' stroke-width='3'/></svg>`;
/** Go foods: an apple, a carrot, and a carton of milk on a green field. */
const GO_FOODS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 74'><rect x='2' y='2' width='116' height='70' rx='10' fill='#eaf6e2' stroke='#4a8f3c' stroke-width='2'/><circle cx='24' cy='44' r='13' fill='#d64545' stroke='#7e1f1f' stroke-width='2'/><line x1='24' y1='31' x2='24' y2='24' stroke='#6b4a2f' stroke-width='3'/><ellipse cx='30' cy='25' rx='5' ry='3' fill='#4a8f3c'/><path d='M56 28 L64 31 L54 62 Z' fill='#e8853d' stroke='#8f4c17' stroke-width='2'/><g stroke='#4a8f3c' stroke-width='3'><line x1='58' y1='27' x2='56' y2='18'/><line x1='61' y1='28' x2='63' y2='19'/></g><path d='M82 26 L104 26 L108 34 L108 62 L86 62 L82 34 Z' fill='#fdfdfd' stroke='#5b9bd5' stroke-width='2'/><path d='M82 26 L86 34 L108 34' fill='none' stroke='#5b9bd5' stroke-width='2'/><path d='M88 44 q8 -5 16 0' stroke='#5b9bd5' stroke-width='2' fill='none'/></svg>`;
/** Whoa treats: a frosted cupcake, a soda cup with straw, and a lollipop. */
const WHOA_FOODS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 74'><rect x='2' y='2' width='116' height='70' rx='10' fill='#fdeaea' stroke='#c0392b' stroke-width='2'/><path d='M12 40 L40 40 L36 62 L16 62 Z' fill='#c9915f' stroke='#7a4a1f' stroke-width='2'/><path d='M10 40 q6 -14 16 -14 q10 0 16 14 Z' fill='#f2a6c8' stroke='#a4457c' stroke-width='2'/><circle cx='26' cy='24' r='4' fill='#d64545'/><path d='M56 30 L76 30 L73 64 L59 64 Z' fill='#fff' stroke='#c0392b' stroke-width='2'/><rect x='56' y='36' width='20' height='8' fill='#c0392b'/><line x1='70' y1='30' x2='76' y2='10' stroke='#e8853d' stroke-width='3'/><circle cx='100' cy='28' r='11' fill='#a4457c' stroke='#6d2b52' stroke-width='2'/><path d='M100 22 q6 3 0 6 q-6 3 0 6' stroke='#f2a6c8' stroke-width='2' fill='none'/><line x1='100' y1='39' x2='100' y2='62' stroke='#fff' stroke-width='3'/></svg>`;
/** A food traffic light: green go, yellow slow, red whoa. */
const FOOD_TRAFFIC_LIGHT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 110'><rect x='10' y='6' width='38' height='98' rx='9' fill='#3b3b3b'/><circle cx='29' cy='25' r='12' fill='#57b85a' stroke='#2d5a24' stroke-width='2'/><circle cx='29' cy='55' r='12' fill='#ffd966' stroke='#8f6c17' stroke-width='2'/><circle cx='29' cy='85' r='12' fill='#d64545' stroke='#7e1f1f' stroke-width='2'/><g font-family='sans-serif' fill='#333'><text x='58' y='30' font-size='15'>GO foods</text><text x='58' y='60' font-size='15'>SLOW foods</text><text x='58' y='90' font-size='15'>WHOA treats</text></g></svg>`;
/** Two children an arm's length apart with a two-way spacing arrow. */
const SAFE_SPACING_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 74'><circle cx='24' cy='16' r='7' fill='#f4b183' stroke='#7a4a1f' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='24' y1='23' x2='24' y2='44'/><line x1='24' y1='29' x2='13' y2='37'/><line x1='24' y1='29' x2='35' y2='37'/><line x1='24' y1='44' x2='18' y2='60'/><line x1='24' y1='44' x2='30' y2='60'/></g><circle cx='106' cy='16' r='7' fill='#a9d18e' stroke='#3f6c2a' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='106' y1='23' x2='106' y2='44'/><line x1='106' y1='29' x2='95' y2='37'/><line x1='106' y1='29' x2='117' y2='37'/><line x1='106' y1='44' x2='100' y2='60'/><line x1='106' y1='44' x2='112' y2='60'/></g><line x1='46' y1='36' x2='84' y2='36' stroke='#5b9bd5' stroke-width='3' stroke-dasharray='6 4'/><polygon points='46,30 38,36 46,42' fill='#5b9bd5'/><polygon points='84,30 92,36 84,42' fill='#5b9bd5'/><line x1='6' y1='66' x2='124' y2='66' stroke='#7fb069' stroke-width='3'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-k2-fall-2026",
  title: "PE and Health · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "K",
  skillGraphRefs: ["shape-pe-health-k2"],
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
        "Ball-skill tasks are narrated on screen and performed off screen with a beanbag or rolled sock; evidence comes from spoken score reports, picture selection, food sorting, and a grown-up or facilitator confirming the observed skill.",
      supports: ["read-aloud movement instructions", "skill demonstration figures beside every task"],
      responseModes: ["verbal", "selection", "gesture", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Every toss-and-catch task starts with a modeled 'watch me first' example and a smaller challenge (lower toss, closer target); choice sets stay at three or fewer, rest breaks are offered, and extra thinking time is always on.",
      supports: ["watch-me-first modeled example", "smaller starter challenge for each skill", "reduced choice sets"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Score reports and reflections reduce to a single word or number ('two', 'great', 'tricky'); food and safety questions accept a point at a picture instead of a sentence.",
      supports: ["single-word and number-word reports", "picture answer strips for food and safety items"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All evidence is movement or touch, never speech: learners perform tosses while the facilitator marks a checklist, hold up fingers to report catches, tap safety pictures, and drag food cards into sorting zones.",
      supports: ["facilitator skill checklist", "finger-count score reporting", "drag-and-drop food sorting"],
      responseModes: ["gesture", "pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Ball skills become facilitator-mediated real-object exchanges: a soft beanbag placed into open hands, squeeze-and-release turns, rolled-ball reaches, and real-food choice trials at snack time; evidence is the learner's reach, grasp, release, or basket placement.",
      supports: ["soft beanbag exchange routines with hand-over-hand fading", "real-food and basket sorting trials"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-catch-hands",
      kind: "inline_svg",
      src: CATCH_HANDS_SVG,
      alt: "Two open hands held together like a basket, ready under a ball that is falling toward them.",
    },
    {
      id: "img-toss-arc",
      kind: "inline_svg",
      src: TOSS_ARC_SVG,
      alt: "A child tossing a beanbag that flies along a dotted rainbow arc into a woven basket.",
    },
    {
      id: "img-go-foods",
      kind: "inline_svg",
      src: GO_FOODS_SVG,
      alt: "Three go foods on a green card: a red apple, an orange carrot, and a carton of milk.",
    },
    {
      id: "img-whoa-foods",
      kind: "inline_svg",
      src: WHOA_FOODS_SVG,
      alt: "Three whoa treats on a pink card: a frosted cupcake with a cherry, a soda cup with a straw, and a lollipop.",
    },
    {
      id: "img-food-traffic-light",
      kind: "inline_svg",
      src: FOOD_TRAFFIC_LIGHT_SVG,
      alt: "A food traffic light with three labeled lights: green for GO foods, yellow for SLOW foods, and red for WHOA treats.",
    },
    {
      id: "img-safe-spacing",
      kind: "inline_svg",
      src: SAFE_SPACING_SVG,
      alt: "Two children standing an arm's length apart with a dashed two-way arrow showing the safe space between them.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "pe-k2-inst-01",
      title: "Basket hands catch the beanbag",
      skillId: "shape.k2.s1.toss_catch",
      type: "narration",
      phase: "instruction",
      prompt:
        "Catching has three secret steps. Step one: make a BASKET with both hands — pinkies close together, fingers soft and open. Step two: EYES on the beanbag, watching it the whole way down. Step three: SQUEEZE gently the moment it lands, like the basket closing. Practice the air-catch with me now: basket… eyes… squeeze!",
      difficulty: "intro",
      assetRefs: ["img-catch-hands"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hands make a basket. Eyes on the beanbag. Squeeze when it lands. Say 'basket' when your hands are ready.",
            responseMode: "single_word",
            supports: ["one cue word per step", "picture of basket hands beside each cue"],
          },
          NON_VERBAL: {
            prompt:
              "Make the basket shape with your hands, just like the picture. Your facilitator drops a beanbag in and gives a thumbs-up when you squeeze it.",
            responseMode: "gesture",
            supports: ["basket-hands picture model", "facilitator drop-and-confirm routine"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a soft beanbag into the learner's open hands, help them squeeze it and release it into your hands, and repeat as a turn-taking game. The learner opening their hands toward the beanbag on their own is the response.",
            responseMode: "manipulation",
            supports: ["soft beanbag exchange routine", "hand-over-hand squeeze with fading support"],
          },
        },
      },
    },
    {
      id: "pe-k2-inst-02",
      title: "The food traffic light",
      skillId: "shape.k2.health.choose",
      type: "narration",
      phase: "instruction",
      prompt:
        "Foods have their own traffic light! GREEN means GO foods — fruits, vegetables, milk, foods that help you grow, great every single day. YELLOW means SLOW foods — okay sometimes, not at every meal. RED means WHOA treats — like candy and soda: stop and think, save them for special times. Green light foods make your engine run the longest!",
      difficulty: "intro",
      assetRefs: ["img-food-traffic-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Green light: GO foods, every day. Red light: WHOA treats, sometimes. Apple is a go food. Say 'go' for the apple.",
            responseMode: "single_word",
            supports: ["one light introduced at a time", "one-word go/whoa response"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at snack time, offer a real apple slice and let the learner explore it while you narrate 'go food — grow strong'. Reaching, holding, or tasting the apple counts as engagement with the routine.",
            responseMode: "manipulation",
            supports: ["real snack-food exploration", "consistent go-food narration script"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "pe-k2-guided-01",
      title: "How should a friendly toss fly?",
      skillId: "shape.k2.s1.toss_catch",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt: "Look at the beanbag's dotted path to the basket. A friendly toss to a partner should fly like…",
      difficulty: "intro",
      assetRefs: ["img-toss-arc"],
      choices: [
        { id: "rainbow", label: "A gentle rainbow — up, over, and softly down", correct: true },
        { id: "rocket", label: "A racing rocket — hard and straight at their face", correct: false },
        { id: "sneak", label: "A sneaky surprise — thrown while they are not looking", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k2-guided-02",
      title: "Three self-tosses together",
      skillId: "shape.k2.s1.toss_catch",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Grab your beanbag or a rolled-up sock — we practice together. Toss it just above your head, make your basket hands, and catch. Three tries, nice and easy. Then tell me: how many did you catch?",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "two-hand-catch",
            description: "Catches with two hands making a basket shape (observed)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Traps the beanbag against the body or lets it drop each time.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes basket hands and catches at least one of three tosses.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Catches two or more of three with hands only, no body trap.",
              },
            ],
          },
          {
            id: "eye-tracking",
            description: "Keeps eyes on the beanbag through the toss and catch (observed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Looks away or closes eyes as the beanbag falls." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Watches the beanbag when reminded 'eyes on it'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Tracks the beanbag the whole flight without reminders.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Toss up. Basket hands. Catch. Three tries. Say your number: one, two, or three?",
            responseMode: "single_word",
            supports: ["number-word answer accepted", "one cue word per step"],
          },
          NON_VERBAL: {
            prompt:
              "Toss and catch three times while your facilitator counts. Then hold up fingers to show how many you caught.",
            responseMode: "gesture",
            supports: ["finger-count score reporting", "facilitator counts each catch aloud"],
          },
        },
      },
    },
    {
      id: "pe-k2-guided-03",
      title: "Spot the safe players",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Before any tossing game, players need safe space. Tap the picture that shows players standing SAFELY for a beanbag game.",
      difficulty: "core",
      assetRefs: ["img-safe-spacing"],
      choices: [
        {
          id: "spaced",
          label: "Partners an arm's length apart, with open space all around",
          correct: true,
        },
        { id: "squished", label: "Players squished shoulder-to-shoulder in a clump", correct: false },
        {
          id: "behind",
          label: "One player standing right behind another player's throwing arm",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the safe players.",
            responseMode: "pointing",
            supports: ["choices read aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture with space between the players.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "pe-k2-form-01",
      title: "Check: where do your eyes go?",
      skillId: "shape.k2.s1.toss_catch",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "The beanbag is falling toward your basket hands. Where do your eyes go?",
      difficulty: "core",
      choices: [
        {
          id: "on-it",
          label: "On the beanbag, watching it all the way into your hands",
          correct: true,
        },
        { id: "shoes", label: "On your partner's shoes, to check where they stand", correct: false },
        { id: "shut", label: "Squeezed shut, for extra good luck", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The beanbag falls. Say one word — what do your eyes watch?",
            responseMode: "single_word",
            supports: ["one-word answer accepted", "picture backup choices"],
          },
        },
      },
    },
    {
      id: "pe-k2-form-02",
      title: "Check: find the go food",
      skillId: "shape.k2.health.choose",
      type: "tap",
      phase: "formative_check",
      prompt: "Snack table check! Tap the GO food — the one that gives your body grow-power every day.",
      difficulty: "core",
      assetRefs: ["img-go-foods", "img-whoa-foods"],
      choices: [
        { id: "carrot", label: "The crunchy carrot", correct: true },
        { id: "cupcake", label: "The frosted cupcake", correct: false },
        { id: "soda", label: "The fizzy soda", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the every-day grow food.",
            responseMode: "pointing",
            supports: ["large food picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real carrot stick and a candy wrapper. Ask 'which one helps you grow strong?' and observe which one the learner reaches for or holds; name both objects warmly either way.",
            responseMode: "gesture",
            supports: ["real-food choice pair", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "pe-k2-form-03",
      title: "Check: the ball on the field",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "During your running game, a stray ball rolls right across your path. What is the SAFE move?",
      difficulty: "core",
      choices: [
        {
          id: "around",
          label: "Slow down, step around it, and tell the teacher it is there",
          correct: true,
        },
        {
          id: "dive",
          label: "Dive onto the floor to grab it while friends are still running",
          correct: false,
        },
        { id: "kick", label: "Kick it hard into the other runners so it goes away", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "pe-k2-reteach-01",
      title: "Reteach: alligator hands, tiny toss",
      skillId: "shape.k2.s1.toss_catch",
      type: "narration",
      phase: "reteach",
      prompt:
        "Dropping the beanbag? Let's shrink the catch until it is easy. New picture in your head: your hands are a hungry ALLIGATOR — wide open… then SNAP shut on the beanbag like a sandwich. And here is the trick: start with a tiny toss, no higher than your nose. Tiny toss, alligator snap. When ten tiny ones feel easy, let the toss grow a little taller.",
      difficulty: "intro",
      assetRefs: ["img-catch-hands"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Alligator hands: open… SNAP shut on the beanbag. Tiny toss, tiny catch. Say 'snap' each time.",
            responseMode: "single_word",
            supports: ["snap cue word", "tiny-toss starter challenge"],
          },
          NON_VERBAL: {
            prompt:
              "Open your alligator hands like the picture. Your facilitator drops the beanbag from very low — snap your hands shut on it.",
            responseMode: "gesture",
            supports: ["low-drop starter catches", "facilitator confirms each snap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: kneel close and drop a rolled sock from just above the learner's open hands, helping them clap it between their palms like a sandwich. Fade your help and watch for the learner closing their hands as the sock lands.",
            responseMode: "manipulation",
            supports: ["rolled-sock low-drop routine", "hand-over-hand clap with fading support"],
          },
        },
      },
    },
    {
      id: "pe-k2-reteach-02",
      title: "Reteach: every-day foods and sometimes treats",
      skillId: "shape.k2.health.choose",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is another way to think about the food traffic light. Some foods are EVERY-DAY foods: apples, carrots, milk — your body says 'yes please, every single day!' Some foods are SOMETIMES treats: cake at a birthday, candy at a parade. Sometimes is fine — that is what makes it a treat! The trouble only starts when a sometimes treat sneaks into every single day.",
      difficulty: "intro",
      assetRefs: ["img-food-traffic-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Apple: every day. Cake: sometimes, like birthdays. Say 'sometimes' for cake.",
            responseMode: "single_word",
            supports: ["every-day / sometimes word pair", "one food shown at a time"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "pe-k2-ind-01",
      title: "Partner catch, five tosses",
      skillId: "shape.k2.s1.toss_catch",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Play catch with a partner or grown-up, all on your own: five soft rainbow tosses each, basket hands ready. When you finish, tell me which catch felt the very best and what made it work.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "catch-consistency",
            description: "Catches partner tosses with two hands (observed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Catches none; beanbag bounces off closed or late hands." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Catches one or two of five with basket hands forming late.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Catches three or more of five with hands ready before the toss arrives.",
              },
            ],
          },
          {
            id: "skill-talk",
            description: "Explains what made the best catch work using a skill cue",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or 'I don't know'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one cue (eyes, basket, squeeze) when offered the words.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a cue on their own, like 'I watched it all the way in'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Play catch: five soft tosses. Then say one word for how it went — great, okay, or tricky?",
            responseMode: "single_word",
            supports: ["three-word feeling menu", "grown-up confirms the catches"],
          },
        },
      },
    },
    {
      id: "pe-k2-ind-02",
      title: "Sort the snack cards",
      skillId: "shape.k2.health.choose",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sorting time! Drag each snack card to its home: GO foods onto the green plate, WHOA treats onto the red shelf.",
      difficulty: "core",
      assetRefs: ["img-go-foods", "img-whoa-foods"],
      choices: [
        { id: "apple", label: "Apple", value: "zone-go-plate" },
        { id: "carrot", label: "Carrot", value: "zone-go-plate" },
        { id: "soda", label: "Fizzy soda", value: "zone-whoa-shelf" },
        { id: "cupcake", label: "Frosted cupcake", value: "zone-whoa-shelf" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each snack picture to its spot: green plate or red shelf.",
            responseMode: "manipulation",
            supports: ["color-coded sorting zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a green basket, a red basket, and real items — an apple, a carrot stick, a candy wrapper, an empty soda can. Model sorting one item into each basket, then hand the learner the rest one at a time and observe where they place them.",
            responseMode: "manipulation",
            supports: ["two-basket real-object sort", "model-then-hand-over trials"],
          },
        },
      },
    },
    {
      id: "pe-k2-ind-03",
      title: "The low toss",
      skillId: "shape.k2.s1.toss_catch",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your partner's toss comes in LOW, down by your knees. How should your hands catch it?",
      difficulty: "stretch",
      choices: [
        {
          id: "scoop",
          label: "Fingers pointing down, scooping under it like a shovel",
          correct: true,
        },
        {
          id: "up",
          label: "Fingers pointing up by your chin, like catching a high one",
          correct: false,
        },
        { id: "hide", label: "Hands hiding behind your back until the last second", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k2-ind-04",
      title: "Warming up the catching muscles",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Catch practice starts soon. Which warm-up wakes up your tossing-and-catching muscles best?",
      difficulty: "core",
      choices: [
        { id: "arms", label: "Big slow arm circles and wiggly finger stretches", correct: true },
        { id: "toes", label: "Wiggling only your toes inside your shoes", correct: false },
        { id: "still", label: "Sitting very still so your arms save their energy", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k2-ind-05",
      title: "Freeze means freeze",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "The teacher calls FREEZE in the middle of the beanbag game. Tap what a safe frozen body looks like.",
      difficulty: "core",
      choices: [
        {
          id: "still",
          label: "Feet planted, body still, beanbag held quietly",
          correct: true,
        },
        { id: "lap", label: "Running one more super-fast lap before stopping", correct: false },
        { id: "slide", label: "Sliding across the floor on your knees to a cool stop", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the frozen body.",
            responseMode: "pointing",
            supports: ["choices read aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the player who stopped completely still on the freeze signal.",
            responseMode: "pointing",
            supports: ["large answer targets", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "pe-k2-trans-01",
      title: "Cake at the birthday party",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You are at a birthday party and there is a big chocolate cake — a whoa treat. What is a healthy way to enjoy the party?",
      difficulty: "stretch",
      assetRefs: ["img-food-traffic-light"],
      choices: [
        {
          id: "balance",
          label: "Enjoy a small piece, and eat go foods the rest of the day",
          correct: true,
        },
        {
          id: "five",
          label: "Eat five big pieces fast, before anyone notices",
          correct: false,
        },
        {
          id: "never",
          label: "Refuse every treat forever — whoa foods are never allowed",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k2-trans-02",
      title: "The sock-toss laundry game",
      skillId: "shape.k2.s1.toss_catch",
      type: "voice",
      phase: "transfer",
      prompt:
        "Turn laundry into a tossing game at home! Roll a pair of socks into a ball, take three big steps back from the laundry basket, and toss with your rainbow arc. Five tries. Then tell me your score and what you changed when a toss missed.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "toss-transfer",
            description: "Uses the underhand rainbow-arc toss in the home game (grown-up confirms)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Throws overhand or flat, with no arc." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows the arc on some tosses after a reminder.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses the gentle arc toss on most of the five tries unprompted.",
              },
            ],
          },
          {
            id: "adjustment",
            description: "Adjusts aim or power after a miss and can describe the change",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Repeats the same miss with no change." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Changes something after a miss but cannot say what.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Describes the fix, like 'I tossed softer' or 'I aimed higher'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Play the sock-toss game: five tosses into the laundry basket. Then hold up fingers to show how many went in.",
            responseMode: "gesture",
            supports: ["finger-count score reporting", "grown-up confirms the tosses"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "pe-k2-summ-01",
      title: "Toss and catch skill show",
      skillId: "shape.k2.s1.toss_catch",
      type: "voice",
      phase: "summative",
      prompt:
        "Skill show! While your grown-up or facilitator watches: five self-tosses with two-hand basket catches, one after another. Say 'done' when you finish, then tell me how many clean catches you made.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "catching-form",
            description: "Shows basket hands, soft squeeze, no body trap (observed)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Hands stay flat or closed; catches rely on trapping against the chest.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Basket shape appears on most tosses; squeeze is sometimes late.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Basket hands ready early and a timed gentle squeeze on each catch.",
              },
            ],
          },
          {
            id: "catch-count",
            description: "Completes clean two-hand catches out of five tries (observed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Zero or one clean catch of five." },
              { score: 2, label: "Developing", descriptor: "Two or three clean catches of five." },
              { score: 3, label: "Secure", descriptor: "Four or five clean catches of five." },
            ],
          },
          {
            id: "accurate-report",
            description: "Reports their own score accurately",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Report does not match what was observed." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Reports accurately after recounting with the observer.",
              },
              { score: 3, label: "Secure", descriptor: "Reports the observed count correctly right away." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Five toss-and-catches for your grown-up. Then say your number of catches.",
            responseMode: "single_word",
            supports: ["number-word report accepted", "grown-up tallies alongside"],
          },
          NON_VERBAL: {
            prompt:
              "Do five self-tosses and catches while your facilitator marks the checklist. Then hold up fingers for your clean catches.",
            responseMode: "gesture",
            supports: ["facilitator skill checklist", "finger-count score reporting"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit facing the learner and run five gentle beanbag exchanges — place it toward their open hands, invite a squeeze, receive it back. Record on the checklist how many exchanges the learner completes with an open-hand reach, grasp, or release.",
            responseMode: "manipulation",
            supports: ["five-exchange beanbag routine", "reach-grasp-release checklist as the work sample"],
          },
        },
      },
    },
    {
      id: "pe-k2-summ-02",
      title: "Pack the field-trip lunchbox",
      skillId: "shape.k2.health.choose",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Field-trip day! Pack the lunchbox yourself: drag exactly three GO foods inside, and leave the WHOA treats on the shelf for another time.",
      difficulty: "stretch",
      assetRefs: ["img-go-foods", "img-whoa-foods"],
      choices: [
        { id: "apple", label: "Apple", value: "zone-lunchbox" },
        { id: "carrot", label: "Carrot", value: "zone-lunchbox" },
        { id: "milk", label: "Carton of milk", value: "zone-lunchbox" },
        { id: "lollipop", label: "Lollipop", value: "zone-shelf" },
        { id: "soda", label: "Fizzy soda", value: "zone-shelf" },
      ],
      rubric: {
        criteria: [
          {
            id: "selection",
            description: "Packs go foods and leaves whoa treats out",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Packs mostly whoa treats, or fewer than two go foods.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Packs three go foods after one reminder about a whoa treat.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Packs exactly three go foods and leaves both whoa treats, unaided.",
              },
            ],
          },
          {
            id: "food-reasoning",
            description: "Tells why a packed food earned its spot (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or 'because I like it' only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says it is a 'go food' without saying what it does.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Links the food to the body: 'milk helps my bones grow strong'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag three go foods into the lunchbox. Leave the whoa treats on the shelf.",
            responseMode: "manipulation",
            supports: ["lunchbox and shelf drop zones", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "pe-k2-summ-03",
      title: "Plan the safest beanbag game",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Your class is about to play a beanbag-toss game in a crowded gym. Pick the plan that keeps EVERYONE safe.",
      difficulty: "stretch",
      assetRefs: ["img-safe-spacing"],
      choices: [
        {
          id: "safe-plan",
          label: "Find your own space an arm's length away, toss gently, and freeze on the signal",
          correct: true,
        },
        {
          id: "close",
          label: "Stand super close together so the tosses can never miss",
          correct: false,
        },
        {
          id: "hard",
          label: "Toss as hard as you can so the game finishes faster",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "safety-plan",
            description: "Chooses the plan combining spacing, gentle tosses, and the stop signal",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a crowded or hard-throwing plan.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the safe plan after a hint about space bubbles.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the safe plan on their own, first try.",
              },
            ],
          },
          {
            id: "safety-why",
            description: "Explains why spacing keeps players safe (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or restates the plan." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says 'so nobody gets hurt' without mentioning space.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that arm's-length space keeps tosses and bodies from colliding.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
  ],
};

export const peHealthK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "shape.k2.s1.toss_catch",
    "shape.k2.s1.locomotor",
    "shape.k2.s3.warmup",
    "shape.k2.health.choose",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with a complete second-semester instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) focused on ball skills (two-hand toss and catch), safe play in shared space (spacing, freeze signals, field hazards), and nutrition choices (go foods vs. whoa treats) — complementing pe-health-k-fall-2026's locomotor, balance, and warm-up focus. Movement is performed off screen and evidenced through facilitator observation rubrics, finger-count reporting, picture selection, and food sorting. Adds five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG skill and food assets.",
});

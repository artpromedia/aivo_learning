/**
 * PE & Health, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `shape-pe-health-k2`: locomotor skills (hop, gallop, march), body
 * awareness and one-foot balance, warm-up routines, and everyday healthy
 * habits (water, sleep). Arc: direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * Movement is performed OFF-SCREEN: activities are authored as narrated
 * movement instruction, voice turns scored by movement-observation
 * rubrics (facilitator or grown-up confirms what they saw), picture
 * selection (which mover is hopping?), and healthy/unhealthy sorting.
 * No audio/video activity types are used.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

/** A child mid-hop on one foot with a bounce arc. */
const HOP_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 70 70'><circle cx='32' cy='12' r='7' fill='#f4b183' stroke='#7a4a1f' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='32' y1='19' x2='32' y2='40'/><line x1='32' y1='26' x2='18' y2='34'/><line x1='32' y1='26' x2='46' y2='34'/><line x1='32' y1='40' x2='32' y2='55'/><path d='M32 40 L42 46 L40 53'/></g><path d='M20 61 q12 -10 24 0' stroke='#aaa' stroke-width='2' fill='none' stroke-dasharray='4 3'/><line x1='6' y1='64' x2='64' y2='64' stroke='#7fb069' stroke-width='3'/></svg>`;
/** A child galloping with the front leg reaching forward. */
const GALLOP_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 70'><circle cx='34' cy='12' r='7' fill='#c9a0dc' stroke='#5b3a72' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='34' y1='19' x2='40' y2='40'/><line x1='36' y1='26' x2='24' y2='32'/><line x1='36' y1='26' x2='52' y2='28'/><path d='M40 40 L58 50 L62 56'/><path d='M40 40 L26 50 L20 46'/></g><g stroke='#aaa' stroke-width='2'><line x1='6' y1='24' x2='16' y2='24'/><line x1='4' y1='34' x2='14' y2='34'/></g><line x1='4' y1='62' x2='76' y2='62' stroke='#7fb069' stroke-width='3'/></svg>`;
/** A child balancing on one foot, arms straight out, eyes forward. */
const BALANCE_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 70 70'><circle cx='35' cy='12' r='7' fill='#9dc3e6' stroke='#2e5a86' stroke-width='2'/><circle cx='38' cy='11' r='1.5' fill='#333'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='35' y1='19' x2='35' y2='42'/><line x1='12' y1='27' x2='58' y2='27'/><line x1='35' y1='42' x2='35' y2='60'/><path d='M35 42 L46 48 L41 54'/></g><line x1='10' y1='62' x2='60' y2='62' stroke='#7fb069' stroke-width='3'/></svg>`;
/** A child stretching both arms up toward the sun (warm-up reach). */
const STRETCH_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 70 70'><circle cx='56' cy='11' r='6' fill='#ffd966'/><g stroke='#ffd966' stroke-width='2'><line x1='56' y1='1' x2='56' y2='4'/><line x1='47' y1='6' x2='49' y2='8'/><line x1='65' y1='6' x2='63' y2='8'/><line x1='46' y1='11' x2='43' y2='11'/></g><circle cx='28' cy='20' r='7' fill='#f4b183' stroke='#7a4a1f' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='28' y1='27' x2='28' y2='46'/><line x1='28' y1='31' x2='18' y2='13'/><line x1='28' y1='31' x2='38' y2='13'/><line x1='28' y1='46' x2='22' y2='62'/><line x1='28' y1='46' x2='34' y2='62'/></g><line x1='8' y1='64' x2='62' y2='64' stroke='#7fb069' stroke-width='3'/></svg>`;
/** A tall cup of cool water with a droplet beside it. */
const WATER_CUP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 70'><path d='M14 8 L46 8 L42 62 L18 62 Z' fill='#eaf6ff' stroke='#2e75b6' stroke-width='2'/><path d='M16.5 24 L43.5 24 L41 60 L19 60 Z' fill='#8ecdf5'/><path d='M52 14 q6 9 0 13 q-6 -4 0 -13' fill='#2e75b6'/></svg>`;
/** A child asleep in bed under a crescent moon and stars. */
const SLEEP_MOON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 90 70'><path d='M70 6 a11 11 0 1 0 12 15 a9 9 0 1 1 -12 -15' fill='#ffd966'/><g fill='#fff' stroke='#bbb' stroke-width='1'><circle cx='52' cy='10' r='1.5'/><circle cx='62' cy='26' r='1.5'/><circle cx='46' cy='20' r='1.5'/></g><rect x='8' y='40' width='64' height='14' rx='3' fill='#b18bd0'/><rect x='10' y='33' width='16' height='9' rx='3' fill='#fff' stroke='#999'/><circle cx='22' cy='34' r='5.5' fill='#f4b183' stroke='#7a4a1f' stroke-width='2'/><path d='M28 36 q22 -8 42 0 l0 6 L28 42 Z' fill='#5b9bd5'/><line x1='12' y1='54' x2='12' y2='62' stroke='#6b4a2f' stroke-width='3'/><line x1='68' y1='54' x2='68' y2='62' stroke='#6b4a2f' stroke-width='3'/></svg>`;
/** A child standing inside a dashed personal-space bubble. */
const SPACE_BUBBLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='35' fill='none' stroke='#5b9bd5' stroke-width='2' stroke-dasharray='7 5'/><circle cx='40' cy='24' r='7' fill='#a9d18e' stroke='#3f6c2a' stroke-width='2'/><g stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'><line x1='40' y1='31' x2='40' y2='50'/><line x1='40' y1='37' x2='28' y2='44'/><line x1='40' y1='37' x2='52' y2='44'/><line x1='40' y1='50' x2='33' y2='64'/><line x1='40' y1='50' x2='47' y2='64'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-k-fall-2026",
  title: "PE & Health · Kindergarten · Fall 2026",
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
        "Movement tasks are narrated on screen and performed off screen in the learner's own space; evidence comes from spoken reflections, picture selection, and a grown-up or facilitator confirming the observed movement.",
      supports: ["read-aloud movement instructions", "movement demonstration figures beside every task"],
      responseModes: ["verbal", "selection", "gesture"],
    },
    SUPPORTED: {
      description:
        "Every movement is broken into one cue at a time with a modeled example first ('watch, then move'); choice sets stay at three or fewer, rest breaks are offered between movement bursts, and extra thinking time is always on.",
      supports: ["one-cue-at-a-time movement scripts", "built-in rest breaks", "reduced choice sets"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Reflection questions accept a single word or a point at a picture; movement checks ask for one-word reports ('still' or 'wobbly') instead of sentences, with picture answer strips as backup.",
      supports: ["single-word reflection stems", "picture answer strips for movement reports"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All evidence is movement or touch, never speech: learners perform the skill while the facilitator marks a checklist, answer picture items by tapping, show counts on fingers, and sort habit cards by dragging.",
      supports: ["facilitator movement checklist", "tap-and-drag picture responses", "finger-count reporting"],
      responseModes: ["gesture", "pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Movement tasks become facilitator-mediated co-movement with real objects: bouncing and rocking together to movement chants, guided reach-up stretches, and real-object choices (pillow vs. wrapper); evidence is the learner continuing, restarting, or reaching during the routine.",
      supports: ["co-movement routines with hand-over-hand fading", "real-object choice trials with reach observation"],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-hop-figure",
      kind: "inline_svg",
      src: HOP_FIGURE_SVG,
      alt: "A child mid-hop: one leg straight underneath, the other knee bent, with a dashed bounce arc above the ground line.",
    },
    {
      id: "img-gallop-figure",
      kind: "inline_svg",
      src: GALLOP_FIGURE_SVG,
      alt: "A child galloping: front leg reaching forward toward the ground, back leg trailing behind, with motion dashes behind them.",
    },
    {
      id: "img-balance-figure",
      kind: "inline_svg",
      src: BALANCE_FIGURE_SVG,
      alt: "A child balancing on one foot with arms stretched straight out to both sides and eyes looking forward.",
    },
    {
      id: "img-stretch-figure",
      kind: "inline_svg",
      src: STRETCH_FIGURE_SVG,
      alt: "A child warming up by stretching both arms high overhead toward a shining sun.",
    },
    {
      id: "img-water-cup",
      kind: "inline_svg",
      src: WATER_CUP_SVG,
      alt: "A tall cup of cool blue water with a water droplet beside it.",
    },
    {
      id: "img-sleep-moon",
      kind: "inline_svg",
      src: SLEEP_MOON_SVG,
      alt: "A child asleep in bed under a blanket, with a crescent moon and stars in the night sky.",
    },
    {
      id: "img-space-bubble",
      kind: "inline_svg",
      src: SPACE_BUBBLE_SVG,
      alt: "A child standing inside a dashed personal-space bubble with open room on every side.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "pe-k-inst-01",
      title: "Hop like a bunny, gallop like a horse",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      phase: "instruction",
      prompt:
        "Stand up and find your own space — arms out, no touching anything. A HOP is a bounce on ONE foot: push off, land soft, same foot. A GALLOP keeps one brave foot in front the whole time while the back foot chases it — like a horse! Watch the pictures, then try it: three hops on one foot… now gallop in a small circle… and freeze!",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Stand up. Hop: bounce on one foot. Gallop: one foot in front, like a horse. Hop three times. Now gallop. Freeze.",
            responseMode: "gesture",
            supports: ["one movement word per cue", "picture cue for each movement"],
          },
          NON_VERBAL: {
            prompt:
              "Move with the pictures: when the hopping child shows, hop; when the galloping child shows, gallop. Your facilitator gives a thumbs-up after each move.",
            responseMode: "gesture",
            supports: ["picture-cued movement switching", "facilitator thumbs-up confirmation"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands and bounce gently together to a 'hop, hop, hop' chant, then rock side to side to a gallop rhythm. Pause the movement and watch — the learner keeping the bounce or rock going is the response.",
            responseMode: "gesture",
            supports: ["hand-in-hand co-movement routine", "pause-and-wait continuation check"],
          },
        },
      },
    },
    {
      id: "pe-k-inst-02",
      title: "Waking up our muscles",
      skillId: "shape.k2.s3.warmup",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before big play, our muscles need a wake-up call! Warm-up rule: start slow, get bigger. Reach both arms up taaall, like picking apples above your head — hold it. Roll your shoulders in slow circles, backward… forward. Now march in place, slow at first, then a little quicker. Feel that warm, tingly feeling? That means your body is saying: I'm ready!",
      difficulty: "intro",
      assetRefs: ["img-stretch-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Reach up high. Roll your shoulders. March slow. Say 'ready' when your body feels warm.",
            responseMode: "single_word",
            supports: ["one-word finish signal", "picture strip of the three warm-up moves"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: guide the learner's arms in a slow reach-up stretch and gentle shoulder rolls while narrating 'wake up, arms'. Relaxed participation, or the learner reaching up again on their own, is the response.",
            responseMode: "manipulation",
            supports: ["guided-stretch co-movement", "watch-for-independent-reach protocol"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "pe-k-guided-01",
      title: "Spot the hopper",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Look at the three movers with me. One bounces on one foot, one keeps a lead foot in front, one stands still as a statue. Tap the picture of the child who is HOPPING.",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure", "img-balance-figure"],
      choices: [
        { id: "hopper", label: "The one-foot bouncer", correct: true },
        { id: "galloper", label: "The horse-step mover with one foot in front", correct: false },
        { id: "balancer", label: "The statue-still child with arms out wide", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the hopper.",
            responseMode: "pointing",
            supports: ["movement pictures animate on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the child bouncing on one foot.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "pe-k-guided-02",
      title: "Flamingo stand together",
      skillId: "shape.k2.s1.balance",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Flamingo time — we'll do it together! Arms out like wings, eyes on one spot, lift one foot, and count out loud with me: one… two… three. Put your foot down. Now tell me: did you stay still like a statue, or was it wobbly?",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "balance-hold",
            description: "Holds a one-foot balance for a three count (observed by facilitator or grown-up)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Foot returns to the floor before the count of two, even with support.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Holds to three using a wall, a hand, or a restart.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds to three unsupported with arms out and body mostly still.",
              },
            ],
          },
          {
            id: "self-report",
            description: "Reflects on their own steadiness",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no report or one unrelated to the balance." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says 'still' or 'wobbly' when offered the two words.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Accurately describes their balance and what their body did.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Flamingo stand: arms out, one foot up. Count to three. Then say one word: still or wobbly?",
            responseMode: "single_word",
            supports: ["two-word answer choice", "count-along audio support"],
          },
        },
      },
    },
    {
      id: "pe-k-guided-03",
      title: "Why the slow arm circles?",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Coach starts every PE class with slow arm circles before the running game. What are those slow circles doing for your body?",
      difficulty: "core",
      choices: [
        { id: "wake", label: "Waking up your muscles so they are ready to play", correct: true },
        { id: "tire", label: "Making your arms too tired to play tag", correct: false },
        { id: "nothing", label: "Nothing — arms have no job in a running game", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "pe-k-form-01",
      title: "Check: name Jada's move",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Jada crosses the gym with the SAME foot in front the whole way while her back foot chases it — step-together, step-together. Which move is Jada doing?",
      difficulty: "core",
      choices: [
        { id: "gallop", label: "Galloping — a lead foot with the back foot chasing", correct: true },
        { id: "hop", label: "Hopping — that would be a bounce on one foot", correct: false },
        { id: "march", label: "Marching — that would be high, flat steps in place", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Same foot in front, back foot chases. Say the move: hop, gallop, or march?",
            responseMode: "single_word",
            supports: ["three-word answer menu", "movement pictures as backup choices"],
          },
        },
      },
    },
    {
      id: "pe-k-form-02",
      title: "Check: the steadiness trick",
      skillId: "shape.k2.s1.balance",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "You start to wobble while standing on one foot. Which trick helps you get steady again?",
      difficulty: "core",
      choices: [
        {
          id: "spot",
          label: "Stretch your arms out and stare at one spot that is not moving",
          correct: true,
        },
        { id: "eyes", label: "Shut your eyes tight so you cannot see the wobble", correct: false },
        { id: "ceiling", label: "Look straight up at the ceiling and wave your arms fast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k-form-03",
      title: "Check: the bedtime helper",
      skillId: "shape.k2.health.choose",
      type: "tap",
      phase: "formative_check",
      prompt:
        "It is almost bedtime. Tap the picture that shows the habit that helps your body grow strong overnight.",
      difficulty: "core",
      assetRefs: ["img-sleep-moon"],
      choices: [
        { id: "sleep", label: "Going to sleep on time in a cozy bed", correct: true },
        { id: "late", label: "Staying up all night playing games", correct: false },
        { id: "candy", label: "Eating a big bag of candy under the covers", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the bedtime helper.",
            responseMode: "pointing",
            supports: ["choices read aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of sleeping on time.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two real objects — a small soft pillow and a crinkly candy wrapper. Ask 'what helps your body rest?' and observe which object the learner reaches for or holds; name both objects warmly either way.",
            responseMode: "gesture",
            supports: ["real-object choice pair", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "pe-k-reteach-01",
      title: "Reteach: animal moves and freeze",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      phase: "reteach",
      prompt:
        "Mixing up hop and gallop? Let the animals help — one animal, one move, nice and slow. Bunny means HOP: tuck one foot up and bounce, bounce, bounce. Horse means GALLOP: put your brave foot in front and let the back foot chase it. And FREEZE means stop with your whole body still. Ready? Bunny!… freeze. Horse!… freeze. You just did both moves perfectly, one at a time.",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bunny = hop. Horse = gallop. Freeze = stop still. Bunny!… freeze. Horse!… freeze.",
            responseMode: "gesture",
            supports: ["one animal word per move", "slowed switching pace"],
          },
          NON_VERBAL: {
            prompt:
              "Move when the animal picture shows: bunny picture means hop, horse picture means gallop, snowflake picture means freeze. Your facilitator confirms each move.",
            responseMode: "gesture",
            supports: ["animal picture cues instead of spoken cues", "facilitator movement confirmation"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bounce a stuffed bunny in the learner's view for hop and rock a toy horse for gallop, inviting the learner to bounce or rock along with you. Pause and watch for the learner to restart the movement or reach for the animal.",
            responseMode: "manipulation",
            supports: ["stuffed-animal movement props", "pause-and-wait restart check"],
          },
        },
      },
    },
    {
      id: "pe-k-reteach-02",
      title: "Reteach: balance with the wall's help",
      skillId: "shape.k2.s1.balance",
      type: "narration",
      phase: "reteach",
      prompt:
        "Balance grows one step at a time — we don't have to do it all at once! Stand next to a wall. Step one: whole hand on the wall, lift your foot. Easy! Step two: just one finger on the wall. Trickier! Step three: wings out, no hands at all. The wall is your helper, and every day you can borrow it a little less.",
      difficulty: "intro",
      assetRefs: ["img-balance-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Copy each picture step: hand on wall, foot up. One finger on wall. Wings out, no hands. Your facilitator gives a thumbs-up at each step.",
            responseMode: "gesture",
            supports: ["three-step picture ladder", "facilitator thumbs-up at each step"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "pe-k-ind-01",
      title: "Gallop there and back",
      skillId: "shape.k2.s1.locomotor",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Your turn, all by yourself: gallop across the room to a wall, turn around, and gallop back to where you started. Then tell me — which foot was your leader foot, the one that stayed in front?",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "gallop-pattern",
            description: "Gallops with one lead foot and a chasing back foot (observed)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Runs or walks instead; feet alternate the lead.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Keeps a lead foot for part of the trip, losing the pattern at the turn.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Keeps one lead foot the whole way there and back.",
              },
            ],
          },
          {
            id: "body-reflection",
            description: "Notices and names which foot led",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say which foot led even after repeating." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Identifies the lead foot after galloping again while watching their feet.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the lead foot right away without needing a redo.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Gallop to the wall and back. Then say one word — which foot led: left or right?",
            responseMode: "single_word",
            supports: ["one-word answer accepted", "point-to-your-foot backup response"],
          },
        },
      },
    },
    {
      id: "pe-k-ind-02",
      title: "Eyes up in a busy gym",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The gym is full of moving friends, and everyone has an invisible space bubble. Where do your eyes look while you jog so nobody's bubbles bump?",
      difficulty: "core",
      assetRefs: ["img-space-bubble"],
      choices: [
        { id: "ahead", label: "Up and ahead, hunting for open space", correct: true },
        { id: "shoes", label: "Down at your own shoes the whole time", correct: false },
        { id: "behind", label: "Backwards, at the friend jogging behind you", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pe-k-ind-03",
      title: "Pick the steady balancer",
      skillId: "shape.k2.s1.balance",
      type: "tap",
      phase: "independent_practice",
      prompt: "Three friends try the flamingo stand. Tap the one most likely to stay steady the longest.",
      difficulty: "core",
      assetRefs: ["img-balance-figure"],
      choices: [
        { id: "steady", label: "Arms out wide, eyes forward, body frozen still", correct: true },
        { id: "squeezed", label: "Arms squeezed to the sides, head turning side to side", correct: false },
        { id: "bouncing", label: "Bouncing up and down while trying to balance", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the steady balancer — wide arms, still body.",
            responseMode: "pointing",
            supports: ["large picture-and-label targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "pe-k-ind-04",
      title: "Sort the PE moves",
      skillId: "shape.k2.s3.warmup",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Some moves get bodies READY, some moves ARE the big play. Drag each move to its bin: WARM-UP FIRST or BIG PLAY.",
      difficulty: "core",
      choices: [
        { id: "march", label: "Slow marching in place", value: "zone-warmup" },
        { id: "circles", label: "Gentle arm circles", value: "zone-warmup" },
        { id: "sprint", label: "Sprinting away in tag", value: "zone-play" },
        { id: "kick", label: "Kicking the ball far in kickball", value: "zone-play" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each move card to its bin: turtle-slow moves to WARM-UP, race-fast moves to BIG PLAY.",
            responseMode: "manipulation",
            supports: ["turtle and rabbit bin icons", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: do one slow move (arm circles) and one fast move (running in place) together with the learner, then hold out a turtle card and a rabbit card after each move. Observe which card the learner touches or looks at.",
            responseMode: "gesture",
            supports: ["turtle/rabbit real card pair", "move-then-choose observation trials"],
          },
        },
      },
    },
    {
      id: "pe-k-ind-05",
      title: "Hot cheeks after tag",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You just finished a sweaty game of tag and your cheeks feel hot. Which choice helps your body cool down and recover?",
      difficulty: "core",
      assetRefs: ["img-water-cup"],
      choices: [
        { id: "water", label: "Sips of cool water and some slow breaths", correct: true },
        { id: "soda", label: "A fizzy soda gulped as fast as you can", correct: false },
        {
          id: "none",
          label: "No drink at all — sweating means your body is already full of water",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hot and sweaty after tag. Tap the drink that helps your body.",
            responseMode: "pointing",
            supports: ["picture-first answer choices", "one-word prompt audio"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "pe-k-trans-01",
      title: "Build a movement path at home",
      skillId: "shape.k2.s1.locomotor",
      type: "voice",
      phase: "transfer",
      prompt:
        "Take PE home! Build a movement path in your house or yard: tiptoe past the couch, hop three times at the door, then gallop back to the start. Do the whole path, then tell me which part was the trickiest for your body.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "path-completion",
            description: "Performs all three movements in sequence (grown-up confirms)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Does one movement or wanders off the path.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Completes the path with reminders about which movement comes next.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Completes tiptoe, hop, and gallop in order without reminders.",
              },
            ],
          },
          {
            id: "movement-thinking",
            description: "Reflects on which movement challenged their body and why",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reflection, or names no movement." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the trickiest movement without a reason.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the trickiest movement and tells what made it hard.",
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
              "Do your home movement path — tiptoe, hop, gallop — while your grown-up watches. Then point to the picture of the part that was trickiest.",
            responseMode: "pointing",
            supports: ["three-picture movement strip for pointing", "grown-up confirms the completed path"],
          },
        },
      },
    },
    {
      id: "pe-k-trans-02",
      title: "Talking with your cousin about sleep",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your cousin wants to stay up super late watching shows on a school night. What could you tell your cousin about sleep?",
      difficulty: "stretch",
      assetRefs: ["img-sleep-moon"],
      choices: [
        {
          id: "grow",
          label: "Sleep helps your body and brain grow, so bedtime really matters",
          correct: true,
        },
        { id: "babies", label: "Sleep is only for babies — big kids never need it", correct: false },
        {
          id: "energy",
          label: "Watching shows all night gives your body more energy than sleeping",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "pe-k-summ-01",
      title: "Movement show time",
      skillId: "shape.k2.s1.locomotor",
      type: "voice",
      phase: "summative",
      prompt:
        "Show time! Perform the whole routine for your grown-up or facilitator: three hops on one foot, gallop to the wall, and march back with high knees. Say 'finished' when your show is done, and tell me which move felt strongest.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "hop-quality",
            description: "Hops three times on one foot without support (observed)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Uses two feet, or needs a hand or wall for every hop.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Hops three times but touches down or takes a steadying hold once.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Hops three times on one foot with soft landings and no support.",
              },
            ],
          },
          {
            id: "gallop-pattern",
            description: "Gallops with a consistent lead foot (observed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Runs or walks; no lead-foot pattern appears." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows the lead-foot pattern for part of the distance.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Keeps one lead foot the whole distance to the wall.",
              },
            ],
          },
          {
            id: "routine-order",
            description: "Performs the three movements in the given order",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does the movements out of order or skips one." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Keeps the order with one verbal reminder.",
              },
              { score: 3, label: "Secure", descriptor: "Completes hop, gallop, march in order unprompted." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Perform the routine — three hops, gallop to the wall, march back — while your facilitator checks each move on the checklist. Take a bow when you finish!",
            responseMode: "gesture",
            supports: ["facilitator movement checklist", "picture strip showing the three moves in order"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: move through an adapted routine together — supported bouncing, side-to-side rocking, and marching arms — and record on the checklist which movements the learner joins, continues, or restarts on their own.",
            responseMode: "gesture",
            supports: ["adapted co-movement routine", "participation checklist as the work sample"],
          },
        },
      },
    },
    {
      id: "pe-k-summ-02",
      title: "Coach your little brother",
      skillId: "shape.k2.s1.balance",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Your little brother tips over every time he tries to stand on one foot. Which coaching tip do you give him?",
      difficulty: "stretch",
      choices: [
        {
          id: "tip",
          label: "Spread your arms wide like wings and stare at one still spot",
          correct: true,
        },
        { id: "spin", label: "Spin in a circle first, to practice the wobbly feeling", correct: false },
        {
          id: "breath",
          label: "Hold your breath and squeeze your eyes shut until you fall",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "coaching-tip",
            description: "Selects and explains a real steadiness strategy",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a tip that would not help, or cannot say what it does.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the helpful tip and repeats it when asked to coach.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the helpful tip and explains how arms and eyes keep the body steady.",
              },
            ],
          },
          {
            id: "demonstration",
            description: "Shows the tip with their own body when asked (observed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot show the position, even with a model." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows arms-out and eyes-forward after watching a model.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Demonstrates the full steady position immediately, unprompted.",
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
      id: "pe-k-summ-03",
      title: "One minute until PE",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "summative",
      prompt: "PE starts in one minute! Pick the best plan for getting your body ready.",
      difficulty: "stretch",
      assetRefs: ["img-stretch-figure"],
      choices: [
        {
          id: "plan",
          label: "March slowly, roll your shoulders, then stretch up tall",
          correct: true,
        },
        {
          id: "sprint",
          label: "Sprint as fast as you can right away, with cold muscles",
          correct: false,
        },
        {
          id: "still",
          label: "Sit frozen-still so your legs save every drop of energy",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "warmup-knowledge",
            description: "Chooses a start-slow, get-bigger warm-up plan",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses sprinting cold or sitting still as the way to get ready.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the warm-up plan after a hint about what muscles need.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the warm-up plan right away, on their own.",
              },
            ],
          },
          {
            id: "why-reasoning",
            description: "Explains why warm muscles matter (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or restates the choice." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says warm-ups 'help your body' without a specific reason.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that warm muscles move better and are less likely to get hurt.",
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

export const peHealthKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "shape.k2.s1.locomotor",
    "shape.k2.s1.balance",
    "shape.k2.s3.warmup",
    "shape.k2.health.choose",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) teaching locomotor skills (hop, gallop, march), one-foot balance and body awareness, warm-up routines, and everyday healthy habits (water, sleep). Movement is performed off screen and evidenced through facilitator observation rubrics, picture selection, and healthy-habit sorting. Adds five-level adaptations with authored low-communication variants and seven checksum-verified inline-SVG movement and habit assets.",
});

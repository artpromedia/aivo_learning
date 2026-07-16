/**
 * Starter content pack for Pixel (Coding & Computer Science, K–2).
 *
 * Complete authored instructional sequence anchored on CSTA Level 1A
 * skills from `@aivo/skill-graphs/seeds/csta-coding-k2`. Pixel's
 * robot-friend arc teaches what computers are and where they hide,
 * sequencing steps into algorithms, shortening repeated steps with loops,
 * finding and fixing bugs, and talking about how technology helps people:
 * direct instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence including a
 * design-your-own-program drawing task.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const PIXEL_GRID_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 130'><g fill='none' stroke='#666'><rect x='5' y='5' width='120' height='120'/><line x1='45' y1='5' x2='45' y2='125'/><line x1='85' y1='5' x2='85' y2='125'/><line x1='5' y1='45' x2='125' y2='45'/><line x1='5' y1='85' x2='125' y2='85'/></g><g><rect x='13' y='95' width='24' height='22' rx='4' fill='#2fa198' stroke='#0d4f4a'/><circle cx='21' cy='104' r='2.5' fill='#fff'/><circle cx='29' cy='104' r='2.5' fill='#fff'/><line x1='25' y1='95' x2='25' y2='89' stroke='#0d4f4a' stroke-width='2'/><circle cx='25' cy='88' r='2' fill='#e05252'/></g><polygon points='105,93 107.9,101 116.4,101.3 109.7,106.5 112.1,114.7 105,109.9 97.9,114.7 100.3,106.5 93.6,101.3 102.1,101' fill='#f5c518' stroke='#b8860b'/></svg>`;
const ARROW_PROGRAM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 60'><g fill='#fdf6e3' stroke='#8a6d3b' stroke-width='2'><rect x='5' y='10' width='45' height='40' rx='5'/><rect x='60' y='10' width='45' height='40' rx='5'/><rect x='115' y='10' width='45' height='40' rx='5'/></g><g stroke='#2c5f9e' fill='#2c5f9e'><line x1='13' y1='30' x2='34' y2='30' stroke-width='4'/><polygon points='34,23 45,30 34,37'/><line x1='68' y1='30' x2='89' y2='30' stroke-width='4'/><polygon points='89,23 100,30 89,37'/><line x1='137' y1='44' x2='137' y2='25' stroke-width='4'/><polygon points='130,25 137,14 144,25'/></g></svg>`;
const REPEAT_BLOCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 70'><rect x='5' y='5' width='150' height='60' rx='8' fill='#e8a33d' stroke='#7a5210' stroke-width='2'/><text x='15' y='28' font-size='16' font-family='sans-serif' fill='#402a05'>repeat 3</text><rect x='15' y='36' width='92' height='22' rx='4' fill='#fdf6e3' stroke='#7a5210'/><text x='26' y='52' font-size='14' font-family='sans-serif' fill='#402a05'>clap</text></svg>`;
const DEVICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 84'><g><rect x='8' y='10' width='46' height='64' rx='6' fill='#3b3f46' stroke='#1c1e22'/><rect x='14' y='17' width='34' height='44' fill='#bfe3f2'/><circle cx='31' cy='68' r='3' fill='#9aa0a8'/></g><g fill='#a9744f' stroke='#6e4a1f'><circle cx='89' cy='22' r='6'/><circle cx='113' cy='22' r='6'/><circle cx='101' cy='32' r='14'/><ellipse cx='101' cy='60' rx='16' ry='17'/></g><circle cx='96' cy='29' r='2' fill='#222'/><circle cx='106' cy='29' r='2' fill='#222'/><ellipse cx='101' cy='37' rx='4' ry='3' fill='#f2e3c6'/><g><rect x='150' y='26' width='72' height='44' rx='4' fill='#c0c6cf' stroke='#5c6169'/><rect x='156' y='32' width='40' height='32' fill='#3b3f46'/><circle cx='208' cy='38' r='3' fill='#5c6169'/><circle cx='208' cy='48' r='3' fill='#5c6169'/><rect x='203' y='56' width='12' height='6' fill='#5c6169'/></g></svg>`;
const BUGGY_PATH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 110'><g fill='#fdf6e3' stroke='#8a6d3b' stroke-width='2'><rect x='5' y='5' width='45' height='40' rx='5'/><rect x='60' y='5' width='45' height='40' rx='5'/><rect x='115' y='5' width='45' height='40' rx='5'/></g><g stroke='#2c5f9e' fill='#2c5f9e'><line x1='13' y1='25' x2='34' y2='25' stroke-width='4'/><polygon points='34,18 45,25 34,32'/><line x1='68' y1='25' x2='89' y2='25' stroke-width='4'/><polygon points='89,18 100,25 89,32'/></g><g stroke='#c0392b' fill='#c0392b'><line x1='137' y1='12' x2='137' y2='31' stroke-width='4'/><polygon points='130,31 137,42 144,31'/></g><ellipse cx='137' cy='88' rx='28' ry='14' fill='#5b9fc0' stroke='#2c5f9e' stroke-width='2'/><line x1='137' y1='50' x2='137' y2='76' stroke='#c0392b' stroke-width='2' stroke-dasharray='5 4'/><g stroke='#8fd0ea' stroke-width='2' fill='none'><path d='M118 74 q-4 -8 2 -12'/><path d='M156 74 q4 -8 -2 -12'/></g></svg>`;
const SEED_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 224 62'><g fill='#fdf6e3' stroke='#8a6d3b' stroke-width='2'><rect x='4' y='4' width='48' height='54' rx='4'/><rect x='60' y='4' width='48' height='54' rx='4'/><rect x='116' y='4' width='48' height='54' rx='4'/><rect x='172' y='4' width='48' height='54' rx='4'/></g><g fill='#b58b4c'><rect x='8' y='42' width='40' height='12'/><rect x='64' y='42' width='40' height='12'/><rect x='120' y='42' width='40' height='12'/><rect x='176' y='42' width='40' height='12'/></g><ellipse cx='28' cy='42' rx='9' ry='5' fill='#6e4a1f'/><ellipse cx='84' cy='42' rx='9' ry='5' fill='#6e4a1f'/><circle cx='84' cy='42' r='3' fill='#222'/><ellipse cx='140' cy='42' rx='9' ry='5' fill='#6e4a1f'/><g fill='#5b9fc0'><path d='M134 20 q3 6 0 8 q-3 -2 0 -8'/><path d='M140 14 q3 6 0 8 q-3 -2 0 -8'/><path d='M146 20 q3 6 0 8 q-3 -2 0 -8'/></g><g stroke='#3f9142' stroke-width='2' fill='#4a9e4a'><line x1='196' y1='42' x2='196' y2='24'/><ellipse cx='189' cy='26' rx='7' ry='4'/><ellipse cx='203' cy='26' rx='7' ry='4'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "pixel-coding-k2-starter",
  title: "Pixel — Coding K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "K",
  skillGraphRefs: ["csta-coding-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Coding prompts pair every program with a picture of its cards or blocks; learners respond by speaking, tapping cards, dragging steps into order, or drawing arrow paths without added scaffolds.",
      supports: ["read-aloud prompt audio", "picture of every program beside its question"],
      responseModes: ["verbal", "selection", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Programs are acted out step by step before every question, with Pixel physically walking each card; choice sets stay at three or fewer, steps are numbered aloud, and extra thinking time is always on.",
      supports: ["act-out replay of every program", "steps numbered aloud one at a time", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Sequence and debugging items are answerable with one word (first, next, four) or a card tap; prompts are re-authored as short stems so explaining in sentences is never required.",
      supports: ["one-word answer stems", "tappable step cards for every question"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping a card, dragging steps into slots, or pointing along a path; algorithm evidence comes from arranged cards and traced routes, never from speech.",
      supports: ["drag-to-order step card slots", "tap-to-trace path overlays"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Programs become facilitator-guided real-object routines: stacking cups in order, walking a taped floor grid, and repeating clap patterns; sequencing evidence is read from the learner's ordered actions with objects and their body.",
      supports: ["cup-stacking and floor-grid kit mirrored on screen", "facilitator do-it-together script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-pixel-grid",
      kind: "inline_svg",
      src: PIXEL_GRID_SVG,
      alt: "A three-by-three grid map with the robot Pixel in the bottom-left square and a gold star two squares to its right.",
    },
    {
      id: "img-arrow-program",
      kind: "inline_svg",
      src: ARROW_PROGRAM_SVG,
      alt: "A program made of three arrow cards in a row: right, right, then up.",
    },
    {
      id: "img-repeat-block",
      kind: "inline_svg",
      src: REPEAT_BLOCK_SVG,
      alt: "An orange repeat block labeled 'repeat 3' with a 'clap' block snapped inside it.",
    },
    {
      id: "img-device-lineup",
      kind: "inline_svg",
      src: DEVICES_SVG,
      alt: "Three things side by side: a tablet with a bright screen, a brown teddy bear, and a microwave oven with buttons.",
    },
    {
      id: "img-buggy-path",
      kind: "inline_svg",
      src: BUGGY_PATH_SVG,
      alt: "Three arrow cards — right, right, then a red down arrow — with a dashed path from the down arrow leading straight into a blue pond.",
    },
    {
      id: "img-seed-steps",
      kind: "inline_svg",
      src: SEED_STEPS_SVG,
      alt: "Four picture cards showing the steps of planting a seed: an empty hole in the dirt, a seed in the hole, water drops falling on it, and a green sprout growing.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "pixel-k2-inst-01",
      title: "Steps in order make an algorithm",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "Pixel the robot only understands STEPS IN ORDER — coders call that an algorithm. Look at the seed cards: dig the hole, drop in the seed, water it, watch it sprout. If we water FIRST and dig LAST, we just make mud! The order is what makes the plan work.",
      difficulty: "intro",
      assetRefs: ["img-seed-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Steps in order: dig, seed, water, grow. Point to each card as it lights up.",
            responseMode: "pointing",
            supports: ["cards light up one at a time", "one word spoken per card"],
          },
          NON_VERBAL: {
            prompt: "Watch the seed cards light up in order. Tap each card when it glows.",
            responseMode: "pointing",
            supports: ["tap-along glowing card sequence", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner three nesting cups. Do the routine together — big cup down, middle cup in, little cup on top — narrating 'first, next, last.' Then restart and pause, inviting the learner to place the next cup in the order.",
            responseMode: "manipulation",
            supports: ["three nesting cups", "first-next-last narration with inviting pauses"],
          },
        },
      },
    },
    {
      id: "pixel-k2-inst-02",
      title: "Computers hide everywhere",
      skillId: "csta.1A.CS.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "What IS a computer? It is a machine that follows instructions people write. Some are easy to spot, like a tablet. Some HIDE inside other machines — a microwave has a tiny computer counting the seconds! And some soft friends, like a teddy bear, have no computer at all. Let's learn to spot them.",
      difficulty: "intro",
      assetRefs: ["img-device-lineup"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Computer or not? Tablet: yes. Microwave: yes, hiding inside. Teddy: no. Point along with Pixel.",
            responseMode: "pointing",
            supports: ["yes/no icon appears over each item", "one item named at a time"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "pixel-k2-guided-01",
      title: "Find the hidden computer",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's hunt together! Remember: hidden computers live inside machines with buttons and timers. Tap the thing that has a computer HIDING inside it.",
      difficulty: "core",
      assetRefs: ["img-device-lineup"],
      choices: [
        { id: "microwave", label: "The microwave", correct: true },
        { id: "teddy", label: "The teddy bear", correct: false },
        { id: "spoon", label: "A wooden spoon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the machine with a tiny computer inside.",
            responseMode: "pointing",
            supports: ["large picture tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "pixel-k2-guided-02",
      title: "What comes before the seed?",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's build the planting algorithm together, card by card. We want to drop the seed into the ground. What must happen BEFORE we drop the seed in?",
      difficulty: "core",
      assetRefs: ["img-seed-steps"],
      choices: [
        { id: "dig", label: "Dig the hole", correct: true },
        { id: "water", label: "Water the dirt first", correct: false },
        { id: "sprout", label: "Wait for a sprout", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pixel-k2-guided-03",
      title: "Say it the loop way",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Pixel claps three times: clap, clap, clap. Coders are clever — instead of three clap cards, they use ONE repeat block. Which block does exactly what Pixel did?",
      difficulty: "core",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "r3clap", label: "repeat 3: clap", correct: true },
        { id: "r1clap", label: "repeat 1: clap", correct: false },
        { id: "r3jump", label: "repeat 3: jump", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "pixel-k2-form-01",
      title: "Check: finish the snack program",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "On your own now! Pixel's banana-snack program: step 1 — wash your hands, step 2 — peel the banana, step 3 — ??? What is the best step 3?",
      difficulty: "core",
      choices: [
        { id: "eat", label: "Eat the banana", correct: true },
        { id: "peel", label: "Peel the banana again", correct: false },
        { id: "throw", label: "Throw the banana away", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pixel-k2-form-02",
      title: "Check: catch the bug",
      skillId: "csta.1A.AP.14",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Pixel followed these cards and SPLASH — right into the pond! The star was straight ahead. Tap the arrow card that is wrong.",
      difficulty: "core",
      assetRefs: ["img-buggy-path"],
      choices: [
        { id: "third", label: "The third card — the down arrow", correct: true },
        { id: "first", label: "The first card — a right arrow", correct: false },
        { id: "second", label: "The second card — a right arrow", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Pixel splashed! Tap the card that sent Pixel into the pond.",
            responseMode: "selection",
            supports: ["path animates card by card on request", "large card tap targets"],
          },
        },
      },
    },
    {
      id: "pixel-k2-form-03",
      title: "Check: fill the repeat number",
      skillId: "csta.1A.AP.10",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Pixel must hop four times. The block says REPEAT ... hop. What number goes in the repeat block? Say it.",
      expectedAnswer: "four|4",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four hops. Repeat ...? Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "hops replay with counting on request"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "pixel-k2-reteach-01",
      title: "Reteach: first, next, last",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow the order idea way down with a drink of water. FIRST, get a cup — we need something to pour into. NEXT, pour the water. LAST, drink it. Now imagine pouring FIRST, with no cup... a puddle on the floor! Say the three magic order words with me: first, next, last.",
      difficulty: "intro",
      assetRefs: ["img-seed-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a cup and a small pitcher of water. Guide the learner through the routine — cup first, pour next, sip last — then restart and hold out both items, watching whether the learner reaches for the cup first.",
            responseMode: "manipulation",
            supports: ["cup and pitcher routine kit", "reach-first observation with gentle re-modeling"],
          },
        },
      },
    },
    {
      id: "pixel-k2-reteach-02",
      title: "Reteach: be a step detective",
      skillId: "csta.1A.AP.14",
      type: "narration",
      phase: "reteach",
      prompt:
        "A bug is just a step in the wrong spot — and detectives find it SLOWLY. Point at card one and walk it with your finger. Still safe? Point at card two and walk it. Still safe? The first card where things go wrong is the bug. Fix ONLY that card and run the program again.",
      difficulty: "intro",
      assetRefs: ["img-buggy-path"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Walk the path with your finger, one card at a time. Tap the card where Pixel goes wrong.",
            responseMode: "pointing",
            supports: ["finger-trace path overlay", "cards check-mark themselves when traced safely"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "pixel-k2-ind-01",
      title: "Order the bubble-water steps",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Program time — no help! Pixel wants bubbly soap water. Drag each step card into its slot: FIRST, NEXT, and LAST. The steps: pour water in the cup, add one drop of soap, stir it up.",
      difficulty: "core",
      choices: [
        { id: "pour", label: "Pour water in the cup", value: "zone-first" },
        { id: "soap", label: "Add one drop of soap", value: "zone-next" },
        { id: "stir", label: "Stir it up", value: "zone-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the three picture cards into the first, next, and last slots.",
            responseMode: "manipulation",
            supports: ["picture cards instead of word cards", "slots glow when a card hovers"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: do the real routine with a cup, water, and soap. Hand the learner one item at a time and pause before each step, watching whether they offer the right item for what comes next.",
            responseMode: "manipulation",
            supports: ["cup, water, and soap kit", "pause-and-offer sequencing observation"],
          },
        },
      },
    },
    {
      id: "pixel-k2-ind-02",
      title: "The short way to write it",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Pixel walks five steps forward: step, step, step, step, step. Which program says that the SHORT, clever way?",
      difficulty: "core",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "r5", label: "repeat 5: step", correct: true },
        { id: "r2", label: "repeat 2: step", correct: false },
        { id: "list", label: "A list of five separate step cards", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pixel-k2-ind-03",
      title: "Not a computer",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Tricky one! Two of these follow instructions from a tiny computer inside. Tap the one that is NOT a computer at all.",
      difficulty: "stretch",
      assetRefs: ["img-device-lineup"],
      choices: [
        { id: "teddy", label: "The teddy bear", correct: true },
        { id: "tablet", label: "The tablet", correct: false },
        { id: "vacuum", label: "A robot vacuum", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the one with NO computer.",
            responseMode: "pointing",
            supports: ["items named aloud on touch", "short prompt audio"],
          },
        },
      },
    },
    {
      id: "pixel-k2-ind-04",
      title: "Fix the fish-feeding program",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Pixel's fish-feeding program: step 1 — open the food lid, step 2 — close the food lid, step 3 — sprinkle the food. The fish got NO food! Which step is in the wrong place?",
      difficulty: "stretch",
      choices: [
        { id: "s2", label: "Step 2 — close the lid (it should come last)", correct: true },
        { id: "s1", label: "Step 1 — open the food lid", correct: false },
        { id: "s3", label: "Step 3 — sprinkle the food", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pixel-k2-ind-05",
      title: "Pick the path program",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the map: the star is TWO squares to the right of Pixel. Which program moves Pixel to the star?",
      difficulty: "core",
      assetRefs: ["img-pixel-grid"],
      choices: [
        { id: "rr", label: "right, right", correct: true },
        { id: "uu", label: "up, up", correct: false },
        { id: "ru", label: "right, up", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Trace Pixel's path to the star with your finger, then tap the matching program card.",
            responseMode: "selection",
            supports: ["finger-trace leaves a glowing trail", "program cards show arrow pictures"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "pixel-k2-trans-01",
      title: "A computer helper for Grandma",
      skillId: "csta.1A.IC.18",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Computers can help families stay close. Grandma lives far away, and you want to SEE her smile and talk to her tonight. Which helper does that job best?",
      difficulty: "core",
      choices: [
        { id: "videocall", label: "A video call on a tablet", correct: true },
        { id: "letter", label: "Mailing a paper letter", correct: false },
        { id: "album", label: "Looking at an old photo album", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "pixel-k2-trans-02",
      title: "Teach your bedtime algorithm",
      skillId: "csta.1A.AP.8",
      type: "voice",
      phase: "transfer",
      prompt:
        "You are the coder now — and bedtime is your program! Teach a grown-up your bedtime algorithm out loud: say the steps in order using FIRST, NEXT, and LAST.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "ordered-steps",
            description: "Gives real bedtime steps in a workable order",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names one step or lists steps in an order that could not work.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives two or more steps in workable order with 'what comes next?' prompts.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently gives three or more steps in a workable order.",
              },
            ],
          },
          {
            id: "sequence-words",
            description: "Uses ordering words to mark the sequence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lists steps with no ordering words." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses 'first' or 'then' for some steps when reminded.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Marks the whole sequence with first/next/last (or then) unprompted.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say your bedtime steps one word at a time: bath... teeth... book... bed.",
            responseMode: "single_word",
            supports: ["one word per step accepted", "picture cards of bedtime steps to point at while saying words"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "pixel-k2-summ-01",
      title: "The cookie program test",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final coder challenge! Pixel wants to bake pretend cookies. Which program is in the RIGHT order?",
      difficulty: "core",
      choices: [
        { id: "good", label: "Mix the dough, bake the cookies, eat them", correct: true },
        { id: "bakefirst", label: "Bake the cookies, mix the dough, eat them", correct: false },
        { id: "eatfirst", label: "Eat the cookies, mix the dough, bake them", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "order-logic",
            description: "Selects the sequence whose steps enable each other",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a sequence where a step happens before what it needs.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly after acting the steps out or hearing them walked through.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the workable order immediately and unaided.",
              },
            ],
          },
          {
            id: "order-justification",
            description: "Explains why the wrong orders fail (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say why an order fails." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points out one broken step ('you can't bake before mixing') when asked.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains unprompted that each step needs the one before it.",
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
      id: "pixel-k2-summ-02",
      title: "Debug the jump-rope loop",
      skillId: "csta.1A.AP.14",
      type: "tap",
      phase: "summative",
      prompt:
        "Pixel's jump-rope program says: repeat 3 — swing the rope, jump, sit down. Pixel keeps sitting on the ground after every single jump! Tap the step you would REMOVE to fix the program.",
      difficulty: "stretch",
      choices: [
        { id: "sit", label: "Sit down", correct: true },
        { id: "swing", label: "Swing the rope", correct: false },
        { id: "jump", label: "Jump", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "bug-location",
            description: "Locates the step causing the unwanted behavior",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a step the program needs, or picks at random.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds the sit-down step after watching the loop acted out once.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Finds the sit-down step immediately from the description alone.",
              },
            ],
          },
          {
            id: "minimal-fix",
            description: "Keeps the fix small — removes only the broken step",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Wants to erase the whole program and start over.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Removes the right step but also wants to change working steps.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Removes only the sit-down step and keeps the rest of the loop.",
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
      id: "pixel-k2-summ-03",
      title: "Draw your own robot program",
      skillId: "csta.1A.AP.8",
      type: "draw",
      phase: "summative",
      prompt:
        "You are the programmer now! On the grid map, draw arrow steps that take Pixel from its square all the way to the star — use the FEWEST arrows you can, and number them 1, 2, 3 so a friend could follow your program.",
      difficulty: "stretch",
      assetRefs: ["img-pixel-grid"],
      rubric: {
        criteria: [
          {
            id: "path-reaches-goal",
            description: "The drawn arrow path leads from Pixel to the star",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Arrows wander or stop; the path never reaches the star.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The path reaches the star with extra or backtracking arrows.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The path reaches the star using the fewest arrows needed.",
              },
            ],
          },
          {
            id: "steps-communicated",
            description: "The arrows read as an ordered program another person could run",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Arrows have no order marks and could be read many ways.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Most arrows are numbered or clearly chained tip-to-tail.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Every arrow is numbered in order and chains cleanly to the next.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag arrow tiles onto the grid squares to build Pixel's path to the star.",
            responseMode: "manipulation",
            supports: ["arrow-tile palette replaces freehand drawing", "tiles snap into grid squares"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tape a floor grid and place a toy robot and a star card on it. Invite the learner to push the robot square by square toward the star, cheering each square; photograph the finished route as the work sample.",
            responseMode: "manipulation",
            supports: ["taped floor grid with toy robot", "photographed route as the portfolio work sample"],
          },
        },
      },
    },
  ],
};

export const pixelStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "csta.1A.CS.1",
    "csta.1A.AP.8",
    "csta.1A.AP.10",
    "csta.1A.AP.14",
    "csta.1A.IC.18",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete robot-friend instructional sequence — 20 activities across instruction, guided practice, formative checks, reteaching, independent practice, transfer, and summative evidence covering identifying computers, sequencing algorithms, loops, debugging, and how technology helps people; explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});

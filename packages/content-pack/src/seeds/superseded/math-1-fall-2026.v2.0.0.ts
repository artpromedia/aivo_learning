/**
 * SUPERSEDED — `math-1-fall-2026@2.0.0`, retained byte-for-byte.
 *
 * This is the pack exactly as it stood on `main` at
 * d4c36e9e94054ec3c614f195da79e800829a0281, before K12-7 published 2.1.0
 * (same reviewed activities plus the activities that complete the loops).
 * It exists for ONE purpose: a learning plan that pinned
 * `math-1-fall-2026@2.0.0` before the release keeps resolving to the content
 * it was composed from (`resolvePinnedContentPack` matches id, version and
 * review digest), so a paused session stays bound to its content version
 * instead of being sent through recovery by a deploy.
 *
 * It is NEVER a candidate for a new plan: it is not in `SEEDED_PACKS` and no
 * tutor references it; only `getSupersededSeededPack(id, version)` returns
 * it. Do not edit it — any change breaks the digest old plans pinned
 * (packages/content-pack/src/__tests__/superseded-seeds.test.ts pins it).
 * Remove it only when no stored plan references the version.
 *
 * The original header follows unchanged.
 */
/**
 * Math, Grade 1 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS-Math grade-1
 * skills from `@aivo/skill-graphs/seeds/ccss-math-1-8`. The arc teaches
 * counting on for addition/subtraction word problems within 20, tens-and-
 * ones place value, adding multiples of ten within 100, telling time to
 * the hour and half-hour, and composing 2D shapes: direct instruction →
 * guided practice → formative checks → reteaching → independent practice
 * → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../../types.js";
import { sealAuthoredPack } from "../../digest.js";

const COUNTERS_8_PLUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 95'><g fill='#d33'><circle cx='20' cy='25' r='11'/><circle cx='50' cy='25' r='11'/><circle cx='80' cy='25' r='11'/><circle cx='110' cy='25' r='11'/><circle cx='140' cy='25' r='11'/><circle cx='170' cy='25' r='11'/><circle cx='200' cy='25' r='11'/><circle cx='230' cy='25' r='11'/></g><g fill='#36c'><circle cx='20' cy='65' r='11'/><circle cx='50' cy='65' r='11'/><circle cx='80' cy='65' r='11'/><circle cx='110' cy='65' r='11'/><circle cx='140' cy='65' r='11'/></g></svg>`;
const RODS_34_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20'/><g fill='#3a7' stroke='#153'><rect x='110' y='74' width='16' height='16'/><rect x='132' y='74' width='16' height='16'/><rect x='154' y='74' width='16' height='16'/><rect x='176' y='74' width='16' height='16'/></g></svg>`;
const RODS_52_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/><rect x='100' y='10' width='20' height='80'/><rect x='130' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 34h20M10 50h20M10 66h20M10 82h20M40 18h20M40 34h20M40 50h20M40 66h20M40 82h20M70 18h20M70 34h20M70 50h20M70 66h20M70 82h20M100 18h20M100 34h20M100 50h20M100 66h20M100 82h20M130 18h20M130 34h20M130 50h20M130 66h20M130 82h20'/><g fill='#3a7' stroke='#153'><rect x='168' y='74' width='16' height='16'/><rect x='190' y='74' width='16' height='16'/></g></svg>`;
const CLOCK_3_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='11' fill='#333' text-anchor='middle'><text x='50' y='17'>12</text><text x='87' y='54'>3</text><text x='50' y='92'>6</text><text x='13' y='54'>9</text></g><line x1='50' y1='50' x2='74' y2='50' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='16' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCK_830_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='11' fill='#333' text-anchor='middle'><text x='50' y='17'>12</text><text x='87' y='54'>3</text><text x='50' y='92'>6</text><text x='13' y='54'>9</text></g><line x1='50' y1='50' x2='27' y2='56' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='86' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const SQUARE_FROM_TRIANGLES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 95'><polygon points='10,10 70,10 10,70' fill='#3aa' stroke='#166'/><polygon points='95,25 95,85 35,85' fill='#a6c' stroke='#527'/><path d='M110 48h32' stroke='#333' stroke-width='3'/><polygon points='142,42 154,48 142,54' fill='#333'/><rect x='165' y='15' width='60' height='60' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/><line x1='165' y1='75' x2='225' y2='15' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/></svg>`;
const CUBES_13_MINUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 85'><g fill='#7b5' stroke='#352'><rect x='5' y='5' width='24' height='24'/><rect x='36' y='5' width='24' height='24'/><rect x='67' y='5' width='24' height='24'/><rect x='98' y='5' width='24' height='24'/><rect x='129' y='5' width='24' height='24'/><rect x='160' y='5' width='24' height='24'/><rect x='191' y='5' width='24' height='24'/><rect x='222' y='5' width='24' height='24'/><rect x='253' y='5' width='24' height='24'/><rect x='284' y='5' width='24' height='24'/><rect x='5' y='45' width='24' height='24'/><rect x='36' y='45' width='24' height='24'/><rect x='67' y='45' width='24' height='24'/></g><g stroke='#c22' stroke-width='4'><path d='M253 5l24 24M277 5l-24 24'/><path d='M284 5l24 24M308 5l-24 24'/><path d='M5 45l24 24M29 45l-24 24'/><path d='M36 45l24 24M60 45l-24 24'/><path d='M67 45l24 24M91 45l-24 24'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "math-1-fall-2026",
  title: "Math — Grade 1 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "1",
  skillGraphRefs: ["ccss-math-1-8"],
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
        "Full spoken and written prompts with base-ten blocks, counters, and clock visuals beside every problem; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "visual math models beside every problem"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Word problems are read one sentence at a time with the key numbers highlighted; a modeled example precedes each practice item, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: [
        "one-sentence-at-a-time problem reading",
        "key numbers highlighted in prompts",
        "modeled example before each item",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Every assessed item accepts a single number word or a touch; prompts are re-authored to ask for one word instead of an explanation, and counting evidence comes from touch-counting.",
      supports: ["single-number answer stems", "touch-to-count highlighting on counters and rods"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, dragging, or pointing; sums come from tapping each counter, place value from dragging rods and cubes, and clock reading from tapping answer cards — never from speech.",
      supports: ["tap-each-object counting overlay", "drag-to-build block and shape boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object routines with a facilitator: joining and separating counters, loading ten-trains of linking cubes, and fitting foam shapes into trays; evidence is observed from the learner's reaching, placing, and handing actions rather than symbol selection.",
      supports: [
        "physical counter, linking-cube, and foam-shape kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-counters-8-plus-5",
      kind: "inline_svg",
      src: COUNTERS_8_PLUS_5_SVG,
      alt: "A row of eight red counters above a row of five blue counters.",
    },
    {
      id: "img-rods-34",
      kind: "inline_svg",
      src: RODS_34_SVG,
      alt: "Three orange ten-rods, each split into ten segments, next to four green ones cubes — base-ten blocks showing 34.",
    },
    {
      id: "img-rods-52",
      kind: "inline_svg",
      src: RODS_52_SVG,
      alt: "Five orange ten-rods next to two green ones cubes — base-ten blocks showing 52.",
    },
    {
      id: "img-clock-3",
      kind: "inline_svg",
      src: CLOCK_3_SVG,
      alt: "An analog clock with the short red hour hand pointing at 3 and the long minute hand pointing straight up at 12.",
    },
    {
      id: "img-clock-830",
      kind: "inline_svg",
      src: CLOCK_830_SVG,
      alt: "An analog clock with the long minute hand pointing down at 6 and the short red hour hand partway between 8 and 9.",
    },
    {
      id: "img-square-from-triangles",
      kind: "inline_svg",
      src: SQUARE_FROM_TRIANGLES_SVG,
      alt: "Two right triangles, an arrow, and a dashed square outline with a dashed diagonal showing where the two triangles fit together to make the square.",
    },
    {
      id: "img-cubes-13-minus-5",
      kind: "inline_svg",
      src: CUBES_13_MINUS_5_SVG,
      alt: "Thirteen green squares in two rows; five of them are crossed out with red X marks, leaving eight plain squares.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-1-inst-01",
      title: "Counting on to add",
      skillId: "ccss-math.1.OA.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Today we learn a fast adding trick called counting on. Maya has 8 red counters and finds 5 blue ones. Instead of counting everything from one, we hold the bigger number in our head — EIGHT — and count on the blue counters: nine, ten, eleven, twelve, thirteen. So 8 plus 5 is 13!",
      difficulty: "intro",
      assetRefs: ["img-counters-8-plus-5"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch. Big number first: eight. Now count on: nine, ten, eleven, twelve, thirteen.",
            responseMode: "pointing",
            supports: ["each blue counter highlights as it is counted", "single-word count-along"],
          },
          NON_VERBAL: {
            prompt:
              "Watch each blue counter light up while the count moves up from eight. Tap each counter as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set eight red counters in a fixed row and hand the learner five blue counters one at a time; guide the learner to drop each blue counter into a bowl as the screen counts on from eight.",
            responseMode: "manipulation",
            supports: ["physical counter kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "math-1-inst-02",
      title: "Tens and ones inside a number",
      skillId: "ccss-math.1.NBT.B.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Two-digit numbers hide bundles of ten inside! The number 34 is made of 3 tens and 4 ones. Look at the blocks: each long rod is one bundle of ten, so we count 10, 20, 30 — then the little cubes: 31, 32, 33, 34. Always count the tens first, then the ones.",
      difficulty: "intro",
      assetRefs: ["img-rods-34"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Rods are tens: ten, twenty, thirty. Cubes are ones: thirty-one, thirty-two, thirty-three, thirty-four.",
            responseMode: "pointing",
            supports: ["one block highlights at a time", "number word spoken and printed"],
          },
          NON_VERBAL: {
            prompt:
              "Each rod lights up while the tens count plays, then each cube lights up for the ones. Tap the block that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner three linking-cube trains of ten and four loose cubes; guide them to place each train on the tens mat and each loose cube on the ones mat as the screen counts.",
            responseMode: "manipulation",
            supports: ["linking-cube trains and sorting mats", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-1-guided-01",
      title: "Count on together: 8 + 5",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's use counting on together. Put 8 in your head, then touch each blue counter as we say: nine, ten, eleven, twelve, thirteen. How many counters are there in all?",
      difficulty: "intro",
      assetRefs: ["img-counters-8-plus-5"],
      choices: [
        { id: "c12", label: "12", correct: false },
        { id: "c13", label: "13", correct: true },
        { id: "c14", label: "14", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count on from eight. Say the last number.",
            responseMode: "single_word",
            supports: ["counters highlight one at a time", "number choices also tappable"],
          },
          NON_VERBAL: {
            prompt: "Tap each blue counter once, then tap the number that tells how many in all.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-1-guided-02",
      title: "Read the base-ten blocks",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count the blocks with me: 10, 20, 30 for the rods, then 31, 32, 33, 34 for the cubes. Which number do these blocks show?",
      difficulty: "core",
      assetRefs: ["img-rods-34"],
      choices: [
        { id: "c34", label: "34", correct: true },
        { id: "c43", label: "43", correct: false },
        { id: "c7", label: "7", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-guided-03",
      title: "Read the o'clock time together",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's read this clock together. The SHORT hand tells the hour — it points to 3. The LONG hand points straight up to 12, so it is exactly an o'clock time. Tap the time this clock shows.",
      difficulty: "core",
      assetRefs: ["img-clock-3"],
      choices: [
        { id: "t3", label: "3 o'clock", correct: true },
        { id: "t12", label: "12 o'clock", correct: false },
        { id: "t330", label: "Half past 3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Short hand on 3. Tap the time.",
            responseMode: "pointing",
            supports: ["hour hand pulses red", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the answer card that matches where the short hand points.",
            responseMode: "selection",
            supports: ["hour hand pulses red", "large answer targets"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-1-form-01",
      title: "Check: crayons roll away",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your turn! There are 14 crayons in the box. 6 crayons roll away under the desk. How many crayons are still in the box?",
      difficulty: "core",
      choices: [
        { id: "c7", label: "7", correct: false },
        { id: "c8", label: "8", correct: true },
        { id: "c9", label: "9", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "14 crayons. 6 roll away. Say how many are left.",
            responseMode: "single_word",
            supports: ["single-number answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "math-1-form-02",
      title: "Check: build the number from tens and ones",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Which number is made of 6 tens and 2 ones?",
      difficulty: "core",
      choices: [
        { id: "c62", label: "62", correct: true },
        { id: "c26", label: "26", correct: false },
        { id: "c8", label: "8", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-form-03",
      title: "Check: add tens in your head",
      skillId: "ccss-math.1.NBT.C.4",
      type: "voice",
      phase: "formative_check",
      prompt: "Think in tens: 4 tens plus 2 tens. Say the answer to 40 + 20.",
      expectedAnswer: "60|sixty",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "40 plus 20. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-1-reteach-01",
      title: "Reteach: cross out to subtract",
      skillId: "ccss-math.1.OA.A.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Subtracting got tricky? Let's see it a brand-new way — with a picture. Here are 13 squares. To take away 5, we cross them out one at a time: one, two, three, four, five crossed out. Now count only the squares with no X: there are 8 left. Crossing out shows exactly what taking away means.",
      difficulty: "intro",
      assetRefs: ["img-cubes-13-minus-5"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cross out five. Count what is left: eight.",
            responseMode: "pointing",
            supports: ["slowed highlight pacing", "crossed squares dim automatically"],
          },
          NON_VERBAL: {
            prompt:
              "Tap each crossed-out square once, then tap each plain square to count what is left.",
            responseMode: "pointing",
            supports: ["counted squares fade out", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: line up thirteen blocks, then guide the learner to drop five of them into a take-away basket one at a time; together touch each block that stays on the table.",
            responseMode: "manipulation",
            supports: ["block-and-basket kit", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    {
      id: "math-1-reteach-02",
      title: "Reteach: a rod is a ten-train",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Here is a slower way to see tens. One rod is a train of exactly 10 cubes stuck together. Touch each rod and count by tens: 10... 20... 30. Now, how many TENS are inside the number 34?",
      difficulty: "intro",
      assetRefs: ["img-rods-34"],
      choices: [
        { id: "c3t", label: "3 tens", correct: true },
        { id: "c4t", label: "4 tens", correct: false },
        { id: "c34t", label: "34 tens", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap each long rod once. Then tap the number that tells how many rods you tapped.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-1-ind-01",
      title: "Shells at the beach",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Liam collects 9 shells at the beach. Then he finds 6 more in a tide pool. How many shells does Liam have now?",
      difficulty: "core",
      choices: [
        { id: "c14", label: "14", correct: false },
        { id: "c15", label: "15", correct: true },
        { id: "c16", label: "16", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 shells plus 6 shells. Say how many.",
            responseMode: "single_word",
            supports: ["single-number answer accepted", "counters shown on request"],
          },
        },
      },
    },
    {
      id: "math-1-ind-02",
      title: "Add rods of ten to 52",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Start at 52 and add 3 more rods of ten: 62, 72, 82. What is 52 + 30?",
      difficulty: "core",
      assetRefs: ["img-rods-52"],
      choices: [
        { id: "c82", label: "82", correct: true },
        { id: "c55", label: "55", correct: false },
        { id: "c85", label: "85", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-ind-03",
      title: "Read the half-past clock",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Read this clock on your own. The long hand points down at the 6, so it is a half-past time. The short hand has moved past the 8. Tap the time.",
      difficulty: "stretch",
      assetRefs: ["img-clock-830"],
      choices: [
        { id: "t830", label: "Half past 8", correct: true },
        { id: "t8", label: "8 o'clock", correct: false },
        { id: "t6", label: "6 o'clock", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the time card that matches the clock hands.",
            responseMode: "selection",
            supports: ["both hands pulse in turn", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-1-ind-04",
      title: "Build a square from two triangles",
      skillId: "ccss-math.1.G.A.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Two right triangles can hide inside one square! Drag the first triangle onto the left half of the dashed square and the second triangle onto the right half to build the whole square.",
      difficulty: "core",
      assetRefs: ["img-square-from-triangles"],
      choices: [
        { id: "tri-a", label: "First triangle", value: "zone-left-half" },
        { id: "tri-b", label: "Second triangle", value: "zone-right-half" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each triangle onto the dashed outline until the square is full.",
            responseMode: "manipulation",
            supports: ["snap-to-zone assistance", "outline flashes when a piece fits"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner two foam right triangles and a square tray; invite them to fit both triangles into the tray so no gaps remain, guiding hand-under-hand if needed.",
            responseMode: "manipulation",
            supports: ["foam triangle and tray kit", "hand-under-hand guidance"],
          },
        },
      },
    },
    {
      id: "math-1-ind-05",
      title: "Grapes at snack time",
      skillId: "ccss-math.1.OA.A.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "Nina picks 16 grapes. She eats 7 of them. Say how many grapes are left.",
      expectedAnswer: "9|nine",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "16 grapes. Eat 7. Say the number left.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-1-trans-01",
      title: "When does soccer start?",
      skillId: "ccss-math.1.MD.B.3",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You get home from school at 3 o'clock. Soccer practice starts one hour later. What time does soccer practice start?",
      difficulty: "stretch",
      choices: [
        { id: "c4", label: "4 o'clock", correct: true },
        { id: "c2", label: "2 o'clock", correct: false },
        { id: "c330", label: "Half past 3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-trans-02",
      title: "Tens detective at home",
      skillId: "ccss-math.1.NBT.B.2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Be a tens detective at home! Grab a pile of small things — blocks, crayons, or cereal pieces. Make bundles of ten, then tell me how many bundles of ten and how many extras you made, and what number that is.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "bundling",
            description: "Groups real objects into complete bundles of ten",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Counts objects one by one without forming any group of ten.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor:
                  "Forms bundles of ten with adult help, or one bundle has a miscount of one or two objects.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently forms accurate bundles of exactly ten with leftovers set apart.",
              },
            ],
          },
          {
            id: "naming-the-number",
            description: "States the tens, the ones, and the two-digit total",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names only a raw count or an unrelated number.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names how many tens and ones but needs prompting to say the total.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States tens, ones, and the correct two-digit total without prompting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Make piles of ten. Say how many piles.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photo of a ten-pile"],
          },
          NON_VERBAL: {
            prompt:
              "Make bundles of ten, then hold up fingers or point to show how many bundles you made; show the extras to the camera.",
            responseMode: "gesture",
            supports: ["show-to-camera response accepted", "facilitator confirms the bundles"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-1-summ-01",
      title: "Show what you know: sticker problem",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know! Ava has 13 stickers. She gives 5 stickers to her brother. How many stickers does Ava keep?",
      difficulty: "core",
      choices: [
        { id: "c8", label: "8 stickers", correct: true },
        { id: "c9", label: "9 stickers", correct: false },
        { id: "c18", label: "18 stickers", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "operation-choice",
            description: "Recognizes that giving away means subtracting",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Adds the two numbers or picks the joined total (18).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses subtraction after a prompt to re-read what happened to the stickers.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses subtraction on the first read without prompting.",
              },
            ],
          },
          {
            id: "difference-accuracy",
            description: "Computes the difference within 20 accurately",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Answer is off by more than one from the true difference.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes a single off-by-one counting slip (answers 9).",
              },
              { score: 3, label: "Secure", descriptor: "States the exact difference, 8, on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ava has 13. Gives away 5. Say how many are left.",
            responseMode: "single_word",
            supports: ["single-number answer accepted", "counters shown on request"],
          },
          NON_VERBAL: {
            prompt: "Tap the number that shows Ava's stickers after she gives 5 away.",
            responseMode: "selection",
            supports: ["large answer targets", "optional counter overlay to tap-count"],
          },
        },
      },
    },
    {
      id: "math-1-summ-02",
      title: "Show what you know: add tens to 67",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Solve using tens: what is 67 + 20?",
      difficulty: "stretch",
      choices: [
        { id: "c87", label: "87", correct: true },
        { id: "c69", label: "69", correct: false },
        { id: "c47", label: "47", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "place-value-use",
            description: "Adds the tens without disturbing the ones digit",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Changes the ones digit (answers 69) or subtracts (answers 47).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Reaches 87 using rods or a hundred chart for support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reaches 87 mentally, keeping the 7 ones unchanged.",
              },
            ],
          },
          {
            id: "strategy-explanation",
            description: "Explains the tens strategy (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say how the answer was found." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Explains counting by tens ('67, 77, 87') when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains unprompted that 2 tens were added to the 6 tens.",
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
      id: "math-1-summ-03",
      title: "Design a shape rocket",
      skillId: "ccss-math.1.G.A.2",
      type: "draw",
      phase: "summative",
      prompt:
        "Design a rocket picture made from shapes: use one rectangle for the body, one triangle for the nose, and two smaller triangles for fins. Join them so your rocket looks ready to fly!",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "composition",
            description: "Composes a larger figure by joining component shapes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws shapes scattered separately; no composed figure emerges.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Joins the rectangle and nose triangle, but fins are missing or detached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Joins all four shapes into one coherent rocket figure.",
              },
            ],
          },
          {
            id: "shape-accuracy",
            description: "Component shapes are identifiable as their names",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Rectangle and triangles are not distinguishable from one another.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The rectangle and at least one triangle are clearly identifiable.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The rectangle and all three triangles are clearly identifiable.",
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
              "Drag shape stickers — one rectangle and three triangles — onto the canvas to build a rocket.",
            responseMode: "manipulation",
            supports: ["shape-sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a felt rectangle and three felt triangles on a board; invite the learner to press the pieces together into a rocket shape and photograph the arrangement as the work sample.",
            responseMode: "manipulation",
            supports: ["felt board and shape kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const math1Fall2026V200: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ccss-math.1.OA.A.1",
    "ccss-math.1.NBT.B.2",
    "ccss-math.1.NBT.C.4",
    "ccss-math.1.MD.B.3",
    "ccss-math.1.G.A.2",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 6-item placeholder with a complete grade-1 instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering counting on, tens-and-ones place value, adding multiples of ten, clock reading to the hour and half-hour, and shape composition — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG math models.",
});

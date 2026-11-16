/**
 * SUPERSEDED — `math-2-fall-2026@2.0.0`, retained byte-for-byte.
 *
 * This is the pack exactly as it stood on `main` at
 * d4c36e9e94054ec3c614f195da79e800829a0281, before K12-7 published 2.1.0
 * (same reviewed activities plus the activities that complete the loops).
 * It exists for ONE purpose: a learning plan that pinned
 * `math-2-fall-2026@2.0.0` before the release keeps resolving to the content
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
 * Math, Grade 2 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS-Math grade-2
 * skills from `@aivo/skill-graphs/seeds/ccss-math-1-8`. The arc teaches
 * make-a-ten fluency within 20, place value to 1000 with base-ten blocks,
 * two-digit addition and subtraction with regrouping, measuring lengths
 * with rulers, and naming shapes from their attributes: direct
 * instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../../types.js";
import { sealAuthoredPack } from "../../digest.js";

const MAKE_TEN_9_PLUS_6_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 335 100'><g stroke='#333' fill='none'><rect x='5' y='5' width='150' height='60'/><path d='M35 5v60M65 5v60M95 5v60M125 5v60M5 35h150'/><rect x='180' y='5' width='150' height='60'/><path d='M210 5v60M240 5v60M270 5v60M300 5v60M180 35h150'/></g><g fill='#63c'><circle cx='20' cy='20' r='10'/><circle cx='50' cy='20' r='10'/><circle cx='80' cy='20' r='10'/><circle cx='110' cy='20' r='10'/><circle cx='140' cy='20' r='10'/><circle cx='20' cy='50' r='10'/><circle cx='50' cy='50' r='10'/><circle cx='80' cy='50' r='10'/><circle cx='110' cy='50' r='10'/></g><g fill='#e73'><circle cx='195' cy='20' r='10'/><circle cx='225' cy='20' r='10'/><circle cx='255' cy='20' r='10'/><circle cx='285' cy='20' r='10'/><circle cx='315' cy='20' r='10'/><circle cx='195' cy='50' r='10'/></g><path d='M195 62q-25 28-50 0' stroke='#c22' stroke-width='3' fill='none'/><polygon points='145,68 156,62 152,74' fill='#c22'/></svg>`;
const BLOCKS_247_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><g fill='#fc6' stroke='#963'><rect x='5' y='30' width='50' height='50'/><rect x='65' y='30' width='50' height='50'/></g><path stroke='#963' d='M15 30v50M25 30v50M35 30v50M45 30v50M5 40h50M5 50h50M5 60h50M5 70h50M75 30v50M85 30v50M95 30v50M105 30v50M65 40h50M65 50h50M65 60h50M65 70h50'/><g fill='#f90' stroke='#963'><rect x='130' y='30' width='12' height='50'/><rect x='150' y='30' width='12' height='50'/><rect x='170' y='30' width='12' height='50'/><rect x='190' y='30' width='12' height='50'/></g><g fill='#3a7' stroke='#153'><rect x='215' y='36' width='13' height='13'/><rect x='235' y='36' width='13' height='13'/><rect x='255' y='36' width='13' height='13'/><rect x='275' y='36' width='13' height='13'/><rect x='215' y='58' width='13' height='13'/><rect x='235' y='58' width='13' height='13'/><rect x='255' y='58' width='13' height='13'/></g></svg>`;
const RULER_PENCIL_11_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='20' y='15' width='250' height='16' fill='#fd5' stroke='#a80'/><polygon points='270,15 288,23 270,31' fill='#eab'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><line x1='15' y1='38' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='290' y1='38' x2='290' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_CRAYON_2_TO_9_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='65' y='17' width='163' height='14' fill='#e55' stroke='#922'/><polygon points='228,17 240,24 228,31' fill='#e55' stroke='#922'/><rect x='10' y='45' width='320' height='34' fill='#eef' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><line x1='65' y1='38' x2='65' y2='45' stroke='#22c' stroke-width='2'/><line x1='240' y1='38' x2='240' y2='45' stroke='#22c' stroke-width='2'/></svg>`;
const SHAPE_SET_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 85'><polygon points='40,8 68,29 58,63 22,63 12,29' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='120,8 146,23 146,53 120,68 94,53 94,23' fill='#39c' stroke='#036' stroke-width='2'/><rect x='170' y='13' width='50' height='50' fill='#9c3' stroke='#360' stroke-width='2'/></svg>`;
const REGROUP_38_PLUS_25_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 90'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='60' y='10' width='12' height='12'/><rect x='60' y='26' width='12' height='12'/><rect x='60' y='42' width='12' height='12'/><rect x='60' y='58' width='12' height='12'/><rect x='76' y='10' width='12' height='12'/><rect x='76' y='26' width='12' height='12'/><rect x='76' y='42' width='12' height='12'/><rect x='76' y='58' width='12' height='12'/></g><text x='100' y='47' font-size='26' fill='#333'>+</text><g fill='#f90' stroke='#963'><rect x='125' y='10' width='12' height='60'/><rect x='142' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='163' y='10' width='12' height='12'/><rect x='163' y='26' width='12' height='12'/><rect x='163' y='42' width='12' height='12'/><rect x='163' y='58' width='12' height='12'/><rect x='179' y='10' width='12' height='12'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "math-2-fall-2026",
  title: "Math — Grade 2 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "2",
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
        "Full spoken and written prompts with ten frames, base-ten blocks, rulers, and shape visuals beside every problem; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "interactive base-ten and ruler visuals"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Multi-step problems are chunked into one step at a time with the current step highlighted; a worked example precedes each practice item, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: [
        "step-by-step problem chunking",
        "worked example before each item",
        "reduced choice sets",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Fluency and measurement items accept a single number word or a touch; prompts are re-authored to ask for one word, and shape reasoning is shown by tapping the matching shape instead of explaining.",
      supports: ["single-number answer stems", "tap-the-shape response boards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, dragging, or pointing: block counts by tapping each block, regrouping by dragging ten ones onto a rod, measurement by tapping the ruler mark — never by speech.",
      supports: ["tap-each-block counting overlay", "drag-to-trade regrouping board"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object routines with a facilitator: filling ten frames with counters, trading ten loose cubes for a rod, laying a ribbon along objects to compare length, and sorting chunky shapes by feeling their corners; evidence is observed from the learner's reaching, placing, and trading actions.",
      supports: [
        "physical counter, base-ten, ribbon, and shape kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-make-ten-9-plus-6",
      kind: "inline_svg",
      src: MAKE_TEN_9_PLUS_6_SVG,
      alt: "Two ten frames: the first holds nine purple counters with one empty space, the second holds six orange counters; a red arrow shows one orange counter moving over to fill the empty space and make ten.",
    },
    {
      id: "img-blocks-247",
      kind: "inline_svg",
      src: BLOCKS_247_SVG,
      alt: "Base-ten blocks showing 247: two yellow hundred flats with grid lines, four orange ten-rods, and seven green ones cubes.",
    },
    {
      id: "img-ruler-pencil-11",
      kind: "inline_svg",
      src: RULER_PENCIL_11_SVG,
      alt: "A centimetre ruler numbered 0 to 12 with a yellow pencil lying above it; the pencil starts exactly at the 0 mark and its tip ends at the 11 mark.",
    },
    {
      id: "img-ruler-crayon-2-to-9",
      kind: "inline_svg",
      src: RULER_CRAYON_2_TO_9_SVG,
      alt: "A centimetre ruler numbered 0 to 12 with a red crayon lying above it; the crayon starts at the 2 mark and its tip ends at the 9 mark.",
    },
    {
      id: "img-shape-set",
      kind: "inline_svg",
      src: SHAPE_SET_SVG,
      alt: "Three shapes in a row: an orange pentagon with five sides, a blue hexagon with six sides, and a green square.",
    },
    {
      id: "img-regroup-38-plus-25",
      kind: "inline_svg",
      src: REGROUP_38_PLUS_25_SVG,
      alt: "Base-ten blocks for 38 plus 25: three ten-rods with eight ones cubes, a plus sign, then two ten-rods with five ones cubes.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-2-inst-01",
      title: "The make-a-ten trick",
      skillId: "ccss-math.2.OA.B.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Fast adders use the make-a-ten trick. For 9 + 6, look at the ten frame with 9 — it has exactly one empty space. Slide 1 counter over from the 6 to fill it. Now you have a full ten and 5 left over: 10 + 5 = 15. So 9 + 6 = 15, with no finger counting at all!",
      difficulty: "intro",
      assetRefs: ["img-make-ten-9-plus-6"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch. One counter slides over. Ten is full. Ten and five: fifteen.",
            responseMode: "pointing",
            supports: ["animated counter slide", "single-word count-along"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the counter slide into the empty space, then tap the full ten frame and the five counters that are left.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out a real ten frame with nine counters and a cup of six counters; guide the learner's hand to move one counter into the empty space, then sweep the full frame together.",
            responseMode: "manipulation",
            supports: ["physical ten-frame kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "math-2-inst-02",
      title: "Hundreds, tens, and ones",
      skillId: "ccss-math.2.NBT.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Numbers up to 1000 are built from three kinds of blocks. Each big flat square is one HUNDRED, each rod is one TEN, each small cube is ONE. Count these blocks with me: 100, 200... then 210, 220, 230, 240... then 241, 242, up to 247. These blocks show 247 — that is 2 hundreds, 4 tens, and 7 ones.",
      difficulty: "intro",
      assetRefs: ["img-blocks-247"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Flats are hundreds: one hundred, two hundred. Rods are tens. Cubes are ones. All together: two hundred forty-seven.",
            responseMode: "pointing",
            supports: ["one block type highlights at a time", "number word spoken and printed"],
          },
          NON_VERBAL: {
            prompt:
              "Each flat, rod, and cube lights up while its count plays. Tap the block that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a hundred flat, a ten rod, and a ones cube one at a time to hold and stack; guide them to place each block on its matching mat while the screen names it.",
            responseMode: "manipulation",
            supports: ["physical base-ten block kit", "sorting mats with raised outlines"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-2-guided-01",
      title: "Make a ten together: 8 + 7",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's make a ten together for 8 + 7. The 8 needs 2 more to become 10, so take 2 from the 7. Now it is 10 + 5. What is 8 + 7?",
      difficulty: "intro",
      choices: [
        { id: "c14", label: "14", correct: false },
        { id: "c15", label: "15", correct: true },
        { id: "c16", label: "16", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "8 plus 7. Make ten first. Say the answer.",
            responseMode: "single_word",
            supports: ["ten-frame hint on request", "number choices also tappable"],
          },
        },
      },
    },
    {
      id: "math-2-guided-02",
      title: "Count the blocks together",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count these base-ten blocks with me: two flats — 100, 200; four rods — 210, 220, 230, 240; seven cubes — 241 up to 247. Which number do the blocks show?",
      difficulty: "core",
      assetRefs: ["img-blocks-247"],
      choices: [
        { id: "c247", label: "247", correct: true },
        { id: "c427", label: "427", correct: false },
        { id: "c13", label: "13", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap each flat, each rod, and each cube once. Then tap the number the blocks show.",
            responseMode: "selection",
            supports: ["tap-each-block counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-2-guided-03",
      title: "Measure the pencil together",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's measure together. Line up the pencil with the ruler: it starts exactly at 0 and its tip ends at the 11 mark. Tap the pencil's length.",
      difficulty: "core",
      assetRefs: ["img-ruler-pencil-11"],
      choices: [
        { id: "c11", label: "11 centimetres", correct: true },
        { id: "c10", label: "10 centimetres", correct: false },
        { id: "c12", label: "12 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the ruler number where the pencil tip ends, then tap the matching length card.",
            responseMode: "selection",
            supports: ["pencil endpoints flash on the ruler", "large answer targets"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-2-form-01",
      title: "Check: subtract within 20",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Quick check — no fingers if you can! What is 13 − 6?",
      difficulty: "core",
      choices: [
        { id: "c6", label: "6", correct: false },
        { id: "c7", label: "7", correct: true },
        { id: "c8", label: "8", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "13 take away 6. Say the number.",
            responseMode: "single_word",
            supports: ["single-number answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "math-2-form-02",
      title: "Check: what the digit stands for",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "In the number 536, what does the digit 3 stand for?",
      difficulty: "core",
      choices: [
        { id: "ct", label: "3 tens, which is 30", correct: true },
        { id: "co", label: "3 ones, which is 3", correct: false },
        { id: "ch", label: "3 hundreds, which is 300", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-form-03",
      title: "Check: fast fact 9 + 8",
      skillId: "ccss-math.2.OA.B.2",
      type: "voice",
      phase: "formative_check",
      prompt: "Say the answer as quickly as you can: 9 + 8.",
      expectedAnswer: "17|seventeen",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 plus 8. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-2-reteach-01",
      title: "Reteach: trade ten ones for a rod",
      skillId: "ccss-math.2.NBT.B.5",
      type: "narration",
      phase: "reteach",
      prompt:
        "When ones pile up past 9, we trade! Let's add 38 + 25 slowly with blocks. Join the ones first: 8 + 5 = 13 ones. Thirteen ones is too many for the ones place, so trade 10 of them for one new rod. Now count the rods: 3 + 2 + 1 traded = 6 rods, with 3 ones left over. So 38 + 25 = 63. Trading is all regrouping means.",
      difficulty: "intro",
      assetRefs: ["img-regroup-38-plus-25"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Join the ones: thirteen. Trade ten for a rod. Six rods, three ones: sixty-three.",
            responseMode: "pointing",
            supports: ["slowed trade animation", "one step highlighted at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the ten ones snap together into a rod. Drag the new rod over to the rod pile.",
            responseMode: "manipulation",
            supports: ["drag-to-trade regrouping board", "snap-to-pile assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner ten loose cubes and one ten rod; guide them to sweep the ten cubes into your hand and receive the rod in trade, repeating the swap until the learner reaches for the rod on their own.",
            responseMode: "manipulation",
            supports: ["physical trade-up kit", "repeated exchange routine with observation checklist"],
          },
        },
      },
    },
    {
      id: "math-2-reteach-02",
      title: "Reteach: when the object does not start at 0",
      skillId: "ccss-math.2.MD.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Careful — this crayon does NOT start at 0! It starts at the 2 mark and ends at the 9 mark. Length is the number of spaces it covers, so count up from 2 to 9: that is 7 spaces. How long is the crayon?",
      difficulty: "core",
      assetRefs: ["img-ruler-crayon-2-to-9"],
      choices: [
        { id: "c7", label: "7 centimetres", correct: true },
        { id: "c9", label: "9 centimetres", correct: false },
        { id: "c2", label: "2 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap each ruler space under the crayon one at a time, then tap the length card that matches your taps.",
            responseMode: "selection",
            supports: ["spaces highlight as they are tapped", "large answer targets"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-2-ind-01",
      title: "Add with regrouping: 47 + 36",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Solve on your own. What is 47 + 36?",
      difficulty: "core",
      choices: [
        { id: "c83", label: "83", correct: true },
        { id: "c73", label: "73", correct: false },
        { id: "c84", label: "84", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-ind-02",
      title: "Subtract with regrouping: 62 − 28",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Watch the ones place carefully. What is 62 − 28?",
      difficulty: "stretch",
      choices: [
        { id: "c34", label: "34", correct: true },
        { id: "c46", label: "46", correct: false },
        { id: "c44", label: "44", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-ind-03",
      title: "Find the six-sided shape",
      skillId: "ccss-math.2.G.A.1",
      type: "tap",
      phase: "independent_practice",
      prompt: "Shapes are named by their attributes. Count the sides. Tap the shape with exactly six sides.",
      difficulty: "core",
      assetRefs: ["img-shape-set"],
      choices: [
        { id: "hex", label: "The hexagon", correct: true },
        { id: "pent", label: "The pentagon", correct: false },
        { id: "sq", label: "The square", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count sides. Tap the six-sided shape.",
            responseMode: "pointing",
            supports: ["sides flash one at a time on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap each side of a shape to count it, then tap the shape with six sides.",
            responseMode: "pointing",
            supports: ["tap-each-side counting overlay", "large shape targets"],
          },
        },
      },
    },
    {
      id: "math-2-ind-04",
      title: "Match expanded form to the number",
      skillId: "ccss-math.2.NBT.A.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Drag each expanded form to the number it builds: match 600 + 20 + 5, 400 + 8, and 900 + 10 to their numbers.",
      difficulty: "stretch",
      choices: [
        { id: "e625", label: "600 + 20 + 5", value: "zone-625" },
        { id: "e408", label: "400 + 8", value: "zone-408" },
        { id: "e910", label: "900 + 10", value: "zone-910" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each sum card onto the number card it matches.",
            responseMode: "manipulation",
            supports: ["snap-to-zone assistance", "wrong drops bounce back gently"],
          },
        },
      },
    },
    {
      id: "math-2-ind-05",
      title: "Speed round: 14 − 9",
      skillId: "ccss-math.2.OA.B.2",
      type: "voice",
      phase: "independent_practice",
      prompt: "One more speed round: say the answer to 14 − 9.",
      expectedAnswer: "5|five",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "14 take away 9. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-2-trans-01",
      title: "Pick the right measuring tool",
      skillId: "ccss-math.2.MD.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You want to measure how long your whole bedroom is, wall to wall. Which tool is the best choice for the job?",
      difficulty: "stretch",
      choices: [
        { id: "tape", label: "A long measuring tape", correct: true },
        {
          id: "ruler",
          label: "A 15-centimetre ruler — you would have to move it many times and might lose count",
          correct: false,
        },
        { id: "cup", label: "A measuring cup — that measures liquids, not lengths", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Measure a whole room. Tap the best tool.",
            responseMode: "pointing",
            supports: ["tool pictures beside each choice", "one-phrase prompt audio"],
          },
        },
      },
    },
    {
      id: "math-2-trans-02",
      title: "Shape hunt in the kitchen",
      skillId: "ccss-math.2.G.A.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Go on a shape hunt in your kitchen. Find one thing with exactly four corners and one thing with no corners at all. Name each object and its shape, and tell how counting corners helped you decide.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "attribute-identification",
            description: "Finds real objects matching the stated corner attributes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names objects whose corner counts do not match what was asked.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor:
                  "Finds one correct object; the other needs adult prompting or a corner recount.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor:
                  "Independently finds a four-cornered object and a no-corner object that both check out.",
              },
            ],
          },
          {
            id: "attribute-language",
            description: "Uses side and corner vocabulary to justify the shape names",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names the objects only, with no shape or corner words.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses a shape name or corner count when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor:
                  "Spontaneously names each shape and cites its corner count as the reason.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find a shape with four corners. Say its name — one word is great.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photos of household shapes"],
          },
          NON_VERBAL: {
            prompt:
              "Find something with four corners and something round. Bring each to the camera and tap its corners to show your count.",
            responseMode: "gesture",
            supports: ["show-to-camera response accepted", "facilitator confirms the corner taps"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-2-summ-01",
      title: "Show what you know: 53 + 29",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Final challenge — remember your trades. What is 53 + 29?",
      difficulty: "core",
      choices: [
        { id: "c82", label: "82", correct: true },
        { id: "c72", label: "72", correct: false },
        { id: "c24", label: "24", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "regrouping",
            description: "Carries the regrouped ten into the tens place",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drops the regrouped ten (answers 72) or subtracts instead (answers 24).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Regroups correctly using blocks or a written carry mark for support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Regroups mentally and lands on 82 on the first attempt.",
              },
            ],
          },
          {
            id: "fluency",
            description: "Works efficiently without recounting from one",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Counts all quantities from one or stalls without a strategy.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses a written algorithm or blocks methodically to reach the sum.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Combines tens and ones quickly, self-checking with an estimate near 80.",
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
      id: "math-2-summ-02",
      title: "Name the mystery shape",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "A mystery shape has 4 sides that are all the same length and 4 square corners. What shape must it be?",
      difficulty: "stretch",
      choices: [
        { id: "sq", label: "A square", correct: true },
        {
          id: "rect",
          label: "A rectangle — it has 4 square corners, but its sides are not all equal",
          correct: false,
        },
        {
          id: "rhom",
          label: "A rhombus — its sides are equal, but its corners are not square",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "attribute-reasoning",
            description: "Uses BOTH given attributes to identify the shape",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a shape matching only one attribute or neither.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the square after checking each attribute with a drawn example.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the square directly, noting both equal sides and square corners.",
              },
            ],
          },
          {
            id: "justification",
            description: "Explains why the other shapes fail (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or restates the answer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Rules out one distractor by naming its failing attribute.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Rules out both distractors by naming each one's failing attribute.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four equal sides. Four square corners. Tap the shape.",
            responseMode: "pointing",
            supports: ["shape pictures beside each choice", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the shape card that has four equal sides and four square corners.",
            responseMode: "selection",
            supports: ["shape pictures replace word labels", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-2-summ-03",
      title: "Draw a pentagon and a hexagon",
      skillId: "ccss-math.2.G.A.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw two shapes side by side: a pentagon with exactly 5 sides and a hexagon with exactly 6 sides. Make your sides easy to count!",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "side-count-accuracy",
            description: "Drawn shapes have the required numbers of sides",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Neither drawn shape has the requested side count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One shape has the correct side count; the other is off by one side.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The pentagon has exactly 5 sides and the hexagon exactly 6.",
              },
            ],
          },
          {
            id: "figure-quality",
            description: "Shapes are closed figures with countable straight sides",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Figures are open or sides are too wobbly to count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Both figures close, but some sides blur together when counting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both figures are closed with clearly countable straight sides.",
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
              "Drag side-sticks onto the canvas to build a five-sided shape, then a six-sided shape.",
            responseMode: "manipulation",
            supports: ["stick-building palette replaces freehand drawing", "corners snap together"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a chunky foam pentagon and hexagon and a two-well sorting tray; invite the learner to feel each shape's corners and place each one into its matching well, photographing the result.",
            responseMode: "manipulation",
            supports: ["textured shape and tray kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const math2Fall2026V200: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ccss-math.2.OA.B.2",
    "ccss-math.2.NBT.A.1",
    "ccss-math.2.NBT.B.5",
    "ccss-math.2.MD.A.1",
    "ccss-math.2.G.A.1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 6-item placeholder with a complete grade-2 instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering make-a-ten fluency within 20, place value to 1000, two-digit addition and subtraction with regrouping, ruler measurement including non-zero starts, and shape identification by attributes — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG math models.",
});

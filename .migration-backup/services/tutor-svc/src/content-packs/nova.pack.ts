/**
 * Starter content pack for Nova (Mathematics, Kindergarten).
 *
 * Complete authored instructional sequence anchored on CCSS-Math K skills
 * from `@aivo/skill-graphs/seeds/ccss-math-k`. Nova's space-mission arc
 * teaches one-to-one counting with stars, counting on, comparing rocket
 * fleets, teen numbers as ten-and-some-more, addition/subtraction
 * readiness with moon rocks, measurable attributes, and shape naming and
 * composition: direct instruction → guided practice → formative checks →
 * reteaching → independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const STARS_4_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 40'><defs><path id='st4' d='M20 4 L23.8 14.7 L35.2 15.1 L26.2 22 L29.4 32.9 L20 26.5 L10.6 32.9 L13.8 22 L4.8 15.1 L16.2 14.7 Z' stroke='#b8860b'/></defs><g fill='#f5c518'><use href='#st4'/><use href='#st4' x='42'/><use href='#st4' x='84'/><use href='#st4' x='126'/></g></svg>`;
const STARS_6_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 254 40'><defs><path id='st6' d='M20 4 L23.8 14.7 L35.2 15.1 L26.2 22 L29.4 32.9 L20 26.5 L10.6 32.9 L13.8 22 L4.8 15.1 L16.2 14.7 Z' stroke='#b8860b'/></defs><g fill='#f5c518'><use href='#st6'/><use href='#st6' x='42'/><use href='#st6' x='84'/><use href='#st6' x='126'/><use href='#st6' x='168'/><use href='#st6' x='210'/></g></svg>`;
const ROCKETS_COMPARE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 40'><defs><path id='rk' d='M6 36 L6 16 L14 4 L22 16 L22 36 Z' stroke='#333'/></defs><g fill='#d64545'><use href='#rk'/><use href='#rk' x='30'/><use href='#rk' x='60'/><use href='#rk' x='90'/><use href='#rk' x='120'/></g><g fill='#8e5bd8'><use href='#rk' x='200'/><use href='#rk' x='230'/><use href='#rk' x='260'/></g></svg>`;
const TEEN_13_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 112'><g fill='#e8a33d' stroke='#7a5210'><rect x='10' y='5' width='22' height='100'/></g><g stroke='#7a5210'><line x1='10' y1='15' x2='32' y2='15'/><line x1='10' y1='25' x2='32' y2='25'/><line x1='10' y1='35' x2='32' y2='35'/><line x1='10' y1='45' x2='32' y2='45'/><line x1='10' y1='55' x2='32' y2='55'/><line x1='10' y1='65' x2='32' y2='65'/><line x1='10' y1='75' x2='32' y2='75'/><line x1='10' y1='85' x2='32' y2='85'/><line x1='10' y1='95' x2='32' y2='95'/></g><g fill='#3d7de8' stroke='#1b4a99'><rect x='62' y='82' width='20' height='20'/><rect x='90' y='82' width='20' height='20'/><rect x='118' y='82' width='20' height='20'/></g></svg>`;
const SHAPES_ROW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 60'><rect x='8' y='16' width='52' height='30' fill='#d64545' stroke='#6e1414' stroke-width='2'/><polygon points='130,30 119,49 97,49 86,30 97,11 119,11' fill='#e8a33d' stroke='#7a5210' stroke-width='2'/><circle cx='180' cy='30' r='22' fill='#2fa198' stroke='#0d4f4a' stroke-width='2'/></svg>`;
const TALL_SHORT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 100'><path d='M20 96 L20 30 L35 6 L50 30 L50 96 Z' fill='#4a9e4a' stroke='#1d4d1d' stroke-width='2'/><path d='M88 96 L88 62 L100 44 L112 62 L112 96 Z' fill='#e8763d' stroke='#8a3c12' stroke-width='2'/></svg>`;
const MOON_ROCKS_7_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 92'><g fill='#9aa0a8' stroke='#4c5158'><ellipse cx='26' cy='26' rx='14' ry='11'/><ellipse cx='70' cy='20' rx='12' ry='10'/><ellipse cx='116' cy='28' rx='15' ry='11'/><ellipse cx='164' cy='20' rx='11' ry='9'/><ellipse cx='210' cy='26' rx='13' ry='10'/><ellipse cx='52' cy='66' rx='13' ry='10'/><ellipse cx='140' cy='66' rx='14' ry='11'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "nova-math-k-starter",
  title: "Nova — Math K Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "K",
  skillGraphRefs: ["ccss-math-k"],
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
        "Space-mission prompts are spoken and printed with a visual model beside every quantity; learners respond by tapping, speaking, dragging, or drawing with no added scaffolds.",
      supports: ["read-aloud prompt audio", "picture model beside every quantity"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each mission step is delivered one instruction at a time with a worked example first; answer sets stay at three or fewer, and Nova re-reads any prompt on request with extra thinking time always on.",
      supports: ["worked example before each item", "one-step-at-a-time prompt chunking", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Counting, comparing, and shape items accept a single word or a touch; prompts are re-authored as short answer stems so no full-sentence speech is ever required.",
      supports: ["single-word answer stems", "objects highlight as they are counted"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping, dragging, or pointing: counting evidence comes from touching each object exactly once and shape evidence from matching outlines — speech is never the response channel.",
      supports: ["touch-each-object counting trail", "outline-matching shape boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-guided real-object routines: star buttons, toy rockets, and block towers the learner moves, hands over, or reaches for; quantity and shape evidence is read from the learner's observable actions, not symbol choices.",
      supports: ["star-button and toy-rocket kit mirrored on screen", "facilitator joint-attention script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-four-stars",
      kind: "inline_svg",
      src: STARS_4_SVG,
      alt: "Four gold stars in a row.",
    },
    {
      id: "img-six-stars",
      kind: "inline_svg",
      src: STARS_6_SVG,
      alt: "Six gold stars in a row.",
    },
    {
      id: "img-rocket-fleets",
      kind: "inline_svg",
      src: ROCKETS_COMPARE_SVG,
      alt: "Two fleets of rockets: five red rockets on the left and three purple rockets on the right.",
    },
    {
      id: "img-teen-thirteen",
      kind: "inline_svg",
      src: TEEN_13_SVG,
      alt: "A tens rod made of ten connected orange cubes standing beside three loose blue cubes.",
    },
    {
      id: "img-shape-lineup",
      kind: "inline_svg",
      src: SHAPES_ROW_SVG,
      alt: "Three shapes in a row: a red rectangle, an orange hexagon, and a teal circle.",
    },
    {
      id: "img-tall-short-rockets",
      kind: "inline_svg",
      src: TALL_SHORT_SVG,
      alt: "A tall green rocket standing next to a short orange rocket.",
    },
    {
      id: "img-seven-moon-rocks",
      kind: "inline_svg",
      src: MOON_ROCKS_7_SVG,
      alt: "Seven gray moon rocks scattered on the ground.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "nova-k-inst-01",
      title: "One touch, one number",
      skillId: "ccss-math.K.CC.B.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "Nova counts stars for the mission log. Here is the secret: one touch gets one number. I press the first star — ONE. I press the next star — TWO. THREE. FOUR. The number I say last, four, tells me how many stars I collected!",
      difficulty: "intro",
      assetRefs: ["img-four-stars"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch Nova count. Press a star, say a number. One. Two. Three. Four.",
            responseMode: "pointing",
            supports: ["stars glow one at a time while counted", "count-along with single number words"],
          },
          NON_VERBAL: {
            prompt: "Watch the stars glow while the numbers play. Press each star as it glows.",
            responseMode: "pointing",
            supports: ["press-along glowing trail", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out four large star buttons. Each time the screen says a number, guide the learner to drop one star button into the mission jar, fading your support as they take over.",
            responseMode: "manipulation",
            supports: ["star-button and jar kit", "facilitator joint-attention script"],
          },
        },
      },
    },
    {
      id: "nova-k-inst-02",
      title: "Thirteen is ten and three more",
      skillId: "ccss-math.K.NBT.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Big numbers hide a trick! Thirteen sounds huge, but look: it is one whole rod of TEN cubes, plus three extra cubes standing alone. Ten and three more make thirteen. Every teen number is a ten with some extras.",
      difficulty: "intro",
      assetRefs: ["img-teen-thirteen"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the ten-rod flash first, then each extra cube. Tap the rod, then tap each loose cube.",
            responseMode: "pointing",
            supports: ["flash-then-tap sequence", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "nova-k-guided-01",
      title: "Log the stars together",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count with Nova — press each star while we say the numbers together. How many stars go in the mission log?",
      difficulty: "intro",
      assetRefs: ["img-four-stars"],
      choices: [
        { id: "c1", label: "3", correct: false },
        { id: "c2", label: "4", correct: true },
        { id: "c3", label: "5", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the stars. Say the number, or tap it.",
            responseMode: "single_word",
            supports: ["stars glow as they are counted", "number answers are also tappable"],
          },
        },
      },
    },
    {
      id: "nova-k-guided-02",
      title: "Keep the countdown going",
      skillId: "ccss-math.K.CC.A.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Nova starts counting in the middle — no need to go back to one! Six, seven, eight... Let's say it together. Which number comes next?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "8", correct: false },
        { id: "c2", label: "9", correct: true },
        { id: "c3", label: "10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "nova-k-guided-03",
      title: "Which fleet has fewer rockets?",
      skillId: "ccss-math.K.CC.C.6",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Two rocket fleets are ready to launch. Let's pair them up — every purple rocket gets a red partner, and some red rockets are left waiting. Tap the fleet that has FEWER rockets.",
      difficulty: "core",
      assetRefs: ["img-rocket-fleets"],
      choices: [
        { id: "red", label: "The red fleet", correct: false },
        { id: "purple", label: "The purple fleet", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which fleet has fewer? Tap it.",
            responseMode: "pointing",
            supports: ["partner lines drawn between the fleets", "two-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the smaller group of rockets.",
            responseMode: "pointing",
            supports: ["each fleet outlined as one big tap target", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a line of five toy rockets and a line of three toy rockets. Ask for the little group and watch which line the learner reaches toward or pushes forward.",
            responseMode: "gesture",
            supports: ["two toy-rocket lines", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "nova-k-guided-04",
      title: "Spot the taller rocket",
      skillId: "ccss-math.K.MD.A.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Rockets come in different sizes. Trace each rocket from the ground to its nose with your finger. Tap the rocket that is TALLER.",
      difficulty: "intro",
      assetRefs: ["img-tall-short-rockets"],
      choices: [
        { id: "green", label: "The green rocket", correct: true },
        { id: "orange", label: "The orange rocket", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the rocket that reaches higher.",
            responseMode: "pointing",
            supports: ["height guide-lines appear on touch", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build one tall block tower and one short block tower side by side. Ask the learner to pat the big one; accept a reach, pat, or sustained look at the taller tower.",
            responseMode: "gesture",
            supports: ["two block towers of clearly different heights", "reach-or-gaze observation protocol"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "nova-k-form-01",
      title: "Check: count the star row",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your turn, astronaut — no help this time. How many stars are in this row?",
      difficulty: "core",
      assetRefs: ["img-six-stars"],
      choices: [
        { id: "c1", label: "5", correct: false },
        { id: "c2", label: "6", correct: true },
        { id: "c3", label: "7", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Press each star exactly one time. Then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["touch-each-object counting trail", "large number targets"],
          },
        },
      },
    },
    {
      id: "nova-k-form-02",
      title: "Check: finish the count",
      skillId: "ccss-math.K.CC.A.2",
      type: "voice",
      phase: "formative_check",
      prompt: "Nova's radio cuts out mid-count: four, five, ... What number comes next?",
      expectedAnswer: "six|6",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four, five ... say the next number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "replay-the-count button"],
          },
        },
      },
    },
    {
      id: "nova-k-form-03",
      title: "Check: find the hexagon",
      skillId: "ccss-math.K.G.A.1",
      type: "tap",
      phase: "formative_check",
      prompt: "One of these shapes has exactly six sides — it is called a hexagon. Tap it.",
      difficulty: "core",
      assetRefs: ["img-shape-lineup"],
      choices: [
        { id: "rect", label: "Rectangle", correct: false },
        { id: "hex", label: "Hexagon", correct: true },
        { id: "circ", label: "Circle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the hexagon.",
            responseMode: "pointing",
            supports: ["shape names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the shape with six sides.",
            responseMode: "pointing",
            supports: ["side count flashes along each edge on touch", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "nova-k-reteach-01",
      title: "Reteach: park each star",
      skillId: "ccss-math.K.CC.B.4",
      type: "narration",
      phase: "reteach",
      prompt:
        "Did some stars get counted twice? Here is a new trick: give every star a parking spot. Move a star into its spot, say a number, and leave it parked. Parked stars are finished — only the floating stars still need numbers.",
      difficulty: "intro",
      assetRefs: ["img-six-stars"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Park a star. Say one number. Park the next. Say the next number.",
            responseMode: "pointing",
            supports: ["parking-spot row under the stars", "slowed pacing with one word per move"],
          },
          NON_VERBAL: {
            prompt: "Drag each star into a parking spot. The spots fill up in order.",
            responseMode: "manipulation",
            supports: ["drag-to-park counting board", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put six star buttons above an egg-carton strip. Guide the learner to press one star into one cup for each count word, so counted stars stay trapped in their cups.",
            responseMode: "manipulation",
            supports: ["star buttons with egg-carton parking strip", "hand-over-hand support that fades"],
          },
        },
      },
    },
    {
      id: "nova-k-reteach-02",
      title: "Reteach: the ten-rod shortcut",
      skillId: "ccss-math.K.NBT.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's look at thirteen again, slower. The orange rod is glued together — it is always ten, so we never recount it. Put a finger on the rod and just count the loose blue cubes: eleven, twelve, thirteen. So thirteen is ten and how many loose cubes?",
      difficulty: "intro",
      assetRefs: ["img-teen-thirteen"],
      choices: [
        { id: "c1", label: "1", correct: false },
        { id: "c2", label: "3", correct: true },
        { id: "c3", label: "10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "nova-k-ind-01",
      title: "Count the whole launch pad",
      skillId: "ccss-math.K.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Five red rockets and three purple rockets line up for the big launch. Put both fleets together — how many rockets launch in all?",
      difficulty: "core",
      assetRefs: ["img-rocket-fleets"],
      choices: [
        { id: "c1", label: "3", correct: false },
        { id: "c2", label: "7", correct: false },
        { id: "c3", label: "8", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap every rocket once — red and purple. Then tap the number that tells how many in all.",
            responseMode: "selection",
            supports: ["touch-each-object counting trail", "fleets slide together after tapping"],
          },
        },
      },
    },
    {
      id: "nova-k-ind-02",
      title: "Moon rocks for a friend",
      skillId: "ccss-math.K.OA.A.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You collect 7 moon rocks on your space walk. You give 3 rocks to your friend back at the base. How many moon rocks do you keep?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "3 rocks", correct: false },
        { id: "c2", label: "4 rocks", correct: true },
        { id: "c3", label: "10 rocks", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "nova-k-ind-03",
      title: "Sort the space treasure",
      skillId: "ccss-math.K.MD.B.3",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Nova's treasure bag spilled! Drag every star into the STAR bin and every moon rock into the ROCK bin. Then count each bin.",
      difficulty: "core",
      assetRefs: ["img-four-stars", "img-seven-moon-rocks"],
      choices: [
        { id: "stars", label: "Gold stars", value: "zone-star-bin" },
        { id: "rocks", label: "Moon rocks", value: "zone-rock-bin" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each item to the bin with its matching picture.",
            responseMode: "manipulation",
            supports: ["picture labels on both bins", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: mix star buttons and pebbles in one tray. Offer two bowls — one holding a starter star, one a starter pebble — and invite the learner to drop each item into its matching bowl.",
            responseMode: "manipulation",
            supports: ["star-and-pebble sorting tray with model bowls", "hand-under-hand guidance that fades"],
          },
        },
      },
    },
    {
      id: "nova-k-ind-04",
      title: "Smaller number, smaller fuel tank",
      skillId: "ccss-math.K.CC.C.7",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Two fuel tanks are labeled with just numbers — 4 and 8. No pictures to count this time! Which number is SMALLER?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "4 is smaller", correct: true },
        { id: "c2", label: "8 is smaller", correct: false },
        { id: "c3", label: "They are the same", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "nova-k-ind-05",
      title: "Blast off by tens",
      skillId: "ccss-math.K.CC.A.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "Rockets count by tens because it is fast! Count by tens out loud from ten up to fifty.",
      expectedAnswer: "ten twenty thirty forty fifty|10 20 30 40 50",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "nova-k-trans-01",
      title: "Math on the playground",
      skillId: "ccss-math.K.OA.A.2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the playground, 3 friends are waiting for the slide. Then 2 more friends run over to join the line. How many friends are waiting now?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "4 friends", correct: false },
        { id: "c2", label: "5 friends", correct: true },
        { id: "c3", label: "6 friends", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: line up three toy figures at a toy slide, then have the learner add two more figures to the line. Count the line together while the learner touches each figure.",
            responseMode: "manipulation",
            supports: ["toy figures and toy slide", "touch-and-count joint routine"],
          },
        },
      },
    },
    {
      id: "nova-k-trans-02",
      title: "Longer or shorter at home",
      skillId: "ccss-math.K.MD.A.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Be a size scientist at home! Pick up a spoon and a pencil — or any two things you can hold. Lay them side by side and tell me which one is longer.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "comparison-setup",
            description: "Lines up two real objects so their ends can be compared",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Holds objects apart or compares them without aligning their ends.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Aligns the objects side by side after an adult reminder to match the ends.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently lines the objects up end-to-end before deciding.",
              },
            ],
          },
          {
            id: "attribute-language",
            description: "Uses measurement words to state the result",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names the objects but not which is longer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says 'longer' or 'shorter' about the right object when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States the comparison unprompted, e.g. 'the pencil is longer than the spoon'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Put two things side by side. Say one word: which is longer?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photo of two aligned objects"],
          },
          NON_VERBAL: {
            prompt: "Put two things side by side. Point to the longer one, or hold it up to the camera.",
            responseMode: "gesture",
            supports: ["point-or-show response accepted", "facilitator confirms the comparison"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "nova-k-summ-01",
      title: "Mission log: count the moon rocks",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final mission entry! Count every moon rock in the field — the scattered ones too. How many moon rocks did the mission find?",
      difficulty: "core",
      assetRefs: ["img-seven-moon-rocks"],
      choices: [
        { id: "c1", label: "6", correct: false },
        { id: "c2", label: "7", correct: true },
        { id: "c3", label: "8", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "scattered-tracking",
            description: "Keeps track of scattered (non-linear) objects while counting",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Skips or recounts rocks; the touch trail misses objects or repeats them.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Counts all rocks correctly using a self-made path after one restart.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Counts every rock exactly once on the first pass, in a deliberate order.",
              },
            ],
          },
          {
            id: "cardinality-answer",
            description: "States the final count as the quantity",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Gives a number unrelated to the count or recounts when asked how many.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Selects the correct total after being asked to recall the last number said.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Selects the correct total immediately without recounting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the moon rocks. Say or tap how many.",
            responseMode: "single_word",
            supports: ["rocks dim as they are counted", "tappable number answers"],
          },
          NON_VERBAL: {
            prompt: "Tap each moon rock one time. Then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["touch-each-object counting trail", "large number targets"],
          },
        },
      },
    },
    {
      id: "nova-k-summ-02",
      title: "Quick fuel math",
      skillId: "ccss-math.K.OA.A.5",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Nova's ship holds 3 fuel cells, and the crew loads 1 more. Quick — no counters this time! How many fuel cells are on board?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "2", correct: false },
        { id: "c2", label: "3", correct: false },
        { id: "c3", label: "4", correct: true },
      ],
      rubric: {
        criteria: [
          {
            id: "fluency",
            description: "Adds within 5 without object support",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Needs objects or fingers rebuilt from one to reach an answer.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Answers correctly by counting on from three aloud or on fingers.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Answers correctly within a few seconds from known facts.",
              },
            ],
          },
          {
            id: "strategy-talk",
            description: "Describes the strategy used (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say how the answer was found." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Describes counting on: 'three... then four'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States it as a known fact: 'three and one make four'.",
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
      id: "nova-k-summ-03",
      title: "Build a rocket from shapes",
      skillId: "ccss-math.K.G.B.6",
      type: "draw",
      phase: "summative",
      prompt:
        "Design your own rocket using shapes! Use a rectangle for the body, a triangle for the nose cone, and circles for the windows. Add more shapes if your rocket needs them.",
      difficulty: "stretch",
      assetRefs: ["img-shape-lineup"],
      rubric: {
        criteria: [
          {
            id: "shape-composition",
            description: "Joins simple shapes into one larger figure",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shapes float separately; no combined rocket figure forms.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two shapes connect into a rocket-like figure; remaining shapes are detached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Rectangle, triangle, and circle connect into one coherent rocket.",
              },
            ],
          },
          {
            id: "shape-identifiability",
            description: "Each drawn shape is recognizable as its named shape",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawn forms cannot be told apart as rectangle, triangle, or circle.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three named shapes are clearly recognizable.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three named shapes are clearly recognizable in the rocket.",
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
              "Drag shape tiles — a rectangle, a triangle, and circles — onto the launch pad to build a rocket.",
            responseMode: "manipulation",
            supports: ["shape-tile palette replaces freehand drawing", "snap-together tile edges"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer magnetic rectangle, triangle, and circle pieces on a board with a faint rocket outline. Invite the learner to place pieces on the board; photograph whatever they build as the work sample.",
            responseMode: "manipulation",
            supports: ["magnetic shape board with rocket outline", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const novaStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ccss-math.K.CC.A.1",
    "ccss-math.K.CC.A.2",
    "ccss-math.K.CC.B.4",
    "ccss-math.K.CC.B.5",
    "ccss-math.K.CC.C.6",
    "ccss-math.K.CC.C.7",
    "ccss-math.K.OA.A.1",
    "ccss-math.K.OA.A.2",
    "ccss-math.K.OA.A.5",
    "ccss-math.K.NBT.A.1",
    "ccss-math.K.MD.A.1",
    "ccss-math.K.MD.B.3",
    "ccss-math.K.G.A.1",
    "ccss-math.K.G.B.6",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete space-mission instructional sequence — 21 activities across instruction, guided practice, formative checks, reteaching, independent practice, transfer, and summative evidence; explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and seven checksum-verified inline-SVG assets.",
});

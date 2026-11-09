/**
 * Creative Arts, K-2 band — Fall 2026 (second-semester continuation).
 *
 * Complete authored instructional sequence anchored on
 * `ncas-creative-arts-k2`, positioned as the semester-two continuation of
 * `creative-arts-k-fall-2026`. Where the first pack teaches the artist's
 * PROCESS (imagine → draft → revise → share), this pack teaches the
 * ELEMENTS artists build with and how audiences respond to them: kinds
 * of lines and the feelings they carry, shapes as building blocks, warm
 * and cool color families and mood, looking-and-talking routines for
 * art, and presenting at the class art show. Sequence: direct
 * instruction → guided practice → independent practice with formative
 * checks → reteaching → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const LINE_KINDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 150'><line x1='15' y1='25' x2='150' y2='25' stroke='#3a7a3a' stroke-width='5' stroke-linecap='round'/><text x='165' y='30' font-size='12' fill='#333'>straight</text><path d='M15 60 q17 -20 34 0 q17 20 34 0 q17 -20 34 0 q17 20 33 0' stroke='#2b6fd4' stroke-width='5' fill='none' stroke-linecap='round'/><text x='165' y='65' font-size='12' fill='#333'>wavy</text><polyline points='15,100 40,80 65,100 90,80 115,100 140,80' stroke='#d43' stroke-width='5' fill='none' stroke-linecap='round'/><text x='165' y='100' font-size='12' fill='#333'>zigzag</text><g fill='#b0326b'><circle cx='20' cy='130' r='4'/><circle cx='44' cy='130' r='4'/><circle cx='68' cy='130' r='4'/><circle cx='92' cy='130' r='4'/><circle cx='116' cy='130' r='4'/><circle cx='140' cy='130' r='4'/></g><text x='165' y='135' font-size='12' fill='#333'>dotted</text></svg>`;
const SHAPE_TOWN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 140'><circle cx='180' cy='35' r='20' fill='#f4c430' stroke='#c9a227' stroke-width='2'/><rect x='40' y='60' width='70' height='60' fill='#e8c07a' stroke='#8a6220' stroke-width='2'/><polygon points='35,60 75,25 115,60' fill='#d46a3a' stroke='#8a3a17' stroke-width='2'/><rect x='52' y='75' width='18' height='18' fill='#cfe0f5' stroke='#3a62a8' stroke-width='2'/><rect x='82' y='90' width='16' height='30' fill='#6b4a2b'/><line x1='5' y1='120' x2='215' y2='120' stroke='#3a7a3a' stroke-width='4'/></svg>`;
const WARM_SWIRL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 130'><rect x='5' y='5' width='120' height='120' fill='#fdf3e3' stroke='#a8763e' stroke-width='3'/><path d='M65 65 m-40 0 a40 40 0 1 1 40 40' stroke='#d43' stroke-width='9' fill='none' stroke-linecap='round'/><path d='M65 65 m-25 0 a25 25 0 1 1 25 25' stroke='#f6a13c' stroke-width='8' fill='none' stroke-linecap='round'/><path d='M65 65 m-11 0 a11 11 0 1 1 11 11' stroke='#f4d015' stroke-width='7' fill='none' stroke-linecap='round'/></svg>`;
const COOL_WAVES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 130'><rect x='5' y='5' width='120' height='120' fill='#eaf1fb' stroke='#3a62a8' stroke-width='3'/><path d='M12 40 q13 -14 26 0 q13 14 26 0 q13 -14 26 0 q13 14 26 0' stroke='#2b6fd4' stroke-width='7' fill='none' stroke-linecap='round'/><path d='M12 72 q13 -14 26 0 q13 14 26 0 q13 -14 26 0 q13 14 26 0' stroke='#3a9a8a' stroke-width='7' fill='none' stroke-linecap='round'/><path d='M12 104 q13 -14 26 0 q13 14 26 0 q13 -14 26 0 q13 14 26 0' stroke='#7757a8' stroke-width='7' fill='none' stroke-linecap='round'/></svg>`;
const COLOR_WHEEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 140'><g stroke='#fff' stroke-width='2'><path d='M70 70 L70 10 A60 60 0 0 1 122 40 z' fill='#d43'/><path d='M70 70 L122 40 A60 60 0 0 1 122 100 z' fill='#f6a13c'/><path d='M70 70 L122 100 A60 60 0 0 1 70 130 z' fill='#f4d015'/><path d='M70 70 L70 130 A60 60 0 0 1 18 100 z' fill='#3a9a3a'/><path d='M70 70 L18 100 A60 60 0 0 1 18 40 z' fill='#2b6fd4'/><path d='M70 70 L18 40 A60 60 0 0 1 70 10 z' fill='#7757a8'/></g><circle cx='70' cy='70' r='14' fill='#fff' stroke='#999' stroke-width='2'/></svg>`;
const GALLERY_WALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><rect x='2' y='2' width='256' height='106' fill='#f7f3ec'/><g><rect x='15' y='20' width='64' height='54' fill='#fff' stroke='#8a6220' stroke-width='4'/><circle cx='47' cy='42' r='12' fill='#f6a13c'/><line x1='22' y1='64' x2='72' y2='64' stroke='#d43' stroke-width='4'/></g><g><rect x='98' y='20' width='64' height='54' fill='#fff' stroke='#8a6220' stroke-width='4'/><path d='M104 55 q10 -16 20 0 q10 16 20 0 q6 -10 12 -2' stroke='#2b6fd4' stroke-width='4' fill='none'/></g><g><rect x='181' y='20' width='64' height='54' fill='#fff' stroke='#8a6220' stroke-width='4'/><polyline points='188,62 200,36 212,62 224,36 236,62' stroke='#b0326b' stroke-width='4' fill='none'/></g><circle cx='60' cy='95' r='6' fill='#c9986a'/><circle cx='130' cy='95' r='6' fill='#e8b48a'/><circle cx='200' cy='95' r='6' fill='#a87a5a'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-k2-fall-2026",
  title: "Creative Arts · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken prompts with labeled element charts (lines, shapes, color families); learners respond by drawing, tapping artworks, dragging cards to mats, or talking about how art feels.",
      supports: ["read-aloud prompt audio", "labeled line and color-family reference charts"],
      responseModes: ["drawing", "selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One element is taught at a time with an air-tracing model before each item; choice sets stay at three or fewer, artworks are shown one pair at a time, and extra thinking time is always on.",
      supports: ["air-tracing model before each line item", "one artwork pair on screen at a time", "extra thinking time"],
      responseModes: ["drawing", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Talking-about-art items accept one feeling word or one color word, or a point at the artwork part; prompts are re-authored to ask for a single word or touch instead of sentences.",
      supports: ["feeling-word picture bank (calm, cozy, jumpy)", "single-word answer stems"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping lines and artworks, dragging cards to feeling mats, or placing line stickers; responding evidence comes from matching artworks to feeling symbols, never from speech.",
      supports: ["feeling-symbol mats (calm face, jumpy star)", "line-sticker palette for drawing tasks"],
      responseModes: ["pointing", "selection", "manipulation", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-material exploration: yarn and pipe-cleaner lines to grasp and bend, foam shapes to place, and warm fuzzy versus cool smooth objects to sort; element and response evidence is observed from the learner's reach, touch, and placement.",
      supports: ["yarn, pipe-cleaner, and foam-shape line kit", "warm-and-cool real-object sorting basket"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-line-kinds",
      kind: "inline_svg",
      src: LINE_KINDS_SVG,
      alt: "A chart of four labeled lines: a green straight line, a blue wavy line, a red zigzag line, and a pink dotted line.",
    },
    {
      id: "img-shape-town",
      kind: "inline_svg",
      src: SHAPE_TOWN_SVG,
      alt: "A scene built from shapes: a square house with a triangle roof, a small square window, a rectangle door, and a round circle sun in the sky.",
    },
    {
      id: "img-warm-swirl",
      kind: "inline_svg",
      src: WARM_SWIRL_SVG,
      alt: "An artwork of a swirl painted in warm colors: a red outer ring, an orange middle ring, and a yellow center.",
    },
    {
      id: "img-cool-waves",
      kind: "inline_svg",
      src: COOL_WAVES_SVG,
      alt: "An artwork of three gentle wave lines painted in cool colors: blue, teal-green, and purple.",
    },
    {
      id: "img-color-wheel",
      kind: "inline_svg",
      src: COLOR_WHEEL_SVG,
      alt: "A six-part color wheel: warm red, orange, and yellow wedges on one side and cool green, blue, and purple wedges on the other.",
    },
    {
      id: "img-gallery-wall",
      kind: "inline_svg",
      src: GALLERY_WALL_SVG,
      alt: "A class art-show wall with three framed artworks — an orange sun with a red line, blue wavy lines, and a pink zigzag — with three children looking up at them.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "art-k2-inst-01",
      title: "Lines are art's alphabet",
      skillId: "ncas.arts.k2.create.draft",
      type: "narration",
      phase: "instruction",
      prompt:
        "Artists build pictures with LINES, the way we build words with letters. A STRAIGHT line stands tall like a flagpole. A WAVY line flows like water. A ZIGZAG jumps like lightning. A DOTTED line tiptoes... dot, dot, dot. Trace each one on the chart with your finger and say its name.",
      difficulty: "intro",
      assetRefs: ["img-line-kinds"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Four lines. Straight. Wavy. Zigzag. Dotted. Trace each line with your finger and say its name — one word.",
            responseMode: "single_word",
            supports: ["one line highlighted at a time", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt: "Each line on the chart lights up while its name plays. Trace the lit line with your finger.",
            responseMode: "pointing",
            supports: ["trace-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a straight craft stick, a wavy yarn piece, and a zigzag pipe cleaner one at a time. Name each line while guiding the learner's fingers along it; observe grasping and tracing.",
            responseMode: "manipulation",
            supports: ["stick, yarn, and pipe-cleaner line kit", "hand-under-hand tracing guidance"],
          },
        },
      },
    },
    {
      id: "art-k2-inst-02",
      title: "Warm colors, cool colors",
      skillId: "ncas.arts.k2.respond.connect",
      type: "narration",
      phase: "instruction",
      prompt:
        "Colors come in two families. The WARM family — red, orange, yellow — feels like sunshine, campfires, and cocoa. The COOL family — blue, green, purple — feels like water, ice, and shady grass. Look at the color wheel: warm on one side, cool on the other. Artists pick a family to give their art a feeling.",
      difficulty: "intro",
      assetRefs: ["img-color-wheel", "img-warm-swirl", "img-cool-waves"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Two color families. Warm: red, orange, yellow. Cool: blue, green, purple. Point to the warm side of the wheel. Say: warm.",
            responseMode: "single_word",
            supports: ["wheel halves highlighted one at a time", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The warm side of the wheel glows with a little sun symbol; the cool side glows with a snowflake. Tap each side as its symbol appears.",
            responseMode: "pointing",
            supports: ["sun and snowflake symbols on the wheel", "tap-along highlighting"],
          },
        },
      },
    },
    {
      id: "art-k2-inst-03",
      title: "How to look at art and share it",
      skillId: "ncas.arts.k2.present.share",
      type: "narration",
      phase: "instruction",
      prompt:
        "At an art show, we do two jobs. Job one, LOOKING: stand still, let your eyes walk around the picture, and ask — what do I see? how does it feel? Job two, SHARING your own work: hold it up high, say its name, and tell one thing about the colors or lines you chose. Look at the gallery wall: three artworks, three proud artists.",
      difficulty: "intro",
      assetRefs: ["img-gallery-wall"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Two jobs at the art show. Look with quiet eyes. Then hold your art up and say its name — one word is a fine name.",
            responseMode: "single_word",
            supports: ["jobs taught one at a time", "single-word artwork name accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the three artworks light up one at a time on the gallery wall. Point to the one your eyes like most.",
            responseMode: "pointing",
            supports: ["one artwork highlighted at a time", "point-to-choose response"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "art-k2-guided-01",
      title: "Find the lightning line",
      skillId: "ncas.arts.k2.create.draft",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's hunt lines together. One of these lines jumps up and down with sharp points, like lightning. Tap the ZIGZAG line.",
      difficulty: "intro",
      assetRefs: ["img-line-kinds"],
      choices: [
        { id: "zigzag", label: "The zigzag line", correct: true },
        { id: "wavy", label: "The wavy line", correct: false },
        { id: "dotted", label: "The dotted line", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the zigzag.",
            responseMode: "pointing",
            supports: ["line names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the line with sharp points, like the lightning picture.",
            responseMode: "pointing",
            supports: ["lightning picture cue beside the prompt", "large tap targets on each line"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out the wavy yarn, the zigzag pipe cleaner, and the straight stick. Say zigzag while making a lightning gesture; observe which piece the learner grasps or touches.",
            responseMode: "manipulation",
            supports: ["real line objects (yarn, pipe cleaner, stick)", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "art-k2-guided-02",
      title: "Who is in the warm family?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's check the color wheel together. Which three colors belong to the WARM family — the sunshine-and-campfire side?",
      difficulty: "core",
      assetRefs: ["img-color-wheel"],
      choices: [
        { id: "warm", label: "Red, orange, and yellow", correct: true },
        { id: "cool", label: "Blue, green, and purple", correct: false },
        { id: "neutral", label: "Black, white, and gray", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the color-card set that belongs with the little sun symbol.",
            responseMode: "selection",
            supports: ["color swatch cards replace text choices", "sun symbol as the warm cue"],
          },
        },
      },
    },
    {
      id: "art-k2-guided-03",
      title: "Match the art to its feeling",
      skillId: "ncas.arts.k2.respond.connect",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Two artworks, two feelings. Drag the warm swirl painting to the COZY mat, and drag the cool waves painting to the CALM mat.",
      difficulty: "core",
      assetRefs: ["img-warm-swirl", "img-cool-waves"],
      choices: [
        { id: "swirl", label: "The warm swirl painting", value: "mat-cozy" },
        { id: "waves", label: "The cool waves painting", value: "mat-calm" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each painting to its feeling mat. Mats say their word when you touch them.",
            responseMode: "manipulation",
            supports: ["mats speak their feeling word on touch", "one painting offered at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each painting to its symbol mat: the cozy blanket symbol or the calm still-water symbol.",
            responseMode: "manipulation",
            supports: ["feeling symbols replace word labels", "snap-to-mat assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a warm fuzzy blanket square and a smooth cool stone. Let the learner hold each one, then place each object into its basket together, naming cozy and calm as you go.",
            responseMode: "manipulation",
            supports: ["fuzzy blanket square and smooth stone", "hand-over-hand basket sorting"],
          },
        },
      },
    },
    {
      id: "art-k2-guided-04",
      title: "The pointy roof shape",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the shape town. An artist built that house from shapes. Which shape makes the pointy roof?",
      difficulty: "core",
      assetRefs: ["img-shape-town"],
      choices: [
        { id: "triangle", label: "A triangle — three sides and a point at the top", correct: true },
        { id: "circle", label: "A circle — it rolls away and has no point", correct: false },
        { id: "square", label: "A square — flat on top like a table", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "art-k2-form-01",
      title: "Check: the water line",
      skillId: "ncas.arts.k2.create.draft",
      type: "tap",
      phase: "formative_check",
      prompt: "On your own now. One line flows up and down gently, like water. Tap the WAVY line.",
      difficulty: "core",
      assetRefs: ["img-line-kinds"],
      choices: [
        { id: "wavy", label: "The wavy line", correct: true },
        { id: "straight", label: "The straight line", correct: false },
        { id: "zigzag", label: "The zigzag line", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the wavy line.",
            responseMode: "pointing",
            supports: ["line names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the line that moves like the water picture.",
            responseMode: "pointing",
            supports: ["water picture cue beside the prompt", "large tap targets on each line"],
          },
        },
      },
    },
    {
      id: "art-k2-form-02",
      title: "Check: paint a hot summer day",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "An artist wants her painting to feel like a hot summer day at noon. Which colors should fill her page?",
      difficulty: "core",
      assetRefs: ["img-color-wheel"],
      choices: [
        { id: "warm", label: "Warm reds, oranges, and yellows", correct: true },
        { id: "cool", label: "Cool blues and greens, like snow shadows", correct: false },
        { id: "none", label: "No colors — leave the page plain white", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k2-form-03",
      title: "Check: how do the cool waves feel?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Look at the cool waves artwork — blue, green, and purple lines flowing across the page. Which word best tells how it feels?",
      difficulty: "core",
      assetRefs: ["img-cool-waves"],
      choices: [
        { id: "calm", label: "Calm, like floating in a quiet pool", correct: true },
        { id: "hot", label: "Hot, like sitting by a campfire", correct: false },
        { id: "loud", label: "Loud, like a drum parade", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the feeling symbol that matches the cool waves artwork.",
            responseMode: "selection",
            supports: ["feeling symbols (still water, fire, drum) replace text", "artwork stays on screen while choosing"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "art-k2-reteach-01",
      title: "Reteach: draw the lines in the air",
      skillId: "ncas.arts.k2.create.draft",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn the lines with our whole arm this time. Reach up TALL and slide straight down — straight line. Now sway your arm side to side like seaweed — wavy line. Now make sharp elbows, point up, point down — zigzag! Now poke the air gently — dot, dot, dot. Your arm just drew every line in the chart.",
      difficulty: "intro",
      assetRefs: ["img-line-kinds"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Draw lines in the air with me. Straight down. Sway wavy. Sharp zigzag. Poke dots.",
            responseMode: "gesture",
            supports: ["one arm motion modeled at a time", "no words required — motion is the answer"],
          },
          NON_VERBAL: {
            prompt: "Copy the arm moves on screen: straight slide, wavy sway, zigzag elbows, dot pokes.",
            responseMode: "gesture",
            supports: ["slow-motion model video loop", "motion copying accepted as the response"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: move the learner's arm gently through each line shape — straight slide, wavy sway, zigzag, dots — naming each one. Then pause and observe any self-started motion.",
            responseMode: "gesture",
            supports: ["hand-over-hand air drawing", "pause-and-wait for self-started motion"],
          },
        },
      },
    },
    {
      id: "art-k2-reteach-02",
      title: "Reteach: the cocoa test for colors",
      skillId: "ncas.arts.k2.respond.connect",
      type: "narration",
      phase: "reteach",
      prompt:
        "Mixed up about warm and cool? Try the cocoa test. Imagine holding a mug of hot cocoa — that toasty feeling is what RED, ORANGE, and YELLOW carry. Now imagine splashing in a cold stream — that brrr feeling is what BLUE, GREEN, and PURPLE carry. When you see a color, ask: cocoa or cold stream? That's its family.",
      difficulty: "intro",
      assetRefs: ["img-color-wheel"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cocoa colors: red, orange, yellow. Cold-stream colors: blue, green, purple. Point to the cocoa side of the wheel.",
            responseMode: "pointing",
            supports: ["cocoa mug and stream pictures on the wheel", "point response with one-word echo optional"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "art-k2-ind-01",
      title: "Draw a storm with lines",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Draw a storm picture using ZIGZAG lightning lines — and at least one other kind of line from the chart, like wavy rain-wind or dotted raindrops.",
      difficulty: "core",
      assetRefs: ["img-line-kinds"],
      rubric: {
        criteria: [
          {
            id: "zigzag-used",
            description: "Uses zigzag lines deliberately for the lightning",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No zigzag present; marks are undifferentiated." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes a zigzag after a model or hand-over-hand start.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws clear zigzag lightning independently and can point to it.",
              },
            ],
          },
          {
            id: "second-line-kind",
            description: "Includes at least one more line kind from the chart",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Only one kind of mark appears in the picture." },
              {
                score: 2,
                label: "Developing",
                descriptor: "A second line kind appears but the child cannot name it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "A second line kind appears AND the child names it (wavy, dotted, straight).",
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
              "Build your storm with line stickers: drag zigzag lightning onto the sky, then add wavy or dotted rain.",
            responseMode: "manipulation",
            supports: ["line-sticker palette replaces freehand drawing", "storm background canvas"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer zigzag pipe cleaners and wavy yarn on a felt sky. Invite the learner to grasp and place the pieces; photograph the felt storm as the work sample.",
            responseMode: "manipulation",
            supports: ["pipe-cleaner and yarn storm kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "art-k2-ind-02",
      title: "Shape hunt: find the sun",
      skillId: "ncas.arts.k2.create.draft",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Shape hunt in the shape town, all by yourself! The sun is hiding in plain sight. Tap the shape the artist used for the sun.",
      difficulty: "core",
      assetRefs: ["img-shape-town"],
      choices: [
        { id: "circle-sun", label: "The circle in the sky", correct: true },
        { id: "triangle-roof", label: "The triangle roof", correct: false },
        { id: "square-window", label: "The square window", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the sun. Tap its shape. Say: circle.",
            responseMode: "pointing",
            supports: ["shape names spoken on touch", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap the round shape up in the sky of the shape town.",
            responseMode: "pointing",
            supports: ["shapes outline on hover", "large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner a foam circle, triangle, and square. Point to the sun in the picture and hold out your hand; observe whether the learner gives or touches the circle.",
            responseMode: "manipulation",
            supports: ["foam shape kit", "match-to-picture give routine"],
          },
        },
      },
    },
    {
      id: "art-k2-ind-03",
      title: "Crayons for a calm sea",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You are starting an under-the-sea drawing and you want it to feel cool and calm. Which crayons do you pull out of the box?",
      difficulty: "core",
      choices: [
        { id: "cool-fam", label: "Blues and greens — the cool family", correct: true },
        { id: "warm-fam", label: "Reds and oranges — the fire family", correct: false },
        { id: "black-only", label: "Only black, to make the sea scary", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k2-ind-04",
      title: "Sort the lines by feeling",
      skillId: "ncas.arts.k2.respond.connect",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Lines carry feelings too! Drag each line card to its mat: put the wavy and straight lines on the CALM mat, and the zigzag and dotted lines on the JUMPY mat.",
      difficulty: "stretch",
      assetRefs: ["img-line-kinds"],
      choices: [
        { id: "wavy-card", label: "Wavy line card", value: "mat-calm-lines" },
        { id: "straight-card", label: "Straight line card", value: "mat-calm-lines" },
        { id: "zigzag-card", label: "Zigzag line card", value: "mat-jumpy-lines" },
        { id: "dotted-card", label: "Dotted line card", value: "mat-jumpy-lines" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each line card to a mat: calm or jumpy. Mats say their word when touched.",
            responseMode: "manipulation",
            supports: ["mats speak their feeling word on touch", "one line card offered at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each line card to its symbol mat: the sleeping face for calm, the jumping star for jumpy.",
            responseMode: "manipulation",
            supports: ["feeling symbols replace word labels", "snap-to-mat assistance"],
          },
        },
      },
    },
    {
      id: "art-k2-ind-05",
      title: "Tell how the warm swirl feels",
      skillId: "ncas.arts.k2.respond.connect",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Look closely at the warm swirl artwork. Tell me how it makes you feel, and name one color the artist used.",
      freeForm: true,
      difficulty: "core",
      assetRefs: ["img-warm-swirl"],
      rubric: {
        criteria: [
          {
            id: "feeling-word",
            description: "Offers a feeling the artwork gives them",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No feeling offered, even with a feeling-word bank." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks a feeling from the word bank when prompted.",
              },
              { score: 3, label: "Secure", descriptor: "Offers their own feeling word unprompted." },
            ],
          },
          {
            id: "color-evidence",
            description: "Names a color from the artwork as evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no color, or a color not in the artwork." },
              { score: 2, label: "Developing", descriptor: "Names one color with a point or prompt." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a color AND links it to the feeling (orange feels cozy).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the swirl. Say one feeling word, or point to a card: cozy, calm, jumpy.",
            responseMode: "single_word",
            supports: ["feeling-word picture cards", "single-word answer accepted"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "art-k2-trans-01",
      title: "The storybook cover",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At storytime, the teacher holds up a book. Its cover is deep dark blue with one tiny yellow star. Before she reads a word — how might this story feel?",
      difficulty: "stretch",
      choices: [
        { id: "quiet-night", label: "Quiet and sleepy, like nighttime", correct: true },
        { id: "party", label: "Loud and silly, like a birthday party", correct: false },
        { id: "no-feel", label: "Covers cannot make feelings — only words can", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k2-trans-02",
      title: "Share your park treasure",
      skillId: "ncas.arts.k2.present.share",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the park you made a beautiful leaf rubbing with wavy vein lines. Sharing works outside school too! What is a good way to share it with your family at home?",
      difficulty: "stretch",
      choices: [
        { id: "show-tell", label: "Hold it up, say its name, and tell how you made it", correct: true },
        { id: "hide", label: "Hide it under your bed so it stays a secret", correct: false },
        { id: "school-only", label: "Tell them art sharing is only allowed at school", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "You made a leaf rubbing at the park. Tap the picture that shows a good way to share it at home.",
            responseMode: "selection",
            supports: ["picture scenes replace text choices", "show-and-point sharing modeled in the correct picture"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "art-k2-summ-01",
      title: "Paint the weather with a color family",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      phase: "summative",
      prompt:
        "Art-show project! Choose your weather: a blazing sunny day or a gentle rainy day. Draw it using the matching color family — warm for sunny, cool for rainy — and at least TWO kinds of lines from the chart.",
      difficulty: "stretch",
      assetRefs: ["img-line-kinds", "img-color-wheel"],
      rubric: {
        criteria: [
          {
            id: "family-matches-mood",
            description: "Color family matches the chosen weather mood",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Colors are picked at random; no family dominates.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mostly the matching family with a few stray colors.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The matching family clearly dominates and the child names it.",
              },
            ],
          },
          {
            id: "two-line-kinds",
            description: "Uses at least two nameable line kinds",
            levels: [
              { score: 1, label: "Emerging", descriptor: "One undifferentiated mark type throughout." },
              { score: 2, label: "Developing", descriptor: "Two line kinds appear; child names one." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Two or more line kinds appear and the child names both.",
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
              "Choose the sun canvas or the rain canvas. Build your weather with the matching color-family stickers and two kinds of line stickers.",
            responseMode: "manipulation",
            supports: ["color-family sticker palettes", "line-sticker set with snap placement"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer warm-colored felt pieces with the sun board and cool-colored pieces with the rain board. Observe which board the learner engages, guide placing pieces, and photograph the result as the work sample.",
            responseMode: "manipulation",
            supports: ["warm and cool felt weather boards", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "art-k2-summ-02",
      title: "Pick art for the naptime corner",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "The teacher wants one artwork for the naptime corner, where kids go to rest. Look at both paintings and think about color families. Which one belongs there?",
      difficulty: "stretch",
      assetRefs: ["img-warm-swirl", "img-cool-waves"],
      choices: [
        {
          id: "cool-pick",
          label: "The cool blue waves, because cool colors feel calm and resty",
          correct: true,
        },
        {
          id: "warm-pick",
          label: "The warm swirl, because hot fire colors are best for sleeping",
          correct: false,
        },
        {
          id: "neither",
          label: "Neither — art never changes how a room feels",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "mood-match",
            description: "Matches a color family to a purpose (rest)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks by favorite color with no link to resting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the cool artwork after re-hearing the cocoa test.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the cool artwork immediately for the naptime purpose.",
              },
            ],
          },
          {
            id: "reason-language",
            description: "Uses color-family language in the reason (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or repeats the choice." },
              { score: 2, label: "Developing", descriptor: "Says it looks calm without naming the family." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the cool family (or its colors) as the reason it feels calm.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the painting that belongs next to the sleeping-face symbol in the naptime corner.",
            responseMode: "selection",
            supports: ["sleeping-face symbol as the purpose cue", "both artworks shown as large tap targets"],
          },
        },
      },
    },
    {
      id: "art-k2-summ-03",
      title: "Your moment at the art show",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "summative",
      prompt:
        "It's the class art show and your weather picture hangs on the gallery wall! Share it like a real artist: say its name, name the color family you chose, and point out one line you used.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-gallery-wall"],
      rubric: {
        criteria: [
          {
            id: "names-artwork",
            description: "Presents the work with a name or title",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shows the work silently, even with a stem." },
              { score: 2, label: "Developing", descriptor: "Gives a name using the sentence stem." },
              { score: 3, label: "Secure", descriptor: "Announces a name for the work unprompted." },
            ],
          },
          {
            id: "element-talk",
            description: "Talks about their choices using element words (color family, line kind)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Uses no element words, even when asked about colors.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names either the color family or a line kind, with prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the color family AND a line kind they chose.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Your picture is on the wall! Say one word for it, then point to your favorite line in it.",
            responseMode: "single_word",
            supports: ["one-word-plus-point share accepted", "tutor voices the full sentence around the learner's word"],
          },
        },
      },
    },
  ],
};

export const creativeArtsK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncas.arts.k2.create.draft",
    "ncas.arts.k2.respond.connect",
    "ncas.arts.k2.present.share",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with the second-semester elements-of-art sequence continuing creative-arts-k-fall-2026 — kinds of lines and their feelings, shapes as building blocks, warm and cool color families and mood, responding to artworks, and presenting at the class art show — instruction through summative evidence with explicit five-level adaptations, authored low-communication variants, rubrics for drawing, responding, and sharing evidence, and six checksum-verified inline-SVG assets.",
});

/**
 * Starter content pack for Muse (Creative Arts & Expression, K–2).
 *
 * Complete authored instructional sequence anchored on the
 * `ncas-creative-arts-k2` skill graph (NCAS Create → Present → Respond →
 * Connect arc). The arc walks kindergartners through one full creative
 * cycle: imagining ideas with "what if" sparks, drafting a first version
 * with lines and shapes, revising after looking again, responding to the
 * feelings colors carry, and sharing finished work with an audience —
 * direct instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const IDEA_CLOUD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 150'><circle cx='36' cy='134' r='6' fill='#dce9f6' stroke='#8ab'/><circle cx='52' cy='118' r='10' fill='#dce9f6' stroke='#8ab'/><path d='M40 80 Q30 58 52 52 Q56 30 82 34 Q94 18 116 26 Q140 20 148 40 Q172 42 168 66 Q182 82 164 94 Q160 112 136 108 Q120 122 100 112 Q72 120 62 104 Q42 100 40 80 Z' fill='#eef5fc' stroke='#8ab' stroke-width='2'/><polygon points='84,52 88,62 99,62 90,69 93,80 84,73 75,80 78,69 69,62 80,62' fill='#fc3' stroke='#c90'/><g><circle cx='124' cy='58' r='6' fill='#f6a'/><circle cx='131' cy='65' r='6' fill='#f6a'/><circle cx='124' cy='72' r='6' fill='#f6a'/><circle cx='117' cy='65' r='6' fill='#f6a'/><circle cx='124' cy='65' r='4' fill='#fc3'/><line x1='124' y1='78' x2='124' y2='92' stroke='#3a3' stroke-width='2'/></g><g><rect x='84' y='84' width='14' height='22' rx='6' fill='#c44' stroke='#822'/><polygon points='84,106 80,114 88,110' fill='#f80'/><polygon points='98,106 102,114 94,110' fill='#f80'/><circle cx='91' cy='92' r='3' fill='#cef'/></g></svg>`;
const LINE_SAMPLER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 130'><line x1='20' y1='25' x2='180' y2='25' stroke='#333' stroke-width='4'/><polyline points='20,55 46,40 72,55 98,40 124,55 150,40 176,55' fill='none' stroke='#d33' stroke-width='4'/><path d='M20 85 Q40 70 60 85 Q80 100 100 85 Q120 70 140 85 Q160 100 180 85' fill='none' stroke='#36c' stroke-width='4'/><line x1='20' y1='115' x2='180' y2='115' stroke='#3a3' stroke-width='4' stroke-dasharray='2 12' stroke-linecap='round'/></svg>`;
const COLOR_WHEEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'><g stroke='#fff' stroke-width='2'><path d='M60 60 L110 60 A50 50 0 0 1 85 103.3 Z' fill='#e33'/><path d='M60 60 L85 103.3 A50 50 0 0 1 35 103.3 Z' fill='#f80'/><path d='M60 60 L35 103.3 A50 50 0 0 1 10 60 Z' fill='#fc3'/><path d='M60 60 L10 60 A50 50 0 0 1 35 16.7 Z' fill='#3a3'/><path d='M60 60 L35 16.7 A50 50 0 0 1 85 16.7 Z' fill='#36c'/><path d='M60 60 L85 16.7 A50 50 0 0 1 110 60 Z' fill='#93c'/></g><circle cx='60' cy='60' r='10' fill='#fff' stroke='#999'/></svg>`;
const SHAPE_CAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 160'><ellipse cx='80' cy='118' rx='42' ry='28' fill='#f9b' stroke='#c58'/><circle cx='80' cy='62' r='34' fill='#fac' stroke='#c58' stroke-width='2'/><polygon points='52,40 44,10 70,26' fill='#fac' stroke='#c58' stroke-width='2'/><polygon points='108,40 116,10 90,26' fill='#fac' stroke='#c58' stroke-width='2'/><circle cx='68' cy='56' r='4' fill='#333'/><circle cx='92' cy='56' r='4' fill='#333'/><polygon points='80,66 74,74 86,74' fill='#e57'/><line x1='58' y1='72' x2='34' y2='66' stroke='#c58' stroke-width='2'/><line x1='58' y1='78' x2='34' y2='80' stroke='#c58' stroke-width='2'/><line x1='102' y1='72' x2='126' y2='66' stroke='#c58' stroke-width='2'/><line x1='102' y1='78' x2='126' y2='80' stroke='#c58' stroke-width='2'/><path d='M120 122 Q146 112 142 88' fill='none' stroke='#c58' stroke-width='6' stroke-linecap='round'/></svg>`;
const SUNNY_RAINY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><rect x='4' y='4' width='112' height='122' fill='#fffbe6' stroke='#a80' stroke-width='4'/><circle cx='60' cy='42' r='18' fill='#fc3' stroke='#e90'/><g stroke='#fc3' stroke-width='3'><line x1='60' y1='14' x2='60' y2='22'/><line x1='60' y1='62' x2='60' y2='70'/><line x1='32' y1='42' x2='40' y2='42'/><line x1='80' y1='42' x2='88' y2='42'/><line x1='40' y1='22' x2='46' y2='28'/><line x1='80' y1='56' x2='74' y2='50'/><line x1='40' y1='62' x2='46' y2='56'/><line x1='80' y1='28' x2='74' y2='34'/></g><path d='M4 106 Q40 86 70 100 Q96 110 116 100 L116 126 L4 126 Z' fill='#7c5' stroke='#490'/><rect x='124' y='4' width='112' height='122' fill='#eef2f7' stroke='#568' stroke-width='4'/><path d='M142 52 Q140 36 156 34 Q160 20 178 24 Q196 20 198 36 Q212 40 206 54 Q198 64 184 60 Q170 68 158 60 Q144 62 142 52 Z' fill='#9ab' stroke='#678'/><g stroke='#48c' stroke-width='3' stroke-linecap='round'><line x1='152' y1='72' x2='148' y2='86'/><line x1='168' y1='72' x2='164' y2='86'/><line x1='184' y1='72' x2='180' y2='86'/><line x1='200' y1='72' x2='196' y2='86'/><line x1='160' y1='94' x2='156' y2='108'/><line x1='176' y1='94' x2='172' y2='108'/><line x1='192' y1='94' x2='188' y2='108'/></g></svg>`;
const GALLERY_WALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'><rect x='0' y='0' width='240' height='150' fill='#f7f3ec'/><rect x='28' y='20' width='72' height='56' fill='#fff' stroke='#a63' stroke-width='6'/><circle cx='64' cy='40' r='12' fill='#fc3' stroke='#e90'/><path d='M34 70 Q54 56 70 66 Q84 72 94 66 L94 70 Z' fill='#7c5'/><rect x='140' y='20' width='72' height='56' fill='#fff' stroke='#36a' stroke-width='6'/><circle cx='176' cy='42' r='14' fill='#fac' stroke='#c58'/><polygon points='165,32 160,18 172,25' fill='#fac' stroke='#c58'/><polygon points='187,32 192,18 180,25' fill='#fac' stroke='#c58'/><g stroke='#555' fill='none' stroke-width='3'><circle cx='70' cy='102' r='9' fill='#fda'/><line x1='70' y1='111' x2='70' y2='134'/><line x1='70' y1='118' x2='58' y2='126'/><line x1='70' y1='118' x2='82' y2='126'/><line x1='70' y1='134' x2='62' y2='146'/><line x1='70' y1='134' x2='78' y2='146'/></g><g stroke='#555' fill='none' stroke-width='3'><circle cx='170' cy='106' r='8' fill='#fda'/><line x1='170' y1='114' x2='170' y2='134'/><line x1='170' y1='120' x2='159' y2='114'/><line x1='170' y1='120' x2='181' y2='114'/><line x1='170' y1='134' x2='163' y2='146'/><line x1='170' y1='134' x2='177' y2='146'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "muse-creative-arts-k2-starter",
  title: "Muse — Creative Arts K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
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
        "Full spoken and written prompts with art cards, a color wheel, and line samplers on screen; learners respond by drawing, selecting, speaking, or dragging without additional scaffolds.",
      supports: ["read-aloud prompt audio", "art exemplar beside every making task"],
      responseModes: ["drawing", "selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Creative tasks are chunked into one step at a time with a modeled example before each making or responding item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["step-by-step modeled art example", "reduced choice sets", "extra thinking time"],
      responseModes: ["drawing", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Talking about art accepts a single word ('happy', 'wavy', 'draft') or a touch; prompts are re-authored to ask for one word, a point, or a mark instead of a sentence.",
      supports: ["single-word answer stems", "feeling and art-word picture cards"],
      responseModes: ["single_word", "pointing", "drawing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: learners tap the artwork, drag colors and stickers, and show feelings with picture-symbol cards; making evidence comes from marks and placements, never from talking.",
      supports: ["sticker and stamp palettes beside the canvas", "feeling-symbol answer cards"],
      responseModes: ["drawing", "manipulation", "selection", "pointing"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real art materials and joint attention: the facilitator offers crayons, textured papers, yarn lines, and foam shapes the learner grasps, moves, and marks with; creating and responding evidence is observed from the learner's reaching, mark-making, and material choices rather than symbol selection.",
      supports: ["real crayon, yarn, and textured-paper kit", "facilitator co-creation script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-idea-cloud",
      kind: "inline_svg",
      src: IDEA_CLOUD_SVG,
      alt: "A big thought bubble holding three sketch ideas: a yellow star, a pink flower, and a red rocket blasting off.",
    },
    {
      id: "img-line-sampler",
      kind: "inline_svg",
      src: LINE_SAMPLER_SVG,
      alt: "Four kinds of art lines stacked on a card: a straight black line, a red zigzag line, a blue wavy line, and a green dotted line.",
    },
    {
      id: "img-color-wheel",
      kind: "inline_svg",
      src: COLOR_WHEEL_SVG,
      alt: "A color wheel with six slices: red, orange, and yellow on one side, and green, blue, and purple on the other.",
    },
    {
      id: "img-shape-cat",
      kind: "inline_svg",
      src: SHAPE_CAT_SVG,
      alt: "A pink cat built from simple shapes: a circle head, two triangle ears, a triangle nose, whisker lines, an oval body, and a curved tail.",
    },
    {
      id: "img-sunny-rainy-cards",
      kind: "inline_svg",
      src: SUNNY_RAINY_SVG,
      alt: "Two framed paintings side by side: on the left, a bright yellow sun over a green hill; on the right, a gray rain cloud with blue rain falling.",
    },
    {
      id: "img-gallery-wall",
      kind: "inline_svg",
      src: GALLERY_WALL_SVG,
      alt: "An art show wall with two framed pictures — a sunny hill and a shape cat — and two people standing below, looking at the art.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "muse-k-inst-01",
      title: "Where ideas come from",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every artwork starts as an idea in your imagination. Artists catch ideas with a magic question: WHAT IF? Watch me catch one: what if a rocket were made of strawberries? Ping — there it is in my thought bubble! What if a flower could sing? Another idea! You don't need to wait for ideas. Ask 'what if', mix two things together, and your thought bubble fills up.",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Ideas live in your head. Star. Flower. Rocket. Point to the idea you like best in the thought bubble.",
            responseMode: "pointing",
            supports: ["each idea sketch highlights as it is named", "one-word idea labels spoken aloud"],
          },
          NON_VERBAL: {
            prompt:
              "The star, the flower, and the rocket light up one at a time while the idea words play. Tap the idea that lights up.",
            responseMode: "pointing",
            supports: ["tap-along idea highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a basket of idea-spark objects — a feather, a shiny pom-pom, a toy rocket. Let the learner grasp and explore each one while you wonder aloud 'what if...'. Watch which object the learner returns to; that is today's idea.",
            responseMode: "manipulation",
            supports: ["idea-spark object basket", "facilitator wonder-aloud script"],
          },
        },
      },
    },
    {
      id: "muse-k-inst-02",
      title: "A first try is called a draft",
      skillId: "ncas.arts.k2.create.draft",
      type: "narration",
      phase: "instruction",
      prompt:
        "When artists make their idea for the first time, it's called a DRAFT — a first try that doesn't need to be perfect. Watch me draft a cat from lines and shapes: a circle for the head, two triangles for the ears, wavy lines for whiskers, and a curvy line for the tail. See? Lines and shapes are an artist's building blocks, and a wobbly line is still a great line in a draft!",
      difficulty: "intro",
      assetRefs: ["img-shape-cat", "img-line-sampler"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "First try = draft. Circle head. Triangle ears. Wavy whiskers. Point to each part of the cat as it is named.",
            responseMode: "pointing",
            supports: ["cat parts highlight one at a time", "shape names spoken and printed"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the cat get built shape by shape. Tap each shape as it snaps onto the cat.",
            responseMode: "pointing",
            supports: ["tap-along shape building", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a foam circle and two foam triangles. Build the cat's face together on the table — head first, then ears — guiding hand-under-hand as the screen builds the same cat.",
            responseMode: "manipulation",
            supports: ["foam shape building kit", "hand-under-hand co-creation"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "muse-k-guided-01",
      title: "Catch the imagined idea",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's catch an idea together with the 'what if' trick. We want to draw a brand-new make-believe pet. Which idea comes from imagination?",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      choices: [
        { id: "wings", label: "A turtle with butterfly wings", correct: true },
        { id: "copy", label: "Copying a friend's picture line by line", correct: false },
        { id: "wait", label: "Waiting for someone to say what to draw", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which one is make-believe? Tap it.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "muse-k-guided-02",
      title: "Find the shape in the cat",
      skillId: "ncas.arts.k2.create.draft",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Look at our shape cat draft together. Every part is a line or a shape. Tap the shape the artist used for the cat's EARS.",
      difficulty: "intro",
      assetRefs: ["img-shape-cat"],
      choices: [
        { id: "triangle", label: "A triangle", correct: true },
        { id: "circle", label: "A circle", correct: false },
        { id: "square", label: "A square", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The ears. What shape? Say it or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "shapes named aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the cat's ear, then tap the same shape in the answer row.",
            responseMode: "pointing",
            supports: ["ear outline pulses as a hint", "large shape answer targets"],
          },
        },
      },
    },
    {
      id: "muse-k-guided-03",
      title: "Name that line",
      skillId: "ncas.arts.k2.create.draft",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Artists choose lines the way cooks choose ingredients. Let's sort them together — drag each line to its name: the zigzag like lightning, the wavy like water, and the dotted like falling rain.",
      difficulty: "core",
      assetRefs: ["img-line-sampler"],
      choices: [
        { id: "zigzag", label: "Zigzag line", value: "zone-zigzag" },
        { id: "wavy", label: "Wavy line", value: "zone-wavy" },
        { id: "dotted", label: "Dotted line", value: "zone-dotted" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each line card onto the picture that matches it: lightning, water, or rain.",
            responseMode: "manipulation",
            supports: ["picture zones replace word labels", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bend three pieces of yarn into a zigzag, a wave, and a dotted trail of pom-poms on the table. Guide the learner's finger to trace each one while you name it; invite the learner to pick one line to keep.",
            responseMode: "manipulation",
            supports: ["yarn and pom-pom line kit", "trace-the-line co-engagement"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "muse-k-form-01",
      title: "Check: what sunny colors say",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. Look at the painting with the big yellow sun over the green hill. What feeling do those bright, sunny colors usually give people?",
      difficulty: "core",
      assetRefs: ["img-sunny-rainy-cards"],
      choices: [
        { id: "happy", label: "Happy and warm", correct: true },
        { id: "angry", label: "Angry and grumpy", correct: false },
        { id: "scared", label: "Scared of the dark", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sunny painting. How does it feel? Say one word or tap a face.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "feeling-face answer cards"],
          },
          NON_VERBAL: {
            prompt: "Look at the sunny painting. Tap the face card that matches its feeling.",
            responseMode: "selection",
            supports: ["feeling-face symbol cards", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "muse-k-form-02",
      title: "Check: say the art word",
      skillId: "ncas.arts.k2.create.draft",
      type: "voice",
      phase: "formative_check",
      prompt:
        "An artist's first try has a special name — you learned it with the shape cat. Say the art word for a first try.",
      expectedAnswer: "draft|a draft|first draft",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "First try. Say the art word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "muse-k-form-03",
      title: "Check: what revising looks like",
      skillId: "ncas.arts.k2.create.revise",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Mia looked again at her flower drawing and wanted to make it stronger. REVISING means looking again and changing something. Tap what Mia should do to revise.",
      difficulty: "core",
      choices: [
        { id: "add", label: "Add a stem and leaves to her flower", correct: true },
        { id: "quit", label: "Throw the paper away and quit", correct: false },
        { id: "hide", label: "Hide the drawing under her desk", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the picture that shows Mia making her flower drawing better.",
            responseMode: "pointing",
            supports: ["picture choices with large targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "muse-k-reteach-01",
      title: "Reteach: the idea-mixing machine",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      phase: "reteach",
      prompt:
        "If 'what if' feels hard, here is a slower way — the idea-mixing machine. Step one: pick a color from the wheel. I pick purple. Step two: pick an animal you know. I pick... elephant. Step three: smoosh them together. A PURPLE ELEPHANT — that's an idea nobody else has! Color plus animal, animal plus place, food plus vehicle. Two things in, one new idea out. Let's crank the machine again: yellow... plus fish...",
      difficulty: "intro",
      assetRefs: ["img-color-wheel"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a color. Point. Pick an animal. Point. Mix! New idea!",
            responseMode: "pointing",
            supports: ["one machine step per screen", "color and animal picture menus"],
          },
          NON_VERBAL: {
            prompt: "Tap one color slice on the wheel, then tap one animal card. Watch them mix into a new idea picture.",
            responseMode: "selection",
            supports: ["two-tap idea mixer", "animated mixing feedback"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold out two crayons of different colors and let the learner grasp one; then hold out two animal toys and let the learner grasp one. Place the crayon and animal together in the learner's workspace and celebrate the mix aloud.",
            responseMode: "gesture",
            supports: ["crayon and animal-toy choice pairs", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "muse-k-reteach-02",
      title: "Reteach: revise one small thing",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Revising is not starting over — it's changing ONE small thing. Leo drew a rocket, but it looks like it's standing still. He wants it to look FAST. What one small thing could Leo ADD?",
      difficulty: "intro",
      choices: [
        { id: "flames", label: "Zooming flame lines behind the rocket", correct: true },
        { id: "restart", label: "Erase everything and start a new page", correct: false },
        { id: "nothing", label: "Nothing — a drawing can never change", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "muse-k-ind-01",
      title: "Draft your make-believe pet",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to be the artist! Draw a FIRST DRAFT of your own make-believe pet. Build it from shapes like the cat, and use at least two kinds of lines from the line card — maybe a zigzag back or wavy fur. Wobbly is welcome; it's a draft!",
      difficulty: "core",
      assetRefs: ["img-line-sampler", "img-shape-cat"],
      rubric: {
        criteria: [
          {
            id: "uses-lines-shapes",
            description: "Builds the drawing from intentional lines and shapes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Makes scribbles without distinguishable lines or shapes.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one clear shape or one kind of line; other marks are undifferentiated.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Combines at least one shape and two kinds of lines into the pet.",
              },
            ],
          },
          {
            id: "draft-mindset",
            description: "Works like a drafter: starts, keeps going, and finishes a first version",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Stops after a first mark or asks the adult to draw instead.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Completes the pet with encouragement to keep going after pauses.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently completes a recognizable first version of the imagined pet.",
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
              "Build your make-believe pet by dragging shape and line stickers onto the canvas — a body, a head, and two kinds of lines.",
            responseMode: "manipulation",
            supports: ["shape and line sticker palette", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a chunky crayon and two textured papers. Support the learner's hand only as needed to make marks; then add foam shapes the learner places to become the pet. Photograph the result as the draft.",
            responseMode: "manipulation",
            supports: ["chunky crayon and textured paper kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "muse-k-ind-02",
      title: "What rainy colors say",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself now: look at the painting with the gray cloud and the blue rain. Which feeling fits that painting best?",
      difficulty: "core",
      assetRefs: ["img-sunny-rainy-cards"],
      choices: [
        { id: "quiet", label: "Quiet and a little sad", correct: true },
        { id: "party", label: "Excited like a birthday party", correct: false },
        { id: "giggly", label: "Silly and giggly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rainy painting. How does it feel? One word or tap a face.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "feeling-face answer cards"],
          },
          NON_VERBAL: {
            prompt: "Look at the rainy painting. Tap the face card that matches its feeling.",
            responseMode: "selection",
            supports: ["feeling-face symbol cards", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "muse-k-ind-03",
      title: "Spot the make-believe idea",
      skillId: "ncas.arts.k2.create.imagine",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "You want an idea for an ocean artwork. Real things are all around; imagination mixes them into something new. Tap the MAKE-BELIEVE idea.",
      difficulty: "core",
      choices: [
        { id: "paints", label: "A whale that paints with its tail", correct: true },
        { id: "swims", label: "A whale swimming in the ocean", correct: false },
        { id: "floats", label: "A boat floating on the water", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the silly make-believe one.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "muse-k-ind-04",
      title: "Sort warm and cool colors",
      skillId: "ncas.arts.k2.respond.connect",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Artists pick colors for the feeling they carry. Warm colors feel like sunshine; cool colors feel like water. Drag each color from the wheel to its family: red and yellow to the WARM sun, blue and green to the COOL water.",
      difficulty: "core",
      assetRefs: ["img-color-wheel"],
      choices: [
        { id: "red", label: "Red", value: "zone-warm" },
        { id: "yellow", label: "Yellow", value: "zone-warm" },
        { id: "blue", label: "Blue", value: "zone-cool" },
        { id: "green", label: "Green", value: "zone-cool" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each color chip onto the sun or onto the water — where it feels like it belongs.",
            responseMode: "manipulation",
            supports: ["sun and water picture zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out red and yellow pom-poms beside a sun picture, and blue and green pom-poms beside a water picture, then mix them up. Invite the learner to place pom-poms back onto a picture; accept any purposeful placement and name its color family aloud.",
            responseMode: "manipulation",
            supports: ["colored pom-pom sorting kit", "sun and water sorting mats"],
          },
        },
      },
    },
    {
      id: "muse-k-ind-05",
      title: "Say a kind audience word",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Sharing art goes two ways: artists show, audiences cheer. Your friend just showed you their drawing. Say ONE kind word you could tell them about it.",
      expectedAnswer: "wow|nice|good|great|cool|pretty|beautiful|awesome|amazing|i like it",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Friend shows art. Say one kind word — like 'wow' or 'nice'.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "kind-word picture menu"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "muse-k-trans-01",
      title: "Idea hunt at snack time",
      skillId: "ncas.arts.k2.create.imagine",
      type: "voice",
      phase: "transfer",
      prompt:
        "Artists find ideas everywhere — even in the kitchen! Think about your snack or your dinner plate. Use the mixing trick on FOOD: tell me one art idea your food gives you, like 'a banana boat sailing on a milk river'.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "generates-idea",
            description: "Produces an art idea rather than only naming the food",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names a food ('banana') with no idea attached, even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States an idea after the adult offers a frame ('What could the banana become?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently states an idea that turns the food into something to make or draw.",
              },
            ],
          },
          {
            id: "imaginative-mixing",
            description: "Mixes the real food with something unexpected",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Describes the food exactly as it is." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Changes one small feature (a giant banana, a blue apple).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Combines the food with a different world, job, or creature (banana boat, broccoli forest).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at your snack. Say one word for what it could become — like 'boat' or 'moon'.",
            responseMode: "single_word",
            supports: ["single-word idea accepted", "become-something picture examples"],
          },
          NON_VERBAL: {
            prompt:
              "Look at your snack. Tap the picture card that shows what your snack could become: a boat, a moon, a hat, or a monster.",
            responseMode: "selection",
            supports: ["become-something picture cards", "facilitator confirms the chosen idea"],
          },
        },
      },
    },
    {
      id: "muse-k-trans-02",
      title: "Share your art at home",
      skillId: "ncas.arts.k2.present.share",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You made a painting at school and want to share it with your family at dinner — a brand-new audience! What is a good way to share it?",
      difficulty: "stretch",
      choices: [
        { id: "show", label: "Hold it up, say what you made, and answer questions", correct: true },
        { id: "hide", label: "Keep it folded up in your backpack", correct: false },
        { id: "crumple", label: "Crumple it up if nobody asks about it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "muse-k-summ-01",
      title: "Revise your pet for the art show",
      skillId: "ncas.arts.k2.create.revise",
      type: "draw",
      phase: "summative",
      prompt:
        "The art show is coming! Look at your make-believe pet draft one more time, then draw your BEST version. Revise it: add or change at least ONE thing to make it stronger — more details, a background, or a new kind of line.",
      difficulty: "stretch",
      assetRefs: ["img-line-sampler"],
      rubric: {
        criteria: [
          {
            id: "revision-evident",
            description: "The new version shows a deliberate change from the draft",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Redraws the same picture with no identifiable change, or starts an unrelated picture.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Adds or changes one element when the adult points back at the draft.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently adds or changes at least one element and can point to what changed.",
              },
            ],
          },
          {
            id: "craft-and-detail",
            description: "The revised work shows added care: details, background, or varied lines",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "The revised version has fewer or less controlled marks than the draft.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The revised version matches the draft's care with one added detail.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The revised version shows multiple details or a background beyond the draft.",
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
              "Your pet sticker picture comes back. Make it stronger: drag on at least one NEW sticker — a detail, a background, or a new line.",
            responseMode: "manipulation",
            supports: ["draft restored on canvas for comparison", "new-sticker palette highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bring back the learner's draft page and offer one new material — a different crayon color or one more foam shape. Invite the learner to add it to the work; photograph the before and after.",
            responseMode: "manipulation",
            supports: ["draft returned with one new material", "before-and-after photo pair for the portfolio"],
          },
        },
      },
    },
    {
      id: "muse-k-summ-02",
      title: "Present at the art show",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "summative",
      prompt:
        "Welcome to the art show — I'm your audience! Hold up your revised pet picture and present it: tell me what you made AND your favorite part of it.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-gallery-wall"],
      rubric: {
        criteria: [
          {
            id: "presentation-content",
            description: "Tells the audience what the work is and one thing about it",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shows the work silently or names it only after repeated prompts.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the work ('my pet') and adds one detail when asked a question.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names the work and shares a favorite part or how it was made.",
              },
            ],
          },
          {
            id: "audience-connection",
            description: "Faces and engages the audience while sharing",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Turns away or keeps the work hidden while speaking.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Holds the work visible for the audience with a reminder.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds the work up, looks toward the audience, and responds to one question.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hold up your picture. Say one word about it — its name or your favorite part.",
            responseMode: "single_word",
            supports: ["single-word presentation accepted", "sentence starter spoken by the tutor"],
          },
          NON_VERBAL: {
            prompt:
              "Hold up your picture for the audience, then point to your favorite part. Tap the star card when you are done presenting.",
            responseMode: "gesture",
            supports: ["point-to-favorite-part routine", "done-presenting star card"],
          },
        },
      },
    },
    {
      id: "muse-k-summ-03",
      title: "Talk like an art critic",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last stop at the art show: the sunny painting and the rainy painting hang side by side. Which sentence tells how an ARTIST used color to show a feeling?",
      difficulty: "stretch",
      assetRefs: ["img-sunny-rainy-cards"],
      choices: [
        {
          id: "color-feeling",
          label: "The bright sun colors make that painting feel happy",
          correct: true,
        },
        { id: "no-feelings", label: "Paintings never show any feelings", correct: false },
        { id: "bigger-wins", label: "The rainy painting is better because it is bigger", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "color-feeling-link",
            description: "Connects a color choice to the feeling it creates",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks an answer that ignores color or denies feeling in art.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the color-feeling sentence after hearing the choices read twice.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently picks the sentence linking bright color to a happy feeling.",
              },
            ],
          },
          {
            id: "critic-talk",
            description: "Says one more color-feeling sentence about the rainy painting (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Offers no statement about the rainy painting." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the rainy painting's feeling without mentioning its colors.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Links the gray and blue colors to a quiet or sad feeling in their own words.",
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
              "Tap the sunny painting. Then tap the feeling card that its colors make: happy face, sad face, or angry face.",
            responseMode: "selection",
            supports: ["two-tap painting-then-feeling routine", "feeling-face symbol cards"],
          },
        },
      },
    },
  ],
};

export const museStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncas.arts.k2.create.imagine",
    "ncas.arts.k2.create.draft",
    "ncas.arts.k2.create.revise",
    "ncas.arts.k2.present.share",
    "ncas.arts.k2.respond.connect",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete K-level creative-arts instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering all five ncas-creative-arts-k2 skills through one full Create-Present-Respond cycle, with explicit five-level adaptations, authored low-communication variants, rubrics for all drawing and free-form evidence, and six checksum-verified inline-SVG assets (idea cloud, line sampler, color wheel, shape cat, sunny/rainy art cards, gallery wall).",
});

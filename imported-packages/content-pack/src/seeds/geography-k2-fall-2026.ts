/**
 * Geography, K-2 band — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `ncge-geography-k2` — the SECOND-SEMESTER continuation of
 * `geography-k-fall-2026`. Where the first pack stayed close to home
 * (my room, my neighborhood, what a map is), this one zooms all the
 * way out: the seven continents and the ocean between them (NCGE
 * Standard 3), how faraway places like deserts, rainforests, and the
 * frozen south look and feel (Standard 4), and how families around
 * the world meet the same needs — homes, food, traditions — in
 * wonderfully different ways (Standard 10).
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const WORLD_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 145'><rect x='0' y='0' width='260' height='145' fill='#7fb3e6'/><path d='M18 22 q22 -14 46 -4 q14 6 6 18 q-10 14 -30 10 q-22 -4 -22 -24 z' fill='#e07b7b'/><path d='M52 62 q14 -4 18 10 q4 16 -6 30 q-8 10 -14 -4 q-6 -20 2 -36 z' fill='#f2c14e'/><path d='M112 26 q8 -10 20 -6 q8 4 2 12 q-10 10 -22 2 z' fill='#b58ad6'/><path d='M112 52 q16 -8 28 4 q8 10 2 24 q-6 16 -18 10 q-16 -8 -12 -38 z' fill='#3f9d4f'/><path d='M148 14 q34 -10 62 6 q18 12 8 28 q-12 18 -40 12 q-32 -6 -34 -30 q0 -10 4 -16 z' fill='#c96f4a'/><path d='M204 88 q14 -6 22 4 q6 8 -2 14 q-12 8 -22 0 q-8 -8 2 -18 z' fill='#e2a3c7'/><rect x='16' y='128' width='228' height='12' rx='6' fill='#f4f4f4'/></svg>`;
const DESERT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><rect x='0' y='0' width='160' height='100' fill='#fdeecb'/><circle cx='132' cy='22' r='13' fill='#f2c14e'/><path d='M0 78 q40 -22 80 0 q40 22 80 0 L160 100 L0 100 z' fill='#e8c17a'/><path d='M0 92 q50 -14 100 0 q30 8 60 0 L160 100 L0 100 z' fill='#d9a95f'/><rect x='38' y='48' width='8' height='34' rx='4' fill='#3f9d4f'/><rect x='26' y='52' width='7' height='14' rx='3.5' fill='#3f9d4f'/><rect x='26' y='60' width='14' height='7' rx='3.5' fill='#3f9d4f'/><rect x='50' y='44' width='7' height='14' rx='3.5' fill='#3f9d4f'/><rect x='43' y='52' width='14' height='7' rx='3.5' fill='#3f9d4f'/></svg>`;
const RAINFOREST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><rect x='0' y='0' width='160' height='100' fill='#dff0e2'/><line x1='22' y1='6' x2='16' y2='20' stroke='#2a7de1' stroke-width='2'/><line x1='58' y1='4' x2='52' y2='18' stroke='#2a7de1' stroke-width='2'/><line x1='96' y1='6' x2='90' y2='20' stroke='#2a7de1' stroke-width='2'/><line x1='134' y1='4' x2='128' y2='18' stroke='#2a7de1' stroke-width='2'/><rect x='34' y='52' width='9' height='42' fill='#7a4b21'/><circle cx='38' cy='42' r='20' fill='#2c8b4b'/><rect x='78' y='42' width='10' height='52' fill='#6b3f1d'/><circle cx='83' cy='32' r='24' fill='#1f9d55'/><rect x='122' y='56' width='8' height='38' fill='#7a4b21'/><circle cx='126' cy='46' r='18' fill='#3fae63'/><ellipse cx='20' cy='92' rx='16' ry='6' fill='#8fd0a1'/><ellipse cx='104' cy='95' rx='20' ry='5' fill='#8fd0a1'/></svg>`;
const HOMES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 125'><rect x='0' y='95' width='90' height='30' fill='#7fb3e6'/><rect x='14' y='50' width='54' height='30' fill='#d9a95f' stroke='#8a5a2b' stroke-width='2'/><polygon points='10,50 41,30 72,50' fill='#a1543a'/><line x1='22' y1='80' x2='22' y2='108' stroke='#8a5a2b' stroke-width='4'/><line x1='40' y1='80' x2='40' y2='110' stroke='#8a5a2b' stroke-width='4'/><line x1='58' y1='80' x2='58' y2='108' stroke='#8a5a2b' stroke-width='4'/><path d='M104 92 a30 30 0 0 1 60 0 z' fill='#efe6d8' stroke='#b0a48e' stroke-width='2'/><path d='M114 92 a20 22 0 0 1 40 0' fill='none' stroke='#b0a48e' stroke-width='2'/><rect x='128' y='72' width='12' height='20' fill='#8a5a2b'/><rect x='96' y='92' width='76' height='6' fill='#c9bda6'/><rect x='192' y='18' width='52' height='92' fill='#9aa7b8' stroke='#6b7686' stroke-width='2'/><rect x='199' y='26' width='10' height='10' fill='#ffe08a'/><rect x='217' y='26' width='10' height='10' fill='#ffe08a'/><rect x='199' y='44' width='10' height='10' fill='#ffe08a'/><rect x='217' y='44' width='10' height='10' fill='#ffe08a'/><rect x='199' y='62' width='10' height='10' fill='#ffe08a'/><rect x='217' y='62' width='10' height='10' fill='#ffe08a'/><rect x='210' y='88' width='14' height='22' fill='#5a6472'/></svg>`;
const BREADS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 90'><circle cx='45' cy='48' r='26' fill='#e8c17a' stroke='#b5854a' stroke-width='2'/><circle cx='37' cy='42' r='2' fill='#b5854a'/><circle cx='52' cy='50' r='2' fill='#b5854a'/><circle cx='44' cy='58' r='2' fill='#b5854a'/><rect x='92' y='38' width='72' height='19' rx='9.5' fill='#d9a95f' stroke='#8a5a2b' stroke-width='2'/><line x1='106' y1='40' x2='112' y2='54' stroke='#8a5a2b' stroke-width='2'/><line x1='122' y1='40' x2='128' y2='54' stroke='#8a5a2b' stroke-width='2'/><line x1='138' y1='40' x2='144' y2='54' stroke='#8a5a2b' stroke-width='2'/><ellipse cx='192' cy='48' rx='13' ry='18' fill='#c98d4f' stroke='#8a5a2b' stroke-width='2' transform='rotate(-20 192 48)'/><ellipse cx='206' cy='44' rx='13' ry='18' fill='#d9a95f' stroke='#8a5a2b' stroke-width='2' transform='rotate(-20 206 44)'/><ellipse cx='220' cy='40' rx='13' ry='18' fill='#c98d4f' stroke='#8a5a2b' stroke-width='2' transform='rotate(-20 220 40)'/></svg>`;
const ICE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><rect x='0' y='0' width='160' height='60' fill='#e8f4fd'/><rect x='0' y='60' width='160' height='40' fill='#7fb3e6'/><polygon points='14,60 34,26 58,60' fill='#ffffff' stroke='#bcd9ef' stroke-width='2'/><polygon points='96,60 112,38 132,60' fill='#f4faff' stroke='#bcd9ef' stroke-width='2'/><ellipse cx='74' cy='72' rx='26' ry='7' fill='#ffffff'/><ellipse cx='74' cy='52' rx='11' ry='16' fill='#333'/><ellipse cx='74' cy='56' rx='7' ry='11' fill='#fff'/><circle cx='74' cy='38' r='7' fill='#333'/><polygon points='74,40 78,44 70,44' fill='#f2a03d'/><ellipse cx='68' cy='68' rx='4' ry='2' fill='#f2a03d'/><ellipse cx='80' cy='68' rx='4' ry='2' fill='#f2a03d'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "geography-k2-fall-2026",
  title: "Geography · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "K",
  skillGraphRefs: ["ncge-geography-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written prompts with world-map and place pictures beside every question; learners respond by tapping continents, naming places aloud, dragging habitat cards, or drawing homes.",
      supports: ["read-aloud prompt audio", "zoomable world map beside every map item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "World-scale ideas are introduced one at a time with a modeled example before each item; continent names are always spoken and printed together, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Continent and culture questions accept a single word or a touch: learners can say one continent name, tap a home, or answer where-questions with one word.",
      supports: ["single-word answer stems", "tap-the-map answer targets"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping map shapes, dragging animals to habitats, or building with picture tiles — world-knowledge evidence never requires speech.",
      supports: ["large tappable continent shapes", "drag-and-snap habitat boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object exploration: a foam world floor puzzle, sensory trays of warm sand, wet leaves, and ice, model homes to hold, and toy animals to place; world-awareness evidence is observed from the learner's touching, placing, and choosing actions.",
      supports: ["foam world puzzle and sensory-tray kits mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-world-map",
      kind: "inline_svg",
      src: WORLD_MAP_SVG,
      alt: "A simple world map: seven continents drawn as differently colored shapes on a blue ocean — the biggest shape, Asia, sits at the top right, and a white strip of Antarctica runs along the bottom.",
    },
    {
      id: "img-desert",
      kind: "inline_svg",
      src: DESERT_SVG,
      alt: "A hot, dry desert: tan sand dunes under a bright sun, with one green cactus growing from the sand.",
    },
    {
      id: "img-rainforest",
      kind: "inline_svg",
      src: RAINFOREST_SVG,
      alt: "A wet, green rainforest: three tall trees with wide leafy tops, rain falling from above, and low leafy plants below.",
    },
    {
      id: "img-homes",
      kind: "inline_svg",
      src: HOMES_SVG,
      alt: "Three kinds of homes from around the world: a stilt house standing on tall posts over water, a round tent home with a small door, and a tall apartment building with many lit windows.",
    },
    {
      id: "img-breads",
      kind: "inline_svg",
      src: BREADS_SVG,
      alt: "Three breads from around the world: a round flatbread with browned spots, a long thin loaf with slash marks, and a braided loaf.",
    },
    {
      id: "img-ice",
      kind: "inline_svg",
      src: ICE_SVG,
      alt: "The frozen far south: white icebergs on cold blue water, with a penguin standing on a small ice floe.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "geo-k2-inst-01",
      title: "Seven big lands",
      skillId: "ncge.k2.S3.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our Earth is one giant ball of land and water. The land comes in seven very big pieces called CONTINENTS: Africa, Antarctica, Asia, Australia, Europe, North America, and South America. We live on one of them! Between and around the continents lies the OCEAN — one huge body of salty water that wraps all the way around the world.",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Seven big lands. One big ocean. Point to a land shape. Now point to the blue water.",
            responseMode: "pointing",
            supports: ["one idea per screen", "land and water highlight as named"],
          },
          NON_VERBAL: {
            prompt: "Each continent lights up while its name plays. Tap the shape that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use the foam world floor puzzle. Hand the learner one continent piece at a time, saying its name, and guide the learner to press it onto the blue mat. Observe each grasp and placement.",
            responseMode: "manipulation",
            supports: ["foam world floor puzzle", "one-piece-at-a-time presentation"],
          },
        },
      },
    },
    {
      id: "geo-k2-inst-02",
      title: "Hot sand, dripping leaves",
      skillId: "ncge.k2.S4.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Places around the world can look completely different. A DESERT is dry — rain almost never falls, so you see sand, rocks, and tough plants like cactus that save up water. A RAINFOREST is the opposite — rain falls almost every day, so trees grow taller than your school and everything is green and dripping. The weather of a place shapes what grows and lives there.",
      difficulty: "intro",
      assetRefs: ["img-desert", "img-rainforest"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Desert: dry sand. Rainforest: wet trees. Point to the dry place. Point to the wet place.",
            responseMode: "pointing",
            supports: ["one place shown at a time", "place names spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Two place pictures. Tap the dry sandy one. Then tap the green rainy one.",
            responseMode: "pointing",
            supports: ["large picture tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k2-inst-03",
      title: "Same needs, many ways",
      skillId: "ncge.k2.S10.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "All around the world, families need the same things: a safe home, good food, and time together. But families meet those needs in many beautiful ways — that is called CULTURE. Some homes stand on tall stilts above river water. Some are round tents that can pack up and move. Some are tall buildings where many families live as neighbors. Different is not strange — different is how the world says hello.",
      difficulty: "intro",
      assetRefs: ["img-homes"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: present the three model homes from the culture basket — the stilt house, the tent, and the block tower. Name each one, let the learner hold and explore it, and observe which model the learner reaches for or hands back when each name is repeated.",
            responseMode: "manipulation",
            supports: ["model-home culture basket", "reach-and-hold observation protocol"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "geo-k2-guided-01",
      title: "Count the continents",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's count the big land shapes on the world map together — touch each colored shape as we count it. How many continents are there?",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "seven", label: "Seven", correct: true },
        { id: "three", label: "Three", correct: false },
        { id: "twenty", label: "Twenty", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the land shapes. Say the number.",
            responseMode: "single_word",
            supports: ["shapes highlight one at a time while counting", "number answers also tappable"],
          },
          NON_VERBAL: {
            prompt: "Tap each land shape one time. Then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["tap-each-shape counting overlay", "large number targets"],
          },
        },
      },
    },
    {
      id: "geo-k2-guided-02",
      title: "Where is the ocean?",
      skillId: "ncge.k2.S3.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "The ocean is the big blue water that flows between the continents. Find it with me — tap the OCEAN on the world map.",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "ocean", label: "The blue water", correct: true },
        { id: "land", label: "A colored land shape", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the blue water on the map.",
            responseMode: "pointing",
            supports: ["ocean is one large tap target", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k2-guided-03",
      title: "Match the weather to the place",
      skillId: "ncge.k2.S4.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Listen to the clues with me: in this place, rain falls almost every single day, and the trees grow taller than a school. What kind of place is it?",
      difficulty: "core",
      assetRefs: ["img-rainforest"],
      choices: [
        { id: "rainforest", label: "A rainforest", correct: true },
        { id: "desert", label: "A desert", correct: false },
        { id: "parking", label: "A parking lot", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rain every day. Tall, tall trees. Tap the word: rainforest or desert.",
            responseMode: "selection",
            supports: ["two-card choice with pictures", "clues repeated one at a time"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "geo-k2-form-01",
      title: "Check: which one is a continent?",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Now you try on your own. One of these is a continent — one of Earth's seven big lands. Which one?",
      difficulty: "core",
      choices: [
        { id: "africa", label: "Africa", correct: true },
        { id: "playground", label: "The playground", correct: false },
        { id: "moon", label: "The moon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which one is a big land of Earth? Say it or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "answer cards also tappable"],
          },
        },
      },
    },
    {
      id: "geo-k2-form-02",
      title: "Check: the house on stilts",
      skillId: "ncge.k2.S10.1",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Some families build their homes on tall posts so river water can flow underneath without getting anything wet. Tap the home that stands on stilts.",
      difficulty: "core",
      assetRefs: ["img-homes"],
      choices: [
        { id: "stilt", label: "The house on tall posts over the water", correct: true },
        { id: "tent", label: "The round tent home", correct: false },
        { id: "tower", label: "The tall apartment building", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the home standing up on tall legs.",
            responseMode: "pointing",
            supports: ["homes are large tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k2-form-03",
      title: "Check: say a continent",
      skillId: "ncge.k2.S3.1",
      type: "voice",
      phase: "formative_check",
      prompt: "Say the name of ONE continent — any one of the seven big lands.",
      expectedAnswer: "africa|asia|europe|australia|antarctica|north america|south america",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One continent name. One word like 'Africa' is perfect.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "continent names play on map touch"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "geo-k2-reteach-01",
      title: "Reteach: the puzzle Earth",
      skillId: "ncge.k2.S3.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is another way to see it. Think of the world map as a puzzle. The blue board underneath is the ocean — all one connected water. The seven puzzle pieces resting on the board are the continents. Lift a piece up, and what is underneath? Ocean! That is the whole trick: seven pieces of land, one big water.",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Watch a puzzle piece lift off the map. Tap the blue that appears underneath it.",
            responseMode: "pointing",
            supports: ["animated lift-and-reveal", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the foam floor puzzle, lift one continent piece and point to the blue mat underneath. Guide the learner's palm to pat the blue water, then the land piece, as you name each. Observe the learner patting each in turn.",
            responseMode: "manipulation",
            supports: ["foam world floor puzzle", "pat-land-pat-water co-engagement routine"],
          },
        },
      },
    },
    {
      id: "geo-k2-reteach-02",
      title: "Reteach: different homes, same job",
      skillId: "ncge.k2.S10.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Why do homes look so different? Slow down and ask what each home must DO for its family. Near a flooding river, a home must stay dry — so stilts lift it high. Where families travel with their animals, a home must pack up — so a tent folds away. In a crowded city, homes must hold many families — so a building grows tall. Every home solves its own place's puzzle. Same job, different shapes!",
      difficulty: "intro",
      assetRefs: ["img-homes"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Stilts keep it dry. Tents can move. Tall buildings hold many families. Point to each home as you hear about it.",
            responseMode: "pointing",
            supports: ["one home spotlighted at a time", "slowed narration pacing"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "geo-k2-ind-01",
      title: "Sort dry and rainy",
      skillId: "ncge.k2.S4.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort the cards all by yourself! Drag the cactus and the sand dune to the DESERT. Drag the tall tree and the rain cloud to the RAINFOREST.",
      difficulty: "core",
      assetRefs: ["img-desert", "img-rainforest"],
      choices: [
        { id: "cactus", label: "Cactus", value: "zone-desert" },
        { id: "dune", label: "Sand dune", value: "zone-desert" },
        { id: "tree", label: "Tall tree", value: "zone-rainforest" },
        { id: "cloud", label: "Rain cloud", value: "zone-rainforest" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each picture card to the sandy side or the green rainy side.",
            responseMode: "manipulation",
            supports: ["snap-to-zone assistance", "picture-only cards"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a bowl of dry, warm sand and a tray of wet leaves. Let the learner touch both. Then hand the learner a toy cactus and a toy tree, one at a time, and observe onto which tray the learner places or pushes each one.",
            responseMode: "manipulation",
            supports: ["sensory sand and wet-leaf trays", "one-object-at-a-time presentation"],
          },
        },
      },
    },
    {
      id: "geo-k2-ind-02",
      title: "The frozen continent",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "One continent sits at the very bottom of the world and stays covered in ice all year long — penguins live there, but no families do. Which continent is it?",
      difficulty: "core",
      assetRefs: ["img-ice"],
      choices: [
        { id: "antarctica", label: "Antarctica", correct: true },
        { id: "australia", label: "Australia", correct: false },
        { id: "asia", label: "Asia", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The ice land at the bottom of the world — say its name or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "penguin picture cue"],
          },
        },
      },
    },
    {
      id: "geo-k2-ind-03",
      title: "Find the biggest land",
      skillId: "ncge.k2.S3.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Look carefully at all seven land shapes on the world map. Tap the BIGGEST continent of all — its name is Asia.",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "asia", label: "The biggest land shape, at the top right — Asia", correct: true },
        { id: "australia", label: "The small land shape near the bottom right — Australia", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the biggest land shape on the map.",
            responseMode: "pointing",
            supports: ["continent shapes are large tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k2-ind-04",
      title: "Bread around the world",
      skillId: "ncge.k2.S10.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Families everywhere bake bread — some flat and round, some long and thin, some braided like hair. What does that tell us about people around the world?",
      difficulty: "stretch",
      assetRefs: ["img-breads"],
      choices: [
        {
          id: "same-needs",
          label: "We share the same needs but meet them in our own special ways",
          correct: true,
        },
        { id: "one-country", label: "Only one country knows how to make real bread", correct: false },
        { id: "only-food", label: "Bread is the only food anyone eats", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "geo-k2-ind-05",
      title: "Where does a whale live?",
      skillId: "ncge.k2.S3.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "A whale is far too big for any pond or bathtub. Say the name of the giant salty water where whales swim.",
      expectedAnswer: "ocean|the ocean|sea|the sea",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Where do whales swim? One word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "geo-k2-trans-01",
      title: "Culture at your table",
      skillId: "ncge.k2.S10.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Tonight at dinner, your family eats a special meal that your grandmother taught your family to cook. That special meal is part of your family's…",
      difficulty: "stretch",
      choices: [
        { id: "culture", label: "Culture — the special ways your family lives and celebrates", correct: true },
        { id: "homework", label: "Homework", correct: false },
        { id: "weather", label: "Weather", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "geo-k2-trans-02",
      title: "Ask about a family tradition",
      skillId: "ncge.k2.S10.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Ask a grown-up at home about one food, song, or celebration that comes from your family's own story. Then tell about it: what is it, and when does your family share it?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "tradition-identification",
            description: "Names a specific tradition (food, song, or celebration) from their own family",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no tradition, or names something generic like 'dinner' with no family link.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a family tradition with adult prompting during the conversation.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a specific tradition and links it to their family.",
              },
            ],
          },
          {
            id: "sharing-detail",
            description: "Tells when or how the family shares the tradition",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no detail beyond the tradition's name." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives one detail (a time, a place, or a person) when asked a follow-up.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Describes when or how it is shared without follow-up prompting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ask a grown-up: what food is special to our family? Then say the food's name here.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "family-interview picture card sent home"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "geo-k2-summ-01",
      title: "The big Earth question",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show what you know about our Earth! Which sentence is TRUE?",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "seven-lands", label: "Earth has seven continents with ocean between them", correct: true },
        { id: "one-land", label: "Earth has just one continent and no ocean at all", correct: false },
        { id: "tiny-ocean", label: "The ocean is smaller than a playground", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "earth-knowledge",
            description: "States that Earth has seven continents surrounded by ocean",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a false statement or cannot say how many continents there are.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly after recounting the shapes on the map.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses correctly at once and states 'seven continents' without the map.",
              },
            ],
          },
          {
            id: "vocabulary",
            description: "Uses the words continent and ocean correctly (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses neither word, or swaps their meanings." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one of the two words correctly when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses both words correctly while explaining the answer.",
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
      id: "geo-k2-summ-02",
      title: "Who lives where?",
      skillId: "ncge.k2.S4.1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Time to show everything you know about places! Drag each animal to its home: the camel to the desert, the tree frog to the rainforest, and the penguin to the ice.",
      difficulty: "stretch",
      assetRefs: ["img-desert", "img-rainforest", "img-ice"],
      choices: [
        { id: "camel", label: "Camel", value: "zone-desert" },
        { id: "frog", label: "Tree frog", value: "zone-rainforest" },
        { id: "penguin", label: "Penguin", value: "zone-ice" },
      ],
      rubric: {
        criteria: [
          {
            id: "habitat-matching",
            description: "Matches each animal to the place whose features suit it",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Matches none or one animal; placements look random." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Matches two of three animals, or all three with a feature hint.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Matches all three animals correctly on the first attempt.",
              },
            ],
          },
          {
            id: "feature-reasoning",
            description: "Explains a match using a place feature (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reason, or the reason names no place feature." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a feature reason for one match when prompted ('it is icy there').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives feature reasons for two or more matches without prompting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each animal onto its glowing home picture.",
            responseMode: "manipulation",
            supports: ["glowing habitat outlines", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out the sand bowl, the wet-leaf tray, and a dish of ice cubes. Hand the learner a toy camel, tree frog, and penguin one at a time, and observe onto which tray the learner places or pushes each animal.",
            responseMode: "manipulation",
            supports: ["sensory habitat trays", "toy-animal placement observation protocol"],
          },
        },
      },
    },
    {
      id: "geo-k2-summ-03",
      title: "Draw two homes",
      skillId: "ncge.k2.S10.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw two homes side by side: YOUR home, and one home you learned about from far away — the stilt house, the round tent, or the tall city building. Show one way the two homes are different.",
      difficulty: "stretch",
      assetRefs: ["img-homes"],
      rubric: {
        criteria: [
          {
            id: "two-homes",
            description: "Draws both their own home and a home from another culture recognizably",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Draws one home or two identical homes." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws two homes; the faraway home needs the learner's explanation to identify.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws both homes so each is recognizable on its own (stilts, tent curve, or tower).",
              },
            ],
          },
          {
            id: "comparison",
            description: "Shows or names one real difference between the homes",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shows no difference between the two homes." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to a difference when asked ('this one has legs').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shows a clear difference in the drawing and names it unprompted.",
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
              "Build the two homes with picture tiles — walls, roofs, stilts, windows, and doors. Make the two homes different from each other.",
            responseMode: "manipulation",
            supports: ["home-part tile palette replaces freehand drawing", "side-by-side building frames"],
          },
        },
      },
    },
  ],
};

export const geographyK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ncge.k2.S3.1", "ncge.k2.S4.1", "ncge.k2.S10.1"],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with a complete second-semester world-geography sequence continuing geography-k-fall-2026 — continents and oceans, desert/rainforest/polar place features, and world cultures (homes, foods, family traditions) — spanning instruction through summative evidence, with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});

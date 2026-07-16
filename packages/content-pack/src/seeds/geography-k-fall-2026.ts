/**
 * Geography K — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `ncge-geography-k2` (NCGE Standards 1-4). First-semester arc: MY
 * places. Learners discover what a map is (a from-above drawing),
 * read symbols with a map key, trace routes through a neighborhood,
 * meet the globe as a model of Earth, and sort the features of a
 * place into nature-made and people-built — then draw a mental map
 * of their own bedroom as mapmakers themselves.
 *
 * (The second-semester continuation, `geography-k2-fall-2026`, zooms
 * out to continents, oceans, and world cultures.)
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BEDROOM_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 120'><rect x='5' y='5' width='140' height='110' fill='#fdf8ef' stroke='#8a6d3b' stroke-width='3'/><rect x='15' y='15' width='55' height='35' fill='#7fb3e6' stroke='#3d6ea5' stroke-width='2'/><rect x='18' y='18' width='14' height='12' fill='#fff' stroke='#3d6ea5'/><text x='42' y='38' font-size='8' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>BED</text><ellipse cx='103' cy='68' rx='28' ry='17' fill='#e2a3c7' stroke='#a86b95' stroke-width='2'/><text x='103' y='71' font-size='8' text-anchor='middle' fill='#5e3a53' font-family='sans-serif'>RUG</text><rect x='15' y='85' width='26' height='20' fill='#f2c14e' stroke='#b5854a' stroke-width='2'/><text x='28' y='98' font-size='7' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>TOYS</text><rect x='84' y='111' width='24' height='6' fill='#fdf8ef'/><path d='M84 114 a22 22 0 0 1 22 -22' fill='none' stroke='#8a6d3b' stroke-width='2'/><text x='96' y='109' font-size='7' text-anchor='middle' fill='#8a6d3b' font-family='sans-serif'>DOOR</text></svg>`;
const MAP_KEY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 112'><rect x='4' y='4' width='142' height='104' fill='#fff' stroke='#666' stroke-width='2'/><text x='75' y='20' font-size='11' text-anchor='middle' fill='#333' font-family='sans-serif'>MAP KEY</text><circle cx='25' cy='38' r='9' fill='#3f9d4f'/><rect x='23' y='45' width='4' height='9' fill='#7a4b21'/><text x='45' y='42' font-size='9' fill='#333' font-family='sans-serif'>= tree</text><path d='M14 68 q6 -6 12 0 q6 6 12 0' fill='none' stroke='#2a7de1' stroke-width='3'/><text x='45' y='71' font-size='9' fill='#333' font-family='sans-serif'>= water</text><polygon points='15,88 25,78 35,88' fill='#a1543a'/><rect x='18' y='88' width='14' height='11' fill='#d97f4a'/><text x='45' y='96' font-size='9' fill='#333' font-family='sans-serif'>= house</text></svg>`;
const NEIGHBORHOOD_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 150'><rect x='0' y='0' width='220' height='150' fill='#eef7e9'/><rect x='0' y='64' width='220' height='22' fill='#b9b9b9'/><line x1='6' y1='75' x2='214' y2='75' stroke='#fff' stroke-width='2' stroke-dasharray='8 8'/><rect x='18' y='20' width='44' height='34' fill='#e07b7b' stroke='#a14b4b' stroke-width='2'/><line x1='26' y1='20' x2='26' y2='4' stroke='#555' stroke-width='2'/><polygon points='26,4 42,8 26,13' fill='#2a7de1'/><text x='40' y='41' font-size='8' text-anchor='middle' fill='#fff' font-family='sans-serif'>SCHOOL</text><rect x='118' y='10' width='90' height='46' fill='#bfe3b0' stroke='#3f9d4f' stroke-width='2'/><circle cx='136' cy='28' r='8' fill='#3f9d4f'/><rect x='134' y='34' width='4' height='8' fill='#7a4b21'/><circle cx='160' cy='24' r='8' fill='#3f9d4f'/><rect x='158' y='30' width='4' height='8' fill='#7a4b21'/><text x='146' y='52' font-size='8' fill='#2c6b38' font-family='sans-serif'>PARK</text><ellipse cx='190' cy='40' rx='14' ry='8' fill='#7fb3e6' stroke='#3d6ea5'/><text x='190' y='43' font-size='5' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>POND</text><polygon points='18,102 30,92 42,102' fill='#a1543a'/><rect x='21' y='102' width='18' height='14' fill='#d97f4a'/><polygon points='70,102 82,92 94,102' fill='#a1543a'/><rect x='73' y='102' width='18' height='14' fill='#d97f4a'/><polygon points='122,102 134,92 146,102' fill='#a1543a'/><rect x='125' y='102' width='18' height='14' fill='#d97f4a'/><text x='82' y='132' font-size='8' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>HOMES</text></svg>`;
const GLOBE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 145'><circle cx='60' cy='62' r='48' fill='#7fb3e6' stroke='#3d6ea5' stroke-width='3'/><path d='M28 48 q10 -20 30 -12 q14 6 4 18 q-18 12 -34 -6 z' fill='#3f9d4f'/><path d='M62 78 q16 -10 28 2 q8 10 -6 16 q-20 8 -22 -18 z' fill='#3f9d4f'/><path d='M44 92 q8 -6 14 0 q4 6 -6 8 q-10 2 -8 -8 z' fill='#3f9d4f'/><path d='M20 108 a52 52 0 0 0 80 0' fill='none' stroke='#8a6d3b' stroke-width='5'/><rect x='46' y='128' width='28' height='9' rx='2' fill='#8a6d3b'/></svg>`;
const PARK_SCENE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><rect x='0' y='0' width='240' height='130' fill='#e8f4fd'/><circle cx='214' cy='22' r='13' fill='#f2c14e'/><rect x='0' y='95' width='240' height='35' fill='#bfe3b0'/><path d='M0 95 q48 -52 96 0 z' fill='#9cc98a'/><circle cx='48' cy='52' r='11' fill='#3f9d4f'/><rect x='45' y='60' width='5' height='14' fill='#7a4b21'/><ellipse cx='150' cy='112' rx='34' ry='12' fill='#7fb3e6' stroke='#3d6ea5' stroke-width='2'/><polygon points='118,58 134,95 123,95 109,64' fill='#e07b7b' stroke='#a14b4b'/><line x1='112' y1='95' x2='112' y2='60' stroke='#888' stroke-width='3'/><line x1='108' y1='72' x2='116' y2='72' stroke='#888' stroke-width='2'/><line x1='108' y1='84' x2='116' y2='84' stroke='#888' stroke-width='2'/><rect x='196' y='84' width='36' height='5' fill='#8a5a2b'/><rect x='196' y='70' width='36' height='4' fill='#8a5a2b'/><line x1='200' y1='89' x2='200' y2='100' stroke='#8a5a2b' stroke-width='3'/><line x1='228' y1='89' x2='228' y2='100' stroke='#8a5a2b' stroke-width='3'/><line x1='198' y1='74' x2='198' y2='84' stroke='#8a5a2b' stroke-width='3'/><line x1='230' y1='74' x2='230' y2='84' stroke='#8a5a2b' stroke-width='3'/></svg>`;
const ROUTE_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 95'><rect x='0' y='0' width='220' height='95' fill='#eef7e9'/><polygon points='10,48 24,34 38,48' fill='#a1543a'/><rect x='14' y='48' width='20' height='18' fill='#d97f4a'/><text x='24' y='80' font-size='8' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>HOME</text><path d='M42 58 C 80 22, 140 22, 182 50' fill='none' stroke='#d3387f' stroke-width='3' stroke-dasharray='2 7'/><circle cx='110' cy='24' r='10' fill='#3f9d4f'/><rect x='108' y='31' width='4' height='9' fill='#7a4b21'/><text x='110' y='54' font-size='7' text-anchor='middle' fill='#2c6b38' font-family='sans-serif'>PARK TREE</text><rect x='178' y='44' width='34' height='26' fill='#e07b7b' stroke='#a14b4b' stroke-width='2'/><line x1='184' y1='44' x2='184' y2='30' stroke='#555' stroke-width='2'/><polygon points='184,30 197,34 184,38' fill='#2a7de1'/><text x='195' y='82' font-size='8' text-anchor='middle' fill='#a14b4b' font-family='sans-serif'>SCHOOL</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "geography-k-fall-2026",
  title: "Geography K — Fall 2026",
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
        "Full spoken and written prompts with a map or scene picture beside every question; learners respond by tapping map features, speaking place names, dragging symbols, or drawing their own maps.",
      supports: ["read-aloud prompt audio", "zoomable map pictures beside every item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked into one direction at a time with a finger-trace model before each map task; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled finger-trace before each map task", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Map questions accept a single place word or a touch on the map; prompts are re-authored to ask for one word or one tap instead of a sentence.",
      supports: ["single-word answer stems", "tap-the-map answer targets"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping map features, tracing routes with a finger, or dragging symbols onto the map — map-reading evidence never requires speech.",
      supports: ["large tap targets on every map feature", "drag-and-snap symbol boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object exploration: floor maps, toy furniture, wooden symbol tokens, and nature/people object baskets the learner places, pats, and hands over; spatial evidence is observed from the learner's looking-down, placing, and choosing actions.",
      supports: ["floor-map and token kits mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-bedroom-map",
      kind: "inline_svg",
      src: BEDROOM_MAP_SVG,
      alt: "A map of a bedroom seen from above: a large rectangle labeled BED with a pillow, a round rug labeled RUG, a toy box labeled TOYS, and a door opening labeled DOOR in the bottom wall.",
    },
    {
      id: "img-map-key",
      kind: "inline_svg",
      src: MAP_KEY_SVG,
      alt: "A map key box with three symbols: a small green tree meaning tree, wavy blue lines meaning water, and a little house shape meaning house.",
    },
    {
      id: "img-neighborhood-map",
      kind: "inline_svg",
      src: NEIGHBORHOOD_MAP_SVG,
      alt: "A neighborhood map from above: a school with a flag at the top left, a green park with trees and a small pond at the top right, a gray street across the middle, and three homes along the bottom.",
    },
    {
      id: "img-globe",
      kind: "inline_svg",
      src: GLOBE_SVG,
      alt: "A globe on a wooden stand: a blue ball with green land patches, showing Earth's water and land.",
    },
    {
      id: "img-park-scene",
      kind: "inline_svg",
      src: PARK_SCENE_SVG,
      alt: "A park scene: a green hill with a tree and a pond made by nature, and a red slide with a ladder and a wooden bench built by people.",
    },
    {
      id: "img-route-map",
      kind: "inline_svg",
      src: ROUTE_MAP_SVG,
      alt: "A route map: a dotted pink path curves from a home on the left, past a park tree in the middle, to a school with a flag on the right.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "geo-k-inst-01",
      title: "What is a map?",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A map is a picture of a place drawn from straight above — the way a bird flying over would see it. Look at this map of a bedroom: the big rectangle is the bed, the round shape is the rug, and the opening in the wall is the door. Maps shrink big places down small enough to hold in your hands, so you can find things without walking around.",
      difficulty: "intro",
      assetRefs: ["img-bedroom-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "A map is a picture from above. Point to the bed. Point to the rug. Point to the door.",
            responseMode: "pointing",
            supports: ["one feature named at a time", "each feature highlights as it is named"],
          },
          NON_VERBAL: {
            prompt: "The bed, the rug, and the door light up one at a time. Tap each shape when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a tiny bedroom on the table with a doll bed, a fabric circle for the rug, and a block for the toy box. Help the learner stand and look straight down at it, then touch each piece as you name it. Observe the looking-down and touching.",
            responseMode: "manipulation",
            supports: ["tabletop toy-room kit", "look-then-touch co-engagement routine"],
          },
        },
      },
    },
    {
      id: "geo-k-inst-02",
      title: "Symbols and the map key",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Maps use little pictures called symbols. A tiny tree stands for a real tree. A wavy blue line stands for water. A small house shape stands for a home. The MAP KEY is the box that lists every symbol and tells what it means. Read the key first, and the whole map starts talking to you!",
      difficulty: "intro",
      assetRefs: ["img-map-key"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Little pictures mean real things. Tree picture = real tree. Point to the tree symbol in the key.",
            responseMode: "pointing",
            supports: ["one key row shown at a time", "symbol names spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Each symbol in the key lights up while its meaning plays. Tap the symbol that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k-inst-03",
      title: "Nature-made and people-made",
      skillId: "ncge.k2.S4.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every place is made of features. Some features are made by NATURE — the hill, the pond, the trees grew or formed all by themselves. Some features are built by PEOPLE — the bench, the slide, the road. Look at the park: nature made the hill and the pond; people built the bench and the slide. Naming both kinds tells the whole story of a place.",
      difficulty: "intro",
      assetRefs: ["img-park-scene"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a rock and a leaf (nature-made) with a toy bench and a toy car (people-made). Name each object, place it in the learner's hands to explore, and observe reaching or holding as each name is repeated.",
            responseMode: "manipulation",
            supports: ["nature-and-people object basket", "reach-and-hold observation protocol"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "geo-k-guided-01",
      title: "Find the bed on the map",
      skillId: "ncge.k2.S2.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read the bedroom map together. In the real room, the bed is the biggest thing. Which shape on the map is the bed?",
      difficulty: "intro",
      assetRefs: ["img-bedroom-map"],
      choices: [
        { id: "rect", label: "The big rectangle with the pillow", correct: true },
        { id: "rug", label: "The round rug shape", correct: false },
        { id: "door", label: "The opening where the door is", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the bed on the map.",
            responseMode: "pointing",
            supports: ["map shapes are tap targets", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the biggest shape on the map — that is where the bed goes.",
            responseMode: "pointing",
            supports: ["large tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k-guided-02",
      title: "Read the key together",
      skillId: "ncge.k2.S1.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's use the key. We want to find water on a map. Look down the key list with me — tap the symbol that stands for WATER.",
      difficulty: "core",
      assetRefs: ["img-map-key"],
      choices: [
        { id: "wavy", label: "The wavy blue lines", correct: true },
        { id: "tree", label: "The little green tree", correct: false },
        { id: "house", label: "The small house shape", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the water symbol.",
            responseMode: "pointing",
            supports: ["symbols speak their names on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "One symbol in the key means water. Tap it.",
            responseMode: "pointing",
            supports: ["enlarged key symbols as tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k-guided-03",
      title: "What is next to the school?",
      skillId: "ncge.k2.S2.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the neighborhood map with me. Put your finger on the school — the red building with the flag. Now slide your finger to the space right beside it. What is next to the school?",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "park", label: "The green park with the trees", correct: true },
        { id: "airport", label: "An airport with airplanes", correct: false },
        { id: "castle", label: "A king's castle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the flag building. What sits beside it? Tap it on the map.",
            responseMode: "pointing",
            supports: ["finger-trace guide arrow", "map features speak their names on touch"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "geo-k-form-01",
      title: "Check: what a globe shows",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Now you try on your own. This round ball on a stand is called a globe. What does a globe show you?",
      difficulty: "core",
      assetRefs: ["img-globe"],
      choices: [
        { id: "earth", label: "The whole Earth — its land and its water", correct: true },
        { id: "school", label: "Only the inside of our school", correct: false },
        { id: "lunch", label: "Tomorrow's lunch menu", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The globe is a little model of what big thing? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "answer cards also tappable"],
          },
        },
      },
    },
    {
      id: "geo-k-form-02",
      title: "Check: built by people",
      skillId: "ncge.k2.S4.1",
      type: "tap",
      phase: "formative_check",
      prompt: "Look at the park picture all by yourself. Tap ONE thing that PEOPLE built.",
      difficulty: "core",
      assetRefs: ["img-park-scene"],
      choices: [
        { id: "slide", label: "The red slide", correct: true },
        { id: "pond", label: "The pond", correct: false },
        { id: "hill", label: "The hill", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap something in the park that people made with tools.",
            responseMode: "pointing",
            supports: ["park features are large tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k-form-03",
      title: "Check: name a map place",
      skillId: "ncge.k2.S2.1",
      type: "voice",
      phase: "formative_check",
      prompt: "Look at the neighborhood map and say the name of ONE place you can see on it.",
      expectedAnswer: "school|park|pond|home|homes|house|houses|street|road|tree|trees",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one place on the map. One word is great.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "map labels read aloud on touch"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "geo-k-reteach-01",
      title: "Reteach: the look-straight-down trick",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Is the from-above view still tricky? Try this trick with your own body. Stand up tall and look straight down at your shoes. That view — tops of things only — is the map view! A table looks like a rectangle. A cup looks like a circle. On a map we draw the top of everything, which is why the bed became a rectangle and the rug became a circle.",
      difficulty: "intro",
      assetRefs: ["img-bedroom-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Stand tall. Look down at your shoes. That is map view! Now point down at the floor.",
            responseMode: "pointing",
            supports: ["one direction at a time", "movement modeled on screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place three favorite toys on the floor. Help the learner stand over them and look straight down, then guide the learner's hand to set a paper square on top of each toy — like drawing it from above. Observe the looking-down and each placement.",
            responseMode: "manipulation",
            supports: ["floor-toy kit with paper markers", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "geo-k-reteach-02",
      title: "Reteach: nature or people, one question",
      skillId: "ncge.k2.S4.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's sort the park again, slowly this time, with one magic question: 'Could this be here before any people came?' The hill? Yes — nature made it. The pond? Yes — nature. The bench? No — someone had to build it from wood with tools. The slide? No — built. If people had to make it, it is a people-made feature. Ask the magic question every time.",
      difficulty: "intro",
      assetRefs: ["img-park-scene"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Point to each park feature as it lights up. Nature things glow green. People-built things glow orange.",
            responseMode: "pointing",
            supports: ["color-coded glow cues", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "geo-k-ind-01",
      title: "Sort the park features",
      skillId: "ncge.k2.S4.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort the park all by yourself! Drag the hill and the pond into the NATURE bin. Drag the bench and the slide into the PEOPLE-BUILT bin.",
      difficulty: "core",
      assetRefs: ["img-park-scene"],
      choices: [
        { id: "hill", label: "Hill", value: "bin-nature" },
        { id: "pond", label: "Pond", value: "bin-nature" },
        { id: "bench", label: "Bench", value: "bin-people" },
        { id: "slide", label: "Slide", value: "bin-people" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each picture card into the green nature bin or the orange people bin.",
            responseMode: "manipulation",
            supports: ["color-coded bins with icons", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use the rock, leaf, toy bench, and toy car from the feature basket. Hold out two trays — one covered in grass paper, one in a brick pattern — and invite the learner to drop each object onto a tray. Observe which tray the learner chooses for each object.",
            responseMode: "manipulation",
            supports: ["textured sorting trays", "one-object-at-a-time presentation"],
          },
        },
      },
    },
    {
      id: "geo-k-ind-02",
      title: "Which drawing helps?",
      skillId: "ncge.k2.S1.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "You want to find the swings in a big new park you have never visited. Which drawing will help you the most?",
      difficulty: "core",
      choices: [
        { id: "map", label: "A map of the park", correct: true },
        { id: "cake", label: "A drawing of a birthday cake", correct: false },
        { id: "cat", label: "A photo of your cat", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "You need to find the swings. Which picture helps? Tap it.",
            responseMode: "selection",
            supports: ["picture-based answer cards", "one-line prompt audio"],
          },
        },
      },
    },
    {
      id: "geo-k-ind-03",
      title: "Follow the route",
      skillId: "ncge.k2.S2.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Trace the dotted path with your finger, from the home all the way to the school. What do you pass on the way?",
      difficulty: "core",
      assetRefs: ["img-route-map"],
      choices: [
        { id: "tree", label: "The park tree", correct: true },
        { id: "ocean", label: "A giant ocean", correct: false },
        { id: "rocket", label: "A rocket ship", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Trace the dotted line with your finger. Then tap the thing that sits beside the path.",
            responseMode: "pointing",
            supports: ["path lights up as it is traced", "large tap targets"],
          },
        },
      },
    },
    {
      id: "geo-k-ind-04",
      title: "Blue parts of the globe",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look closely at the globe. It is mostly blue, with green patches here and there. What do the big BLUE parts stand for?",
      difficulty: "core",
      assetRefs: ["img-globe"],
      choices: [
        { id: "water", label: "Water — Earth's big oceans", correct: true },
        { id: "grass", label: "Fields of blue grass", correct: false },
        { id: "berries", label: "Blueberry farms", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The blue on the globe — what is it? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "answer cards also tappable"],
          },
        },
      },
    },
    {
      id: "geo-k-ind-05",
      title: "Draw your bedroom map",
      skillId: "ncge.k2.S2.1",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Now YOU are the mapmaker! Draw a map of your own bedroom from above. Put in your bed, and add one more thing — your door, a rug, or a toy box.",
      difficulty: "stretch",
      assetRefs: ["img-bedroom-map"],
      rubric: {
        criteria: [
          {
            id: "overhead-view",
            description: "Draws the room from above (map view), not from the side",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws objects from the side or scattered without a room boundary.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mixes side views and top views, or needs a model to restart in map view.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws top-view shapes inside a room boundary without help.",
              },
            ],
          },
          {
            id: "feature-placement",
            description: "Includes the bed plus one more feature in a sensible position",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shows no recognizable bedroom feature." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows the bed only, or two features placed randomly.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shows the bed and a second feature placed where they belong in the room.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Build your bedroom map by dragging furniture stickers — bed, rug, door, toy box — into the empty room.",
            responseMode: "manipulation",
            supports: ["furniture-sticker palette replaces freehand drawing", "snap-to-room assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner felt shapes — a large rectangle for the bed and a circle for the rug — and a paper 'room'. Invite the learner to place each shape where it belongs, using a look-then-place rhythm. Photograph the layout and observe each placement.",
            responseMode: "manipulation",
            supports: ["felt-shape room kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "geo-k-trans-01",
      title: "Maps at the store",
      skillId: "ncge.k2.S1.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You are in a giant grocery store and you want to find the bananas. A store map hangs by the door. How can the map help you?",
      difficulty: "stretch",
      choices: [
        {
          id: "aisle",
          label: "It shows which aisle the fruit is in, so you can walk right to it",
          correct: true,
        },
        { id: "price", label: "It tells you how much the bananas cost", correct: false },
        { id: "taste", label: "It makes the bananas taste sweeter", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "geo-k-trans-02",
      title: "Feature hunt out the window",
      skillId: "ncge.k2.S4.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Look out a window, or picture your own street. Name ONE thing that NATURE made and ONE thing that PEOPLE built that you can see.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "feature-identification",
            description: "Names one genuine natural feature and one genuine human-built feature",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names one feature or none, or both belong to the same category.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one of each with adult prompting or a category reminder.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names one natural and one built feature from the real environment.",
              },
            ],
          },
          {
            id: "category-language",
            description: "Uses the words nature/natural and people-built (or equivalents) for the sort",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names objects without any category words." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses a category word for one of the two features when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Labels both features with the correct category spontaneously.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one nature thing you can see. Then say one people-built thing. Two words is enough.",
            responseMode: "single_word",
            supports: ["single-word answers accepted", "example photos of each category"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "geo-k-summ-01",
      title: "Show you can read the map",
      skillId: "ncge.k2.S2.1",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Big map-reader question! Look at the whole neighborhood map carefully. Which sentence about the map is TRUE?",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "true", label: "The park is next to the school", correct: true },
        { id: "lunchroom", label: "The map shows the inside of the school lunchroom", correct: false },
        { id: "no-homes", label: "There are no homes anywhere on the map", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "map-reading",
            description: "Locates named features on the map to verify a statement",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks an answer without looking at the map, or cannot find the named features.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds the features and answers correctly after a prompt to touch each one.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Checks the map unprompted and verifies the true statement on the first try.",
              },
            ],
          },
          {
            id: "spatial-language",
            description: "Uses position words (next to, between, beside) about the map (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses no position words when describing the map." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one position word correctly when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses position words spontaneously and correctly about two or more features.",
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
      id: "geo-k-summ-02",
      title: "Water or land on the globe",
      skillId: "ncge.k2.S3.1",
      type: "tap",
      phase: "summative",
      prompt: "Last globe question! Tap a BLUE part of the globe — the part where a fish could live.",
      difficulty: "core",
      assetRefs: ["img-globe"],
      choices: [
        { id: "ocean", label: "The blue water part", correct: true },
        { id: "land", label: "The green land patch", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "globe-identification",
            description: "Identifies the globe's blue regions as water",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Taps green land or taps randomly around the globe." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Taps blue water after a color or fish-home hint.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Taps blue water immediately and consistently on repeat asks.",
              },
            ],
          },
          {
            id: "land-water-distinction",
            description: "Distinguishes land from water when either is requested",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Treats land and water patches as interchangeable.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds water reliably but hesitates when asked for land.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Finds water or land correctly whichever is asked, without hints.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap where a fish could swim.",
            responseMode: "pointing",
            supports: ["one-line prompt audio", "globe regions are large tap targets"],
          },
          NON_VERBAL: {
            prompt: "Tap the blue part of the globe.",
            responseMode: "pointing",
            supports: ["large tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-k-summ-03",
      title: "Finish the map like a mapmaker",
      skillId: "ncge.k2.S1.1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Finish the neighborhood map like a real mapmaker! Use the key: drag the tree symbol onto the park, the house symbol onto an empty home lot, and the wavy water symbol onto the pond.",
      difficulty: "stretch",
      assetRefs: ["img-neighborhood-map", "img-map-key"],
      choices: [
        { id: "tree-symbol", label: "Tree symbol", value: "zone-park" },
        { id: "house-symbol", label: "House symbol", value: "zone-home-lot" },
        { id: "water-symbol", label: "Wavy water symbol", value: "zone-pond" },
      ],
      rubric: {
        criteria: [
          {
            id: "symbol-use",
            description: "Matches each key symbol to the feature it stands for",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Places symbols without consulting the key; matches are random." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Matches two of three symbols, or all three after re-reading the key with help.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Consults the key independently and matches all three symbols correctly.",
              },
            ],
          },
          {
            id: "placement-accuracy",
            description: "Drops each symbol inside the correct map zone",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Symbols land outside their zones or off the map." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Symbols land near their zones with one needing repositioning.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All symbols land inside their correct zones on the first attempt.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each symbol onto its glowing outline on the map.",
            responseMode: "manipulation",
            supports: ["glowing target outlines", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: spread the large printed neighborhood mat on the floor. Hand the learner one wooden tree token and guide them to set it on the park; repeat with a house token on a home lot. Observe and record each placement.",
            responseMode: "manipulation",
            supports: ["floor mat with wooden symbol tokens", "one-token-at-a-time presentation"],
          },
        },
      },
    },
  ],
};

export const geographyKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ncge.k2.S1.1", "ncge.k2.S2.1", "ncge.k2.S3.1", "ncge.k2.S4.1"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity starter with a complete first-semester map-literacy sequence (what a map is, symbols and keys, neighborhood routes, the globe, nature-made vs people-built features) spanning instruction through summative mapmaking, with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG map assets.",
});

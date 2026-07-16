/**
 * Starter content pack for Atlas (Geography & World Cultures, K–2).
 *
 * Anchors: `ncge-geography-k2` skills.
 *
 * Complete authored instructional sequence for the kindergarten band:
 * what a map is (a picture from above), reading a classroom and
 * neighborhood map, land and water on the globe, the seven continents,
 * nature-made versus people-made features of places, and comparing homes
 * and meals across cultures. Inline-SVG maps, a globe, and feature scenes
 * keep the pack self-contained; every activity declares its functioning
 * levels explicitly with authored low-communication variants.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const CLASSROOM_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 140'><rect x='4' y='4' width='192' height='132' fill='#fdf6e3' stroke='#8d6e63' stroke-width='3'/><rect x='4' y='58' width='8' height='28' fill='#a1887f'/><text x='24' y='76' font-size='10' fill='#5d4037'>door</text><ellipse cx='140' cy='100' rx='42' ry='24' fill='#90caf9' stroke='#1565c0' stroke-width='2'/><text x='140' y='104' font-size='10' text-anchor='middle' fill='#0d47a1'>rug</text><rect x='30' y='14' width='52' height='22' fill='#ce93d8' stroke='#6a1b9a' stroke-width='2'/><text x='56' y='29' font-size='9' text-anchor='middle' fill='#4a148c'>teacher desk</text><rect x='128' y='14' width='60' height='16' fill='#a5d6a7' stroke='#2e7d32' stroke-width='2'/><text x='158' y='26' font-size='9' text-anchor='middle' fill='#1b5e20'>bookshelf</text></svg>`;
const GLOBE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 140'><circle cx='60' cy='60' r='50' fill='#64b5f6' stroke='#0d47a1' stroke-width='3'/><path d='M30 40 q14 -14 30 -6 q6 10 -6 16 q-18 6 -24 -10' fill='#81c784' stroke='#2e7d32'/><path d='M62 70 q16 -6 24 6 q4 12 -10 14 q-14 0 -14 -20' fill='#81c784' stroke='#2e7d32'/><path d='M36 78 q10 0 10 10 q-2 10 -12 6 q-6 -8 2 -16' fill='#81c784' stroke='#2e7d32'/><line x1='60' y1='110' x2='60' y2='126' stroke='#5d4037' stroke-width='5'/><rect x='38' y='126' width='44' height='8' rx='3' fill='#8d6e63'/></svg>`;
const NEIGHBORHOOD_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 130'><rect x='0' y='0' width='220' height='130' fill='#f1f8e9'/><rect x='0' y='55' width='220' height='22' fill='#9e9e9e'/><line x1='6' y1='66' x2='214' y2='66' stroke='#fff' stroke-width='2' stroke-dasharray='10 8'/><rect x='20' y='16' width='34' height='26' fill='#ffcc80' stroke='#e65100' stroke-width='2'/><polygon points='20,16 37,4 54,16' fill='#e65100'/><text x='37' y='50' font-size='9' text-anchor='middle' fill='#e65100'>house</text><rect x='150' y='10' width='52' height='32' fill='#ef9a9a' stroke='#b71c1c' stroke-width='2'/><rect x='170' y='26' width='12' height='16' fill='#b71c1c'/><text x='176' y='51' font-size='9' text-anchor='middle' fill='#b71c1c'>school</text><rect x='72' y='88' width='70' height='34' fill='#a5d6a7' stroke='#1b5e20' stroke-width='2'/><circle cx='92' cy='100' r='8' fill='#2e7d32'/><rect x='90' y='108' width='4' height='10' fill='#5d4037'/><text x='118' y='106' font-size='9' fill='#1b5e20'>park</text></svg>`;
const WORLD_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><rect x='4' y='4' width='232' height='122' fill='#90caf9' stroke='#0d47a1' stroke-width='3'/><path d='M30 26 q20 -10 34 2 q4 14 -12 18 q-20 2 -22 -20' fill='#aed581' stroke='#33691e'/><path d='M52 62 q12 -2 14 12 q0 16 -12 18 q-10 -12 -2 -30' fill='#aed581' stroke='#33691e'/><path d='M110 24 q12 -8 22 0 q6 8 -4 12 q-16 4 -18 -12' fill='#aed581' stroke='#33691e'/><path d='M112 46 q16 -4 20 12 q2 18 -12 22 q-14 -10 -8 -34' fill='#aed581' stroke='#33691e'/><path d='M150 22 q28 -8 44 8 q6 14 -14 18 q-30 2 -30 -26' fill='#aed581' stroke='#33691e'/><path d='M186 78 q14 -4 18 8 q0 10 -12 10 q-12 -4 -6 -18' fill='#aed581' stroke='#33691e'/><rect x='40' y='108' width='160' height='10' fill='#e3f2fd' stroke='#33691e'/></svg>`;
const MOUNTAIN_RIVER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='0' y='0' width='200' height='110' fill='#e8f5e9'/><polygon points='20,90 65,22 110,90' fill='#8d6e63' stroke='#4e342e' stroke-width='2'/><polygon points='55,37 65,22 75,37' fill='#fafafa'/><polygon points='95,90 140,40 185,90' fill='#a1887f' stroke='#4e342e' stroke-width='2'/><path d='M0 96 q40 -10 80 0 q60 12 120 -4 l0 18 l-200 0 z' fill='#4fc3f7' stroke='#0277bd' stroke-width='2'/></svg>`;
const TOWN_FEATURES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='0' y='0' width='200' height='110' fill='#eceff1'/><rect x='14' y='30' width='40' height='64' fill='#b0bec5' stroke='#37474f' stroke-width='2'/><g fill='#fff59d'><rect x='20' y='38' width='10' height='10'/><rect x='38' y='38' width='10' height='10'/><rect x='20' y='56' width='10' height='10'/><rect x='38' y='56' width='10' height='10'/><rect x='20' y='74' width='10' height='10'/><rect x='38' y='74' width='10' height='10'/></g><rect x='70' y='54' width='44' height='40' fill='#ffab91' stroke='#bf360c' stroke-width='2'/><polygon points='70,54 92,36 114,54' fill='#bf360c'/><path d='M126 84 q24 -26 60 0' fill='none' stroke='#5d4037' stroke-width='6'/><line x1='126' y1='84' x2='186' y2='84' stroke='#8d6e63' stroke-width='4'/><rect x='0' y='94' width='200' height='16' fill='#78909c'/></svg>`;
const HOMES_WORLD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 110'><rect x='0' y='0' width='230' height='110' fill='#fffde7'/><path d='M14 78 a26 22 0 0 1 52 0 z' fill='#e0e0e0' stroke='#616161' stroke-width='2'/><rect x='34' y='62' width='12' height='16' fill='#616161'/><text x='40' y='96' font-size='9' text-anchor='middle' fill='#424242'>round home</text><rect x='92' y='40' width='46' height='30' fill='#ffe082' stroke='#795548' stroke-width='2'/><polygon points='92,40 115,24 138,40' fill='#795548'/><line x1='100' y1='70' x2='100' y2='92' stroke='#5d4037' stroke-width='4'/><line x1='130' y1='70' x2='130' y2='92' stroke='#5d4037' stroke-width='4'/><path d='M84 92 l62 0' stroke='#4fc3f7' stroke-width='6'/><text x='115' y='106' font-size='9' text-anchor='middle' fill='#424242'>stilt home</text><rect x='168' y='34' width='48' height='58' fill='#ef9a9a' stroke='#b71c1c' stroke-width='2'/><g fill='#fff'><rect x='174' y='42' width='10' height='10'/><rect x='192' y='42' width='10' height='10'/><rect x='174' y='60' width='10' height='10'/><rect x='192' y='60' width='10' height='10'/></g><rect x='186' y='76' width='12' height='16' fill='#b71c1c'/><text x='192' y='104' font-size='9' text-anchor='middle' fill='#424242'>apartment</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "atlas-geography-k2-starter",
  title: "Atlas — Geography K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "K",
  skillGraphRefs: ["ncge-geography-k2"],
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
        "Maps, the globe, and place scenes are shown with spoken and printed prompts; learners find places by tapping map symbols, sort features, describe routes aloud, and draw simple maps of familiar spaces.",
      supports: ["read-aloud prompt audio", "labeled map visuals beside every question"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Map tasks are chunked into one landmark at a time with a modeled find-it example first; choice sets stay at three or fewer, map symbols are pre-taught, and extra thinking time is always on.",
      supports: ["modeled find-it example before each map task", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Place and feature questions accept a single word or a touch on the map instead of a sentence; route retelling accepts naming landmarks one word at a time.",
      supports: ["single-word answer stems", "touch-the-map answering"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping map regions, dragging place tiles, or pointing; land/water and nature/people-made evidence comes from sorting and touching, never from speech.",
      supports: ["tap-a-region map overlays", "drag-to-sort feature boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object exploration: a floor map built from blocks, a real globe or ball to spin and touch, and object baskets for rock/leaf versus toy-car sorting. Evidence is the learner's observable reach, touch, or placement recorded by the facilitator.",
      supports: ["floor-map block kit and touchable globe", "facilitator co-exploration script with object baskets"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-classroom-map",
      kind: "inline_svg",
      src: CLASSROOM_MAP_SVG,
      alt: "A bird's-eye classroom map showing a door on the left wall, a teacher desk at the top left, a bookshelf at the top right, and an oval story rug at the bottom right.",
    },
    {
      id: "img-globe",
      kind: "inline_svg",
      src: GLOBE_SVG,
      alt: "A globe on a stand: a blue ball mostly covered by ocean, with three green land shapes.",
    },
    {
      id: "img-neighborhood-map",
      kind: "inline_svg",
      src: NEIGHBORHOOD_MAP_SVG,
      alt: "A simple neighborhood map: a grey road across the middle, an orange house on the upper left, a red school on the upper right, and a green park with a tree below the road.",
    },
    {
      id: "img-world-map",
      kind: "inline_svg",
      src: WORLD_MAP_SVG,
      alt: "A flat world map with green land shapes of different sizes scattered on blue ocean, and a long icy land strip along the bottom.",
    },
    {
      id: "img-mountain-river",
      kind: "inline_svg",
      src: MOUNTAIN_RIVER_SVG,
      alt: "A nature scene with two brown mountains, one with a snowy top, and a wide blue river flowing along the bottom.",
    },
    {
      id: "img-town-features",
      kind: "inline_svg",
      src: TOWN_FEATURES_SVG,
      alt: "A town scene made by people: a tall grey building with yellow windows, an orange house with a peaked roof, an arched bridge, and a road along the bottom.",
    },
    {
      id: "img-homes-world",
      kind: "inline_svg",
      src: HOMES_WORLD_SVG,
      alt: "Three homes from around the world side by side: a round dome home, a wooden home standing on stilts over water, and a tall red apartment building.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "atlas-geo-inst-01",
      title: "A map is a picture from above",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A map is a picture of a place seen from ABOVE — like a bird flying over and looking straight down. Here is a map of a classroom. The rectangle by the wall is the door. The big oval is the story rug. The long shape at the top is the bookshelf. Maps use shapes and labels to show where things are, so we can find them without walking around!",
      difficulty: "intro",
      assetRefs: ["img-classroom-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "A map shows a place from above. Door. Rug. Bookshelf. Point to each one as it is named.",
            responseMode: "pointing",
            supports: ["one map symbol highlighted at a time", "symbol name spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Watch each place on the map light up while its name plays. Tap the shape that lights up.",
            responseMode: "pointing",
            supports: ["tap-along map highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a mini classroom on the floor with blocks — one block for the door, a round mat for the rug. Hold the learner's hand above it so they look down at it, then invite them to touch each block as you name it.",
            responseMode: "manipulation",
            supports: ["floor-map block kit", "look-down-and-touch co-exploration script"],
          },
        },
      },
    },
    {
      id: "atlas-geo-inst-02",
      title: "The globe is our Earth",
      skillId: "ncge.k2.S3.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A globe is a little model of our whole Earth — round like a ball, because Earth is round! The BLUE parts are water: huge oceans that stretch farther than you can see. The GREEN parts are land: the continents, where people, animals, and forests live. There are seven continents in all. Spin a globe and watch blue and green go by — mostly blue, because Earth has more ocean than land.",
      difficulty: "intro",
      assetRefs: ["img-globe"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The globe is Earth. Blue: water. Green: land. Point to blue. Point to green.",
            responseMode: "pointing",
            supports: ["color regions pulse when named", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the blue water when it glows. Tap the green land when it glows.",
            responseMode: "pointing",
            supports: ["glow-and-tap color regions", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a real globe or a blue-and-green ball. Spin it slowly and guide the learner's hand to rest on it. Say 'water' when their hand is on blue and 'land' on green. Accept touching and tracking the spinning globe as engagement.",
            responseMode: "manipulation",
            supports: ["touchable globe or textured ball", "hand-guided water/land naming routine"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "atlas-geo-guided-01",
      title: "Find the story rug",
      skillId: "ncge.k2.S1.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's find a place on the classroom map together. The story rug is the big soft oval where we sit. Remember — on a map we see its shape from above. Tap the story rug.",
      difficulty: "intro",
      assetRefs: ["img-classroom-map"],
      choices: [
        { id: "rug", label: "The big blue oval", correct: true },
        { id: "door", label: "The small rectangle in the left wall", correct: false },
        { id: "desk", label: "The purple rectangle at the top", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the rug on the map.",
            responseMode: "pointing",
            supports: ["map symbols speak their name on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the big oval shape on the map.",
            responseMode: "pointing",
            supports: ["enlarged tap targets on the map", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "atlas-geo-guided-02",
      title: "Blue on the globe",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the globe with me. So much of it is blue! What do the big BLUE parts of the globe show?",
      difficulty: "core",
      assetRefs: ["img-globe"],
      choices: [
        { id: "oceans", label: "Oceans full of water", correct: true },
        { id: "grass", label: "Big grassy fields", correct: false },
        { id: "roads", label: "Roads for cars", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "atlas-geo-guided-03",
      title: "Build the neighborhood map",
      skillId: "ncge.k2.S2.1",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's build a neighborhood map together. Drag each place tile to its spot: the HOUSE goes beside the road on the left, the SCHOOL goes at the other end of the road, and the PARK goes below the road next to the tree.",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "house", label: "House", value: "zone-left-of-road" },
        { id: "school", label: "School", value: "zone-right-of-road" },
        { id: "park", label: "Park", value: "zone-below-road" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag the house, the school, and the park to their spots on the map.",
            responseMode: "manipulation",
            supports: ["zones speak their name on touch", "one tile offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture tile onto its matching outline on the map.",
            responseMode: "manipulation",
            supports: ["outline silhouettes mark each zone", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a strip of grey paper on the floor as the road. Offer a toy house, a toy school block, and a green cloth park. Invite the learner to place each one along the road, guiding hand-under-hand if needed.",
            responseMode: "manipulation",
            supports: ["floor road strip with toy landmarks", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "atlas-geo-form-01",
      title: "Check: what does a map show?",
      skillId: "ncge.k2.S1.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Now you answer on your own. What does a map show us?",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "places", label: "Where places are, seen from above", correct: true },
        { id: "taste", label: "What food tastes like", correct: false },
        { id: "sound", label: "What songs sound like", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "atlas-geo-form-02",
      title: "Check: touch the land",
      skillId: "ncge.k2.S3.1",
      type: "tap",
      phase: "formative_check",
      prompt: "Here is the whole world on a flat map. Tap a piece of LAND — a place where people could stand.",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "land", label: "A green land shape", correct: true },
        { id: "ocean", label: "The blue ocean", correct: false },
        { id: "edge", label: "The dark border around the map", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap land — the green part.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "green regions outlined as targets"],
          },
          NON_VERBAL: {
            prompt: "Tap any green shape on the map.",
            responseMode: "pointing",
            supports: ["large land-region tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "atlas-geo-form-03",
      title: "Check: made by nature",
      skillId: "ncge.k2.S4.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Places have nature-made features and people-made features. Which one of these did NATURE make, all by itself?",
      difficulty: "core",
      assetRefs: ["img-mountain-river"],
      choices: [
        { id: "mountain", label: "A mountain", correct: true },
        { id: "bridge", label: "A bridge", correct: false },
        { id: "house", label: "A house", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mountain, bridge, house — which one did nature make? Say one word or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture beside each choice"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "atlas-geo-reteach-01",
      title: "Reteach: the toy-town trick",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Maps can feel tricky, so here is the toy-town trick. Put some toys on the floor — a block, a car, a cup. Now STAND UP and look straight down at them. The tops you see are exactly what a map draws! The block looks like a square, the cup looks like a circle. A map is just the tops of things, drawn on paper.",
      difficulty: "intro",
      assetRefs: ["img-classroom-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Put toys down. Stand up. Look down. The tops you see — that is a map.",
            responseMode: "pointing",
            supports: ["photo pairs: toy from the side, toy from above", "point to the matching top-view"],
          },
          NON_VERBAL: {
            prompt: "Look at each toy, then tap the shape that shows its top — square for the block, circle for the cup.",
            responseMode: "selection",
            supports: ["side-view/top-view matching board", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a block and a cup on a tray. Lift the learner's hand to touch the TOP of each object, then touch a square card and a circle card. Accept touching object tops and cards in sequence as participation.",
            responseMode: "manipulation",
            supports: ["object tray with shape cards", "touch-the-top guided routine"],
          },
        },
      },
    },
    {
      id: "atlas-geo-reteach-02",
      title: "Reteach: finger trip around the globe",
      skillId: "ncge.k2.S3.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn land and water a slower way — with a finger trip. Put your finger anywhere blue. Say 'splash!' — you are in the ocean, so you would need a boat. Now slide your finger until it reaches green. Say 'land!' — you can stand, build, and walk here. Every time your finger crosses from blue to green, you have sailed from ocean to a continent.",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on blue: say 'splash'. Slide to green: say 'land'.",
            responseMode: "single_word",
            supports: ["one-word call-and-response", "finger path lights up as it moves"],
          },
          NON_VERBAL: {
            prompt: "Slide your finger from blue water to green land. The map chimes when you reach land.",
            responseMode: "gesture",
            supports: ["arrival chime on land regions", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a tray with a wet blue cloth and a dry green cloth. Guide the learner's hand from the wet 'ocean' to the dry 'land', naming each. Accept the learner feeling both textures and returning to either on request.",
            responseMode: "manipulation",
            supports: ["wet/dry texture tray for ocean and land", "hand-guided texture exploration"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "atlas-geo-ind-01",
      title: "Find the door on your own",
      skillId: "ncge.k2.S1.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Your turn, map reader! We line up at the door when it is time to go outside. Find it on the classroom map all by yourself and tap it.",
      difficulty: "core",
      assetRefs: ["img-classroom-map"],
      choices: [
        { id: "door", label: "The opening in the left wall", correct: true },
        { id: "bookshelf", label: "The green shape at the top right", correct: false },
        { id: "rug", label: "The oval at the bottom", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the door on the map — the gap in the left wall.",
            responseMode: "pointing",
            supports: ["enlarged tap targets", "wall edges traced in high contrast"],
          },
        },
      },
    },
    {
      id: "atlas-geo-ind-02",
      title: "How many continents?",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Earth's big pieces of land are called continents. How many continents does Earth have?",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "seven", label: "Seven", correct: true },
        { id: "two", label: "Two", correct: false },
        { id: "hundred", label: "One hundred", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "atlas-geo-ind-03",
      title: "Nature-made or people-made?",
      skillId: "ncge.k2.S4.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort the features of a place! Drag each card to its side: NATURE-MADE things go by the mountain, PEOPLE-MADE things go by the tall building.",
      difficulty: "core",
      assetRefs: ["img-mountain-river", "img-town-features"],
      choices: [
        { id: "river", label: "River", value: "zone-nature" },
        { id: "mountain", label: "Mountain", value: "zone-nature" },
        { id: "forest", label: "Forest", value: "zone-nature" },
        { id: "bridge", label: "Bridge", value: "zone-people" },
        { id: "school-bldg", label: "School building", value: "zone-people" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag nature things to the mountain. Drag people-made things to the building.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card to the mountain side or the building side.",
            responseMode: "manipulation",
            supports: ["picture-only cards", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "atlas-geo-ind-04",
      title: "Map your bedroom",
      skillId: "ncge.k2.S2.1",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Be the map maker! Draw a simple map of your bedroom from above: draw your bed as a rectangle, mark where the door is, and add one more thing you keep in your room — a toy box, a lamp, or a window.",
      difficulty: "stretch",
      assetRefs: ["img-classroom-map"],
      rubric: {
        criteria: [
          {
            id: "birds-eye-view",
            description: "Draws the room from above (top-down shapes, not side-view pictures)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws side-view objects (a bed with legs, a standing lamp) rather than tops of things.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mixes top-down and side-view shapes; switches to top-down when reminded of the toy-town trick.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses top-down shapes for every feature without prompting.",
              },
            ],
          },
          {
            id: "feature-placement",
            description: "Places at least three features in relative positions that match the real room",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Fewer than three features, or features scattered with no relation to the real room.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Three features drawn; one is out of place when the learner tours the map aloud.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Three or more features whose positions match the real room when described.",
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
              "Build your bedroom map with stickers: drag the bed, door, and one more furniture sticker onto the room outline where they belong.",
            responseMode: "manipulation",
            supports: ["furniture-sticker palette replaces freehand drawing", "room outline canvas with snap assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a tray, place a small box as the bed. Invite the learner to put a block where the door is and a second block for a toy shelf, guiding hand-under-hand. Photograph the tray map as the work sample.",
            responseMode: "manipulation",
            supports: ["tray-map block kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "atlas-geo-ind-05",
      title: "Homes around the world",
      skillId: "ncge.k2.S10.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the three homes: a round dome home, a stilt home standing over water, and a tall apartment building. They look different, but they are all alike in one important way. What is it?",
      difficulty: "core",
      assetRefs: ["img-homes-world"],
      choices: [
        { id: "safe", label: "They all keep the people inside safe and dry", correct: true },
        { id: "snow", label: "They are all made of snow", correct: false },
        { id: "same", label: "They all look exactly the same inside", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "atlas-geo-trans-01",
      title: "Your trip in your head",
      skillId: "ncge.k2.S2.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "You have a map in your head of places you go every day! Think about your trip to school, or the walk from your bedroom to the kitchen. Name TWO things you pass on the way, in the order you pass them.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-neighborhood-map"],
      rubric: {
        criteria: [
          {
            id: "landmark-recall",
            description: "Recalls real landmarks from a familiar route",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no landmarks, or names things not on the route, even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one real landmark, or two with adult prompts ('what comes after the door?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names two or more real landmarks from the route.",
              },
            ],
          },
          {
            id: "route-order",
            description: "Puts the landmarks in travel order",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Landmarks given with no order, or order does not match the route." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Orders the landmarks correctly after being asked 'which one comes first?'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives the landmarks in correct travel order using order words ('first... then...').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your walk to the kitchen: say one thing you pass. Now one more.",
            responseMode: "single_word",
            supports: ["one-landmark-at-a-time stems", "photo prompts of common home landmarks"],
          },
        },
      },
    },
    {
      id: "atlas-geo-trans-02",
      title: "Dinner in two homes",
      skillId: "ncge.k2.S10.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At your house, dinner might be pasta with forks. At your friend's house, dinner is rice with chopsticks. What does this show about families around the world?",
      difficulty: "stretch",
      assetRefs: ["img-homes-world"],
      choices: [
        {
          id: "different-ok",
          label: "Different families can eat different foods, and both ways are good",
          correct: true,
        },
        { id: "wrong-way", label: "One of the families is eating the wrong way", correct: false },
        { id: "same-dinner", label: "Everyone in the world eats the same dinner", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at snack or mealtime, set out a spoon and a pair of child-safe chopsticks. Let the learner touch and try both tools with a soft food. Name each tool and where families use it. Accept exploring both tools as engagement.",
            responseMode: "manipulation",
            supports: ["real eating-tool exploration kit", "facilitator naming script for each tool"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "atlas-geo-summ-01",
      title: "Map reader's badge: find the park",
      skillId: "ncge.k2.S1.1",
      type: "tap",
      phase: "summative",
      prompt:
        "Time to earn your map reader's badge! On the neighborhood map, find the park — the green place with a tree where kids play — and tap it.",
      difficulty: "core",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "park", label: "The green space with the tree, below the road", correct: true },
        { id: "house", label: "The orange building with the pointed roof", correct: false },
        { id: "road", label: "The grey stripe across the middle", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "symbol-find",
            description: "Locates a named place on the map from its symbol (observed tap)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Taps unrelated map areas even after the place is described again.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Taps the park after one clue is repeated (green, tree, below the road).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Taps the park on the first ask with no repeated clues.",
              },
            ],
          },
          {
            id: "map-words",
            description: "Uses position words to say where the park is (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot describe the park's position on the map." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one position clue with support ('it's by the road').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Says the park is below the road / across from the house without help.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the park — green, with a tree.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "map symbols speak their name on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the green place with the tree on the map.",
            responseMode: "pointing",
            supports: ["large map tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "atlas-geo-summ-02",
      title: "What the globe's colors tell us",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last globe question! Look carefully at how much blue and how much green the globe shows. Which sentence tells the truth about our Earth?",
      difficulty: "stretch",
      assetRefs: ["img-globe"],
      choices: [
        { id: "mostly-ocean", label: "Most of Earth is covered by blue ocean", correct: true },
        { id: "mostly-land", label: "Most of Earth is covered by green land", correct: false },
        { id: "no-water", label: "Earth has no water at all", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "globe-reading",
            description: "Reads the globe's colors as amounts of land and water (observed choice)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a statement that contradicts the globe, even after looking again.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly after being prompted to compare how much blue and green they see.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses correctly on the first look and points to the blue as evidence.",
              },
            ],
          },
          {
            id: "geo-vocabulary",
            description: "Uses the words ocean, land, or continent in the follow-up explanation",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses only color words ('lots of blue') with no geography words." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses ocean or land when the word is offered ('is the blue ocean or sky?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously says the blue is ocean and the green is land or continents.",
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
      id: "atlas-geo-summ-03",
      title: "Draw a place with nature and people things",
      skillId: "ncge.k2.S4.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw a place you know — your street, a park, or somewhere you visited. Put in ONE nature-made feature (a tree, a hill, a river) and ONE people-made feature (a house, a road, a bridge). Then tell which is which.",
      difficulty: "stretch",
      assetRefs: ["img-mountain-river", "img-town-features"],
      rubric: {
        criteria: [
          {
            id: "both-feature-kinds",
            description: "Drawing includes at least one nature-made and one people-made feature",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows only one kind of feature, or features that cannot be identified.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Both kinds appear after a prompt to add the missing kind.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both kinds appear in the first drawing without prompting.",
              },
            ],
          },
          {
            id: "classify-features",
            description: "Correctly tells or shows which feature nature made and which people made",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cannot say or show which feature is which, or reverses both.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Classifies one feature correctly alone and the other with a hint.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Classifies both features correctly by pointing or naming without help.",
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
              "Build your place with stickers: drag one nature sticker (tree, hill, or river) and one people-made sticker (house, road, or bridge) onto the scene, then point to the nature one when asked.",
            responseMode: "manipulation",
            supports: ["nature and people-made sticker palettes", "point-to-classify follow-up instead of speech"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a basket with a real leaf and rock (nature) and a toy car and block (people-made). Invite the learner to place them on a green cloth scene. Observe which objects the learner explores and accept placements as the work sample; photograph the scene.",
            responseMode: "manipulation",
            supports: ["real-object nature/people basket", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const atlasStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncge.k2.S1.1",
    "ncge.k2.S2.1",
    "ncge.k2.S3.1",
    "ncge.k2.S4.1",
    "ncge.k2.S10.1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete 20-activity instructional sequence across all five NCGE starter skills — direct instruction on maps-from-above and the globe, guided map reading and neighborhood building, independent practice with formative checks, toy-town and finger-trip reteaches, mental-map and food-culture transfer, and summative evidence with rubrics. Adds explicit five-level adaptations with authored low-communication variants and seven checksum-verified inline-SVG map, globe, and place-feature assets.",
});

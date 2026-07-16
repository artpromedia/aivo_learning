/**
 * History, grades 3-5 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `c3-social-studies-3-8` (grade 3-5 indicators). The arc runs one
 * historical investigation — "Why was the town of Riverdale built
 * beside a river, and how has it changed since 1850?" — through the
 * C3 inquiry loop: asking focused questions (D1.1.3-5), sorting and
 * evaluating primary vs. secondary sources (D3.1.3-5), reading an
 * 1885 town map with its key and compass rose (D2.Geo.2.3-5),
 * explaining settlement near water (D2.Geo.6.3-5), tracing change and
 * continuity on a timeline (D2.His.1.3-5), weighing two honest but
 * different accounts of the same event (D2.His.4.3-5), and knowing
 * who to ask about civic life today (D2.Civ.6.3-5).
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const TIMELINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 95'><line x1='15' y1='48' x2='285' y2='48' stroke='#333' stroke-width='3'/><polygon points='285,48 273,42 273,54' fill='#333'/><circle cx='48' cy='48' r='6' fill='#2a7de1'/><circle cx='120' cy='48' r='6' fill='#1f9d55'/><circle cx='192' cy='48' r='6' fill='#e8710a'/><circle cx='258' cy='48' r='6' fill='#d3387f'/><text x='48' y='30' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>1850</text><text x='120' y='30' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>1885</text><text x='192' y='30' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>1920</text><text x='258' y='30' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>1968</text><text x='48' y='68' font-size='8' text-anchor='middle' fill='#555' font-family='sans-serif'>ferry landing</text><text x='120' y='68' font-size='8' text-anchor='middle' fill='#555' font-family='sans-serif'>railroad arrives</text><text x='192' y='68' font-size='8' text-anchor='middle' fill='#555' font-family='sans-serif'>electric lights</text><text x='258' y='68' font-size='8' text-anchor='middle' fill='#555' font-family='sans-serif'>highway built</text><text x='150' y='88' font-size='9' text-anchor='middle' fill='#888' font-family='sans-serif'>Riverdale over time</text></svg>`;
const OLD_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 175'><rect x='2' y='2' width='236' height='171' fill='#f4e8cd' stroke='#8a6d3b' stroke-width='3'/><text x='120' y='18' font-size='11' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>RIVERDALE · 1885</text><path d='M2 100 q60 -16 120 0 q60 16 116 0' fill='none' stroke='#7fb3e6' stroke-width='16'/><rect x='108' y='84' width='10' height='30' fill='#8a6d3b'/><rect x='56' y='108' width='24' height='20' fill='#b5854a' stroke='#6b4c1a'/><circle cx='84' cy='118' r='9' fill='none' stroke='#555' stroke-width='2.5'/><line x1='75' y1='118' x2='93' y2='118' stroke='#555' stroke-width='2'/><line x1='84' y1='109' x2='84' y2='127' stroke='#555' stroke-width='2'/><rect x='148' y='42' width='30' height='22' fill='#e07b7b' stroke='#a14b4b'/><line x1='153' y1='42' x2='153' y2='28' stroke='#555' stroke-width='2'/><polygon points='153,28 165,31 153,35' fill='#2a7de1'/><circle cx='30' cy='40' r='15' fill='none' stroke='#6b4c1a' stroke-width='2'/><line x1='30' y1='53' x2='30' y2='29' stroke='#6b4c1a' stroke-width='2'/><polygon points='30,25 26,33 34,33' fill='#6b4c1a'/><text x='30' y='22' font-size='9' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>N</text><rect x='148' y='120' width='84' height='48' fill='#fff' stroke='#8a6d3b'/><text x='190' y='132' font-size='8' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>KEY</text><circle cx='158' cy='142' r='5' fill='none' stroke='#555' stroke-width='2'/><line x1='153' y1='142' x2='163' y2='142' stroke='#555' stroke-width='1.5'/><text x='168' y='145' font-size='7' fill='#333' font-family='sans-serif'>= flour mill</text><rect x='153' y='152' width='9' height='7' fill='#e07b7b'/><text x='168' y='159' font-size='7' fill='#333' font-family='sans-serif'>= school</text></svg>`;
const THEN_NOW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 135'><rect x='4' y='4' width='132' height='127' fill='#f4e8cd' stroke='#8a6d3b' stroke-width='2'/><text x='70' y='18' font-size='9' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>THEN · 1900</text><rect x='40' y='24' width='58' height='12' fill='#fff' stroke='#888'/><text x='69' y='33' font-size='7' text-anchor='middle' fill='#333' font-family='sans-serif'>MAIN ST</text><ellipse cx='42' cy='92' rx='17' ry='10' fill='#8a5a2b'/><rect x='55' y='84' width='6' height='6' fill='#8a5a2b'/><line x1='32' y1='100' x2='32' y2='114' stroke='#8a5a2b' stroke-width='3'/><line x1='50' y1='100' x2='50' y2='114' stroke='#8a5a2b' stroke-width='3'/><rect x='66' y='84' width='36' height='18' fill='#b5854a' stroke='#6b4c1a'/><circle cx='74' cy='108' r='7' fill='none' stroke='#333' stroke-width='2'/><circle cx='94' cy='108' r='7' fill='none' stroke='#333' stroke-width='2'/><line x1='118' y1='50' x2='118' y2='112' stroke='#555' stroke-width='3'/><rect x='113' y='42' width='10' height='10' fill='#f2c14e' stroke='#8a6d3b'/><rect x='144' y='4' width='132' height='127' fill='#e8f4fd' stroke='#3d6ea5' stroke-width='2'/><text x='210' y='18' font-size='9' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>NOW · TODAY</text><rect x='180' y='24' width='58' height='12' fill='#fff' stroke='#888'/><text x='209' y='33' font-size='7' text-anchor='middle' fill='#333' font-family='sans-serif'>MAIN ST</text><rect x='168' y='86' width='52' height='16' rx='6' fill='#d3387f'/><rect x='178' y='78' width='30' height='12' rx='4' fill='#7fb3e6'/><circle cx='180' cy='106' r='7' fill='#333'/><circle cx='208' cy='106' r='7' fill='#333'/><line x1='250' y1='48' x2='250' y2='112' stroke='#555' stroke-width='3'/><rect x='243' y='36' width='14' height='30' rx='3' fill='#333'/><circle cx='250' cy='43' r='4' fill='#e05555'/><circle cx='250' cy='51' r='4' fill='#f2c14e'/><circle cx='250' cy='59' r='4' fill='#63c26a'/></svg>`;
const SOURCES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 112'><rect x='10' y='14' width='64' height='84' rx='4' fill='#b5854a' stroke='#6b4c1a' stroke-width='2'/><line x1='20' y1='36' x2='64' y2='36' stroke='#f4e8cd' stroke-width='2'/><line x1='20' y1='48' x2='64' y2='48' stroke='#f4e8cd' stroke-width='2'/><line x1='20' y1='60' x2='52' y2='60' stroke='#f4e8cd' stroke-width='2'/><text x='42' y='90' font-size='8' text-anchor='middle' fill='#fff' font-family='sans-serif'>DIARY</text><rect x='94' y='14' width='64' height='84' fill='#fff' stroke='#999' stroke-width='2'/><rect x='101' y='21' width='50' height='50' fill='#9db8ce'/><polygon points='104,71 122,44 140,71' fill='#5a768c'/><circle cx='140' cy='32' r='6' fill='#f2c14e'/><text x='126' y='90' font-size='7' text-anchor='middle' fill='#333' font-family='sans-serif'>PHOTOGRAPH</text><rect x='178' y='14' width='64' height='84' rx='4' fill='#2a7de1' stroke='#1d558f' stroke-width='2'/><line x1='188' y1='34' x2='232' y2='34' stroke='#fff' stroke-width='3'/><line x1='188' y1='46' x2='224' y2='46' stroke='#cfe3f7' stroke-width='2'/><line x1='188' y1='56' x2='224' y2='56' stroke='#cfe3f7' stroke-width='2'/><text x='210' y='90' font-size='7' text-anchor='middle' fill='#fff' font-family='sans-serif'>TEXTBOOK</text></svg>`;
const RIVER_MILL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 130'><rect x='0' y='0' width='220' height='130' fill='#eef7e9'/><rect x='0' y='70' width='220' height='26' fill='#7fb3e6'/><path d='M0 78 q14 -5 28 0 q14 5 28 0 q14 -5 28 0 q14 5 28 0 q14 -5 28 0 q14 5 28 0 q14 -5 28 0' fill='none' stroke='#bcd9ef' stroke-width='2'/><rect x='40' y='38' width='40' height='32' fill='#b5854a' stroke='#6b4c1a' stroke-width='2'/><polygon points='36,38 60,22 84,38' fill='#8a5a2b'/><circle cx='88' cy='76' r='15' fill='none' stroke='#5a4632' stroke-width='3'/><line x1='73' y1='76' x2='103' y2='76' stroke='#5a4632' stroke-width='2'/><line x1='88' y1='61' x2='88' y2='91' stroke='#5a4632' stroke-width='2'/><polygon points='130,52 140,42 150,52' fill='#a1543a'/><rect x='133' y='52' width='14' height='12' fill='#d97f4a'/><polygon points='158,52 168,42 178,52' fill='#a1543a'/><rect x='161' y='52' width='14' height='12' fill='#d97f4a'/><polygon points='186,52 196,42 206,52' fill='#a1543a'/><rect x='189' y='52' width='14' height='12' fill='#d97f4a'/><path d='M160 88 q12 8 24 0 l-4 8 q-8 4 -16 0 z' fill='#8a5a2b'/><line x1='172' y1='88' x2='172' y2='72' stroke='#555' stroke-width='2'/><polygon points='172,72 186,78 172,84' fill='#fff' stroke='#888'/></svg>`;
const TOWN_HALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 125'><rect x='20' y='52' width='120' height='56' fill='#d9cbb0' stroke='#8a6d3b' stroke-width='2'/><polygon points='10,52 80,16 150,52' fill='#8a6d3b'/><rect x='34' y='62' width='9' height='46' fill='#fff' stroke='#b0a48e'/><rect x='58' y='62' width='9' height='46' fill='#fff' stroke='#b0a48e'/><rect x='94' y='62' width='9' height='46' fill='#fff' stroke='#b0a48e'/><rect x='118' y='62' width='9' height='46' fill='#fff' stroke='#b0a48e'/><rect x='71' y='80' width='18' height='28' fill='#6b4c1a'/><rect x='52' y='38' width='56' height='12' fill='#fff' stroke='#8a6d3b'/><text x='80' y='47' font-size='8' text-anchor='middle' fill='#6b4c1a' font-family='sans-serif'>TOWN HALL</text><rect x='112' y='92' width='26' height='20' fill='#2a7de1' stroke='#1d558f' stroke-width='2'/><line x1='118' y1='96' x2='132' y2='96' stroke='#fff' stroke-width='2'/><text x='125' y='108' font-size='7' text-anchor='middle' fill='#fff' font-family='sans-serif'>VOTE</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "history-3-5-fall-2026",
  title: "History · Grades 3-5 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "3",
  skillGraphRefs: ["c3-social-studies-3-8"],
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
        "Full spoken and written investigation prompts with the timeline, old map, or source cards beside every question; learners respond by selecting, speaking, dragging event cards, or drawing then-and-now posters.",
      supports: ["read-aloud prompt audio", "evidence pictures beside every item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Inquiry steps are chunked one at a time — question, then source, then conclusion — with a modeled think-aloud before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled think-aloud before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Historical-thinking questions accept a single word or a touch: sources are sorted by tapping cards, question stems are chosen by saying one question word, and map features are answered by pointing.",
      supports: ["single-word answer stems", "tappable source and map cards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping or dragging: timelines are built by dragging event cards, sources are chosen by tapping, and map evidence is gathered by pointing — never by speech.",
      supports: ["drag-and-drop timeline boards", "tap-to-choose source cards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated exploration of real old-and-new object pairs (a wooden clothespin and a plastic clip, a metal key and a key card), object cards placed along a floor-rope timeline, and photographs sorted into baskets; change-over-time evidence is observed from the learner's touching, placing, and choosing actions.",
      supports: ["old-and-new real-object kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-town-timeline",
      kind: "inline_svg",
      src: TIMELINE_SVG,
      alt: "A timeline of Riverdale with four dated dots: 1850 ferry landing, 1885 railroad arrives, 1920 electric lights, and 1968 highway built.",
    },
    {
      id: "img-old-map",
      kind: "inline_svg",
      src: OLD_MAP_SVG,
      alt: "An 1885 parchment map of Riverdale: a blue river crosses the middle with a bridge, a mill with a wheel symbol stands on the south bank, a red school with a flag stands north of the river, a compass rose points north, and a key explains the mill and school symbols.",
    },
    {
      id: "img-then-now",
      kind: "inline_svg",
      src: THEN_NOW_SVG,
      alt: "Two pictures of Main Street: THEN (1900) shows a horse pulling a cart past a gas lamp, and NOW (today) shows a car at an electric traffic light — the MAIN ST sign appears in both.",
    },
    {
      id: "img-sources",
      kind: "inline_svg",
      src: SOURCES_SVG,
      alt: "Three source cards: a handwritten diary, an old photograph of mountains in a white frame, and a shiny blue modern textbook.",
    },
    {
      id: "img-river-mill",
      kind: "inline_svg",
      src: RIVER_MILL_SVG,
      alt: "Riverdale's beginnings: a mill with a waterwheel on a river, a cluster of houses beside it, and a small sailboat carrying goods on the water.",
    },
    {
      id: "img-town-hall",
      kind: "inline_svg",
      src: TOWN_HALL_SVG,
      alt: "A town hall with columns and a TOWN HALL sign, with a blue ballot box labeled VOTE standing out front.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "hist-35-inst-01",
      title: "The case of Riverdale",
      skillId: "c3.3.D1.Q1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Historians are detectives of time, and every good investigation starts with a FOCUSED question — one you can actually answer with evidence. Our case this unit: 'Why was the town of Riverdale built beside a river, and how has it changed since 1850?' Notice what makes that question strong: it names a place, a time, and something to figure out. 'What is history?' is too big to answer. 'What color was the mayor's hat?' is too small to matter. Aim between the two.",
      difficulty: "intro",
      assetRefs: ["img-river-mill"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Historians ask questions about the past. Our question: why build a town by a river? Point to the river in the picture.",
            responseMode: "pointing",
            supports: ["one idea per screen", "picture features highlight as named"],
          },
        },
      },
    },
    {
      id: "hist-35-inst-02",
      title: "Evidence: primary and secondary sources",
      skillId: "c3.5.D3.Src.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Evidence comes in two flavors. A PRIMARY source was made by someone who was there at the time — a diary, a letter, a photograph snapped that very day. A SECONDARY source was made later by someone who studied the primary sources — a textbook, an encyclopedia, a documentary. Both are useful, but the primary source is your eyewitness. Ask of every source: who made this, when did they make it, and how could they know?",
      difficulty: "intro",
      assetRefs: ["img-sources"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three source cards light up in turn. The eyewitness cards glow first — the diary and the photograph. The made-later card glows next — the textbook. Tap each card as it glows.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "hist-35-inst-03",
      title: "Maps remember, too",
      skillId: "c3.3.D2.Geo.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "An old map is evidence with a picture. To read one, use its three helpers. The KEY tells you what each symbol means. The COMPASS ROSE shows which way is north. The SCALE tells how far apart places really are. On this 1885 map of Riverdale, the key says the wheel symbol marks the flour mill — and look where the mill sits: right on the river.",
      difficulty: "intro",
      assetRefs: ["img-old-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Old maps show the past. The key explains the symbols. Point to the key box. Now point to the compass arrow.",
            responseMode: "pointing",
            supports: ["map helpers highlight one at a time", "one-line prompt audio"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "hist-35-guided-01",
      title: "Pick the focused question",
      skillId: "c3.3.D1.Q1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's choose a research question together. Your class wants to study Riverdale's past. Test each option: does it name a place and time, and can evidence answer it? Which question passes the test?",
      difficulty: "core",
      choices: [
        {
          id: "focused",
          label: "How did the railroad change Riverdale's Main Street after 1885?",
          correct: true,
        },
        { id: "too-big", label: "What is everything that ever happened everywhere?", correct: false },
        { id: "opinion", label: "Is history good or bad?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "hist-35-guided-02",
      title: "Sort the sources with me",
      skillId: "c3.5.D3.Src.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We are investigating the mill workers of 1885. Walk through it with me — for each source, ask: was its maker THERE in 1885? Which of these is a PRIMARY source for our question?",
      difficulty: "core",
      assetRefs: ["img-sources"],
      choices: [
        {
          id: "letter",
          label: "A letter a mill worker wrote to her sister in 1885",
          correct: true,
        },
        { id: "website", label: "A website about old mills built last year", correct: false },
        { id: "textbook", label: "A chapter in a brand-new history textbook", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Who was actually there in 1885? Tap that source card.",
            responseMode: "selection",
            supports: ["source cards read aloud on touch", "was-there icon on each card"],
          },
        },
      },
    },
    {
      id: "hist-35-guided-03",
      title: "Read the old map's key",
      skillId: "c3.3.D2.Geo.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's use the 1885 map's key together. Find the symbol that looks like a wheel with spokes. According to the key, what building does that symbol mark?",
      difficulty: "core",
      assetRefs: ["img-old-map"],
      choices: [
        { id: "mill", label: "The flour mill on the river", correct: true },
        { id: "theater", label: "The movie theater", correct: false },
        { id: "airport", label: "The town airport", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Find the wheel symbol in the map's key, then tap the same symbol out on the map.",
            responseMode: "pointing",
            supports: ["key rows are enlarged tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "hist-35-form-01",
      title: "Check: change and continuity",
      skillId: "c3.3.D2.His.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. Compare the two pictures of Main Street — 1900 and today. Which answer names a real CHANGE and a real CONTINUITY (something that stayed the same)?",
      difficulty: "core",
      assetRefs: ["img-then-now"],
      choices: [
        {
          id: "correct-pair",
          label: "Change: horse carts became cars. Continuity: it is still Main Street",
          correct: true,
        },
        {
          id: "wrong-pair",
          label: "Change: the street moved to another town. Continuity: everyone still rides horses",
          correct: false,
        },
        { id: "no-change", label: "Nothing at all changed between the two pictures", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Look at THEN and NOW. Tap the one thing that appears in BOTH pictures.",
            responseMode: "pointing",
            supports: ["picture features are tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay an old photograph and a new photograph of the same street side by side, with a toy horse and a toy car between them. Guide the learner to set the horse on the old picture and the car on the new one. Observe each placement.",
            responseMode: "manipulation",
            supports: ["paired then/now photo boards", "toy-object placement protocol"],
          },
        },
      },
    },
    {
      id: "hist-35-form-02",
      title: "Check: why beside the river?",
      skillId: "c3.4.D2.Geo.6",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Riverdale's first settlers built the mill and their homes right beside the river in 1850. What did the river actually give them?",
      difficulty: "core",
      assetRefs: ["img-river-mill"],
      choices: [
        {
          id: "power-transport",
          label: "Water power to turn the mill wheel, and an easy way to move goods by boat",
          correct: true,
        },
        { id: "rain", label: "Protection from ever being rained on", correct: false },
        { id: "cables", label: "Free electricity from underwater cables", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Why build beside the river? Tap the card: 'wheel power and boats' or 'no reason'.",
            responseMode: "selection",
            supports: ["two-card simplified choice", "picture icons on each card"],
          },
        },
      },
    },
    {
      id: "hist-35-form-03",
      title: "Check: ask your own question",
      skillId: "c3.3.D1.Q1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Your turn to be the historian. Ask ONE focused question you could investigate about your own school's past. Begin with Who, What, When, Where, Why, or How.",
      expectedAnswer: "who|what|when|where|why|how",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a question word for your school-history question and say it: who, when, or why.",
            responseMode: "single_word",
            supports: ["question-stem word cards", "single-word answer accepted"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "hist-35-reteach-01",
      title: "Reteach: the 'Were you there?' test",
      skillId: "c3.5.D3.Src.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still unsure about primary and secondary? Here is a slower way. Hold the source in your mind and ask its maker ONE question: 'Were you there when it happened?' The 1885 letter writer — was she there? Yes, she was living it: PRIMARY. The textbook author writing a century later — was he there? No, he read about it: SECONDARY. That is the entire test. One question, asked of every source, sorts them all.",
      difficulty: "intro",
      assetRefs: ["img-sources"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ask each source: were you there? Yes = primary. No = secondary. Point to the diary — a 'yes' card.",
            responseMode: "pointing",
            supports: ["yes/no icons over each card", "slowed one-card-at-a-time pacing"],
          },
        },
      },
    },
    {
      id: "hist-35-reteach-02",
      title: "Reteach: change in layers",
      skillId: "c3.3.D2.His.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "If change over time feels blurry, look at ONE layer at a time. Layer one — the road: dirt in 1900, paved today. Changed. Layer two — the lights: a gas lamp then, an electric signal now. Changed. Layer three — the street's shape and the name on the sign: the same in both pictures. Some layers change fast, some change slowly, and some hold still for a hundred years. Historians check every layer before they decide.",
      difficulty: "intro",
      assetRefs: ["img-then-now"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The pictures compare one layer at a time — road, lights, street sign. Tap the layer that stayed the same.",
            responseMode: "pointing",
            supports: ["layer-by-layer highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: present a real old-and-new object pair — a wooden clothespin and a plastic chip clip. Let the learner hold each. Say 'old' and 'new' while touching each object, then ask for 'old'; observe which object the learner touches, lifts, or hands over.",
            responseMode: "manipulation",
            supports: ["old-and-new real-object kit", "touch-on-request observation protocol"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "hist-35-ind-01",
      title: "Build Riverdale's timeline",
      skillId: "c3.3.D2.His.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build the town's timeline all by yourself. Put Riverdale's four big events in order from earliest to latest: the ferry landing opens, the railroad arrives, electric streetlights come to Main Street, the highway is built.",
      difficulty: "core",
      assetRefs: ["img-town-timeline"],
      choices: [
        { id: "ferry", label: "Ferry landing opens (1850)", value: "slot-1-earliest" },
        { id: "railroad", label: "Railroad arrives (1885)", value: "slot-2" },
        { id: "lights", label: "Electric streetlights (1920)", value: "slot-3" },
        { id: "highway", label: "Highway built (1968)", value: "slot-4-latest" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each event card onto the timeline, left to right, oldest first.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "event pictures on every card"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stretch a rope on the floor as the timeline. Give the learner three object blocks — a boat, a train, and a car. Model placing the boat at the rope's start, then invite the learner to place the train and the car farther along. Observe the order of placements.",
            responseMode: "manipulation",
            supports: ["floor-rope timeline with object blocks", "model-then-place co-engagement routine"],
          },
        },
      },
    },
    {
      id: "hist-35-ind-02",
      title: "Read the timeline",
      skillId: "c3.3.D2.His.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Use the finished Riverdale timeline. Which event happened right AFTER the railroad arrived in 1885?",
      difficulty: "core",
      assetRefs: ["img-town-timeline"],
      choices: [
        { id: "lights", label: "Electric streetlights came to Main Street", correct: true },
        { id: "ferry", label: "The ferry landing opened", correct: false },
        { id: "highway", label: "The highway was built", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "hist-35-ind-03",
      title: "Choose the eyewitness",
      skillId: "c3.5.D3.Src.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "You are researching the day the first train reached Riverdale in 1885. Read each card carefully — the diary was written FIFTY YEARS LATER by an old man remembering his childhood; the photograph was taken at the station THAT DAY; the textbook was printed last year. Tap the source made AT THE TIME of the event.",
      difficulty: "stretch",
      assetRefs: ["img-sources"],
      choices: [
        { id: "photo", label: "The photograph taken at the station that day", correct: true },
        { id: "diary", label: "The diary written fifty years later from memory", correct: false },
        { id: "textbook", label: "The textbook printed last year", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Each card shows its date. Tap the card whose date matches the day of the event: 1885.",
            responseMode: "pointing",
            supports: ["date badges on every card", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "hist-35-ind-04",
      title: "Two neighbors, two stories",
      skillId: "c3.4.D2.His.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "When the highway came in 1968, shop owner Rosa said it was 'the best thing that ever happened — customers drove in from everywhere.' Farmer Joe said it was 'the worst — it cut my fields in half.' Both were honest people. How can both accounts be true?",
      difficulty: "stretch",
      choices: [
        {
          id: "perspective",
          label: "The same event helped one neighbor and hurt the other, so each remembers it differently",
          correct: true,
        },
        { id: "lying", label: "One of the two neighbors has to be lying", correct: false },
        { id: "secret", label: "Highways were secret in 1968, so neither could really know", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "hist-35-ind-05",
      title: "North of the river",
      skillId: "c3.3.D2.Geo.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Check the compass rose on the 1885 map — the N arrow points up. Now find the school, the red building with the flag. On which side of the river does the school stand?",
      difficulty: "core",
      assetRefs: ["img-old-map"],
      choices: [
        { id: "north", label: "North of the river", correct: true },
        { id: "south", label: "South of the river", correct: false },
        { id: "middle", label: "In the middle of the river", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Find the N arrow on the map. Then tap the school — the red building with the flag.",
            responseMode: "pointing",
            supports: ["compass and buildings are enlarged tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "hist-35-trans-01",
      title: "Who runs the town today?",
      skillId: "c3.3.D2.Civ.6",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your investigation reaches the present day: the class wants to learn how Riverdale chooses its mayor NOW. Which person could explain it best?",
      difficulty: "stretch",
      assetRefs: ["img-town-hall"],
      choices: [
        {
          id: "clerk",
          label: "The town clerk who runs the elections at town hall",
          correct: true,
        },
        { id: "tourist", label: "A tourist visiting Riverdale for one afternoon", correct: false },
        { id: "cartoon", label: "A cartoon character from a TV show", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Who knows how the town votes? Tap the helper who works at town hall.",
            responseMode: "selection",
            supports: ["people cards with job icons", "one-line prompt audio"],
          },
        },
      },
    },
    {
      id: "hist-35-trans-02",
      title: "History on your own street",
      skillId: "c3.3.D2.His.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Now investigate YOUR world. Name one thing on your street or in your neighborhood that has probably CHANGED since your grandparents were kids, and one thing that has probably STAYED THE SAME. Then say how you could check with real evidence — who you would ask or what you would look at.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "change-continuity-id",
            description: "Names one plausible change and one plausible continuity from their own environment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names neither, or names two things from the same category.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one of each with prompting, or the pairing is partly implausible.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a plausible change and a plausible continuity.",
              },
            ],
          },
          {
            id: "evidence-plan",
            description: "Proposes a workable way to check (a person to interview or a source to examine)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Offers no way to check, or an impossible one." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a person or source to consult when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously names a specific person or source and what it would show.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one thing on your street that changed. Then one thing that stayed. Short answers are fine.",
            responseMode: "single_word",
            supports: ["short-phrase answers accepted", "changed/same picture prompts"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "hist-35-summ-01",
      title: "Judge the sources",
      skillId: "c3.5.D3.Src.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final source challenge! Your question: 'What was a school day like in Riverdale in 1920?' Which source is BOTH primary AND most useful for that exact question?",
      difficulty: "stretch",
      choices: [
        {
          id: "report-card",
          label: "A 1920 Riverdale student's report card and class photo kept by her family",
          correct: true,
        },
        { id: "blog", label: "A 2015 blog post listing fun facts about old schools", correct: false },
        {
          id: "ticket",
          label: "A 1920 train ticket from a city far away from Riverdale",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "source-classification",
            description: "Applies the primary/secondary distinction to unfamiliar sources",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Classifies sources randomly or by how new and shiny they look.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Classifies correctly after being reminded of the 'were you there?' test.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Classifies all options correctly on the first attempt.",
              },
            ],
          },
          {
            id: "relevance-reasoning",
            description: "Explains why a primary source can still be unhelpful if it is off-topic (follow-up talk turn)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Treats any old item as automatically useful.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the train ticket does not help but cannot say why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that the ticket, though primary, says nothing about the research question.",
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
      id: "hist-35-summ-02",
      title: "Explain how Riverdale grew",
      skillId: "c3.4.D2.Geo.6",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Put the whole investigation together. Which explanation best tells WHY Riverdale started where it did and grew when it did?",
      difficulty: "stretch",
      assetRefs: ["img-river-mill", "img-town-timeline"],
      choices: [
        {
          id: "synthesis",
          label: "The river powered the mill and carried goods, then the railroad and highway brought even more people and trade",
          correct: true,
        },
        { id: "wish", label: "The town grew because the mayor in 1850 wished upon a star", correct: false },
        { id: "static", label: "Riverdale never actually grew or changed at all", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "geographic-reasoning",
            description: "Links the settlement's location to what the river provided",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Gives no location reason, or a magical/arbitrary one.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one river benefit (power OR transport) when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names both river benefits and connects them to the first settlers' choice.",
              },
            ],
          },
          {
            id: "evidence-synthesis",
            description: "Sequences later causes of growth using the timeline (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Mentions no event beyond the founding." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mentions the railroad or highway but out of order or without effect.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Orders river, railroad, and highway correctly and states each one's effect on growth.",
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
      id: "hist-35-summ-03",
      title: "Then-and-now poster",
      skillId: "c3.3.D2.His.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Make a then-and-now poster of ONE place — your school, your street, or Riverdale's Main Street. Draw the place long ago on the left and today on the right. Label one CHANGE and one thing that STAYED THE SAME.",
      difficulty: "stretch",
      assetRefs: ["img-then-now"],
      rubric: {
        criteria: [
          {
            id: "paired-depiction",
            description: "Draws the same place in two recognizable time periods",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws one scene, or two scenes of clearly different places.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws two scenes of the same place, but the time difference is unclear.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws the same place twice with clear period details in each scene.",
              },
            ],
          },
          {
            id: "change-labeling",
            description: "Labels one change and one continuity accurately",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No labels, or labels do not match the drawings." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Labels either the change or the continuity accurately.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Labels both a genuine change and a genuine continuity accurately.",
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
              "Build the poster by dragging picture tiles: put the long-ago tiles (horse cart, gas lamp) on the left and the today tiles (car, traffic light) on the right.",
            responseMode: "manipulation",
            supports: ["then/now tile palette replaces freehand drawing", "left/right frame guides"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a 'long ago' basket (a wooden spoon, a cloth doll) and a 'today' basket (a plastic spoon, a modern toy figure). Hand the learner each object, say 'old' or 'new', and invite them to drop it in the matching basket. Photograph the sorted baskets as the poster evidence and note each choice.",
            responseMode: "manipulation",
            supports: ["old-and-new object baskets", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const history35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "c3.3.D1.Q1",
    "c3.3.D2.His.1",
    "c3.3.D2.Geo.2",
    "c3.3.D2.Civ.6",
    "c3.4.D2.His.2",
    "c3.4.D2.Geo.6",
    "c3.5.D3.Src.1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with a complete grades 3-5 historical-inquiry sequence built around one town investigation (Riverdale) — focused questions, primary vs. secondary sources, historical map reading, settlement geography, timeline change-and-continuity, competing perspectives, and civic informants — spanning instruction through summative evidence, with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});

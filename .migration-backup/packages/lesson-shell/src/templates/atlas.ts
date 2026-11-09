/**
 * Atlas (Explorer deck) lesson templates.
 *
 * "Continents & oceans" is a full six-stage lesson authored to the Explorer
 * deck shell archetype (`specs/02-TUTOR-SHELLS.md`). The ready-stage warm-up
 * is the design-handoff copy from `lesson-data.js` (shallowLesson, atlas) —
 * that copy is final design intent and must not be reworded casually. Map
 * tasks ship as text-list choices per the Atlas a11y note.
 *
 * "Match the place to its clue" (Phase 5) is the W2 §5.8 workbench lesson:
 * the Kilimanjaro / Nile / Zanzibar clue-matching, with the design's exact
 * place-and-clue copy, authored as a guided + practice mcq sequence — a real
 * matching interaction with real answer checking, replacing the prototype's
 * cumulative check-off simplification. The choice buttons make the design's
 * keyboard note literally true (Tab moves between places, Enter picks).
 *
 * THE MAP (backend-dependency ledger, external blocker 1): the licensed East
 * Africa map layer is not in the handoff, so where the design draws the map
 * panel this lesson carries Atlas's truthful authored state instead — "the
 * map for this lesson isn't ready yet" — and teaches fully through the
 * clue-matching. No emoji map, no stock substitute, nothing pretending.
 */
import type { LessonTemplate } from "../types.js";

export const ATLAS_TEMPLATES: LessonTemplate[] = [
  {
    id: "atlas.continents-and-oceans.v1",
    tutorSlug: "atlas",
    version: 1,
    skillCode: "GEO.3.W1",
    // ncge.std1.elem (grade 3, "use maps and spatial tools") is the primary
    // evidence key AND the only annotation: the semantically-exact
    // ncge.k2.S3.1 sits at grade K — below every window a grade-3 template
    // can serve into (band guard blocks K-2 learners), so it could only ever
    // collect evidence the walk never consults (launch red-team P2 class).
    graphSkillIds: ["ncge.std1.elem"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Continents & oceans",
      objective: "Name Earth’s seven continents and five oceans.",
      why: "Every adventure starts with the big map — the giant lands and the giant waters.",
      already: ["Your town and your country", "Land is different from water"],
      byEnd: "You’ll spot continents and oceans like a real explorer.",
      skillCode: "GEO.3.W1 — Continents & oceans",
      steps: [
        { id: "a1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "a2", stage: "ready", kind: "checkin",
          prompt: "Explorer check-in first: how well do you know the world map today?",
          simplePrompt: "How does the world map feel today?",
          choices: [{ t: "I know lots of places", e: "🗺️" }, { t: "Some places", e: "🙂" }, { t: "Not many yet", e: "🧭" }],
          hints: [],
          brainWhy: "Every explorer starts somewhere. This helps me pick our first stop.",
        },
        {
          id: "a3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Which is an OCEAN?",
          simplePrompt: "Tap the ocean.",
          choices: [{ t: "The Pacific", e: "🌊", correct: true }, { t: "The Sahara", e: "🏜️" }, { t: "Mount Everest", e: "🏔️" }],
          reduced: [0, 1],
          hints: ["Oceans are giant bodies of water."],
          anotherWay: "Sahara = sand. Everest = mountain. Pacific = WATER, the biggest of all.",
          feedbackRight: "The Pacific — the biggest ocean on Earth!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "a4", stage: "learn", kind: "teach",
          title: "Seven lands, five waters",
          prompt: "Here’s the explorer’s big picture for today.",
          vocab: ["continent — one of Earth’s seven giant pieces of land", "ocean — one of Earth’s five giant bodies of salt water"],
          chunks: [
            "Start from home: your street is in a town, your town is in a country — and your country sits on a CONTINENT, a giant piece of land.",
            "Earth has seven continents: Africa, Antarctica, Asia, Australia, Europe, North America and South America.",
            "Between the continents flow five oceans: Arctic, Atlantic, Indian, Pacific and Southern. Seven lands, five waters — that’s the whole map!",
          ],
          visual: { type: "scene", emoji: "🌍", caption: "7 continents · 5 oceans" },
          readAloud:
            "Your country sits on a continent — a giant piece of land. Earth has seven continents. Between them flow five oceans. Seven lands, five waters — that is the whole world map.",
          hints: [],
          brainWhy: "We start from places you know, then zoom out to the whole world.",
        },
        {
          id: "a5", stage: "guided", kind: "guided",
          prompt:
            "Let’s explore one together. I’ll start: a continent is a GIANT piece of land — so big it holds many countries. Paris is just one city, so it’s too small. Your turn: which of these is a continent?",
          simplePrompt: "A continent is a giant piece of land. Which one is a continent?",
          visual: { type: "scene", emoji: "🧭", caption: "Hunting for a giant piece of land" },
          choices: [{ t: "Africa", e: "🌍", correct: true }, { t: "The Atlantic", e: "🌊" }, { t: "Your school", e: "🏫" }],
          reduced: [0, 1],
          hints: ["A continent is land — huge land, with many countries inside.", "The Atlantic is water. Which choice is a giant piece of land?"],
          anotherWay: "Think of size: school < city < country < CONTINENT. Africa holds more than 50 countries — that’s continent-sized!",
          feedbackRight: "Africa it is — a giant piece of land with many countries inside!",
          masteryDelta: 12,
          brainWhy: "We explore one together before you go solo. That’s the plan every time.",
        },
        {
          id: "a6", stage: "practice", kind: "mcq",
          prompt: "Your turn, explorer: one of these is a continent. The other two are cities. Find the continent!",
          simplePrompt: "Which one is a continent?",
          choices: [{ t: "Paris", e: "🗼" }, { t: "Asia", e: "🌏", correct: true }, { t: "Tokyo", e: "🗾" }],
          reduced: [1, 2],
          hints: ["Cities fit inside countries. Continents hold whole countries — lots of them.", "Paris and Tokyo are cities you can visit in a day. Asia is…"],
          anotherWay: "Zoom out! Tokyo is a city in Japan, and Japan is a country in ASIA — the biggest continent of all.",
          feedbackRight: "Asia — the biggest continent on Earth. Explorer eyes!",
          masteryDelta: 10,
          brainWhy: "We start from city names you’ve heard, then zoom out to continents.",
        },
        {
          id: "a7", stage: "practice", kind: "mcq",
          prompt: "Tricky one: rivers and lakes are water too. But only ONE of these is an ocean. Which?",
          simplePrompt: "Which one is an ocean?",
          choices: [{ t: "The Nile", e: "🏞️" }, { t: "The Atlantic", e: "🌊", correct: true }, { t: "Lake Superior", e: "⛵" }],
          reduced: [0, 1],
          hints: ["Rivers are skinny and flow. Lakes have land all around. Oceans are the GIANT salty ones.", "The Nile is a river and Superior is a lake. So the ocean must be…"],
          anotherWay: "Size test: you can boat across a lake in a day. Crossing the Atlantic takes a ship a whole week — ocean-sized!",
          feedbackRight: "The Atlantic — giant, salty and ocean-sized. Well spotted!",
          masteryDelta: 12,
          brainWhy: "You were ready for a challenge — river, lake or ocean is a tricky sort.",
          difficultyTier: "challenge",
        },
        {
          id: "a8", stage: "show", kind: "mcq",
          prompt: "Show what you know: Antarctica is a…",
          simplePrompt: "Antarctica is a…",
          visual: { type: "scene", emoji: "🐧", caption: "Antarctica — penguins live here" },
          noHintPenalty: true,
          choices: [{ t: "Continent — a giant piece of land", correct: true }, { t: "Ocean — a giant body of water" }, { t: "City — a place inside a country" }],
          reduced: [0, 1],
          hints: ["Under all that ice, Antarctica is solid land — penguins stand on it!"],
          anotherWay: "Ice floats on oceans, but Antarctica has rock and mountains under its ice. Rock and mountains mean LAND — a continent.",
          feedbackRight: "Yes! Antarctica is the frozen continent — land under the ice.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "a9", stage: "reflect", kind: "reflect",
          prompt: "What helped you explore today?",
          choices: [
            { t: "Starting from places I know", e: "🏠" },
            { t: "The world picture", e: "🌍" },
            { t: "The hints", e: "💡" },
            { t: "Sorting land from water", e: "🗺️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "a10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: how many continents and oceans does Earth have?",
          simplePrompt: "How many continents? How many oceans?",
          choices: [{ t: "7 continents and 5 oceans", correct: true }, { t: "5 continents and 7 oceans" }],
          reduced: [0, 1],
          hints: ["Remember the explorer’s rhyme: seven lands, five waters."],
          anotherWay: "Count the lands: Africa, Antarctica, Asia, Australia, Europe, North America, South America — that’s 7. The waters make 5.",
          feedbackRight: "Exit ticket: perfect. See you next time, explorer!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Finding YOUR continent on the world map",
      homeworkTie: null,
    },
  },
  {
    id: "atlas.match-place-to-clue.v1",
    tutorSlug: "atlas",
    version: 1,
    skillCode: "GEO.3.EA1",
    graphSkillIds: ["ncge.std1.elem"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Match the place to its clue",
      objective: "Match three East African places to their clues using clue words.",
      why: "Explorers read clues the way mapmakers read maps — one giveaway word at a time.",
      already: ["Reading a short clue", "Sorting mountains, rivers and islands"],
      byEnd: "You’ll match Kilimanjaro, the Nile and Zanzibar to their clues like a real explorer.",
      skillCode: "GEO.3.EA1 — East Africa: places & clues",
      steps: [
        { id: "ea1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "ea2", stage: "ready", kind: "checkin",
          prompt: "Explorer check-in first: how do brand-new places feel today?",
          simplePrompt: "How do new places feel today?",
          choices: [{ t: "Ready to explore", e: "🧭" }, { t: "A little curious", e: "🙂" }, { t: "Show me slowly", e: "😌" }],
          hints: [],
          brainWhy: "Every answer is a good answer — it helps me pick our pace.",
        },
        {
          id: "ea3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: clue words are giveaways. The clue “Africa's highest peak” must be about a…",
          simplePrompt: "“Highest peak” — mountain, river or island?",
          choices: [{ t: "Mountain", e: "🏔️", correct: true }, { t: "River", e: "🌊" }, { t: "Island", e: "🏝️" }],
          reduced: [0, 1],
          hints: ["Read each clue slowly — one word in each is a giveaway."],
          anotherWay: "“Peak” means the pointy top of a mountain — that one word gives the whole clue away.",
          feedbackRight: "A mountain — “peak” was the giveaway. Explorer eyes!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "ea4", stage: "learn", kind: "teach",
          title: "Three places, three clues",
          prompt: "Here’s today’s expedition briefing.",
          vocab: ["peak — the very top of a mountain", "clue — a hint that points to the answer"],
          chunks: [
            "Today we explore East Africa — three famous places, each hiding behind a clue. Meet them: 🏔️ Kilimanjaro, Africa's highest mountain. 🌊 The Nile, a river so long it flows north all the way to the sea. 🏝️ Zanzibar, an island famous for its spices.",
            "Here’s how the matching game works: I show you a clue, and you pick the place it belongs to. Tap a place — or use your keyboard: Tab moves between places, Enter picks.",
            "One honest thing before we go: the map for this lesson isn't ready yet. No pretend maps on my deck — today the clue words are our compass, and they’re all we need.",
          ],
          visual: { type: "scene", emoji: "🧭", caption: "East Africa · Kilimanjaro · the Nile · Zanzibar" },
          readAloud:
            "Today we explore East Africa. Kilimanjaro is Africa's highest mountain. The Nile is a river that flows north to the sea. Zanzibar is an island famous for its spices. The map for this lesson isn't ready yet, so today the clue words are our compass.",
          hints: [],
          brainWhy: "When a tool isn’t ready, a good explorer says so — and picks a route that truly works.",
        },
        {
          id: "ea5", stage: "guided", kind: "guided",
          prompt:
            "Let’s match one together. I’ll go first: “city of lights” → Paris, because the clue names a nickname. Your turn — which place matches the clue “Africa's highest peak”?",
          simplePrompt: "Which place is “Africa's highest peak”?",
          choices: [{ t: "Kilimanjaro", e: "🏔️", correct: true }, { t: "The Nile", e: "🌊" }, { t: "Zanzibar", e: "🏝️" }],
          reduced: [0, 1],
          hints: ["“Highest peak” means the tallest mountain. Which place is a mountain?", "Rivers flow and islands sit in the sea — a peak belongs to a mountain."],
          anotherWay: "Sort them out: the Nile is water that flows, Zanzibar is an island in the sea. The only mountain left is Kilimanjaro.",
          feedbackRight: "Matched! “Africa's highest peak” → Kilimanjaro, Africa’s rooftop.",
          masteryDelta: 10,
          brainWhy: "We match one together before you go solo. That’s the plan every time.",
        },
        {
          id: "ea6", stage: "practice", kind: "mcq",
          prompt: "Clue two, explorer: “It flows north to the sea.” Which place?",
          simplePrompt: "“It flows north to the sea” — which place?",
          choices: [{ t: "The Nile", e: "🌊", correct: true }, { t: "Kilimanjaro", e: "🏔️" }, { t: "Zanzibar", e: "🏝️" }],
          reduced: [0, 1],
          hints: ["You know: the Nile is a river. Rivers flow.", "Find the clue word that says 'flows' — mountains and islands stay still."],
          anotherWay: "Mountains stand still and islands sit in the sea. Only a river can FLOW north to the sea.",
          feedbackRight: "The Nile — it flows north to the sea. Two matched!",
          masteryDelta: 10,
          brainWhy: "Each clue hides one giveaway word — you’re training your eye to find it.",
        },
        {
          id: "ea7", stage: "practice", kind: "mcq",
          prompt: "Last clue: “An island of spices.” Which place?",
          simplePrompt: "“An island of spices” — which place?",
          choices: [{ t: "Zanzibar", e: "🏝️", correct: true }, { t: "The Nile", e: "🌊" }, { t: "Kilimanjaro", e: "🏔️" }],
          reduced: [0, 1],
          hints: ["An island is land with sea all around — which place lives in the sea?"],
          anotherWay: "Take the clue apart: “island” rules out the mountain and the river — and Zanzibar’s markets really do smell of cloves and cinnamon.",
          feedbackRight: "Three for three — you used the clue words like a real explorer.",
          masteryDelta: 10,
          brainWhy: "Third match, same strategy — find the giveaway word first.",
        },
        {
          id: "ea8", stage: "show", kind: "mcq",
          prompt: "Show what you know — now match the clue to the place. Which clue is Kilimanjaro's?",
          simplePrompt: "Which clue is Kilimanjaro's?",
          noHintPenalty: true,
          choices: [
            { t: "Africa's highest peak", e: "🏔️", correct: true },
            { t: "It flows north to the sea", e: "🌊" },
            { t: "An island of spices", e: "🏝️" },
          ],
          reduced: [0, 1],
          hints: ["Kilimanjaro is the tallest — which clue says 'highest'?"],
          anotherWay: "“Flows” belongs to the river and “island” belongs to Zanzibar — so the peak clue is Kilimanjaro’s.",
          feedbackRight: "Matched like a mapmaker — the clue words told you everything.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "ea9", stage: "reflect", kind: "reflect",
          prompt: "What helped you explore today?",
          choices: [
            { t: "The clue words", e: "🔍" },
            { t: "Meeting the places first", e: "🗺️" },
            { t: "The hints", e: "💡" },
            { t: "Matching one with Atlas first", e: "🧭" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "ea10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: “It flows north to the sea” — that clue could only ever fit a…",
          simplePrompt: "“It flows” — what kind of place?",
          choices: [{ t: "River", e: "🌊", correct: true }, { t: "Mountain", e: "🏔️" }],
          reduced: [0, 1],
          hints: ["Only water flows."],
          anotherWay: "Mountains and islands hold still; rivers move. Flowing = river, every time.",
          feedbackRight: "A river — clue words never lie. See you next time, explorer!",
          masteryDelta: 6,
        },
      ],
      nextUp: "New clues, new places — the savanna next",
      homeworkTie: null,
    },
  },
];

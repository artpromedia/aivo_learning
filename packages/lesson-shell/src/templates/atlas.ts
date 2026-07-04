/**
 * Atlas (Explorer deck) lesson templates.
 *
 * "Continents & oceans" is a full six-stage lesson authored to the Explorer
 * deck shell archetype (`specs/02-TUTOR-SHELLS.md`). The ready-stage warm-up
 * is the design-handoff copy from `lesson-data.js` (shallowLesson, atlas) —
 * that copy is final design intent and must not be reworded casually. Map
 * tasks ship as text-list choices per the Atlas a11y note.
 */
import type { LessonTemplate } from "../types.js";

export const ATLAS_TEMPLATES: LessonTemplate[] = [
  {
    id: "atlas.continents-and-oceans.v1",
    tutorSlug: "atlas",
    version: 1,
    skillCode: "GEO.3.W1",
    difficultyBand: "on_grade",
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
];

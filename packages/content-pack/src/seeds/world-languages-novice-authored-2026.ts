import type { ContentPack } from "../types.js";

export const worldLanguagesNoviceLowFall2026: ContentPack = {
  id: "world-languages-novice-low-fall-2026",
  title: "World Languages · Novice Low · Meaningful First Exchanges",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "K",
  skillGraphRefs: ["actfl-world-languages-novice-low"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["actfl.nl.com.greet","actfl.nl.com.ask","actfl.nl.compare.languages"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "world-languages-novice-low-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🌍</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">World Languages</text></svg>",
      alt: "Two learners greeting each other with speech bubbles and picture cues.",
    },
  ],
  activities: [
    {
      id: "meaning-context",
      title: "Use context for meaning",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      prompt: "Novice communicators use gestures, pictures, familiar words, and the situation to understand and respond.",
      difficulty: "intro",
      assetRefs: ["world-languages-novice-low-fall-2026-overview"],
      tags: ["actfl.nl.com.greet", "curriculum-reviewed"],
    },
    {
      id: "greeting-context",
      title: "Choose a greeting",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      prompt: "You meet your teacher at the start of class. Which message fits the situation?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "A greeting in the target language",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "A list of unrelated numbers",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Silence with no communication option",
          "correct": false
        }
      ],
      tags: ["actfl.nl.com.greet", "curriculum-reviewed"],
    },
    {
      id: "repair-strategy",
      title: "Repair understanding",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      prompt: "What can you do when you do not understand a new word?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Ask for repetition or point to a picture",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Pretend you understood every detail",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "End every conversation immediately",
          "correct": false
        }
      ],
      tags: ["actfl.nl.com.ask", "curriculum-reviewed"],
    },
    {
      id: "exchange-parts",
      title: "Match exchange parts",
      skillId: "actfl.nl.com.ask",
      type: "match",
      prompt: "Match each exchange purpose with a useful message.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "greet → hello",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "ask a name → what is your name?",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "close → goodbye",
          "value": "pair-3"
        }
      ],
      tags: ["actfl.nl.com.ask", "curriculum-reviewed"],
    },
    {
      id: "perform-exchange",
      title: "Perform a short exchange",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      prompt: "Use the target language to greet someone, share your name, and close the exchange.",
      difficulty: "stretch",
      expectedAnswer: "Hello, my name is __, goodbye|Hi, I am __, see you",
      tags: ["actfl.nl.com.greet", "curriculum-reviewed"],
    },
    {
      id: "compare-language",
      title: "Compare communication",
      skillId: "actfl.nl.compare.languages",
      type: "draw",
      prompt: "Make a two-column chart comparing one greeting gesture or phrase in the target language with one you already know.",
      difficulty: "stretch",
      tags: ["actfl.nl.compare.languages", "curriculum-reviewed"],
    }
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    forceSubtitles: true,
    reducedMotion: true,
    extraThinkingTimeMs: 8000,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

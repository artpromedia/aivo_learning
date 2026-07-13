import type { ContentPack } from "../types.js";

export const creativeArtsK2Fall2026: ContentPack = {
  id: "creative-arts-k2-fall-2026",
  title: "Creative Arts · K–2 · Imagine, Create, Respond",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["ncas.arts.k2.create.imagine","ncas.arts.k2.respond.connect","ncas.arts.k2.create.draft"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "creative-arts-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🎨</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Creative Arts</text></svg>",
      alt: "A paintbrush, colored shapes, and a small stage curtain.",
    },
  ],
  activities: [
    {
      id: "notice-elements",
      title: "Notice artistic choices",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      prompt: "Artists use line, shape, color, sound, movement, and space to communicate an idea or feeling.",
      difficulty: "intro",
      assetRefs: ["creative-arts-k2-fall-2026-overview"],
      tags: ["ncas.arts.k2.create.imagine", "curriculum-reviewed"],
    },
    {
      id: "color-mood",
      title: "Connect color and mood",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      prompt: "Which choice could help a picture feel calm?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Soft cool colors and wide open space",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Many sharp crowded marks",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Only a written number",
          "correct": false
        }
      ],
      tags: ["ncas.arts.k2.respond.connect", "curriculum-reviewed"],
    },
    {
      id: "revise-draft",
      title: "Revise a first draft",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      prompt: "After sharing a draft, what is a useful next step?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Choose one change that strengthens the idea",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Erase everything without looking",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Copy another artist exactly",
          "correct": false
        }
      ],
      tags: ["ncas.arts.k2.create.draft", "curriculum-reviewed"],
    },
    {
      id: "match-elements",
      title: "Match element and example",
      skillId: "ncas.arts.k2.respond.connect",
      type: "match",
      prompt: "Match each art element to an example.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "line → a long curved path",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "rhythm → a repeated clap pattern",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "shape → a triangle or circle",
          "value": "pair-3"
        }
      ],
      tags: ["ncas.arts.k2.respond.connect", "curriculum-reviewed"],
    },
    {
      id: "artist-statement",
      title: "Give an artist statement",
      skillId: "ncas.arts.k2.respond.connect",
      type: "voice",
      prompt: "Name one choice you made and what you want the audience to notice.",
      difficulty: "stretch",
      expectedAnswer: "I used repeated blue lines so the audience notices the moving water|I made the drum pattern louder to show excitement",
      tags: ["ncas.arts.k2.respond.connect", "curriculum-reviewed"],
    },
    {
      id: "two-drafts",
      title: "Create and revise",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      prompt: "Make a quick first draft, then add one change. Circle the revision that made your idea clearer.",
      difficulty: "stretch",
      tags: ["ncas.arts.k2.create.draft", "curriculum-reviewed"],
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

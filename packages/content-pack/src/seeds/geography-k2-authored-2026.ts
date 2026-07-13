import type { ContentPack } from "../types.js";

export const geographyK2Fall2026: ContentPack = {
  id: "geography-k2-fall-2026",
  title: "Geography · K–2 · Maps and Places",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "K",
  skillGraphRefs: ["ncge-geography-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["ncge.k2.S1.1","ncge.k2.S2.1","ncge.k2.S3.1"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "geography-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🗺️</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Geography</text></svg>",
      alt: "A simple map with a school, park, river, and compass arrow.",
    },
  ],
  activities: [
    {
      id: "map-symbols",
      title: "Maps use symbols",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      prompt: "A map is a view of a place. Symbols stand for real features, and a key explains what each symbol means.",
      difficulty: "intro",
      assetRefs: ["geography-k2-fall-2026-overview"],
      tags: ["ncge.k2.S1.1", "curriculum-reviewed"],
    },
    {
      id: "choose-landmark",
      title: "Choose a useful landmark",
      skillId: "ncge.k2.S1.1",
      type: "multiple_choice",
      prompt: "Which landmark would best help a visitor find the school?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "The library across from the school",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "A cloud that moved away",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "A shoe inside your house",
          "correct": false
        }
      ],
      tags: ["ncge.k2.S1.1", "curriculum-reviewed"],
    },
    {
      id: "use-key",
      title: "Use the map key",
      skillId: "ncge.k2.S2.1",
      type: "multiple_choice",
      prompt: "The map key says a blue line means river. What does the blue line on the map show?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "A river",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "A road",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "A building",
          "correct": false
        }
      ],
      tags: ["ncge.k2.S2.1", "curriculum-reviewed"],
    },
    {
      id: "route-words",
      title: "Order route words",
      skillId: "ncge.k2.S2.1",
      type: "match",
      prompt: "Match each location word with its meaning.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "beside → next to",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "across → on the other side",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "between → in the middle of two places",
          "value": "pair-3"
        }
      ],
      tags: ["ncge.k2.S2.1", "curriculum-reviewed"],
    },
    {
      id: "describe-route",
      title: "Give a route",
      skillId: "ncge.k2.S2.1",
      type: "voice",
      prompt: "Describe a route from your classroom to a familiar place using at least two location words.",
      difficulty: "stretch",
      expectedAnswer: "Go past the door and turn beside the office|Walk across the hall, then stop next to the library",
      tags: ["ncge.k2.S2.1", "curriculum-reviewed"],
    },
    {
      id: "place-change",
      title: "Show a place changing",
      skillId: "ncge.k2.S3.1",
      type: "draw",
      prompt: "Draw the same place in two seasons. Circle one feature that changed and one that stayed the same.",
      difficulty: "stretch",
      tags: ["ncge.k2.S3.1", "curriculum-reviewed"],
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

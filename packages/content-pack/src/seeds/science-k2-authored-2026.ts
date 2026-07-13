import type { ContentPack } from "../types.js";

export const scienceK2Fall2026: ContentPack = {
  id: "science-k2-fall-2026",
  title: "Science · K–2 · Forces, Light, and Evidence",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "K",
  skillGraphRefs: ["ngss-k2-physical-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["ngss.K-PS2-1","ngss.K-PS3-1","ngss.K-PS3-2"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "science-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🔬</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Science</text></svg>",
      alt: "A magnifying glass beside a ball and a beam of sunlight.",
    },
  ],
  activities: [
    {
      id: "notice-forces",
      title: "Pushes and pulls",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      prompt: "A push moves an object away. A pull brings it closer. Watch what changes when the direction or strength changes.",
      difficulty: "intro",
      assetRefs: ["science-k2-fall-2026-overview"],
      tags: ["ngss.K-PS2-1", "curriculum-reviewed"],
    },
    {
      id: "predict-ball",
      title: "Predict the motion",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      prompt: "A ball is still. Which action is most likely to move it?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Push it gently",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Look at it",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Turn off the light",
          "correct": false
        }
      ],
      tags: ["ngss.K-PS2-1", "curriculum-reviewed"],
    },
    {
      id: "compare-sun",
      title: "Compare sunlight and shade",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      prompt: "Two identical cups sit outside. One is in sunlight and one is in shade. Which cup will probably become warmer?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "The cup in sunlight",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "The cup in shade",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "They must stay exactly the same",
          "correct": false
        }
      ],
      tags: ["ngss.K-PS3-1", "curriculum-reviewed"],
    },
    {
      id: "match-evidence",
      title: "Match claim to evidence",
      skillId: "ngss.K-PS3-2",
      type: "match",
      prompt: "Match each claim with the observation that supports it.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "Sunlight warms objects → the sunny cup measured warmer",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "Shade reduces warming → the shaded cup stayed cooler",
          "value": "pair-2"
        }
      ],
      tags: ["ngss.K-PS3-2", "curriculum-reviewed"],
    },
    {
      id: "explain-test",
      title: "Explain a fair test",
      skillId: "ngss.K-PS3-1",
      type: "voice",
      prompt: "Explain one thing you would keep the same when comparing sunlight and shade.",
      difficulty: "stretch",
      expectedAnswer: "Use the same kind of object|Keep the objects the same|Measure both for the same amount of time",
      tags: ["ngss.K-PS3-1", "curriculum-reviewed"],
    },
    {
      id: "design-shade",
      title: "Design shade",
      skillId: "ngss.K-PS3-2",
      type: "draw",
      prompt: "Draw a structure that could shade a toy. Add an arrow showing where sunlight would be blocked.",
      difficulty: "stretch",
      tags: ["ngss.K-PS3-2", "curriculum-reviewed"],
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

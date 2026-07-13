import type { ContentPack } from "../types.js";

export const peHealthK2Fall2026: ContentPack = {
  id: "pe-health-k2-fall-2026",
  title: "PE and Health · K–2 · Safe Movement and Choices",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "K",
  skillGraphRefs: ["shape-pe-health-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["shape.k2.s1.locomotor","shape.k2.s3.warmup","shape.k2.health.choose"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "pe-health-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🏃</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">PE and Health</text></svg>",
      alt: "A child moving through open space beside a water bottle and safety cone.",
    },
  ],
  activities: [
    {
      id: "safe-space",
      title: "Move with awareness",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      prompt: "Safe movers notice personal space, boundaries, surfaces, equipment, and other people before changing speed or direction.",
      difficulty: "intro",
      assetRefs: ["pe-health-k2-fall-2026-overview"],
      tags: ["shape.k2.s1.locomotor", "curriculum-reviewed"],
    },
    {
      id: "warm-up",
      title: "Choose a warm-up",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      prompt: "What is a safe way to prepare for active play?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Begin with gentle movements and increase slowly",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Sprint at full speed immediately",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Hold your breath while stretching",
          "correct": false
        }
      ],
      tags: ["shape.k2.s3.warmup", "curriculum-reviewed"],
    },
    {
      id: "hydrate",
      title: "Choose hydration",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      prompt: "After active play on a warm day, which choice supports your body?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Drink water and cool down",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Skip water all day",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Wear extra heavy layers",
          "correct": false
        }
      ],
      tags: ["shape.k2.health.choose", "curriculum-reviewed"],
    },
    {
      id: "movement-types",
      title: "Match movement words",
      skillId: "shape.k2.s1.locomotor",
      type: "match",
      prompt: "Match each movement to its description.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "hop → take off and land on one foot",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "jump → take off and land on two feet",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "slide → step sideways and bring feet together",
          "value": "pair-3"
        }
      ],
      tags: ["shape.k2.s1.locomotor", "curriculum-reviewed"],
    },
    {
      id: "safety-check",
      title: "Say a safety check",
      skillId: "shape.k2.health.choose",
      type: "voice",
      prompt: "Name two things you check before using a play space.",
      difficulty: "stretch",
      expectedAnswer: "I check for enough space and safe equipment|I check the surface and where other people are",
      tags: ["shape.k2.health.choose", "curriculum-reviewed"],
    },
    {
      id: "movement-path",
      title: "Plan a movement path",
      skillId: "shape.k2.s1.locomotor",
      type: "draw",
      prompt: "Draw a safe path around three objects. Add arrows for direction and a stop point for a safety check.",
      difficulty: "stretch",
      tags: ["shape.k2.s1.locomotor", "curriculum-reviewed"],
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

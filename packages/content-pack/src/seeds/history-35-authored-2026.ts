import type { ContentPack } from "../types.js";

export const history35Fall2026: ContentPack = {
  id: "history-3-5-fall-2026",
  title: "History · Grades 3–5 · Questions and Evidence",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "3",
  skillGraphRefs: ["c3-social-studies-3-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["c3.3.D1.Q1","c3.3.D2.His.1","c3.3.D2.Civ.6"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "history-3-5-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">📜</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">History</text></svg>",
      alt: "Two historical sources beside a question card and timeline.",
    },
  ],
  activities: [
    {
      id: "historical-questions",
      title: "Ask historical questions",
      skillId: "c3.3.D1.Q1",
      type: "narration",
      prompt: "Historical inquiry begins with a focused question about people, choices, change, or causes. Evidence helps refine the answer.",
      difficulty: "intro",
      assetRefs: ["history-3-5-fall-2026-overview"],
      tags: ["c3.3.D1.Q1", "curriculum-reviewed"],
    },
    {
      id: "source-purpose",
      title: "Identify source purpose",
      skillId: "c3.3.D2.His.1",
      type: "multiple_choice",
      prompt: "A town poster asks residents to support a new park. What is its most likely purpose?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "To persuade residents",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "To record the daily temperature",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "To list every law in the state",
          "correct": false
        }
      ],
      tags: ["c3.3.D2.His.1", "curriculum-reviewed"],
    },
    {
      id: "corroborate",
      title: "Corroborate accounts",
      skillId: "c3.3.D2.His.1",
      type: "multiple_choice",
      prompt: "Two witnesses remember an event differently. What should a historian do next?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Compare both accounts with additional evidence",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Choose the longer account automatically",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Ignore both accounts",
          "correct": false
        }
      ],
      tags: ["c3.3.D2.His.1", "curriculum-reviewed"],
    },
    {
      id: "claim-evidence",
      title: "Match claims and evidence",
      skillId: "c3.3.D2.Civ.6",
      type: "match",
      prompt: "Match each civic claim to evidence that could support it.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "The meeting was open → the public notice lists time and place",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "Residents disagreed → minutes record opposing comments",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "The proposal passed → the vote tally shows a majority",
          "value": "pair-3"
        }
      ],
      tags: ["c3.3.D2.Civ.6", "curriculum-reviewed"],
    },
    {
      id: "explain-difference",
      title: "Explain differing accounts",
      skillId: "c3.3.D2.His.1",
      type: "voice",
      prompt: "Give one reason two people might describe the same event differently.",
      difficulty: "stretch",
      expectedAnswer: "They saw the event from different places|They had different roles or perspectives|They remembered different details",
      tags: ["c3.3.D2.His.1", "curriculum-reviewed"],
    },
    {
      id: "timeline-cause",
      title: "Build a cause-and-effect timeline",
      skillId: "c3.3.D1.Q1",
      type: "draw",
      prompt: "Create a three-event timeline. Use an arrow to show how the first event may have influenced the next.",
      difficulty: "stretch",
      tags: ["c3.3.D1.Q1", "curriculum-reviewed"],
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

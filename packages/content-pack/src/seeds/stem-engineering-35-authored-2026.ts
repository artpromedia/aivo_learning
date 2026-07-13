import type { ContentPack } from "../types.js";

export const stemEngineering35Fall2026: ContentPack = {
  id: "stem-engineering-3-5-fall-2026",
  title: "STEM Engineering · Grades 3–5 · Design, Test, Improve",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "3",
  skillGraphRefs: ["ngss-engineering-design-3-5"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["ngss.eng.3-5.ETS1-1","ngss.eng.3-5.ETS1-3.iterate","ngss.eng.3-5.ETS1-2"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "stem-engineering-3-5-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">⚙️</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">STEM Engineering</text></svg>",
      alt: "A bridge model beside a ruler, test weights, and revision sketch.",
    },
  ],
  activities: [
    {
      id: "define-problem",
      title: "Define before designing",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      prompt: "Engineers define the user need, success criteria, and constraints before comparing solutions.",
      difficulty: "intro",
      assetRefs: ["stem-engineering-3-5-fall-2026-overview"],
      tags: ["ngss.eng.3-5.ETS1-1", "curriculum-reviewed"],
    },
    {
      id: "criterion-constraint",
      title: "Distinguish criteria and constraints",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      prompt: "A bridge must hold 500 grams and may use only 20 craft sticks. Which statement is the constraint?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Use no more than 20 sticks",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Hold at least 500 grams",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Record the test result",
          "correct": false
        }
      ],
      tags: ["ngss.eng.3-5.ETS1-1", "curriculum-reviewed"],
    },
    {
      id: "fair-test",
      title: "Plan a fair comparison",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      prompt: "How should you compare two bridge designs fairly?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Use the same span and add weight the same way",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Test one bridge with heavier weights first",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Change several variables during each test",
          "correct": false
        }
      ],
      tags: ["ngss.eng.3-5.ETS1-3.iterate", "curriculum-reviewed"],
    },
    {
      id: "evidence-decision",
      title: "Match evidence to decisions",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "match",
      prompt: "Match each test result to a reasonable next decision.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "bends in center → reinforce the center",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "base slides → improve base friction",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "holds target load → document the successful features",
          "value": "pair-3"
        }
      ],
      tags: ["ngss.eng.3-5.ETS1-2", "curriculum-reviewed"],
    },
    {
      id: "justify-revision",
      title: "Justify a revision",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "voice",
      prompt: "Describe one design change and cite the test evidence that supports it.",
      difficulty: "stretch",
      expectedAnswer: "I would add a cross brace because the center twisted during the load test",
      tags: ["ngss.eng.3-5.ETS1-3.iterate", "curriculum-reviewed"],
    },
    {
      id: "design-cycle",
      title: "Map the design cycle",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "draw",
      prompt: "Sketch two solution ideas, label one tradeoff for each, and circle the idea you would test first.",
      difficulty: "stretch",
      tags: ["ngss.eng.3-5.ETS1-2", "curriculum-reviewed"],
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

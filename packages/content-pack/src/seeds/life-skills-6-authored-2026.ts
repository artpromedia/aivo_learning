import type { ContentPack } from "../types.js";

export const lifeSkills6PlusFall2026: ContentPack = {
  id: "life-skills-6-plus-fall-2026",
  title: "Life Skills · Grade 6+ · Planning and Self-Advocacy",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "6",
  skillGraphRefs: ["cec-life-skills-6-plus"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["cec.ls.6.ef.plan","cec.ls.6.daily.routine","cec.ls.6.advocacy.request"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "life-skills-6-plus-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">✅</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Life Skills</text></svg>",
      alt: "A checklist, calendar, and speech bubble representing planning and self-advocacy.",
    },
  ],
  activities: [
    {
      id: "plan-components",
      title: "Build a usable plan",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      prompt: "A usable plan names the goal, the first action, needed materials, a time, and where to ask for support.",
      difficulty: "intro",
      assetRefs: ["life-skills-6-plus-fall-2026-overview"],
      tags: ["cec.ls.6.ef.plan", "curriculum-reviewed"],
    },
    {
      id: "first-step",
      title: "Choose the first step",
      skillId: "cec.ls.6.ef.plan",
      type: "multiple_choice",
      prompt: "Your goal is to submit a science project Friday. What is the strongest first step?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Read the requirements and list the tasks",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Wait until Friday morning",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Start decorating before choosing a topic",
          "correct": false
        }
      ],
      tags: ["cec.ls.6.ef.plan", "curriculum-reviewed"],
    },
    {
      id: "routine-cue",
      title: "Select a reliable cue",
      skillId: "cec.ls.6.daily.routine",
      type: "multiple_choice",
      prompt: "Which cue is most likely to help you remember a daily medication managed with an adult?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "A scheduled alarm linked to the routine",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Hoping someone remembers",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Moving the medicine every day",
          "correct": false
        }
      ],
      tags: ["cec.ls.6.daily.routine", "curriculum-reviewed"],
    },
    {
      id: "request-parts",
      title: "Match request parts",
      skillId: "cec.ls.6.advocacy.request",
      type: "match",
      prompt: "Match each self-advocacy part to an example.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "Need → I process spoken directions slowly",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "Request → Please provide the steps in writing",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "Confirmation → Can we check that this works for tomorrow?",
          "value": "pair-3"
        }
      ],
      tags: ["cec.ls.6.advocacy.request", "curriculum-reviewed"],
    },
    {
      id: "practice-request",
      title: "Practise a respectful request",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      prompt: "State a specific support you need, why it helps, and when you need it.",
      difficulty: "stretch",
      expectedAnswer: "I need the directions in writing because it helps me track each step; may I have them before we begin?",
      tags: ["cec.ls.6.advocacy.request", "curriculum-reviewed"],
    },
    {
      id: "weekly-plan",
      title: "Create a weekly plan",
      skillId: "cec.ls.6.ef.plan",
      type: "draw",
      prompt: "Create a five-day plan for one real goal. Include a checkpoint and a backup plan.",
      difficulty: "stretch",
      tags: ["cec.ls.6.ef.plan", "curriculum-reviewed"],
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

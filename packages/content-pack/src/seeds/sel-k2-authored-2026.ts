import type { ContentPack } from "../types.js";

export const selK2Fall2026: ContentPack = {
  id: "sel-k2-fall-2026",
  title: "Social-Emotional Learning · K–2 · Notice and Connect",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "K",
  skillGraphRefs: ["casel-sel-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["casel.k2.self_awareness.feelings","casel.k2.self_management.calm","casel.k2.relationship.share"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "sel-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">💛</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Social-Emotional Learning</text></svg>",
      alt: "A feelings meter beside two children taking turns.",
    },
  ],
  activities: [
    {
      id: "body-clues",
      title: "Notice body clues",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      prompt: "Feelings can bring body clues such as a fast heartbeat, tight hands, a warm face, or relaxed shoulders.",
      difficulty: "intro",
      assetRefs: ["sel-k2-fall-2026-overview"],
      tags: ["casel.k2.self_awareness.feelings", "curriculum-reviewed"],
    },
    {
      id: "name-feeling",
      title: "Use clues to name a feeling",
      skillId: "casel.k2.self_awareness.feelings",
      type: "multiple_choice",
      prompt: "Kai's hands are tight and their face feels hot after a game rule changes. What feeling might Kai check for?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Frustrated",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Sleepy",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Hungry",
          "correct": false
        }
      ],
      tags: ["casel.k2.self_awareness.feelings", "curriculum-reviewed"],
    },
    {
      id: "calm-choice",
      title: "Choose a regulation strategy",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      prompt: "Which action can help your body get ready before solving a problem?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Take slow breaths and ask for a pause",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Shout over everyone",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Hide the materials",
          "correct": false
        }
      ],
      tags: ["casel.k2.self_management.calm", "curriculum-reviewed"],
    },
    {
      id: "relationship-words",
      title: "Match helpful words",
      skillId: "casel.k2.relationship.share",
      type: "match",
      prompt: "Match each situation to helpful words.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "Join play → Can I have a turn next?",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "Need space → Please give me some room",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "Repair harm → I am sorry; how can I help?",
          "value": "pair-3"
        }
      ],
      tags: ["casel.k2.relationship.share", "curriculum-reviewed"],
    },
    {
      id: "practise-turn",
      title: "Practise a turn-taking phrase",
      skillId: "casel.k2.relationship.share",
      type: "voice",
      prompt: "Say a kind sentence for joining, sharing, or asking for space.",
      difficulty: "stretch",
      expectedAnswer: "Can I play when this round is finished?|May I use the blue marker after you?|I need some quiet space, please",
      tags: ["casel.k2.relationship.share", "curriculum-reviewed"],
    },
    {
      id: "strategy-card",
      title: "Make a calm-strategy card",
      skillId: "casel.k2.self_management.calm",
      type: "draw",
      prompt: "Draw two safe strategies that help your body feel ready. Add a symbol showing when to use each one.",
      difficulty: "stretch",
      tags: ["casel.k2.self_management.calm", "curriculum-reviewed"],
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

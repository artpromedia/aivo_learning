import type { ContentPack } from "../types.js";

export const speechEarlyFall2026: ContentPack = {
  id: "speech-early-fall-2026",
  title: "Speech and Communication · Early Years · Many Ways to Communicate",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "PRE_K",
  skillGraphRefs: ["asha-speech-early"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["asha.early.aac.request","asha.early.convo.turn","asha.early.artic.initial"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "speech-early-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🗣️</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Speech and Communication</text></svg>",
      alt: "A speech bubble, hand sign, picture card, and AAC device.",
    },
  ],
  activities: [
    {
      id: "communication-modes",
      title: "Communication has many forms",
      skillId: "asha.early.aac.request",
      type: "narration",
      prompt: "A person can communicate with speech, sounds, signs, gestures, pictures, eye gaze, or an AAC device. Every reliable mode counts.",
      difficulty: "intro",
      assetRefs: ["speech-early-fall-2026-overview"],
      tags: ["asha.early.aac.request", "curriculum-reviewed"],
    },
    {
      id: "partner-response",
      title: "Be a responsive partner",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      prompt: "A learner points to a picture for more. What should the communication partner do?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Honor the request and model the word more",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Ignore the picture",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Move every picture away",
          "correct": false
        }
      ],
      tags: ["asha.early.convo.turn", "curriculum-reviewed"],
    },
    {
      id: "request-choice",
      title: "Build a clear request",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      prompt: "Which message clearly asks for a preferred toy?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Want ball, please",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Maybe later somewhere",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "No response is ever accepted",
          "correct": false
        }
      ],
      tags: ["asha.early.aac.request", "curriculum-reviewed"],
    },
    {
      id: "turn-signals",
      title: "Match turn signals",
      skillId: "asha.early.convo.turn",
      type: "match",
      prompt: "Match each signal to what a partner can do.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "eye gaze at item → confirm the item",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "pause after a sound → wait for another turn",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "gesture finished → acknowledge and close the activity",
          "value": "pair-3"
        }
      ],
      tags: ["asha.early.convo.turn", "curriculum-reviewed"],
    },
    {
      id: "sound-practice",
      title: "Practise a target sound",
      skillId: "asha.early.artic.initial",
      type: "voice",
      prompt: "Say or select one target word beginning with the sound your speech plan identifies.",
      difficulty: "stretch",
      expectedAnswer: "ball|bee|bye",
      tags: ["asha.early.artic.initial", "curriculum-reviewed"],
    },
    {
      id: "communication-board",
      title: "Design a choice board",
      skillId: "asha.early.aac.request",
      type: "draw",
      prompt: "Create a four-choice communication board for snack or play. Include yes, no, more, and finished.",
      difficulty: "stretch",
      tags: ["asha.early.aac.request", "curriculum-reviewed"],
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

/**
 * Speech 6 — Fall 2026 (remediation — all subjects carry REAL authored packs).
 *
 * Hand-authored, standards-aligned activities referencing real
 * `asha-speech-school-age` skill-graph nodes. Coverage: 4 activities.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const draft: Omit<ContentPack, "review"> = {
  id: "speech-6-fall-2026",
  title: "Speech 6 — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "6",
  skillGraphRefs: ["asha-speech-school-age"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [],
  activities: [
    {
      id: "speech-6-001",
      title: "Shades of meaning",
      skillId: "asha.school.sem.word",
      type: "multiple_choice",
      prompt: "Which word is the STRONGEST: \"warm\", \"hot\", or \"scorching\"?",
      choices: [
        { id: "a", label: "scorching", correct: true },
        { id: "b", label: "warm", correct: false },
        { id: "c", label: "hot", correct: false },
      ],
      difficulty: "intro",
    },
    {
      id: "speech-6-002",
      title: "Idioms in context",
      skillId: "asha.school.sem.figurative",
      type: "multiple_choice",
      prompt: "\"Break the ice\" at a new club means\u2026",
      choices: [
        { id: "a", label: "Start a friendly conversation", correct: true },
        { id: "b", label: "Crack frozen water", correct: false },
        { id: "c", label: "Leave early", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "speech-6-003",
      title: "Present an idea",
      skillId: "asha.school.art.connected",
      type: "voice",
      prompt: "In one clear sentence, tell me a club or activity you would start at school and why.",
      expectedAnswer: "i would start",
      difficulty: "core",
    },
    {
      id: "speech-6-004",
      title: "Repair the message",
      skillId: "asha.school.art.connected",
      type: "multiple_choice",
      prompt: "Your listener looks confused. What is the BEST repair?",
      choices: [
        { id: "a", label: "Say it again a different way", correct: true },
        { id: "b", label: "Repeat it louder, identically", correct: false },
        { id: "c", label: "Give up", correct: false },
      ],
      difficulty: "stretch",
    },
    {
      id: "speech-6-005",
      title: "Raining cats and dogs",
      skillId: "asha.school.sem.figurative",
      type: "multiple_choice",
      prompt: "Grandpa looks out the window and says, \"It's raining cats and dogs!\" What does he mean?",
      difficulty: "core",
      choices: [
        { id: "hard-rain", label: "It is raining very hard", correct: true },
        { id: "animals", label: "Animals are falling from the sky", correct: false },
        { id: "pets-wet", label: "The pets need to come inside to dry off", correct: false },
      ],
    },
  ],
};

export const speech6Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: [
      "asha.school.art.connected",
      "asha.school.sem.figurative",
      "asha.school.sem.word",
  ],
  releaseNotes:
    "Initial reviewed release: 4 authored activities anchored to asha-speech-school-age, serving all five functioning levels.",
});

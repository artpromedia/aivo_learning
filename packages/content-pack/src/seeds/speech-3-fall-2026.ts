/**
 * Speech 3 — Fall 2026 (remediation — all subjects carry REAL authored packs).
 *
 * Hand-authored, standards-aligned activities referencing real
 * `asha-speech-school-age` skill-graph nodes. Coverage: 4 activities.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const draft: Omit<ContentPack, "review"> = {
  id: "speech-3-fall-2026",
  title: "Speech 3 — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "3",
  skillGraphRefs: ["asha-speech-school-age"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [],
  activities: [
    {
      id: "speech-3-001",
      title: "Multisyllable words",
      skillId: "asha.school.art.multi",
      type: "voice",
      prompt: "Say this word in clear parts: \"butterfly\".",
      expectedAnswer: "butterfly",
      difficulty: "intro",
    },
    {
      id: "speech-3-002",
      title: "Word meanings",
      skillId: "asha.school.sem.word",
      type: "multiple_choice",
      prompt: "Which word means almost the same as \"happy\"?",
      choices: [
        { id: "a", label: "glad", correct: true },
        { id: "b", label: "tired", correct: false },
        { id: "c", label: "tall", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "speech-3-003",
      title: "Connected speech",
      skillId: "asha.school.art.connected",
      type: "voice",
      prompt: "Read this sentence smoothly: \"The little turtle carried his house everywhere.\"",
      expectedAnswer: "the little turtle carried his house everywhere",
      difficulty: "core",
    },
    {
      id: "speech-3-004",
      title: "Figurative language",
      skillId: "asha.school.sem.figurative",
      type: "multiple_choice",
      prompt: "\"It is raining cats and dogs\" means\u2026",
      choices: [
        { id: "a", label: "It is raining very hard", correct: true },
        { id: "b", label: "Animals are falling", correct: false },
        { id: "c", label: "It stopped raining", correct: false },
      ],
      difficulty: "stretch",
    },
    {
      id: "speech-3-005",
      title: "Which one belongs?",
      skillId: "asha.school.sem.word",
      type: "multiple_choice",
      prompt: "Apple, banana, and grape all belong to one group: fruits. Which word belongs in the group too?",
      difficulty: "core",
      choices: [
        { id: "orange", label: "Orange", correct: true },
        { id: "chair", label: "Chair — you sit on it at snack time", correct: false },
        { id: "run", label: "Run — something you do outside", correct: false },
      ],
    },
  ],
};

export const speech3Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: [
      "asha.school.art.connected",
      "asha.school.art.multi",
      "asha.school.sem.figurative",
      "asha.school.sem.word",
  ],
  releaseNotes:
    "Initial reviewed release: 4 authored activities anchored to asha-speech-school-age, serving all five functioning levels.",
});

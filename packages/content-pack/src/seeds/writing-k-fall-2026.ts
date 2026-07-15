/**
 * Writing K — Fall 2026 (remediation — all subjects carry REAL authored packs).
 *
 * Hand-authored, standards-aligned activities referencing real
 * `ccss-writing-k-8` skill-graph nodes. Coverage: 4 activities.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const draft: Omit<ContentPack, "review"> = {
  id: "writing-k-fall-2026",
  title: "Writing K — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "K",
  skillGraphRefs: ["ccss-writing-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [],
  activities: [
    {
      id: "writing-k-001",
      title: "Pick the opinion sentence",
      skillId: "ccss-writing.K.W.1",
      type: "multiple_choice",
      prompt: "Which sentence tells what the writer THINKS?",
      choices: [
        { id: "a", label: "Pizza is the best lunch.", correct: true },
        { id: "b", label: "Pizza has cheese.", correct: false },
        { id: "c", label: "Lunch is at noon.", correct: false },
      ],
      difficulty: "intro",
    },
    {
      id: "writing-k-002",
      title: "Order the story",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      prompt: "A story tells: woke up, ate breakfast, went to school. What happened FIRST?",
      choices: [
        { id: "a", label: "Woke up", correct: true },
        { id: "b", label: "Went to school", correct: false },
        { id: "c", label: "Ate breakfast", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "writing-k-003",
      title: "Finish the sentence",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      prompt: "Pick the ending that finishes the story sentence: 'The puppy ran to\u2026'",
      choices: [
        { id: "a", label: "the park.", correct: true },
        { id: "b", label: "blue seven.", correct: false },
        { id: "c", label: "ran fast the.", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "writing-k-004",
      title: "Say your opinion",
      skillId: "ccss-writing.K.W.1",
      type: "voice",
      prompt: "Tell me your favorite animal and ONE reason why you like it.",
      expectedAnswer: "my favorite animal is",
      difficulty: "stretch",
    },
    {
      id: "writing-k-005",
      title: "First, next, last",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      prompt: "Sam is writing about making toast: 1) Eat the toast. 2) Put bread in the toaster. 3) Spread the butter. Which order tells the story the right way?",
      difficulty: "core",
      choices: [
        { id: "toaster-first", label: "Put bread in the toaster, spread the butter, eat the toast", correct: true },
        { id: "eat-first", label: "Eat the toast, put bread in the toaster, spread the butter", correct: false },
        { id: "butter-first", label: "Spread the butter, eat the toast, put bread in the toaster", correct: false },
      ],
    },
  ],
};

export const writingKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: [
      "ccss-writing.K.W.1",
      "ccss-writing.K.W.3",
  ],
  releaseNotes:
    "Initial reviewed release: 4 authored activities anchored to ccss-writing-k-8, serving all five functioning levels.",
});

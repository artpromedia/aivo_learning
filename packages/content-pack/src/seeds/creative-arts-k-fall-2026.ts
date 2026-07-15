/**
 * Creative Arts K — Fall 2026 (remediation — all subjects carry REAL authored packs).
 *
 * Hand-authored, standards-aligned activities referencing real
 * `ncas-creative-arts-k2` skill-graph nodes. Coverage: 4 activities.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-k-fall-2026",
  title: "Creative Arts K — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [],
  activities: [
    {
      id: "art-k-001",
      title: "Imagine first",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      prompt: "Before you draw, what helps most?",
      choices: [
        { id: "a", label: "Picture your idea in your mind", correct: true },
        { id: "b", label: "Break the crayons", correct: false },
        { id: "c", label: "Hide the paper", correct: false },
      ],
      difficulty: "intro",
    },
    {
      id: "art-k-002",
      title: "Mix a color",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      prompt: "Mixing blue and yellow paint makes\u2026",
      choices: [
        { id: "a", label: "Green", correct: true },
        { id: "b", label: "Purple", correct: false },
        { id: "c", label: "Brown", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "art-k-003",
      title: "Make it better",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      prompt: "Your drawing of a cat needs whiskers. What do you do?",
      choices: [
        { id: "a", label: "Add the whiskers", correct: true },
        { id: "b", label: "Throw it away", correct: false },
        { id: "c", label: "Start crying", correct: false },
      ],
      difficulty: "core",
    },
    {
      id: "art-k-004",
      title: "Share your art",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      prompt: "Tell me about something you made and what you like about it.",
      expectedAnswer: "i made",
      difficulty: "stretch",
    },
    {
      id: "creative-arts-k-005",
      title: "The color mix-up",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      prompt: "Ana wants to paint green grass, but she only has yellow and blue paint. What can she do?",
      difficulty: "core",
      choices: [
        { id: "mix", label: "Mix the yellow and blue together to make green", correct: true },
        { id: "give-up", label: "Stop painting — grass can only come from a green tube", correct: false },
        { id: "red", label: "Mix yellow and blue to make red", correct: false },
      ],
    },
  ],
};

export const creativeArtsKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: [
      "ncas.arts.k2.create.draft",
      "ncas.arts.k2.create.imagine",
      "ncas.arts.k2.create.revise",
      "ncas.arts.k2.present.share",
  ],
  releaseNotes:
    "Initial reviewed release: 4 authored activities anchored to ncas-creative-arts-k2, serving all five functioning levels.",
});

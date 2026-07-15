/**
 * Geography, K-2 band — Fall 2026.
 *
 * Hand-authored map-and-place literacy anchored on `ncge-geography-k2`:
 * what a map shows, landforms and bodies of water, map-key symbols, and
 * near/far position words. Sequence: bird's-eye-view hook narration →
 * guided map reading → land/water sorting → a stretch route question.
 * Complements geography-k-fall-2026 with landforms and spatial language.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const MOUNTAIN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 60'><polygon points='10,55 40,10 70,55' fill='#8a6' stroke='#463' stroke-width='2'/><polygon points='33,21 40,10 47,21 40,26' fill='#fff'/></svg>`;
const LAKE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 60'><ellipse cx='40' cy='34' rx='30' ry='16' fill='#39c' stroke='#036' stroke-width='2'/><path d='M22 32 q6 -4 12 0 q6 4 12 0 q6 -4 12 0' stroke='#bde' stroke-width='2' fill='none'/></svg>`;
const CLASS_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 90'><rect x='4' y='4' width='112' height='82' fill='#fdf6e3' stroke='#846' stroke-width='2'/><rect x='14' y='14' width='24' height='14' fill='#c96'/><rect x='50' y='14' width='24' height='14' fill='#c96'/><rect x='86' y='14' width='24' height='14' fill='#c96'/><rect x='14' y='44' width='24' height='14' fill='#c96'/><rect x='50' y='44' width='24' height='14' fill='#c96'/><rect x='86' y='44' width='24' height='14' fill='#c96'/><rect x='50' y='74' width='22' height='10' fill='#69c'/><text x='61' y='82' font-size='7' text-anchor='middle' fill='#fff' font-family='sans-serif'>DOOR</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "geography-k2-fall-2026",
  title: "Geography · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "K",
  skillGraphRefs: ["ncge-geography-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-mountain",
      kind: "inline_svg",
      src: MOUNTAIN_SVG,
      alt: "A tall green mountain with a snowy white top.",
    },
    {
      id: "img-lake",
      kind: "inline_svg",
      src: LAKE_SVG,
      alt: "A blue lake with small ripples on the water.",
    },
    {
      id: "img-class-map",
      kind: "inline_svg",
      src: CLASS_MAP_SVG,
      alt: "A simple classroom map seen from above, showing six desks and the door at the bottom.",
    },
  ],
  activities: [
    {
      id: "geo-k2-001",
      title: "A view from above",
      skillId: "ncge.k2.S1.1",
      type: "narration",
      prompt:
        "Imagine you are a bird flying over your classroom. Everything looks small and flat below you. A map is a drawing of a place seen from above, just like the bird sees it.",
      difficulty: "intro",
    },
    {
      id: "geo-k2-002",
      title: "What does the map show?",
      skillId: "ncge.k2.S1.1",
      type: "multiple_choice",
      prompt: "Look at this map of a classroom. What can it help you find?",
      difficulty: "core",
      assetRefs: ["img-class-map"],
      choices: [
        { id: "desks", label: "Where the desks and the door are", correct: true },
        { id: "lunch", label: "What is for lunch today", correct: false },
        { id: "old", label: "How old the school building is", correct: false },
      ],
    },
    {
      id: "geo-k2-003",
      title: "Tap the mountain",
      skillId: "ncge.k2.S2.1",
      type: "tap",
      prompt: "Landforms are shapes of the land. Tap the MOUNTAIN.",
      difficulty: "core",
      assetRefs: ["img-mountain", "img-lake"],
      choices: [
        { id: "mountain", label: "Mountain", correct: true },
        { id: "lake", label: "Lake", correct: false },
      ],
    },
    {
      id: "geo-k2-004",
      title: "Read the map key",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      prompt: "On most maps, thin blue wavy lines stand for…",
      difficulty: "core",
      choices: [
        { id: "rivers", label: "Rivers", correct: true },
        { id: "roads", label: "Roads", correct: false },
        { id: "mountains", label: "Mountains", correct: false },
      ],
    },
    {
      id: "geo-k2-005",
      title: "Land or water?",
      skillId: "ncge.k2.S2.1",
      type: "drag_drop",
      prompt: "Drag each place to the LAND bin or the WATER bin.",
      difficulty: "core",
      assetRefs: ["img-mountain", "img-lake"],
      choices: [
        { id: "mountain", label: "Mountain", value: "bin-land" },
        { id: "lake", label: "Lake", value: "bin-water" },
      ],
    },
    {
      id: "geo-k2-006",
      title: "Near and far words",
      skillId: "ncge.k2.S4.1",
      type: "voice",
      prompt:
        "Look around you. Name one thing that is NEAR you. Start with: 'Near me is…'",
      expectedAnswer: "near me is|near me|the near thing is|next to me is",
      difficulty: "core",
    },
    {
      id: "geo-k2-007",
      title: "Whose walk is longest?",
      skillId: "ncge.k2.S10.1",
      type: "multiple_choice",
      prompt:
        "Ana walks from home past the park, then past the library, and finally reaches school. Which place is FARTHEST from Ana's home?",
      difficulty: "stretch",
      choices: [
        { id: "school", label: "The school", correct: true },
        { id: "park", label: "The park", correct: false },
        { id: "library", label: "The library", correct: false },
      ],
    },
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

export const geographyK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ncge-geography-k2"],
  releaseNotes:
    "Initial authored release of Geography · K-2 · Fall 2026.",
});

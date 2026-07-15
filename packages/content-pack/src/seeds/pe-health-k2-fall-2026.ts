/**
 * PE and Health, K-2 band — Fall 2026.
 *
 * Hand-authored PE/health pack anchored on `shape-pe-health-k2`: locomotor
 * movements (hop, skip, gallop), why bodies warm up before big play, and
 * everyday healthy choices (food groups, water, sleep). Sequence: get-moving
 * hook → guided movement and warm-up items → a stretch item on building a
 * balanced plate.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const HOP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='14' r='7' fill='#f9b'/><path d='M30 21 v14 M30 27 l-10 6 M30 27 l10 6 M30 35 l-6 12 M30 35 l6 8' stroke='#333' stroke-width='3' fill='none' stroke-linecap='round'/><path d='M14 52 h32' stroke='#8b5' stroke-width='3'/><path d='M24 47 q6 -6 12 0' stroke='#bbb' stroke-width='2' fill='none' stroke-dasharray='3 3'/></svg>`;
const PLATE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='22' fill='#fff' stroke='#99a' stroke-width='2'/><path d='M30 8 A22 22 0 0 1 52 30 L30 30 Z' fill='#8c5'/><path d='M52 30 A22 22 0 0 1 30 52 L30 30 Z' fill='#fc6'/><path d='M30 52 A22 22 0 0 1 8 30 L30 30 Z' fill='#f88'/><path d='M8 30 A22 22 0 0 1 30 8 L30 30 Z' fill='#9cf'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-k2-fall-2026",
  title: "PE and Health · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "K",
  skillGraphRefs: ["shape-pe-health-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-hopper",
      kind: "inline_svg",
      src: HOP_SVG,
      alt: "A stick figure hopping on one foot above a green line.",
    },
    {
      id: "img-plate",
      kind: "inline_svg",
      src: PLATE_SVG,
      alt: "A plate divided into four colored food-group sections.",
    },
  ],
  activities: [
    {
      id: "pe-k2-001",
      title: "Bodies are built to move",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      prompt:
        "Our bodies can move in many ways: we can hop on one foot, skip with a step-and-a-hop, and gallop like a horse with one foot always in front. Strong movers practice each one.",
      difficulty: "intro",
    },
    {
      id: "pe-k2-002",
      title: "Which move is a HOP?",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      prompt: "Ravi bounces up and down on ONE foot, again and again. Which movement is Ravi doing?",
      difficulty: "core",
      assetRefs: ["img-hopper"],
      choices: [
        { id: "hop", label: "Hopping — one foot pushes off and lands", correct: true },
        { id: "gallop", label: "Galloping — one foot always leads in front", correct: false },
        { id: "crawl", label: "Crawling — hands and knees on the floor", correct: false },
      ],
    },
    {
      id: "pe-k2-003",
      title: "Skip or gallop?",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      prompt:
        "Nia moves with a step, then a little hop, switching feet every time: step-hop, step-hop. What movement is that?",
      difficulty: "core",
      choices: [
        { id: "skip", label: "Skipping — step-hop that switches feet", correct: true },
        { id: "hopping", label: "Hopping — same foot every time", correct: false },
        { id: "marching", label: "Marching — flat steps with high knees", correct: false },
      ],
    },
    {
      id: "pe-k2-004",
      title: "Why warm up first?",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      prompt:
        "Before a running game, Coach has everyone do arm circles and slow jumping jacks. Why do we warm up before big play?",
      difficulty: "core",
      choices: [
        {
          id: "ready",
          label: "Warm muscles are ready to move and less likely to get hurt",
          correct: true,
        },
        { id: "tired", label: "So we are already tired before the game starts", correct: false },
        { id: "skip-it", label: "No reason — warm-ups are just for wasting time", correct: false },
      ],
    },
    {
      id: "pe-k2-005",
      title: "Coach for a minute",
      skillId: "shape.k2.s3.warmup",
      type: "voice",
      prompt:
        "Pretend you are the coach. Tell your team ONE warm-up move to do before the running game.",
      expectedAnswer:
        "jumping jacks|arm circles|stretch|stretching|jog|jogging|march|marching|high knees|toe touches|run in place",
      difficulty: "core",
    },
    {
      id: "pe-k2-006",
      title: "The thirsty body",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      prompt:
        "You just played tag outside and your face is warm and sweaty. Which drink helps your body most right now?",
      difficulty: "core",
      choices: [
        { id: "water", label: "A cup of cool water", correct: true },
        { id: "soda", label: "A fizzy soda with lots of sugar", correct: false },
        { id: "nothing", label: "Nothing — bodies do not need drinks after running", correct: false },
      ],
    },
    {
      id: "pe-k2-007",
      title: "Build a balanced plate",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      prompt:
        "Look at the plate with four food-group sections. Lena's lunch is ONLY crackers and cookies. What could make her lunch more balanced?",
      difficulty: "stretch",
      assetRefs: ["img-plate"],
      choices: [
        {
          id: "add-groups",
          label: "Add a fruit or vegetable and something with protein, like beans or chicken",
          correct: true,
        },
        { id: "more-cookies", label: "Add more cookies so the plate is full", correct: false },
        { id: "remove", label: "Eat nothing — skipping lunch is the healthiest choice", correct: false },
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

export const peHealthK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["shape-pe-health-k2"],
  releaseNotes:
    "Initial authored release of PE and Health · K-2 · Fall 2026.",
});

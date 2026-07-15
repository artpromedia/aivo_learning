/**
 * Creative Arts, K-2 band — Fall 2026.
 *
 * Hand-authored art-elements pack anchored on `ncas-creative-arts-k2`:
 * kinds of lines, shapes artists build with, warm vs. cool colors, and
 * sharing your own work. Sequence: elements-of-art hook narration →
 * guided line/shape/color items → a drawing prompt → a stretch item on
 * color mood. Complements creative-arts-k-fall-2026 (imagine/revise)
 * with the line-shape-color strand.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const WAVY_LINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'><path d='M5 20 q10 -14 20 0 q10 14 20 0 q10 -14 20 0' stroke='#39c' stroke-width='4' fill='none'/></svg>`;
const ZIGZAG_LINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'><polyline points='5,30 20,10 35,30 50,10 65,30' stroke='#e23' stroke-width='4' fill='none'/></svg>`;
const STRAIGHT_LINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'><line x1='5' y1='20' x2='75' y2='20' stroke='#493' stroke-width='4'/></svg>`;
const WARM_COOL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 60'><rect x='5' y='5' width='30' height='50' fill='#e23'/><rect x='35' y='5' width='30' height='50' fill='#f80'/><rect x='65' y='5' width='30' height='50' fill='#39c'/><rect x='95' y='5' width='20' height='50' fill='#3a7'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-k2-fall-2026",
  title: "Creative Arts · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-wavy-line",
      kind: "inline_svg",
      src: WAVY_LINE_SVG,
      alt: "A blue wavy line that curves up and down like water.",
    },
    {
      id: "img-zigzag-line",
      kind: "inline_svg",
      src: ZIGZAG_LINE_SVG,
      alt: "A red zigzag line with sharp points like lightning.",
    },
    {
      id: "img-straight-line",
      kind: "inline_svg",
      src: STRAIGHT_LINE_SVG,
      alt: "A green straight line lying flat.",
    },
    {
      id: "img-warm-cool",
      kind: "inline_svg",
      src: WARM_COOL_SVG,
      alt: "Four color bars: warm red and orange on the left, cool blue and green on the right.",
    },
  ],
  activities: [
    {
      id: "art-k2-001",
      title: "Artists build with lines, shapes, and colors",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      prompt:
        "Every picture starts with three helpers: lines, shapes, and colors. Wavy lines can feel like water, zigzags like lightning, warm colors like sunshine. Let's explore them and then make art of our own.",
      difficulty: "intro",
    },
    {
      id: "art-k2-002",
      title: "Tap the wavy line",
      skillId: "ncas.arts.k2.create.draft",
      type: "tap",
      prompt: "Tap the WAVY line — the one that moves like water.",
      difficulty: "core",
      assetRefs: ["img-wavy-line", "img-zigzag-line", "img-straight-line"],
      choices: [
        { id: "wavy", label: "Wavy line", correct: true },
        { id: "zigzag", label: "Zigzag line", correct: false },
        { id: "straight", label: "Straight line", correct: false },
      ],
    },
    {
      id: "art-k2-003",
      title: "Warm or cool?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      prompt: "Warm colors remind us of sunshine and fire. Which color is a WARM color?",
      difficulty: "core",
      assetRefs: ["img-warm-cool"],
      choices: [
        { id: "orange", label: "Orange", correct: true },
        { id: "blue", label: "Blue", correct: false },
        { id: "green", label: "Green", correct: false },
      ],
    },
    {
      id: "art-k2-004",
      title: "Shapes in a snowman",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      prompt: "An artist wants to draw a snowman's body. Which shapes work best?",
      difficulty: "core",
      choices: [
        { id: "circles", label: "Three circles stacked up", correct: true },
        { id: "triangles", label: "Three pointy triangles", correct: false },
        { id: "squares", label: "Three flat squares", correct: false },
      ],
    },
    {
      id: "art-k2-005",
      title: "Draw with warm colors",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      prompt:
        "Draw a sun. Use shapes for its body and warm colors — red, orange, or yellow — to make it glow.",
      difficulty: "core",
    },
    {
      id: "art-k2-006",
      title: "Tell about your art",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      prompt: "Tell me about your drawing. Which colors did you use? Start with 'I used…'",
      expectedAnswer: "i used|red|orange|yellow|i drew",
      difficulty: "core",
    },
    {
      id: "art-k2-007",
      title: "How does the color feel?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "multiple_choice",
      prompt:
        "A painting of the sea uses cool blues and greens everywhere. How does it most likely make people feel?",
      difficulty: "stretch",
      choices: [
        { id: "calm", label: "Calm and quiet", correct: true },
        { id: "hot", label: "Hot and sweaty", correct: false },
        { id: "loud", label: "Loud and noisy", correct: false },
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

export const creativeArtsK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ncas-creative-arts-k2"],
  releaseNotes:
    "Initial authored release of Creative Arts · K-2 · Fall 2026.",
});

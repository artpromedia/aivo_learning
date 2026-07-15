/**
 * Science, K-2 band — Fall 2026.
 *
 * Hand-authored observation-first physical science anchored on
 * `ngss-k2-physical-science`: using the senses to observe pushes, pulls,
 * warmth from sunlight, sound from vibration, and material properties.
 * Sequence: hook narration → guided observation items → checks → a
 * stretch prediction. Complements science-k-fall-2026 (push/pull core)
 * with the K-2 band's senses-and-materials strand.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SUN_SHADE_CARS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 70'><circle cx='30' cy='16' r='10' fill='#fc3'/><g stroke='#fc3' stroke-width='2'><line x1='30' y1='2' x2='30' y2='8'/><line x1='16' y1='16' x2='22' y2='16'/><line x1='38' y1='16' x2='44' y2='16'/></g><rect x='12' y='42' width='36' height='14' rx='4' fill='#e23'/><circle cx='20' cy='58' r='5' fill='#333'/><circle cx='40' cy='58' r='5' fill='#333'/><rect x='96' y='6' width='56' height='30' rx='4' fill='#7a5'/><rect x='108' y='42' width='36' height='14' rx='4' fill='#39c'/><circle cx='116' cy='58' r='5' fill='#333'/><circle cx='136' cy='58' r='5' fill='#333'/></svg>`;
const COTTON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='24' cy='30' r='12' fill='#eee'/><circle cx='36' cy='26' r='11' fill='#f4f4f4'/><circle cx='32' cy='36' r='10' fill='#e8e8e8'/></svg>`;
const ROCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><polygon points='12,48 20,24 34,16 50,28 46,48' fill='#888' stroke='#555' stroke-width='2'/></svg>`;
const RUBBER_BAND_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'><line x1='10' y1='10' x2='70' y2='10' stroke='#c73' stroke-width='3'/><path d='M10 30 Q40 20 70 30' stroke='#c73' stroke-width='3' fill='none' stroke-dasharray='4 3'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "science-k2-fall-2026",
  title: "Science · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "K",
  skillGraphRefs: ["ngss-k2-physical-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-sun-shade-cars",
      kind: "inline_svg",
      src: SUN_SHADE_CARS_SVG,
      alt: "A red toy car sitting in bright sunlight and a blue toy car sitting in the shade under a green roof.",
    },
    { id: "img-cotton", kind: "inline_svg", src: COTTON_SVG, alt: "A soft white cotton ball." },
    { id: "img-rock", kind: "inline_svg", src: ROCK_SVG, alt: "A hard gray rock." },
    {
      id: "img-rubber-band",
      kind: "inline_svg",
      src: RUBBER_BAND_SVG,
      alt: "A stretched rubber band, shown still and then wiggling back and forth.",
    },
  ],
  activities: [
    {
      id: "sci-k2-001",
      title: "Scientists use their senses",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      prompt:
        "Scientists look, listen, and feel very carefully. Today we will observe pushes and pulls, warm sunshine, and the sounds things make — just like real scientists.",
      difficulty: "intro",
    },
    {
      id: "sci-k2-002",
      title: "Which car is warmer?",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      prompt:
        "Two toy cars sat outside all morning. One was in the sun, one was in the shade. Which car feels warmer now?",
      difficulty: "core",
      assetRefs: ["img-sun-shade-cars"],
      choices: [
        { id: "sun", label: "The car in the sun", correct: true },
        { id: "shade", label: "The car in the shade", correct: false },
        { id: "same", label: "Both feel exactly the same", correct: false },
      ],
    },
    {
      id: "sci-k2-003",
      title: "Soft or hard?",
      skillId: "ngss.2-PS1-1",
      type: "tap",
      prompt: "Use your observing eyes. Tap the object that would feel SOFT.",
      difficulty: "core",
      assetRefs: ["img-cotton", "img-rock"],
      choices: [
        { id: "cotton", label: "Cotton ball", correct: true },
        { id: "rock", label: "Rock", correct: false },
      ],
    },
    {
      id: "sci-k2-004",
      title: "Where does the sound come from?",
      skillId: "ngss.1-PS4-1",
      type: "multiple_choice",
      prompt: "You pluck a stretched rubber band and hear a hum. What is the rubber band doing?",
      difficulty: "core",
      assetRefs: ["img-rubber-band"],
      choices: [
        { id: "vibrate", label: "Wiggling back and forth very fast (vibrating)", correct: true },
        { id: "air", label: "Nothing — the sound comes only from the air", correct: false },
        { id: "hot", label: "Getting hotter and hotter", correct: false },
      ],
    },
    {
      id: "sci-k2-005",
      title: "Push or pull?",
      skillId: "ngss.K-PS2-1",
      type: "voice",
      prompt: "You open a drawer to get your crayons. Do you push or pull the drawer? Say your answer.",
      expectedAnswer: "pull|a pull|you pull|pull it",
      difficulty: "core",
    },
    {
      id: "sci-k2-006",
      title: "Sort what you observed",
      skillId: "ngss.2-PS1-2",
      type: "drag_drop",
      prompt: "Drag each object to the bin that tells how it feels.",
      difficulty: "core",
      assetRefs: ["img-cotton", "img-rock"],
      choices: [
        { id: "cotton", label: "Cotton ball", value: "bin-soft" },
        { id: "rock", label: "Rock", value: "bin-hard" },
      ],
    },
    {
      id: "sci-k2-007",
      title: "Make it stop sooner",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      prompt:
        "Your marble rolls past the finish line every time. What change would make it stop SOONER?",
      difficulty: "stretch",
      choices: [
        { id: "softer", label: "Give it a softer, gentler push", correct: true },
        { id: "harder", label: "Give it a harder push", correct: false },
        { id: "nothing", label: "Nothing — a marble always rolls the same distance", correct: false },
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

export const scienceK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ngss-k2-physical-science"],
  releaseNotes:
    "Initial authored release of Science · K-2 · Fall 2026.",
});

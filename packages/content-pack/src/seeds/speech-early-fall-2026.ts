/**
 * Speech and Communication, Early Years (PRE_K) — Fall 2026.
 *
 * Hand-authored early-communication pack anchored on `asha-speech-early`:
 * first sounds in familiar words (/b/, /m/), using words or an AAC button to
 * ask for things, and simple back-and-forth turns. Written for pre-readers:
 * every item is spoken/pictured, choices stay concrete, and voice items
 * accept single-word answers. Sequence: sounds-around-us hook → guided
 * sound and requesting items → a stretch item on keeping a talk going.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='20' fill='#e66' stroke='#a33' stroke-width='2'/><path d='M10 30 h40 M30 10 a28 28 0 0 1 0 40 M30 10 a28 28 0 0 0 0 40' stroke='#a33' stroke-width='2' fill='none'/></svg>`;
const MOON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect width='60' height='60' fill='#235'/><path d='M38 10 a20 20 0 1 0 0 40 a16 16 0 1 1 0 -40' fill='#fe9'/><circle cx='16' cy='16' r='1.5' fill='#fff'/><circle cx='22' cy='40' r='1.5' fill='#fff'/></svg>`;
const CUP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><path d='M18 14 h24 l-3 32 a4 4 0 0 1 -4 4 h-10 a4 4 0 0 1 -4 -4 Z' fill='#9cf' stroke='#369' stroke-width='2'/><path d='M20 24 h20' stroke='#369' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-early-fall-2026",
  title: "Speech and Communication · Early Years · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "PRE_K",
  skillGraphRefs: ["asha-speech-early"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-ball",
      kind: "inline_svg",
      src: BALL_SVG,
      alt: "A red ball with curved lines.",
    },
    {
      id: "img-moon",
      kind: "inline_svg",
      src: MOON_SVG,
      alt: "A yellow moon in a dark night sky with two stars.",
    },
    {
      id: "img-cup",
      kind: "inline_svg",
      src: CUP_SVG,
      alt: "A blue cup of water.",
    },
  ],
  activities: [
    {
      id: "speech-early-001",
      title: "Sounds all around",
      skillId: "asha.early.artic.initial",
      type: "narration",
      prompt:
        "Words are made of sounds. BALL starts with the sound buh. MOON starts with the sound mmm. When we listen for the first sound, our mouths learn to make it too.",
      difficulty: "intro",
    },
    {
      id: "speech-early-002",
      title: "Say it with me: ball",
      skillId: "asha.early.artic.initial",
      type: "voice",
      prompt: "Here is a ball. Press your lips together and say it with me: BALL. Your turn!",
      expectedAnswer: "ball|ba|buh ball|a ball",
      difficulty: "core",
      assetRefs: ["img-ball"],
    },
    {
      id: "speech-early-003",
      title: "Which one starts with mmm?",
      skillId: "asha.early.artic.initial",
      type: "tap",
      prompt: "Listen: mmm. Tap the picture whose name starts with the sound mmm.",
      difficulty: "core",
      assetRefs: ["img-moon", "img-ball", "img-cup"],
      choices: [
        { id: "moon", label: "Moon", correct: true },
        { id: "ball", label: "Ball", correct: false },
        { id: "cup", label: "Cup", correct: false },
      ],
    },
    {
      id: "speech-early-004",
      title: "Asking with words or buttons",
      skillId: "asha.early.aac.request",
      type: "narration",
      prompt:
        "When we want something, we can ask! We can say the word, point to a picture, or press a talker button. Asking works better than grabbing or crying, because then our grown-ups know exactly what we need.",
      difficulty: "core",
    },
    {
      id: "speech-early-005",
      title: "Thirsty at snack time",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      prompt:
        "Yusuf is thirsty. The water cup is up high where he cannot reach. What is the best way for Yusuf to get it?",
      difficulty: "core",
      assetRefs: ["img-cup"],
      choices: [
        {
          id: "ask",
          label: "Say “water” or press the WATER button on his talker",
          correct: true,
        },
        { id: "cry", label: "Cry until someone guesses what he wants", correct: false },
        { id: "climb", label: "Climb the shelf to grab the cup himself", correct: false },
      ],
    },
    {
      id: "speech-early-006",
      title: "Ask for it",
      skillId: "asha.early.aac.request",
      type: "voice",
      prompt: "Pretend you want the red ball. Use your asking words!",
      expectedAnswer: "ball|ball please|want ball|i want ball|i want the ball|more ball|my turn|can i have the ball",
      difficulty: "core",
    },
    {
      id: "speech-early-007",
      title: "Keep the talk going",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      prompt:
        "Grandma says: “I saw a big dog today!” It is your turn to talk. Which words keep the talk going?",
      difficulty: "stretch",
      choices: [
        { id: "reply", label: "“A big dog? What color was it?”", correct: true },
        { id: "silent", label: "Say nothing and walk away", correct: false },
        { id: "topic", label: "“I like spoons.”", correct: false },
      ],
    },
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 10000,
    forceSubtitles: true,
    reducedMotion: true,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

export const speechEarlyFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["asha-speech-early"],
  releaseNotes:
    "Initial authored release of Speech and Communication · Early Years · Fall 2026.",
});

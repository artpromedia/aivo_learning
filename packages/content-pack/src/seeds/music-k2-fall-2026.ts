/**
 * Music, K-2 band — Fall 2026.
 *
 * Hand-authored music-fundamentals pack anchored on `ncas-music-k2`:
 * steady beat vs. rhythm, loud/soft (dynamics), echo patterns, and how
 * instruments make sound (hit, blow, strum). Sequence: heartbeat-of-music
 * hook → guided beat/dynamics/instrument items → an instrument-family
 * sort → a stretch beat-vs-rhythm distinction. Complements
 * music-k-fall-2026 with dynamics and instrument families.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DRUM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 70 60'><ellipse cx='35' cy='18' rx='24' ry='8' fill='#eee' stroke='#333' stroke-width='2'/><path d='M11 18 v24 a24 8 0 0 0 48 0 v-24' fill='#e23' stroke='#333' stroke-width='2'/><line x1='18' y1='6' x2='30' y2='15' stroke='#743' stroke-width='3'/><line x1='52' y1='6' x2='40' y2='15' stroke='#743' stroke-width='3'/></svg>`;
const FLUTE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 90 30'><rect x='5' y='11' width='80' height='8' rx='4' fill='#bcd' stroke='#345' stroke-width='2'/><circle cx='30' cy='15' r='2.5' fill='#345'/><circle cx='42' cy='15' r='2.5' fill='#345'/><circle cx='54' cy='15' r='2.5' fill='#345'/><circle cx='66' cy='15' r='2.5' fill='#345'/></svg>`;
const GUITAR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 90'><circle cx='30' cy='62' r='20' fill='#c96' stroke='#743' stroke-width='2'/><circle cx='30' cy='62' r='6' fill='#743'/><rect x='26' y='6' width='8' height='40' fill='#a75' stroke='#743' stroke-width='2'/><line x1='28' y1='10' x2='28' y2='62' stroke='#eee' stroke-width='1'/><line x1='32' y1='10' x2='32' y2='62' stroke='#eee' stroke-width='1'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "music-k2-fall-2026",
  title: "Music · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "K",
  skillGraphRefs: ["ncas-music-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-drum",
      kind: "inline_svg",
      src: DRUM_SVG,
      alt: "A red drum with two drumsticks above it.",
    },
    {
      id: "img-flute",
      kind: "inline_svg",
      src: FLUTE_SVG,
      alt: "A silver flute with finger holes.",
    },
    {
      id: "img-guitar",
      kind: "inline_svg",
      src: GUITAR_SVG,
      alt: "A brown guitar with strings.",
    },
  ],
  activities: [
    {
      id: "music-k2-001",
      title: "The heartbeat of music",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      prompt:
        "Put your hand on your heart. Thump… thump… thump — always even. Music has a heartbeat too. It is called the steady beat, and you can march, clap, or nod along with it.",
      difficulty: "intro",
    },
    {
      id: "music-k2-002",
      title: "What is the steady beat?",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      prompt: "In a song, what is the STEADY BEAT?",
      difficulty: "core",
      choices: [
        { id: "pulse", label: "The even pulse you can march along to", correct: true },
        { id: "words", label: "The words of the song", correct: false },
        { id: "loudness", label: "How loud the song is", correct: false },
      ],
    },
    {
      id: "music-k2-003",
      title: "Loud or soft?",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      prompt: "A mouse tiptoes across the floor. Which music matches the mouse best?",
      difficulty: "core",
      choices: [
        { id: "soft", label: "Soft, quiet music", correct: true },
        { id: "loud", label: "Loud, booming music", correct: false },
        { id: "none", label: "No music can match a mouse", correct: false },
      ],
    },
    {
      id: "music-k2-004",
      title: "Hit, blow, or strum?",
      skillId: "ncas.music.k2.connect.cultures",
      type: "tap",
      prompt: "Instruments make sound in different ways. Tap the instrument you HIT to play.",
      difficulty: "core",
      assetRefs: ["img-drum", "img-flute", "img-guitar"],
      choices: [
        { id: "drum", label: "Drum", correct: true },
        { id: "flute", label: "Flute", correct: false },
        { id: "guitar", label: "Guitar", correct: false },
      ],
    },
    {
      id: "music-k2-005",
      title: "Echo the pattern",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      prompt: "Listen, then echo this rhythm with your voice: ta, ta, ti-ti, ta.",
      expectedAnswer: "ta ta ti ti ta|ta ta titi ta|ta ta ti-ti ta",
      difficulty: "core",
    },
    {
      id: "music-k2-006",
      title: "Sort the band",
      skillId: "ncas.music.k2.connect.cultures",
      type: "drag_drop",
      prompt: "Drag each instrument to how it is played: hit it, blow into it, or strum it.",
      difficulty: "core",
      assetRefs: ["img-drum", "img-flute", "img-guitar"],
      choices: [
        { id: "drum", label: "Drum", value: "bin-hit" },
        { id: "flute", label: "Flute", value: "bin-blow" },
        { id: "guitar", label: "Guitar", value: "bin-strum" },
      ],
    },
    {
      id: "music-k2-007",
      title: "Beat or rhythm?",
      skillId: "ncas.music.k2.create.idea",
      type: "multiple_choice",
      prompt:
        "In 'Twinkle, Twinkle, Little Star', the beat stays even the whole time. What is the RHYTHM?",
      difficulty: "stretch",
      choices: [
        {
          id: "pattern",
          label: "The pattern of long and short sounds that follows the words",
          correct: true,
        },
        { id: "same", label: "The exact same thing as the steady beat", correct: false },
        { id: "singer", label: "The name of the person singing", correct: false },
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

export const musicK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ncas-music-k2"],
  releaseNotes:
    "Initial authored release of Music · K-2 · Fall 2026.",
});

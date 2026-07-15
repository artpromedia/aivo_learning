/**
 * World Languages, Novice Low (Spanish) — Fall 2026.
 *
 * Hand-authored novice-low Spanish pack anchored on
 * `actfl-world-languages-novice-low`: greetings and leave-takings, asking
 * someone's name, first color words, and noticing that languages share
 * borrowed words. Target language is Spanish, labeled explicitly so
 * additional languages can ship as sibling packs. Sequence: hola hook →
 * guided greeting/name/color items → a stretch item comparing languages.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SUN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='12' fill='#fd5' stroke='#d90' stroke-width='2'/><g stroke='#d90' stroke-width='3' stroke-linecap='round'><line x1='30' y1='6' x2='30' y2='14'/><line x1='30' y1='46' x2='30' y2='54'/><line x1='6' y1='30' x2='14' y2='30'/><line x1='46' y1='30' x2='54' y2='30'/><line x1='13' y1='13' x2='19' y2='19'/><line x1='41' y1='41' x2='47' y2='47'/><line x1='13' y1='47' x2='19' y2='41'/><line x1='41' y1='19' x2='47' y2='13'/></g></svg>`;
const ROJO_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect x='8' y='8' width='44' height='44' rx='6' fill='#e33'/><text x='30' y='36' font-size='10' fill='#fff' text-anchor='middle'>rojo</text></svg>`;
const AZUL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect x='8' y='8' width='44' height='44' rx='6' fill='#36c'/><text x='30' y='36' font-size='10' fill='#fff' text-anchor='middle'>azul</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-novice-low-fall-2026",
  title: "World Languages · Novice Low (Spanish) · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  // ACTFL Novice Low anchors the middle-school entry point of the
  // `actfl-world-languages-novice-low` graph (grade band 6); the K-5 slice
  // ships separately as world-languages-k-fall-2026.
  gradeBand: "6",
  skillGraphRefs: ["actfl-world-languages-novice-low"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-sun",
      kind: "inline_svg",
      src: SUN_SVG,
      alt: "A bright yellow sun with rays.",
    },
    {
      id: "img-rojo",
      kind: "inline_svg",
      src: ROJO_SVG,
      alt: "A red square labeled rojo.",
    },
    {
      id: "img-azul",
      kind: "inline_svg",
      src: AZUL_SVG,
      alt: "A blue square labeled azul.",
    },
  ],
  activities: [
    {
      id: "wl-nl-001",
      title: "¡Hola! Words that open doors",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      prompt:
        "In Spanish, HOLA means hello. In the morning you can say BUENOS DÍAS — good morning. When you leave, you say ADIÓS — goodbye. Greetings open the door to every conversation.",
      difficulty: "intro",
      assetRefs: ["img-sun"],
    },
    {
      id: "wl-nl-002",
      title: "Morning at the panadería",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      prompt:
        "It is early morning and the sun is just up. You walk into the bakery. Which Spanish greeting fits the morning best?",
      difficulty: "core",
      assetRefs: ["img-sun"],
      choices: [
        { id: "buenos-dias", label: "Buenos días", correct: true },
        { id: "adios", label: "Adiós", correct: false },
        { id: "buenas-noches", label: "Buenas noches", correct: false },
      ],
    },
    {
      id: "wl-nl-003",
      title: "Say hola!",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      prompt: "A new friend waves at you. Greet them in Spanish!",
      expectedAnswer: "hola|buenos dias|buenos días|hola amigo|hola amiga",
      difficulty: "core",
    },
    {
      id: "wl-nl-004",
      title: "What is your name?",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      prompt: "You want to ask a new friend their NAME in Spanish. What do you say?",
      difficulty: "core",
      choices: [
        { id: "como-te-llamas", label: "¿Cómo te llamas?", correct: true },
        { id: "cuantos-anos", label: "¿Cuántos años tienes?", correct: false },
        { id: "donde-esta", label: "¿Dónde está el baño?", correct: false },
      ],
    },
    {
      id: "wl-nl-005",
      title: "Answer with your name",
      skillId: "actfl.nl.com.ask",
      type: "voice",
      prompt:
        "Your friend asks: ¿Cómo te llamas? Answer in Spanish starting with ME LLAMO and then your name.",
      expectedAnswer: "me llamo|me llamo *|yo me llamo",
      difficulty: "core",
    },
    {
      id: "wl-nl-006",
      title: "Rojo or azul?",
      skillId: "actfl.nl.com.ask",
      type: "tap",
      prompt: "ROJO means red. AZUL means blue. Tap the square that is ROJO.",
      difficulty: "core",
      assetRefs: ["img-rojo", "img-azul"],
      choices: [
        { id: "rojo", label: "The red square", correct: true },
        { id: "azul", label: "The blue square", correct: false },
      ],
    },
    {
      id: "wl-nl-007",
      title: "Word cousins",
      skillId: "actfl.nl.compare.languages",
      type: "multiple_choice",
      prompt:
        "Some Spanish and English words are cousins — they look alike and mean the same thing, like CHOCOLATE and chocolate. Which pair below are word cousins?",
      difficulty: "stretch",
      choices: [
        { id: "animal", label: "ANIMAL (Spanish) and animal (English)", correct: true },
        { id: "perro", label: "PERRO (Spanish) and cat (English)", correct: false },
        { id: "libro", label: "LIBRO (Spanish) and lunch (English)", correct: false },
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

export const worldLanguagesNoviceLowFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["actfl-world-languages-novice-low"],
  releaseNotes:
    "Initial authored release of World Languages · Novice Low (Spanish) · Fall 2026.",
});

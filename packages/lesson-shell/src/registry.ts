/**
 * Tutor shell registry — pedagogy + presentation metadata for the adaptive
 * lesson shell, one entry per canonical tutor.
 *
 * Identity stays owned by `@aivo/billing-entitlements` (`TUTOR_CATALOG`);
 * this registry is keyed by the same `TutorKey` and alignment is enforced by
 * `tests/engine.test.ts`. Colors/tints mirror `packages/brand` tutor tokens
 * and the design handoff (`lesson-data.js`).
 *
 * Homework is NOT a 15th tutor: it is a mode ("homework desk" frame) that
 * detects the subject and opens the subject tutor's shell with guardrails on.
 */
import { ALL_TUTOR_KEYS, type TutorKey } from "@aivo/billing-entitlements";
import type { LessonStage, StepKind, TutorShellIdentity } from "./types.js";

export type ShellArchetype =
  | "math_workspace"
  | "reading_room"
  | "discovery_lab"
  | "time_machine"
  | "code_studio"
  | "voice_room"
  | "calm_corner"
  | "explorer_deck"
  | "music_studio"
  | "movement_mat"
  | "language_cafe"
  | "maker_bench"
  | "planning_desk"
  | "art_studio"
  | "homework_desk";

export interface TutorShellDefinition extends TutorShellIdentity {
  slug: TutorKey | "homework";
  /**
   * Learner-facing: the tutor preview speaks `${name}. ${promise} ${purpose}`
   * and shows it as a tile body (web TutorPreviewClient, mobile TutorPreview).
   * COPY RULE — no grade or level words.
   */
  purpose: string;
  archetype: ShellArchetype;
  /** Step kinds this tutor's shell may render (composition never exceeds it). */
  allowedActivityTypes: StepKind[];
  defaultLessonStages: LessonStage[];
  /** How the learning brain shapes this tutor's lessons (adult/docs-facing). */
  brainUse: string;
  // meterLabel + shellName are inherited from TutorShellIdentity — the
  // registry populates both so server identity builders can pass them
  // through to the client (design: AIVO Learner Shell spec §2).
  /** Never grade creative/feelings work: unscored tutors accept every answer. */
  scoringMode: "graded" | "gentle" | "unscored_reflective";
}

const SIX_STAGES: LessonStage[] = ["ready", "learn", "guided", "practice", "show", "reflect"];
const CORE_ACTIVITIES: StepKind[] = ["welcome", "checkin", "teach", "guided", "mcq", "speak", "order", "reflect", "exit"];

export const TUTOR_SHELLS: Record<TutorKey, TutorShellDefinition> = {
  nova: {
    slug: "nova", name: "Nova", emoji: "🔢", subject: "Math",
    color: "#7C3AED", tint: "#F5F3FF", border: "#DDD6FE",
    promise: "We take math one small step at a time.",
    purpose: "Math at your own pace, with pictures first.",
    shell: "Math workspace", shellName: "Math workspace", archetype: "math_workspace",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Sequences skills from the mastery map; picks visual vs. abstract first.",
    scoringMode: "graded",
  },
  sage: {
    slug: "sage", name: "Sage", emoji: "📚", subject: "Reading & Writing",
    color: "#10B981", tint: "#ECFDF5", border: "#A7F3D0",
    promise: "Every word you learn is yours to keep.",
    purpose: "Reading, vocabulary and comprehension with passages picked for you.",
    shell: "Reading room", shellName: "Reading room", archetype: "reading_room",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Chooses passage level from fluency history; pre-teaches vocabulary it predicts is new.",
    scoringMode: "graded",
  },
  spark: {
    slug: "spark", name: "Spark", emoji: "🔬", subject: "Science",
    color: "#F59E0B", tint: "#FFFBEB", border: "#FDE68A",
    promise: "Wonder first. Then we find out why.",
    purpose: "Phenomenon-first science: predict, observe, explain.",
    shell: "Discovery lab", shellName: "Discovery lab", archetype: "discovery_lab",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Adjusts how much is shown vs. asked based on curiosity and attention signals; predictions are never marked wrong.",
    scoringMode: "graded",
  },
  chrono: {
    slug: "chrono", name: "Chrono", emoji: "🏛️", subject: "Social Studies",
    color: "#6366F1", tint: "#EEF2FF", border: "#C7D2FE",
    promise: "Stories from the past, told your way.",
    purpose: "Social studies through stories, timelines and sources.",
    shell: "Time machine", shellName: "Time machine", archetype: "time_machine",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Picks story-based or fact-based telling from the comprehension profile; story length is chunked.",
    scoringMode: "graded",
  },
  pixel: {
    slug: "pixel", name: "Pixel", emoji: "💻", subject: "Coding",
    color: "#06B6D4", tint: "#ECFEFF", border: "#A5F3FC",
    promise: "You give the orders. The computer listens.",
    purpose: "Computational thinking with blocks before syntax.",
    shell: "Code studio", shellName: "Code studio", archetype: "code_studio",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Grows sequence length with working-memory comfort; auto-runs examples when stuck.",
    scoringMode: "graded",
  },
  echo: {
    slug: "echo", name: "Echo", emoji: "🗣️", subject: "Speech",
    color: "#EC4899", tint: "#FDF2F8", border: "#FBCFE8",
    promise: "Your voice, at your speed. No rush.",
    purpose: "Speech & language practice with modeling, recording and gentle feedback.",
    shell: "Voice room", shellName: "Voice room", archetype: "voice_room",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Targets sounds from the speech plan; always models before asking; never times responses.",
    scoringMode: "gentle",
  },
  harmony: {
    slug: "harmony", name: "Harmony", emoji: "💜", subject: "Feelings & SEL",
    color: "#8B5CF6", tint: "#F5F3FF", border: "#DDD6FE",
    promise: "All feelings are welcome here.",
    purpose: "Social-emotional learning: naming feelings, calming tools, friendship skills.",
    shell: "Calm corner", shellName: "Calm corner", archetype: "calm_corner",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Paces by regulation signals; the goal can be confidence, not correctness; check-ins are never wrong.",
    meterLabel: "feeling",
    scoringMode: "gentle",
  },
  atlas: {
    slug: "atlas", name: "Atlas", emoji: "🌍", subject: "Geography",
    color: "#14B8A6", tint: "#F0FDFA", border: "#99F6E4",
    promise: "The whole world, one map at a time.",
    purpose: "Maps, places and cultures with visual exploration.",
    shell: "Explorer deck", shellName: "Explorer deck", archetype: "explorer_deck",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Starts from places the learner knows; expands the radius as recall strengthens.",
    scoringMode: "graded",
  },
  cadence: {
    slug: "cadence", name: "Cadence", emoji: "🎵", subject: "Music",
    color: "#D946EF", tint: "#FDF4FF", border: "#F5D0FE",
    promise: "If you can clap, you can make music.",
    purpose: "Rhythm, listening and music-making foundations.",
    shell: "Music studio", shellName: "Music studio", archetype: "music_studio",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Honors sound-sensitivity settings; can mute entirely and switch to visual rhythm.",
    scoringMode: "graded",
  },
  vigor: {
    slug: "vigor", name: "Vigor", emoji: "🏃", subject: "Physical Education",
    color: "#22C55E", tint: "#F0FDF4", border: "#BBF7D0",
    promise: "Strong body, happy brain. Let's move!",
    purpose: "Movement breaks, motor skills and healthy habits.",
    shell: "Movement mat", shellName: "Movement mat", archetype: "movement_mat",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Adapts movements to the motor plan; movement doubles as regulation for other lessons; no failure states for movement.",
    scoringMode: "gentle",
  },
  lingua: {
    slug: "lingua", name: "Lingua", emoji: "🌐", subject: "World Languages",
    color: "#0EA5E9", tint: "#F0F9FF", border: "#BAE6FD",
    promise: "New words open new doors. ¡Vamos!",
    purpose: "World languages with listen-say-match loops.",
    shell: "Language café", shellName: "Language café", archetype: "language_cafe",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Reuses home-language strengths; speech practice syncs with Echo's targets; speak steps always have a tap fallback.",
    scoringMode: "graded",
  },
  forge: {
    slug: "forge", name: "Forge", emoji: "⚙️", subject: "Engineering",
    color: "#EF4444", tint: "#FEF2F2", border: "#FECACA",
    promise: "Build it. Test it. Make it better.",
    purpose: "Hands-on engineering challenges: design, test, iterate.",
    shell: "Maker bench", shellName: "Maker bench", archetype: "maker_bench",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Sizes the challenge to frustration tolerance; celebrates iteration over outcome — sag is data.",
    scoringMode: "gentle",
  },
  compass: {
    slug: "compass", name: "Compass", emoji: "🧭", subject: "Executive Function & Life Skills",
    color: "#F97316", tint: "#FFF7ED", border: "#FED7AA",
    promise: "Big things are just small steps in a row.",
    purpose: "Executive function: planning, routines, study skills, independence (test-prep packs live here).",
    shell: "Planning desk", shellName: "Planning desk", archetype: "planning_desk",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Builds plans around real assignments; step size follows the executive-function profile.",
    scoringMode: "graded",
  },
  muse: {
    slug: "muse", name: "Muse", emoji: "🎨", subject: "Art",
    color: "#A855F7", tint: "#FAF5FF", border: "#E9D5FF",
    promise: "There's no wrong way to make art.",
    purpose: "Open-ended creative projects with gentle structure.",
    shell: "Art studio", shellName: "Art studio", archetype: "art_studio",
    allowedActivityTypes: CORE_ACTIVITIES,
    defaultLessonStages: SIX_STAGES,
    brainUse: "Offers structure when open-endedness overwhelms; never grades creative work — reflection replaces scoring.",
    scoringMode: "unscored_reflective",
  },
};

/** Homework mode — a shell frame, not a tutor. Subject detection routes to the subject tutor. */
export const HOMEWORK_SHELL: TutorShellDefinition = {
  slug: "homework", name: "Homework help", emoji: "🎒", subject: "Any subject",
  color: "#0D9488", tint: "#F0FDFA", border: "#99F6E4",
  promise: "We do the thinking together. You do the learning.",
  purpose: "Guided homework support: intake → subject match → step-by-step coaching. Never does the work for the learner.",
  shell: "Homework desk", shellName: "Homework desk", archetype: "homework_desk",
  allowedActivityTypes: ["intake", "teach", "guided", "mcq", "speak", "order", "reflect", "exit"],
  defaultLessonStages: SIX_STAGES,
  brainUse: "Matches the assignment to curriculum + grade; borrows scaffolds from the subject tutor.",
  meterLabel: "homework",
  scoringMode: "graded",
};

export function getTutorShell(slug: string): TutorShellDefinition | null {
  if (slug === "homework") return HOMEWORK_SHELL;
  return (TUTOR_SHELLS as Record<string, TutorShellDefinition>)[slug] ?? null;
}

export function listTutorShells(): TutorShellDefinition[] {
  return ALL_TUTOR_KEYS.map((key) => TUTOR_SHELLS[key]);
}

/** Homework subject chip → subject tutor. Kept tiny + deterministic. */
export const HOMEWORK_SUBJECT_TO_TUTOR: Record<string, TutorKey> = {
  math: "nova",
  reading: "sage",
  ela: "sage",
  writing: "sage",
  science: "spark",
  history: "chrono",
  "social studies": "chrono",
  geography: "atlas",
  coding: "pixel",
  music: "cadence",
  languages: "lingua",
  spanish: "lingua",
  art: "muse",
  other: "compass",
};

const HOMEWORK_KEYWORDS: Array<[RegExp, TutorKey]> = [
  [/fraction|math|add|subtract|multiply|divid|number|equation|geometr/i, "nova"],
  [/read|book|word|vocab|spell|writ|essay|paragraph|story/i, "sage"],
  [/science|plant|animal|energy|experiment|weather|cell/i, "spark"],
  [/history|war|president|ancient|timeline|civiliza/i, "chrono"],
  [/map|country|continent|ocean|capital|geograph/i, "atlas"],
  [/code|program|python|scratch|loop|algorithm/i, "pixel"],
  [/music|rhythm|note|instrument|beat/i, "cadence"],
  [/spanish|french|language|translat|hola/i, "lingua"],
];

/**
 * Deterministic homework subject detection (v1). Explicit chip choice wins;
 * free-text falls back to keyword scan; unknown → Compass (planning support).
 */
export function detectHomeworkTutor(input: { subject?: string | null; text?: string | null }): {
  tutorSlug: TutorKey;
  detectedSubject: string;
  confidence: "chip" | "keyword" | "fallback";
} {
  const chip = input.subject?.trim().toLowerCase();
  if (chip && HOMEWORK_SUBJECT_TO_TUTOR[chip]) {
    const tutorSlug = HOMEWORK_SUBJECT_TO_TUTOR[chip];
    return { tutorSlug, detectedSubject: TUTOR_SHELLS[tutorSlug].subject, confidence: "chip" };
  }
  const text = input.text ?? "";
  for (const [pattern, tutorSlug] of HOMEWORK_KEYWORDS) {
    if (pattern.test(text)) {
      return { tutorSlug, detectedSubject: TUTOR_SHELLS[tutorSlug].subject, confidence: "keyword" };
    }
  }
  return { tutorSlug: "compass", detectedSubject: TUTOR_SHELLS.compass.subject, confidence: "fallback" };
}

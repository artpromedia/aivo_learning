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
    brainUse: "Adapts movements to the motor plan; movement doubles as regulation for other lessons; no failure states for movement. A tapped movement count is recorded as participation, never as motor mastery; only rule and decision questions are scored.",
    // Gentle: no wrong states. Movement counters (`move` steps) earn no
    // mastery and no star in any scoring mode (score.ts, C7).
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

/**
 * The 16 canonical homework experiences across AIVO's 14 canonical tutors
 * (Homework Teaching Studio spec §S01/§S04).
 */
export const HOMEWORK_DOMAIN_KEYS = [
  "MATH",
  "READING",
  "WRITING",
  "SCIENCE",
  "SOCIAL_STUDIES",
  "GEOGRAPHY",
  "CODING",
  "ENGINEERING",
  "ART",
  "MUSIC",
  "SPEECH",
  "WORLD_LANGUAGES",
  "SOCIAL",
  "PHYSICAL_EDUCATION",
  "LIFE",
  "EXECUTIVE_FUNCTION",
] as const;
export type HomeworkDomainKey = (typeof HOMEWORK_DOMAIN_KEYS)[number];

export interface HomeworkDomainDescriptor {
  domainKey: HomeworkDomainKey;
  tutorSlug: TutorKey;
  label: string;
  emoji: string;
  /** Default topic-map hint for attaching a parallel domain TeachingSegment. */
  teachingSkillHint: string;
}

export const HOMEWORK_DOMAIN_DESCRIPTORS: Record<HomeworkDomainKey, HomeworkDomainDescriptor> = {
  MATH: { domainKey: "MATH", tutorSlug: "nova", label: "Math", emoji: "🔢", teachingSkillHint: "3.NF.A.1" },
  READING: { domainKey: "READING", tutorSlug: "sage", label: "Reading & Comprehension", emoji: "📚", teachingSkillHint: "RL.3.1" },
  WRITING: { domainKey: "WRITING", tutorSlug: "sage", label: "Writing", emoji: "✍️", teachingSkillHint: "W.3.1" },
  SCIENCE: { domainKey: "SCIENCE", tutorSlug: "spark", label: "Science", emoji: "🔬", teachingSkillHint: "3-PS2-1" },
  SOCIAL_STUDIES: { domainKey: "SOCIAL_STUDIES", tutorSlug: "chrono", label: "Social Studies & History", emoji: "🏛️", teachingSkillHint: "D2.His.1.3-5" },
  GEOGRAPHY: { domainKey: "GEOGRAPHY", tutorSlug: "atlas", label: "Geography", emoji: "🌍", teachingSkillHint: "D2.Geo.1.3-5" },
  CODING: { domainKey: "CODING", tutorSlug: "pixel", label: "Coding", emoji: "💻", teachingSkillHint: "1B-AP-10" },
  ENGINEERING: { domainKey: "ENGINEERING", tutorSlug: "forge", label: "Engineering & Design", emoji: "⚙️", teachingSkillHint: "3-5-ETS1-1" },
  ART: { domainKey: "ART", tutorSlug: "muse", label: "Art", emoji: "🎨", teachingSkillHint: "VA:Cr1.1" },
  MUSIC: { domainKey: "MUSIC", tutorSlug: "cadence", label: "Music", emoji: "🎵", teachingSkillHint: "MU:Pr4.2" },
  SPEECH: { domainKey: "SPEECH", tutorSlug: "echo", label: "Speech & Language", emoji: "🗣️", teachingSkillHint: "SL.3.4" },
  WORLD_LANGUAGES: { domainKey: "WORLD_LANGUAGES", tutorSlug: "lingua", label: "World Languages", emoji: "🌐", teachingSkillHint: "WL.NH.1" },
  SOCIAL: { domainKey: "SOCIAL", tutorSlug: "harmony", label: "Feelings & SEL", emoji: "💜", teachingSkillHint: "SEL.SA.1" },
  PHYSICAL_EDUCATION: { domainKey: "PHYSICAL_EDUCATION", tutorSlug: "vigor", label: "PE & Health", emoji: "🏃", teachingSkillHint: "PE.S1.E1" },
  LIFE: { domainKey: "LIFE", tutorSlug: "compass", label: "Life Skills", emoji: "🧭", teachingSkillHint: "EF.LIFE.1" },
  EXECUTIVE_FUNCTION: { domainKey: "EXECUTIVE_FUNCTION", tutorSlug: "compass", label: "Executive Function & Study Skills", emoji: "📋", teachingSkillHint: "EF.PLAN.1" },
};

const HOMEWORK_CHIP_TO_DOMAIN: Record<string, HomeworkDomainKey> = {
  math: "MATH",
  mathematics: "MATH",
  algebra: "MATH",
  geometry: "MATH",
  reading: "READING",
  ela: "READING",
  "english language arts": "READING",
  comprehension: "READING",
  literature: "READING",
  writing: "WRITING",
  creative_writing: "WRITING",
  "creative writing": "WRITING",
  essay: "WRITING",
  grammar: "WRITING",
  science: "SCIENCE",
  biology: "SCIENCE",
  chemistry: "SCIENCE",
  physics: "SCIENCE",
  history: "SOCIAL_STUDIES",
  "social studies": "SOCIAL_STUDIES",
  social_studies: "SOCIAL_STUDIES",
  civics: "SOCIAL_STUDIES",
  geography: "GEOGRAPHY",
  maps: "GEOGRAPHY",
  coding: "CODING",
  "computer science": "CODING",
  computer_science: "CODING",
  programming: "CODING",
  engineering: "ENGINEERING",
  stem: "ENGINEERING",
  stem_design: "ENGINEERING",
  "stem & design": "ENGINEERING",
  robotics: "ENGINEERING",
  art: "ART",
  arts: "ART",
  "visual art": "ART",
  music: "MUSIC",
  speech: "SPEECH",
  "speech & language": "SPEECH",
  articulation: "SPEECH",
  languages: "WORLD_LANGUAGES",
  "world languages": "WORLD_LANGUAGES",
  world_languages: "WORLD_LANGUAGES",
  spanish: "WORLD_LANGUAGES",
  french: "WORLD_LANGUAGES",
  mandarin: "WORLD_LANGUAGES",
  german: "WORLD_LANGUAGES",
  sel: "SOCIAL",
  social: "SOCIAL",
  "feelings & sel": "SOCIAL",
  feelings: "SOCIAL",
  pe: "PHYSICAL_EDUCATION",
  pe_health: "PHYSICAL_EDUCATION",
  "pe & health": "PHYSICAL_EDUCATION",
  "physical education": "PHYSICAL_EDUCATION",
  physical_education: "PHYSICAL_EDUCATION",
  health: "PHYSICAL_EDUCATION",
  movement: "PHYSICAL_EDUCATION",
  life: "LIFE",
  "life skills": "LIFE",
  life_skills: "LIFE",
  "executive function": "EXECUTIVE_FUNCTION",
  executive_function: "EXECUTIVE_FUNCTION",
  "study skills": "EXECUTIVE_FUNCTION",
  study_skills: "EXECUTIVE_FUNCTION",
  planning: "EXECUTIVE_FUNCTION",
  other: "EXECUTIVE_FUNCTION",
};

/** Homework subject chip → subject tutor across all 16 canonical domains. */
export const HOMEWORK_SUBJECT_TO_TUTOR: Record<string, TutorKey> = Object.fromEntries(
  Object.entries(HOMEWORK_CHIP_TO_DOMAIN).map(([chip, domainKey]) => [
    chip,
    HOMEWORK_DOMAIN_DESCRIPTORS[domainKey].tutorSlug,
  ]),
);

const HOMEWORK_KEYWORDS: Array<[RegExp, HomeworkDomainKey]> = [
  [/\b(fraction|math|add|subtract|multiply|divid|number|equation|geometr|ratio|percent|decimal|algebra|angle|perimeter|area|volume|slope|graph)\b|[0-9]+\s*[+\-*/=÷×]\s*[0-9]+/i, "MATH"],
  [/\b(engineering|prototype|constraint|criteria|bridge|truss|gear|lever|pulley|redesign|load test)\b/i, "ENGINEERING"],
  [/\b(code|program|python|javascript|scratch|loop|algorithm|variable|function|bug|debug)\b/i, "CODING"],
  [/\b(science|plant|animal|energy|experiment|hypothesis|weather|cell|ecosystem|photosynthesis|gravity|force|atom|molecule|circuit)\b/i, "SCIENCE"],
  [/\b(map|country|continent|ocean|capital|latitude|longitude|compass rose|hemisphere|geograph|landform)\b/i, "GEOGRAPHY"],
  [/\b(history|war|president|ancient|timeline|civiliza|constitution|amendment|revolution|colony|civics)\b/i, "SOCIAL_STUDIES"],
  [/\b(spanish|french|mandarin|german|hola|bonjour|conjugat|translat|world language|target language)\b/i, "WORLD_LANGUAGES"],
  [/\b(pronounc|articulat|speech sound|tongue|mouth cue|say aloud|fluency drill|syllable clap)\b/i, "SPEECH"],
  [/\b(music|rhythm|tempo|melody|note|measure|instrument|beat|chord|treble)\b/i, "MUSIC"],
  [/\b(sketch|paint|color wheel|shade|shading|collage|sculpture|portrait|perspective|canvas|artwork)\b/i, "ART"],
  [/\b(exercise|stretch|jumping jack|heart rate|warm-up|warmup|nutrition|hydration|muscle|physical education|fitness)\b/i, "PHYSICAL_EDUCATION"],
  [/\b(feeling|emotion|calm down|friendship|empathy|conflict resolution|kindness|frustrat|worry|self-control)\b/i, "SOCIAL"],
  [/\b(write an? |essay|paragraph|thesis|draft|revise|edit sentence|persuasive|narrative|punctuation|topic sentence)\b/i, "WRITING"],
  [/\b(read|book|passage|chapter|vocab|spell|main idea|character|author|story|poem|inference)\b/i, "READING"],
  [/\b(grocery|cooking|hygiene|money|coins|transit|chore|daily living|safety sign|household)\b/i, "LIFE"],
  [/\b(checklist|planner|binder|study plan|due date|break into steps|time management|routine|organize)\b/i, "EXECUTIVE_FUNCTION"],
];

/**
 * Deterministic homework subject + domain detection across all 16 canonical
 * domains and 14 tutors. Explicit chip choice wins; free-text falls back to
 * keyword scan; unrecognized input sets `confidence: "fallback"` and
 * `needsSubjectConfirmation: true` so callers prompt for subject selection
 * instead of silently claiming high-confidence Compass routing.
 */
export function detectHomeworkTutor(input: { subject?: string | null; text?: string | null }): {
  tutorSlug: TutorKey;
  detectedSubject: string;
  domainKey: HomeworkDomainKey;
  confidence: "chip" | "keyword" | "fallback";
  needsSubjectConfirmation: boolean;
} {
  const rawChip = input.subject?.trim().toLowerCase();
  if (rawChip && rawChip !== "other" && rawChip !== "unknown" && HOMEWORK_CHIP_TO_DOMAIN[rawChip]) {
    const domainKey = HOMEWORK_CHIP_TO_DOMAIN[rawChip]!;
    const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
    return {
      tutorSlug: descriptor.tutorSlug,
      detectedSubject: TUTOR_SHELLS[descriptor.tutorSlug].subject,
      domainKey,
      confidence: "chip",
      needsSubjectConfirmation: false,
    };
  }
  const text = input.text ?? "";
  for (const [pattern, domainKey] of HOMEWORK_KEYWORDS) {
    if (pattern.test(text)) {
      const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
      return {
        tutorSlug: descriptor.tutorSlug,
        detectedSubject: TUTOR_SHELLS[descriptor.tutorSlug].subject,
        domainKey,
        confidence: "keyword",
        needsSubjectConfirmation: false,
      };
    }
  }
  if (rawChip === "other") {
    return {
      tutorSlug: "compass",
      detectedSubject: TUTOR_SHELLS.compass.subject,
      domainKey: "EXECUTIVE_FUNCTION",
      confidence: "chip",
      needsSubjectConfirmation: true,
    };
  }
  return {
    tutorSlug: "compass",
    detectedSubject: TUTOR_SHELLS.compass.subject,
    domainKey: "EXECUTIVE_FUNCTION",
    confidence: "fallback",
    needsSubjectConfirmation: true,
  };
}

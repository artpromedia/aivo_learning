/**
 * Canonical shared vocabularies for the AIVO Adaptive Intelligence Engine.
 *
 * These lists are the program-charter canon: 14 tutors, 16 subject ids, the
 * K-12 grade bands, tenancy kinds, surfaces, and response modes. Homework is a
 * cross-domain orchestration mode, not a fifteenth tutor, so it never appears
 * in TUTOR_KEYS.
 *
 * This module is intentionally zero-dependency (no Zod) so React Native and
 * other platform-neutral consumers can import it freely. Runtime validation
 * lives in the sibling `./schema` entry.
 */

/* ------------------------------ Tutors -------------------------------- */

export const TUTOR_KEYS = [
  "nova",
  "sage",
  "spark",
  "chrono",
  "pixel",
  "echo",
  "harmony",
  "atlas",
  "cadence",
  "vigor",
  "lingua",
  "forge",
  "compass",
  "muse",
] as const;
export type TutorKey = (typeof TUTOR_KEYS)[number];

/* ------------------------------ Subjects ------------------------------ */

export const SUBJECT_IDS = [
  "math",
  "reading",
  "writing",
  "science",
  "social-studies",
  "coding",
  "speech",
  "social",
  "geography",
  "music",
  "physical-education",
  "world-languages",
  "engineering",
  "executive-function",
  "life",
  "art",
] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

/** Canonical tutor → subjects mapping. Every subject id appears exactly once. */
export const TUTOR_SUBJECTS: Readonly<Record<TutorKey, readonly SubjectId[]>> = {
  nova: ["math"],
  sage: ["reading", "writing"],
  spark: ["science"],
  chrono: ["social-studies"],
  pixel: ["coding"],
  echo: ["speech"],
  harmony: ["social"],
  atlas: ["geography"],
  cadence: ["music"],
  vigor: ["physical-education"],
  lingua: ["world-languages"],
  forge: ["engineering"],
  compass: ["executive-function", "life"],
  muse: ["art"],
} as const;

/** Reverse lookup: which tutor owns a subject. */
export function tutorForSubject(subject: SubjectId): TutorKey {
  for (const tutor of TUTOR_KEYS) {
    if ((TUTOR_SUBJECTS[tutor] as readonly string[]).includes(subject)) return tutor;
  }
  /* unreachable while TUTOR_SUBJECTS covers SUBJECT_IDS; the compatibility
   * test asserts full coverage. */
  throw new Error(`No tutor owns subject "${subject}"`);
}

/* ----------------------------- Grade bands ---------------------------- */

export const GRADE_BANDS = ["k-2", "3-5", "6-8", "9-12"] as const;
export type GradeBand = (typeof GRADE_BANDS)[number];

export const GRADE_LEVELS = [
  "k",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
] as const;
export type GradeLevel = (typeof GRADE_LEVELS)[number];

export function gradeBandForLevel(level: GradeLevel): GradeBand {
  switch (level) {
    case "k":
    case "1":
    case "2":
      return "k-2";
    case "3":
    case "4":
    case "5":
      return "3-5";
    case "6":
    case "7":
    case "8":
      return "6-8";
    default:
      return "9-12";
  }
}

/* ------------------------------ Tenancy ------------------------------- */

export const TENANCY_KINDS = [
  "family",
  "district",
  "school",
  "sponsor",
  "enterprise",
] as const;
export type TenancyKind = (typeof TENANCY_KINDS)[number];

/* ------------------------------ Surfaces ------------------------------ */

export const SURFACES = ["web", "ios", "android", "aivo-pad", "admin"] as const;
export type Surface = (typeof SURFACES)[number];

/* --------------------------- Response modes --------------------------- */

/**
 * Approved learner response modes. `supported` layered on any mode is an
 * evidence-channel concern (see EVIDENCE_CHANNELS), not a mode of its own.
 */
export const RESPONSE_MODES = [
  "voice",
  "keyboard",
  "touch",
  "switch",
  "aac",
  "handwriting",
  "camera",
  "gesture",
  "eye-gaze",
] as const;
export type ResponseMode = (typeof RESPONSE_MODES)[number];

/* -------------------------- Evidence channels ------------------------- */

/**
 * Shared invariant 3: supported and independent evidence remain separate end
 * to end. Every piece of assessment or session evidence carries exactly one
 * channel and it never changes after capture.
 */
export const EVIDENCE_CHANNELS = ["independent", "supported"] as const;
export type EvidenceChannel = (typeof EVIDENCE_CHANNELS)[number];

/* -------------------------- Readiness states -------------------------- */

/**
 * Shared readiness-state vocabulary for any capability a product surface may
 * depend on. Honest states are a charter requirement: a capability that is
 * not ready must say so rather than fake success.
 *
 * - `ready`: capability fully available for this tenant/learner/subject.
 * - `degraded`: available with reduced quality (e.g. authored fallback in
 *   place of a generated variant); response carries reason codes.
 * - `insufficient-bank`: assessment cannot run because the reviewed item bank
 *   lacks coverage for the requested construct/grade/locale.
 * - `unsupported-locale`: the capability has no validated support for the
 *   requested locale.
 * - `unvalidated-modality`: the requested response mode has no validated
 *   measurement path for this construct.
 * - `pending-review`: output exists but is held for the authorized review
 *   workflow (e.g. governed profile revision awaiting approval).
 * - `unavailable`: capability cannot serve at all; envelope carries reason.
 */
export const READINESS_STATES = [
  "ready",
  "degraded",
  "insufficient-bank",
  "unsupported-locale",
  "unvalidated-modality",
  "pending-review",
  "unavailable",
] as const;
export type ReadinessState = (typeof READINESS_STATES)[number];

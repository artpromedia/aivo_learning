/**
 * @aivo/public-terminology — the ONE public terminology registry.
 *
 * Web, mobile, Help Center, marketing pages, and store metadata write from
 * this vocabulary. The runtime canon (tutor keys, subject ids, the 1:1
 * subject cover) lives in @aivo/aivo-intelligence-contracts; this package
 * adds the PUBLIC layer: display names, canonical product terms, deprecated
 * terms, and readiness-gated terms. Copy that disagrees fails the
 * public-claims gate (scripts/check-public-claims.mjs).
 */
import {
  SUBJECT_IDS,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
  type SubjectId,
  type TutorKey,
} from "@aivo/aivo-intelligence-contracts";

/* --------------------------- Canonical terms --------------------------- */

/**
 * Canonical public product terms. Public copy uses these exact names.
 * "Five functioning levels" is confirmed product terminology per the
 * design handoff (2026-08-15) and the shipped /functioning-levels surface.
 */
export const CANONICAL_TERMS = {
  engine: "Aivo Adaptive Learning Engine",
  learnerProfileFamily: "Virtual Brain",
  learnerProfileProcurement: "Governed Learner Profile",
  tutorNetwork: "AIVO Tutor Network",
  tutorCountPhrase: "14 specialized tutors",
  subjectCountPhrase: "16 subjects",
  functioningLevelsPhrase: "five functioning levels",
} as const;

/**
 * The one canonical sentence tying the system together (approved copy).
 */
export const CORE_MESSAGE =
  "The Aivo Adaptive Learning Engine decides what to teach, how to adapt it, and which approved supports to use. The AIVO tutors turn that decision into a clear, encouraging learning experience.";

/**
 * Terms retired from all public surfaces. Code identifiers may remain until
 * refactor. "AIVO Adaptive Intelligence Engine" was renamed to
 * "Aivo Adaptive Learning Engine" by owner direction in the 2026-09-18
 * legal-alignment review (educational-purpose naming; no implementation
 * discussion in public copy).
 */
export const DEPRECATED_PUBLIC_TERMS = ["Brain Clone", "digital twin", "AIVO Adaptive Intelligence Engine"] as const;

/**
 * Terms that may render publicly only when their gate passes. AIVO EduCore is
 * never presented as deployed while the artifact is offline with zero rollout:
 * the readiness conditions live in services/tutor-svc/src/agent/profiles.ts and
 * the model-disclosure claim in @aivo/public-claims-registry. Until every
 * condition holds, public copy says: "AIVO does not operate a proprietary
 * foundation model in production."
 */
export const READINESS_GATED_TERMS = ["AIVO EduCore"] as const;

/* ------------------------ Display vocabulary --------------------------- */

/** Canonical public display name per subject id. */
export const SUBJECT_DISPLAY: Readonly<Record<SubjectId, string>> = {
  math: "Mathematics",
  reading: "Reading",
  writing: "Writing",
  science: "Science",
  "social-studies": "Social Studies",
  coding: "Coding",
  speech: "Speech",
  social: "Social-Emotional Learning",
  geography: "Geography",
  music: "Music",
  "physical-education": "Physical Education",
  "world-languages": "World Languages",
  engineering: "Engineering",
  "executive-function": "Executive Function",
  life: "Life Skills",
  art: "Art",
};

/** Canonical public display name per tutor. */
export const TUTOR_DISPLAY: Readonly<Record<TutorKey, string>> = {
  nova: "Nova",
  sage: "Sage",
  spark: "Spark",
  chrono: "Chrono",
  pixel: "Pixel",
  echo: "Echo",
  harmony: "Harmony",
  atlas: "Atlas",
  cadence: "Cadence",
  vigor: "Vigor",
  lingua: "Lingua",
  forge: "Forge",
  compass: "Compass",
  muse: "Muse",
};

/** Core-7 tutors (Free includes nova + sage; Pro's core group). */
export const CORE_TUTORS: readonly TutorKey[] = ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"] as const;
export const EXPANSION_TUTORS: readonly TutorKey[] = ["atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse"] as const;

/** Tutors that carry two subjects (the reason 14 tutors cover 16 subjects). */
export const DUAL_SUBJECT_TUTORS: readonly TutorKey[] = ["sage", "compass"] as const;

/** The public subject label for a tutor, e.g. "Reading & Writing" for sage. */
export function tutorSubjectLabel(tutor: TutorKey): string {
  return TUTOR_SUBJECTS[tutor].map((s) => SUBJECT_DISPLAY[s]).join(" & ");
}

/** The approved one-line scope sentence. */
export const SCOPE_SENTENCE =
  "14 specialized tutors covering 16 subjects, coordinated by one Aivo Adaptive Learning Engine.";

/* ------------------------------ Checks --------------------------------- */

export const TUTOR_COUNT = TUTOR_KEYS.length;
export const SUBJECT_COUNT = SUBJECT_IDS.length;

/** Structural self-check: the display layer must cover the canon exactly. */
export function terminologyProblems(): string[] {
  const problems: string[] = [];
  if (TUTOR_COUNT !== 14) problems.push(`tutor count is ${TUTOR_COUNT}, canon is 14`);
  if (SUBJECT_COUNT !== 16) problems.push(`subject count is ${SUBJECT_COUNT}, canon is 16`);
  for (const k of TUTOR_KEYS) if (!TUTOR_DISPLAY[k]) problems.push(`missing display name for tutor ${k}`);
  for (const s of SUBJECT_IDS) if (!SUBJECT_DISPLAY[s]) problems.push(`missing display name for subject ${s}`);
  for (const k of DUAL_SUBJECT_TUTORS) {
    if (TUTOR_SUBJECTS[k].length !== 2) problems.push(`${k} must carry exactly two subjects`);
  }
  const single = TUTOR_KEYS.filter((k) => !DUAL_SUBJECT_TUTORS.includes(k));
  for (const k of single) {
    if (TUTOR_SUBJECTS[k].length !== 1) problems.push(`${k} must carry exactly one subject`);
  }
  if (CORE_TUTORS.length !== 7 || EXPANSION_TUTORS.length !== 7) problems.push("core/expansion groups must be 7 + 7");
  return problems;
}

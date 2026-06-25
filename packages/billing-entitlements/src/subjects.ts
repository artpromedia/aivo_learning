/**
 * Canonical subject registry for entitlement evaluation.
 *
 * Subjects and tutors are modelled SEPARATELY. A tutor may back more than
 * one subject (Sage backs both `reading` and `writing`; Compass backs both
 * `executive-function` and `life`). Entitlement therefore operates on the
 * (tutor, subject) pair — never on `tutorKey` alone — so that unlocking one
 * subject of a multi-domain tutor does not unlock the others.
 *
 * `slug` values are identical to the learner-facing slugs in
 * `@aivo/brand` (`LEARNER_SUBJECTS`); the alignment is asserted by
 * `tests/catalog-alignment.test.ts`. Keep the two in lock-step.
 */

import type { TutorKey } from "./tutors.js";

export type SubjectId =
  | "reading"
  | "writing"
  | "math"
  | "science"
  | "social"
  | "speech"
  | "executive-function"
  | "life"
  | "art"
  | "social-studies"
  | "world-languages"
  | "coding"
  | "geography"
  | "music"
  | "physical-education"
  | "engineering";

/**
 * How a subject is offered across the consumer plan ladder:
 *   - `core`         — included free (ELA + Mathematics) and unlimited on
 *                      every paid plan.
 *   - `selectable`   — part of the Pro additional-subject pool; included on
 *                      Premium.
 *   - `premium_only` — Speech and SEL; never selectable on Pro, included
 *                      only on Premium (and Enterprise contracts).
 */
export type SubjectTier = "core" | "selectable" | "premium_only";

export interface SubjectMeta {
  id: SubjectId;
  /** Display name (parent/admin facing). */
  name: string;
  /** Human-readable domain bundle (e.g. "English Language Arts"). */
  domain: string;
  /** Tutor that delivers first-line instruction for this subject. */
  tutorKey: TutorKey;
  tier: SubjectTier;
}

/**
 * Canonical subject catalog. Order matches `@aivo/brand` `LEARNER_SUBJECTS`.
 */
export const SUBJECT_CATALOG: Record<SubjectId, SubjectMeta> = {
  reading: {
    id: "reading",
    name: "Reading & Language",
    domain: "English Language Arts",
    tutorKey: "sage",
    tier: "core",
  },
  math: {
    id: "math",
    name: "Math",
    domain: "Mathematics",
    tutorKey: "nova",
    tier: "core",
  },
  science: {
    id: "science",
    name: "Science",
    domain: "Science",
    tutorKey: "spark",
    tier: "selectable",
  },
  social: {
    id: "social",
    name: "Social-Emotional",
    domain: "Social-Emotional Learning",
    tutorKey: "harmony",
    tier: "premium_only",
  },
  speech: {
    id: "speech",
    name: "Speech & Language",
    domain: "Speech and Language",
    tutorKey: "echo",
    tier: "premium_only",
  },
  "executive-function": {
    id: "executive-function",
    name: "Executive Function",
    domain: "Life Skills and Executive Function",
    tutorKey: "compass",
    tier: "selectable",
  },
  writing: {
    id: "writing",
    name: "Writing",
    domain: "English Language Arts",
    tutorKey: "sage",
    tier: "core",
  },
  life: {
    id: "life",
    name: "Life Skills",
    domain: "Life Skills and Executive Function",
    tutorKey: "compass",
    tier: "selectable",
  },
  art: {
    id: "art",
    name: "Art",
    domain: "Creative Arts and Expression",
    tutorKey: "muse",
    tier: "selectable",
  },
  "social-studies": {
    id: "social-studies",
    name: "Social Studies",
    domain: "History and Social Studies",
    tutorKey: "chrono",
    tier: "selectable",
  },
  "world-languages": {
    id: "world-languages",
    name: "World Languages",
    domain: "World Languages",
    tutorKey: "lingua",
    tier: "selectable",
  },
  coding: {
    id: "coding",
    name: "Coding",
    domain: "Coding and Computational Thinking",
    tutorKey: "pixel",
    tier: "selectable",
  },
  geography: {
    id: "geography",
    name: "Geography",
    domain: "Geography and World Cultures",
    tutorKey: "atlas",
    tier: "selectable",
  },
  music: {
    id: "music",
    name: "Music",
    domain: "Music and Rhythm",
    tutorKey: "cadence",
    tier: "selectable",
  },
  "physical-education": {
    id: "physical-education",
    name: "PE & Health",
    domain: "Physical Education and Health",
    tutorKey: "vigor",
    tier: "selectable",
  },
  engineering: {
    id: "engineering",
    name: "STEM & Engineering",
    domain: "STEM and Engineering",
    tutorKey: "forge",
    tier: "selectable",
  },
};

export const ALL_SUBJECT_IDS: readonly SubjectId[] = Object.keys(SUBJECT_CATALOG) as SubjectId[];

function subjectsByTier(tier: SubjectTier): SubjectId[] {
  return ALL_SUBJECT_IDS.filter((id) => SUBJECT_CATALOG[id].tier === tier);
}

/** ELA + Mathematics — free for everyone, unlimited on every paid plan. */
export const CORE_SUBJECT_IDS: readonly SubjectId[] = subjectsByTier("core");

/** The Pro additional-subject pool (Speech and SEL are excluded by design). */
export const PRO_SELECTABLE_SUBJECT_IDS: readonly SubjectId[] = subjectsByTier("selectable");

/** Speech and SEL — Premium (and Enterprise) only. */
export const PREMIUM_ONLY_SUBJECT_IDS: readonly SubjectId[] = subjectsByTier("premium_only");

export function isSubjectId(value: string): value is SubjectId {
  return Object.prototype.hasOwnProperty.call(SUBJECT_CATALOG, value);
}

export function getSubjectMeta(id: SubjectId): SubjectMeta {
  return SUBJECT_CATALOG[id];
}

/** Tutor that delivers a subject. */
export function getTutorKeyForSubject(id: SubjectId): TutorKey {
  return SUBJECT_CATALOG[id].tutorKey;
}

/** Every subject a tutor backs (1 for most tutors, 2 for Sage and Compass). */
export function getSubjectsForTutor(tutorKey: TutorKey): SubjectId[] {
  return ALL_SUBJECT_IDS.filter((id) => SUBJECT_CATALOG[id].tutorKey === tutorKey);
}

/**
 * Does this tutor actually back this subject? The first guard every
 * entitlement decision must pass: a (tutor, subject) pair that doesn't
 * exist in the catalog can never be authorized.
 */
export function tutorBacksSubject(tutorKey: TutorKey, subjectId: SubjectId): boolean {
  return SUBJECT_CATALOG[subjectId]?.tutorKey === tutorKey;
}

export function isCoreSubject(id: SubjectId): boolean {
  return SUBJECT_CATALOG[id].tier === "core";
}

export function isPremiumOnlySubject(id: SubjectId): boolean {
  return SUBJECT_CATALOG[id].tier === "premium_only";
}

export function isProSelectableSubject(id: SubjectId): boolean {
  return SUBJECT_CATALOG[id].tier === "selectable";
}

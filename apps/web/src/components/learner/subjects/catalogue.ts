import rawCatalogue from "./subjects-catalogue.generated.json";
import { internalTutorSlugForSubject } from "@/components/learner/stage/subject-identity";

export interface SubjectsCatalogueSkill {
  id: string;
  label: string;
  summary: string;
  gradeBand: string;
}

export interface SubjectsCatalogueTopic {
  id: string;
  label: string;
  skills: readonly SubjectsCatalogueSkill[];
}

export type CanonicalSubjectId =
  | "reading"
  | "writing"
  | "math"
  | "science"
  | "social-studies"
  | "geography"
  | "speech"
  | "social"
  | "executive-function"
  | "life"
  | "coding"
  | "music"
  | "art"
  | "physical-education"
  | "world-languages"
  | "engineering";

/** D12 default academic subjects (6). Always shown on the Subjects page. */
export const DEFAULT_ACADEMIC_SUBJECTS: readonly CanonicalSubjectId[] = [
  "reading",
  "writing",
  "math",
  "science",
  "social-studies",
  "geography",
];

/** D12 default support areas (4). Always shown on the Subjects page. */
export const DEFAULT_SUPPORT_SUBJECTS: readonly CanonicalSubjectId[] = [
  "speech",
  "social",
  "executive-function",
  "life",
];

/** D12 optional subjects (6). Shown ONLY when an adult explicitly enables them (DV3-6). */
export const OPTIONAL_SUBJECTS: readonly CanonicalSubjectId[] = [
  "coding",
  "music",
  "art",
  "physical-education",
  "world-languages",
  "engineering",
];

export const DEFAULT_SUBJECTS: readonly CanonicalSubjectId[] = [
  ...DEFAULT_ACADEMIC_SUBJECTS,
  ...DEFAULT_SUPPORT_SUBJECTS,
];

/**
 * Fallback for a catalogue `subDomain` slug. Learner-facing topic titles live in the
 * message catalogue under `learner.subjects.topics.<slug>` (plain-language D12 names);
 * this slug form is only used when a new sub-domain has no catalogue entry yet.
 */
export function topicDisplayLabel(subDomain: string): string {
  const spaced = subDomain.replace(/-/g, " ").trim();
  if (!spaced) return subDomain;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Code-only mapping from canonical subject to the internal lesson-start tutor slug.
 * Per D12 ("Unchanged"), routes keep the internal tutor key while the UI never displays it.
 */
export function subjectToInternalTutorSlug(subject: CanonicalSubjectId): string {
  return internalTutorSlugForSubject(subject) ?? "nova";
}

/**
 * Compute visible subjects for a learner:
 * Always the 6 academic + 4 support D12 defaults. Optional subjects appear ONLY
 * when explicitly enabled by an adult preference (DV3-6).
 */
export function visibleSubjectsForLearner(
  enabledOptionalSubjects: readonly string[] = [],
): {
  academic: readonly CanonicalSubjectId[];
  support: readonly CanonicalSubjectId[];
  optional: readonly CanonicalSubjectId[];
} {
  const allowedOptional = new Set(enabledOptionalSubjects);
  return {
    academic: DEFAULT_ACADEMIC_SUBJECTS,
    support: DEFAULT_SUPPORT_SUBJECTS,
    optional: OPTIONAL_SUBJECTS.filter((s) => allowedOptional.has(s)),
  };
}

type RawCatalogueFile = {
  generatedFrom: string;
  subjects: Record<string, Record<string, SubjectsCatalogueSkill[]>>;
};

const CATALOGUE = (rawCatalogue as RawCatalogueFile).subjects;

/** Return topic areas and skills for a canonical subject from the generated skill catalogue. */
export function topicsForSubject(subject: CanonicalSubjectId): readonly SubjectsCatalogueTopic[] {
  const byDomain = CATALOGUE[subject];
  if (!byDomain) return [];
  return Object.entries(byDomain).map(([domainId, skills]) => ({
    id: domainId,
    label: topicDisplayLabel(domainId),
    skills,
  }));
}

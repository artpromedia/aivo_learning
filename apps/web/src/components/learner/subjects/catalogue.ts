import rawCatalogue from "./subjects-catalogue.generated.json";
import { internalTutorSlugForSubject } from "@/components/learner/stage/subject-identity";
import { tutorAvailabilityState, type AvailabilityResult } from "@/lib/api/effective-availability";
import { resolveSubjectSkillId } from "./skill-id-resolver";
import { SKILL_TRANSLATIONS } from "./translations";

export { resolveSubjectSkillId } from "./skill-id-resolver";
export { MACHINE_DRAFT_SKILL_LOCALES } from "./translations";

export interface SubjectsCatalogueSkill {
  id: string;
  graphSkillId: string;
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

export type GradeBandGroup = "prek" | "k2" | "g35" | "g68" | "g912";

const GRADE_BAND_ORDER: readonly GradeBandGroup[] = ["prek", "k2", "g35", "g68", "g912"];

/** D12 default academic subjects (6). Always eligible on the Subjects page when openable. */
export const DEFAULT_ACADEMIC_SUBJECTS: readonly CanonicalSubjectId[] = [
  "reading",
  "writing",
  "math",
  "science",
  "social-studies",
  "geography",
];

/** D12 default support areas (4). Always eligible on the Subjects page when openable. */
export const DEFAULT_SUPPORT_SUBJECTS: readonly CanonicalSubjectId[] = [
  "speech",
  "social",
  "executive-function",
  "life",
];

/** D12 optional subjects (6). Shown when explicitly enabled (DV3-6) or unlocked by entitlement. */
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

/** Primary canonical subject per internal tutor slug (1-to-1 for testID/journey anchors). */
export const PRIMARY_SUBJECT_FOR_TUTOR: Readonly<Record<string, CanonicalSubjectId>> = {
  nova: "math",
  sage: "reading",
  spark: "science",
  chrono: "social-studies",
  atlas: "geography",
  echo: "speech",
  harmony: "social",
  compass: "executive-function",
  pixel: "coding",
  cadence: "music",
  muse: "art",
  vigor: "physical-education",
  lingua: "world-languages",
  forge: "engineering",
};

/** Fallback English topic area names when a translation catalog is not available. */
const TOPIC_DISPLAY_NAMES: Record<string, string> = {
  aac: "AAC communication",
  "algebra-hs": "Algebra",
  "algorithms-programming": "Algorithms and programming",
  "ap-statistics": "Statistics",
  "argument-rhetoric": "Argument and rhetoric",
  "art-history-culture": "Art history and culture",
  "articulation-phonology": "Speech sounds",
  biology: "Biology",
  calculus: "Calculus",
  chemistry: "Chemistry",
  circuits: "Circuits",
  civics: "Civics",
  color: "Color",
  "community-access": "Community skills",
  composition: "Music composition",
  "computing-systems": "Computing systems",
  "connections-comparisons-communities": "Connections, comparisons and communities",
  "counting-cardinality": "Counting and cardinality",
  "creative-process": "Creative process",
  critique: "Art critique",
  culture: "Culture",
  "daily-living": "Daily living",
  "data-analysis": "Data analysis",
  "defining-problems": "Defining problems",
  "developing-solutions": "Developing solutions",
  "digital-life": "Digital life",
  "dynamics-expression": "Dynamics and expression",
  "earth-space-hs": "Earth and space systems",
  "earth-space-science": "Earth and space",
  economics: "Economics",
  "elements-principles": "Elements and principles of art",
  "engineering-in-science": "Engineering design",
  "environment-society": "Environment and society",
  "environmental-science": "Environmental science",
  "everyday-sequencing": "Everyday steps",
  "expressions-equations": "Expressions and equations",
  "expressive-language": "Expressive language",
  fitness: "Fitness",
  "flexible-thinking": "Flexible thinking",
  fluency: "Reading fluency",
  "fractions-decimals": "Fractions and decimals",
  "functions-8": "Functions",
  "functions-hs": "Advanced functions",
  "geography-in-social-studies": "Places and maps",
  "geometry-6-8": "Geometry and area",
  "geometry-hs": "Geometric reasoning",
  "geometry-k5": "Shapes and geometry",
  "handwriting-transcription": "Handwriting and typing",
  harmony: "Harmony",
  history: "History",
  "human-systems": "Communities and movement",
  "impacts-of-computing": "Impacts of computing",
  "informational-text": "Informational reading",
  informative: "Informative writing",
  "inquiry-and-sources": "Asking questions and sources",
  "interpersonal-communication": "Conversation",
  "interpretive-listening": "Listening",
  "interpretive-reading": "Reading in another language",
  "life-science": "Living things",
  listening: "Active listening",
  literature: "Literature",
  "measurement-data": "Measurement and data",
  "media-making": "Making art",
  "mental-emotional-health": "Health and wellbeing",
  money: "Money",
  "motor-skills": "Movement skills",
  "movement-concepts": "Movement concepts",
  narrative: "Narrative writing",
  "networks-internet": "Networks and the internet",
  notation: "Music notation",
  "number-quantity-hs": "Numbers and exponents",
  nutrition: "Nutrition",
  "operations-algebraic-thinking": "Operations and algebraic thinking",
  "opinion-argument": "Opinion and argument",
  organization: "Organization",
  "personal-finance": "Money and saving",
  "personal-social-responsibility": "Teamwork and fair play",
  "phonics-word-recognition": "Phonics and word recognition",
  "phonological-awareness": "Sounds in words",
  "physical-science": "Matter, light, and forces",
  "physical-systems": "Landforms and weather",
  physics: "Physics",
  "pitch-melody": "Pitch and melody",
  "place-value-base-ten": "Place value in base ten",
  "places-regions": "Places and regions",
  planning: "Planning",
  portfolio: "Art portfolio",
  "pragmatics-social-communication": "Social communication",
  "presentational-speaking": "Speaking",
  "presentational-writing": "Writing in another language",
  "print-concepts": "How books and print work",
  "ratios-proportional-relationships": "Ratios and proportional relationships",
  "receptive-language": "Understanding language",
  "relationship-skills": "Relationship skills",
  research: "Research",
  "responsible-decision-making": "Responsible decision-making",
  revision: "Editing and revision",
  "rhythm-meter": "Rhythm and meter",
  safety: "Safety",
  "science-practices": "Science inquiry",
  "scripts-writing-systems": "Writing systems",
  "self-advocacy": "Self-advocacy",
  "self-awareness": "Self-awareness",
  "self-management": "Self-management",
  "self-monitoring": "Self-monitoring",
  "sentence-construction": "Sentences and grammar",
  "simple-machines": "Simple machines",
  "social-awareness": "Social awareness",
  "statistics-probability-6-8": "Data and probability",
  "statistics-probability-hs": "Statistical inference",
  structures: "Structures",
  "task-initiation": "Getting started",
  "testing-optimizing": "Testing and improving",
  "the-number-system": "The number system",
  "time-awareness": "Time awareness",
  transition: "Transition skills",
  "uses-of-geography": "Using maps and geography",
  vocabulary: "Vocabulary",
  "vocational-skills": "Work and career skills",
  voice: "Voice and singing",
  "working-memory": "Working memory",
  "world-in-spatial-terms": "Reading maps",
};

/** Format a catalogue `subDomain` slug into a learner-friendly topic title. */
export function topicDisplayLabel(subDomain: string): string {
  const mapped = TOPIC_DISPLAY_NAMES[subDomain];
  if (mapped) return mapped;
  const spaced = subDomain.replace(/-/g, " ").trim();
  if (!spaced) return "General";
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Code-only mapping from canonical subject to the internal lesson-start tutor slug.
 * Per D12 ("Unchanged"), routes keep the internal tutor key while the UI never displays it.
 */
export function subjectToInternalTutorSlug(subject: CanonicalSubjectId): string {
  return internalTutorSlugForSubject(subject) ?? "nova";
}

/** True when `subject` is the primary canonical subject for its internal tutor slug. */
export function isPrimarySubjectForTutor(subject: CanonicalSubjectId): boolean {
  const slug = subjectToInternalTutorSlug(subject);
  return PRIMARY_SUBJECT_FOR_TUTOR[slug] === subject;
}

/** Normalize a learner grade, gradeBand, or ageBand string into one of the 5 catalogue band groups. */
export function normalizeGradeBandGroup(
  gradeBand?: string | null,
  ageBand?: string | null,
): GradeBandGroup | null {
  const raw = (gradeBand ?? "").trim().toLowerCase();
  if (raw) {
    if (raw === "pre_k" || raw === "prek" || raw === "pre-k" || raw === "pre k") return "prek";
    if (raw === "prek2" || raw === "k-2" || raw === "k2" || raw === "k" || raw === "kindergarten") return "k2";
    if (raw === "3-5" || raw === "g35") return "g35";
    if (raw === "6-8" || raw === "g68") return "g68";
    if (raw === "9-12" || raw === "g912" || raw === "adult" || raw === "hs") return "g912";
    const numMatch = /(?:^|\b)(?:grade\s*|year\s*|g)?(\d{1,2})(?:st|nd|rd|th)?(?:\b|$)/.exec(raw);
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (n <= 2) return "k2";
      if (n <= 5) return "g35";
      if (n <= 8) return "g68";
      return "g912";
    }
  }
  const age = (ageBand ?? "").trim().toLowerCase();
  if (age === "prek2") return "k2";
  if (age === "g35") return "g35";
  if (age === "g68") return "g68";
  if (age === "g912") return "g912";
  return null;
}

export function skillGradeBandGroup(skillGradeBand: string): GradeBandGroup {
  return normalizeGradeBandGroup(skillGradeBand) ?? "g35";
}

const BLOCKED_AVAILABILITY_STATES = new Set([
  "locked_by_plan",
  "unsupported_band",
  "content_not_qualified",
  "quota_exhausted",
]);

export interface SubjectAccessFilter {
  tutors?: readonly { id: string; unlocked: boolean }[];
  availability?: AvailabilityResult;
}

/**
 * Determine whether a learner can open a canonical subject given real
 * entitlement (`listTutorsForLearner`) and availability (`useEffectiveAvailability`)
 * reads. When neither read is supplied (e.g., standalone unit tests), returns true.
 */
export function isSubjectOpenable(
  subject: CanonicalSubjectId,
  access?: SubjectAccessFilter,
): boolean {
  const slug = subjectToInternalTutorSlug(subject);
  if (access?.tutors) {
    const row = access.tutors.find((t) => t.id === slug);
    if (!row || !row.unlocked) return false;
  }
  if (access?.availability && access.availability.status === "ready") {
    const state = tutorAvailabilityState(access.availability, slug);
    if (BLOCKED_AVAILABILITY_STATES.has(state)) return false;
  }
  return true;
}

/**
 * Compute visible subjects for a learner:
 * - Filters academic (6) and support (4) defaults by real entitlement & availability when provided.
 * - Optional subjects (6): when `enabledOptionalSubjects` is explicitly supplied, respects it;
 *   otherwise when live `tutors` entitlement data is supplied, surfaces unlocked optional subjects
 *   so paid/staging entitlements remain reachable until DV3-6 adds a separate adult toggle;
 *   when neither is supplied, hides optional subjects (D12 6+4 default).
 */
export function visibleSubjectsForLearner(
  enabledOptionalSubjects?: readonly string[],
  access?: SubjectAccessFilter,
): {
  academic: readonly CanonicalSubjectId[];
  support: readonly CanonicalSubjectId[];
  optional: readonly CanonicalSubjectId[];
} {
  const academic = DEFAULT_ACADEMIC_SUBJECTS.filter((s) => isSubjectOpenable(s, access));
  const support = DEFAULT_SUPPORT_SUBJECTS.filter((s) => isSubjectOpenable(s, access));
  let optionalCandidates: readonly CanonicalSubjectId[];
  if (enabledOptionalSubjects !== undefined) {
    const allowedOptional = new Set(enabledOptionalSubjects);
    optionalCandidates = OPTIONAL_SUBJECTS.filter((s) => allowedOptional.has(s));
  } else if (access?.tutors) {
    optionalCandidates = OPTIONAL_SUBJECTS;
  } else {
    optionalCandidates = [];
  }
  const optional = optionalCandidates.filter((s) => isSubjectOpenable(s, access));
  return { academic, support, optional };
}

type RawCatalogueFile = {
  generatedFrom: string;
  subjects: Record<string, Record<string, SubjectsCatalogueSkill[]>>;
};

const CATALOGUE = (rawCatalogue as RawCatalogueFile).subjects;

export interface TopicsFilterOptions {
  gradeBand?: string | null;
  ageBand?: string | null;
  deliveryBand?: string | null;
}

/**
 * Return topic areas and skills for a canonical subject from the generated skill
 * catalogue. When grade/age/delivery bands are supplied, filters to the learner's
 * grade band (and an adjacent delivery band or immediate neighbour fallback when
 * needed — never jumping 2+ bands, so grade 3 never sees grade 9–12 skills).
 */
export function topicsForSubject(
  subject: CanonicalSubjectId,
  options?: TopicsFilterOptions,
): readonly SubjectsCatalogueTopic[] {
  const byDomain = CATALOGUE[subject];
  if (!byDomain) return [];

  const primaryGroup = options
    ? normalizeGradeBandGroup(options.gradeBand, options.ageBand)
    : null;
  const deliveryGroup = options?.deliveryBand
    ? normalizeGradeBandGroup(options.deliveryBand)
    : null;

  const allTopics = Object.entries(byDomain).map(([domainId, skills]) => ({
    id: domainId,
    label: topicDisplayLabel(domainId),
    skills,
  }));

  if (!primaryGroup && !deliveryGroup) {
    return allTopics;
  }

  const anchorGroup = primaryGroup ?? deliveryGroup!;
  const anchorIdx = GRADE_BAND_ORDER.indexOf(anchorGroup);
  const allowedGroups = new Set<GradeBandGroup>([anchorGroup]);
  if (deliveryGroup) {
    const dIdx = GRADE_BAND_ORDER.indexOf(deliveryGroup);
    if (Math.abs(dIdx - anchorIdx) <= 1) {
      allowedGroups.add(deliveryGroup);
    }
  }

  const primaryFiltered = allTopics
    .map((topic) => ({
      ...topic,
      skills: topic.skills.filter((sk) => allowedGroups.has(skillGradeBandGroup(sk.gradeBand))),
    }))
    .filter((topic) => topic.skills.length > 0);

  if (primaryFiltered.length > 0) {
    return primaryFiltered;
  }

  // Neighbouring-band fallback (at most 1 band away from the learner's band)
  const neighbourGroups = new Set<GradeBandGroup>([anchorGroup]);
  if (anchorIdx > 0) neighbourGroups.add(GRADE_BAND_ORDER[anchorIdx - 1]);
  if (anchorIdx < GRADE_BAND_ORDER.length - 1) neighbourGroups.add(GRADE_BAND_ORDER[anchorIdx + 1]);

  return allTopics
    .map((topic) => ({
      ...topic,
      skills: topic.skills.filter((sk) => neighbourGroups.has(skillGradeBandGroup(sk.gradeBand))),
    }))
    .filter((topic) => topic.skills.length > 0);
}

export type SkillTranslationMap = Readonly<
  Record<string, { label: string; summary: string }>
>;

let registeredTranslations: Readonly<Record<string, SkillTranslationMap>> = {};

export function registerSkillTranslations(
  map: Readonly<Record<string, SkillTranslationMap>>,
): void {
  registeredTranslations = map;
}

/** Return localized `{ label, summary }` for a skill in `locale` (falls back to English source). */
export function localizedSkillCopy(
  skill: Pick<SubjectsCatalogueSkill, "id" | "label" | "summary">,
  locale?: string | null,
): { label: string; summary: string } {
  const baseLocale = (locale ?? "en").trim().toLowerCase().split("-")[0];
  if (!baseLocale || baseLocale === "en") {
    return { label: skill.label, summary: skill.summary };
  }
  const translated =
    registeredTranslations[baseLocale]?.[skill.id] ??
    SKILL_TRANSLATIONS[baseLocale]?.skills[skill.id];
  if (translated?.label) {
    return {
      label: translated.label,
      summary: translated.summary ?? skill.summary,
    };
  }
  return { label: skill.label, summary: skill.summary };
}

/**
 * Resolve a clicked catalogue skill to the exact lesson-shell `graphSkillId`
 * accepted by `walkGraphFor(subject)` / prepare (`objectiveGraphSkillId`).
 */
export function resolveClickedSkillGraphId(
  subject: CanonicalSubjectId,
  skillId: string,
): string | undefined {
  const tutorSlug = subjectToInternalTutorSlug(subject);
  return resolveSubjectSkillId(tutorSlug, skillId);
}

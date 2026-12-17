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

/** Plain-language topic area names from D12 (`design/samples/2026-12-clean/d12/subjects.html`). */
const TOPIC_DISPLAY_NAMES: Record<string, string> = {
  aac: "AAC communication",
  "algebra-hs": "Algebra",
  "ap-statistics": "Statistics",
  "argument-rhetoric": "Argument and rhetoric",
  "art-history-culture": "Art history and culture",
  "articulation-phonology": "Speech sounds",
  "algorithms-programming": "Algorithms and programming",
  "computing-systems": "Computing systems",
  "connections-comparisons-communities": "Connections, comparisons and communities",
  "counting-cardinality": "Counting and cardinality",
  "creative-process": "Creative process",
  "daily-living": "Daily living",
  "data-analysis": "Data analysis",
  "defining-problems": "Defining problems",
  "developing-solutions": "Developing solutions",
  "digital-life": "Digital life",
  "dynamics-expression": "Dynamics and expression",
  "earth-space-hs": "Earth and space systems",
  "earth-space-science": "Earth and space",
  "engineering-in-science": "Engineering design",
  "environment-society": "Environment and society",
  "environmental-science": "Environmental science",
  "everyday-sequencing": "Everyday steps",
  "expressions-equations": "Expressions and equations",
  "expressive-language": "Expressive language",
  "flexible-thinking": "Flexible thinking",
  "fractions-decimals": "Fractions and decimals",
  "functions-8": "Functions",
  "functions-hs": "Advanced functions",
  "geography-in-social-studies": "Places and maps",
  "geometry-6-8": "Geometry and area",
  "geometry-hs": "Geometric reasoning",
  "geometry-k5": "Shapes and geometry",
  "handwriting-transcription": "Handwriting and typing",
  "human-systems": "Communities and movement",
  "impacts-of-computing": "Impacts of computing",
  "informational-text": "Informational reading",
  "inquiry-and-sources": "Asking questions and sources",
  "interpersonal-communication": "Conversation",
  "interpretive-listening": "Listening",
  "interpretive-reading": "Reading in another language",
  "life-science": "Living things",
  "measurement-data": "Measurement and data",
  "media-making": "Making art",
  "mental-emotional-health": "Health and wellbeing",
  "motor-skills": "Movement skills",
  "movement-concepts": "Movement concepts",
  "networks-internet": "Networks and the internet",
  "number-quantity-hs": "Numbers and exponents",
  "operations-algebraic-thinking": "Operations and algebraic thinking",
  "opinion-argument": "Opinion and argument",
  "personal-finance": "Money and saving",
  "personal-social-responsibility": "Teamwork and fair play",
  "phonics-word-recognition": "Phonics and word recognition",
  "phonological-awareness": "Sounds in words",
  "physical-science": "Matter, light, and forces",
  "physical-systems": "Landforms and weather",
  "pitch-melody": "Pitch and melody",
  "place-value-base-ten": "Place value in base ten",
  "places-regions": "Places and regions",
  "pragmatics-social-communication": "Social communication",
  "presentational-speaking": "Speaking",
  "print-concepts": "How books and print work",
  "ratios-proportional-relationships": "Ratios and proportional relationships",
  "receptive-language": "Understanding language",
  "relationship-skills": "Relationship skills",
  "responsible-decision-making": "Responsible decision-making",
  "rhythm-meter": "Rhythm and meter",
  "science-practices": "Science inquiry",
  "self-advocacy": "Self-advocacy",
  "self-awareness": "Self-awareness",
  "self-management": "Self-management",
  "self-monitoring": "Self-monitoring",
  "sentence-construction": "Sentences and grammar",
  "simple-machines": "Simple machines",
  "social-awareness": "Social awareness",
  "statistics-probability-6-8": "Data and probability",
  "statistics-probability-hs": "Statistical inference",
  "task-initiation": "Getting started",
  "testing-optimizing": "Testing and improving",
  "the-number-system": "The number system",
  "time-awareness": "Time awareness",
  "uses-of-geography": "Using maps and geography",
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

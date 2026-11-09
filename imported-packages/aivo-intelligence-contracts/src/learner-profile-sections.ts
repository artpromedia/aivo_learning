/**
 * Typed Speech and SEL learner-profile sections (V1.6 additive —
 * implementation contract §2.3; handoff 20-DATA-CONTRACT-MAP.md shapes).
 *
 * Speech and SEL are NOT academic subjects: no grade, emotional age, IQ,
 * diagnosis, score or percentile is ever produced for them. That is enforced
 * three ways:
 * - by type: `AssertNoAcademicKeys` walks every key (nested objects and
 *   arrays included) of `CommunicationProfile` and `SelProfile`; adding an
 *   academic key anywhere fails `tsc` on the guards at the bottom;
 * - at runtime: the Zod schemas are `.strict()` AND reject any academic key
 *   found anywhere in the value (`findAcademicKeyPaths`), including inside
 *   open maps such as `learnerTaskEvidence.bySkill`;
 * - by test (learner-profile-sections.test.ts).
 *
 * Provenance is honest: the measure kind says whether a section came from a
 * criterion-referenced / dynamic / norm-referenced measure, an observation,
 * a self-report or an external assessment. `gradeEquivalent` on the
 * communication profile exists only when the measure itself yields one
 * (`measure.yieldsGradeEquivalent === true`); no producer sets it today.
 *
 * On the family-learning-profile/2.0 wire, `communicationProfile` is this
 * MEASURED Speech section; the 1.0 adult-reported synthesis shape moves to
 * `reportedCommunication` (`ReportedCommunication`).
 */

/* --------------------------- Academic keys ----------------------------- */

/**
 * Keys that may never appear anywhere on a Speech/SEL section. `current…Level`
 * is matched as a pattern (every `current*Level` key), the rest exactly.
 */
export const ACADEMIC_SECTION_KEYS = [
  "exactGradeEquivalent",
  "bandLabel",
  "currentIndependentLevel",
  "currentSupportedLevel",
  "currentInstructionalLevel",
  "targetGrade",
  "gradeLevel",
  "grade",
  "score",
  "percentile",
  "theta",
  "standardError",
  "emotionalAge",
  "iq",
  "diagnosis",
] as const;
export type AcademicSectionKey = (typeof ACADEMIC_SECTION_KEYS)[number];

/** Pattern form of `current*Level` for the runtime check. */
export const ACADEMIC_LEVEL_KEY_PATTERN = /^current[A-Za-z]*Level$/;

type AcademicKeyPattern = AcademicSectionKey | `current${string}Level`;

/**
 * Every LITERAL property key of T, recursively through objects and arrays.
 * Index-signature keys (`Record<string, …>`) are skipped — a bare `string`
 * would widen the whole union and silently disable the guard — and are
 * covered at runtime by `findAcademicKeyPaths` instead.
 */
type DeepKeyOf<T> = T extends readonly (infer U)[]
  ? DeepKeyOf<U>
  : T extends object
    ? {
        [K in keyof T]-?: (string extends K ? never : number extends K ? never : K) | DeepKeyOf<T[K]>;
      }[keyof T]
    : never;

/**
 * `true` when no key of T (at any depth) is academic; `never` otherwise, so
 * `const guard: AssertNoAcademicKeys<T> = true` fails to compile.
 */
export type AssertNoAcademicKeys<T> = [Extract<DeepKeyOf<T>, AcademicKeyPattern>] extends [never]
  ? true
  : never;

function isAcademicKey(key: string): boolean {
  return (ACADEMIC_SECTION_KEYS as readonly string[]).includes(key) || ACADEMIC_LEVEL_KEY_PATTERN.test(key);
}

/**
 * Dotted paths of every academic key anywhere in `value` (objects and arrays
 * walked recursively). Empty for a clean section. Used by the Zod schemas;
 * exported so producers can refuse a section before persisting it.
 */
export function findAcademicKeyPaths(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findAcademicKeyPaths(item, `${path}[${i}]`));
  }
  if (value === null || typeof value !== "object") return [];
  const found: string[] = [];
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (isAcademicKey(key)) found.push(`${path}.${key}`);
    found.push(...findAcademicKeyPaths(child, `${path}.${key}`));
  }
  return found;
}

/* ------------------------------- Measures ------------------------------ */

export const MEASURE_KINDS = [
  "criterion_referenced",
  "dynamic",
  "norm_referenced",
  "observation",
  "self_report",
  "external_assessment",
] as const;
export type MeasureKind = (typeof MEASURE_KINDS)[number];

/** The declared measure a Speech section came from. */
export interface MeasureRef {
  id: string;
  version: string;
  kind: MeasureKind;
  /** True only for an approved measure that legitimately yields a grade equivalent. */
  yieldsGradeEquivalent?: boolean;
}

/* ------------------------------- Speech -------------------------------- */

export const COMMUNICATION_DIMENSION_KEYS = [
  "receptive",
  "expressive",
  "classroom_demands",
  "speech_sounds",
] as const;
export type CommunicationDimensionKey = (typeof COMMUNICATION_DIMENSION_KEYS)[number];

export const COMMUNICATION_EVIDENCE_SOURCES = ["learner", "slp", "teacher", "caregiver"] as const;
export type CommunicationEvidenceSource = (typeof COMMUNICATION_EVIDENCE_SOURCES)[number];

export interface CommunicationDimension {
  key: CommunicationDimensionKey;
  /** Catalog key, descriptive — never a number or a grade. */
  level: string;
  note?: string;
  independent: boolean;
}

/** 2.0 wire key `communicationProfile`: the MEASURED Speech section. */
export interface CommunicationProfile {
  measure: MeasureRef;
  dimensions: CommunicationDimension[];
  accessMode: string;
  supports: string[];
  evidence: {
    taskCount: number;
    sources: CommunicationEvidenceSource[];
    assessedAt: string;
  };
  /** Only when `measure.yieldsGradeEquivalent === true`; no producer sets it today. */
  gradeEquivalent?: { value: string; measureId: string };
}

/* -------------------------------- SEL ---------------------------------- */

export const SEL_SKILL_KEYS = ["emotional_awareness", "regulation", "social_interaction"] as const;
export type SelSkillKey = (typeof SEL_SKILL_KEYS)[number];

export const SEL_SOURCE_ROLES = ["learner", "caregiver", "teacher", "therapist"] as const;
export type SelSourceRole = (typeof SEL_SOURCE_ROLES)[number];

export const SEL_SETTINGS = ["discovery", "home", "class", "clinic"] as const;
export type SelSetting = (typeof SEL_SETTINGS)[number];

export interface SelSource {
  role: SelSourceRole;
  setting: SelSetting;
  observedAt: string;
}

export interface SelSkill {
  key: SelSkillKey;
  /** Free text, or null = "Not yet described". Never a number. */
  description: string | null;
  sources: SelSource[];
  /** Both (all) entries are kept and shown side by side — never averaged or resolved. */
  conflict?: { entries: Array<{ role: SelSourceRole; setting: SelSetting; description: string }> };
}

export interface SelProfile {
  strengths: string[];
  skills: SelSkill[];
  supports: string[];
  observedAt: string;
  /** Counts only, never a score. */
  learnerTaskEvidence?: { tasksResponded: number; bySkill: Record<string, number> };
}

/* ----------------------- 1.0 reported communication --------------------- */

/** Mirrors pedagogy `EvidenceContributorRole`. */
export const REPORTED_COMMUNICATION_SOURCE_ROLES = [
  "learner",
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "official",
  "system",
] as const;
export type ReportedCommunicationSourceRole = (typeof REPORTED_COMMUNICATION_SOURCE_ROLES)[number];

/**
 * The 1.0 adult-reported synthesis communication shape (pedagogy
 * `CommunicationProfile`), carried on the 2.0 wire as
 * `reportedCommunication`. HOW the learner communicates — access and
 * communication method never imply ability.
 */
export interface ReportedCommunication {
  expressiveForms: string[];
  aacAvailable: boolean;
  bySetting: Array<{ setting: string; forms: string[]; sourceRole: ReportedCommunicationSourceRole }>;
  receptiveNotes?: string;
  languageOfInstruction?: string;
  homeLanguage?: string;
}

/* --------------------------- Compile-time guards ------------------------ */

export const COMMUNICATION_PROFILE_HAS_NO_ACADEMIC_KEYS: AssertNoAcademicKeys<CommunicationProfile> = true;
export const SEL_PROFILE_HAS_NO_ACADEMIC_KEYS: AssertNoAcademicKeys<SelProfile> = true;

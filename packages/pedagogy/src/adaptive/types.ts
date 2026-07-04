/**
 * Canonical adaptive-learning contracts (Adaptive Correction Initiative).
 *
 * These types encode the product's three-concept separation, and every
 * consumer — planner, tutors, runtimes, adult surfaces — speaks them:
 *
 *   1. CURRICULUM TARGET — what the learner needs to learn (usually the
 *      enrolled-grade standard; never silently lowered).
 *   2. ACCESS PLAN — how the material must be presented so the learner can
 *      engage with it (can be lower, different, or more supported).
 *   3. MASTERY — how independently and deeply the learner demonstrates the
 *      target (grows over time as support fades).
 *
 * A learner who needs Grade-2 reading-level instructions can still learn
 * Grade-4 math when the material is presented visually, orally, concretely,
 * or interactively — these contracts are how the platform says that in data.
 */

/** Where a piece of profile evidence came from. */
export interface EvidenceSource {
  source: "baseline" | "lesson" | "parent" | "teacher" | "therapist" | "iep" | "system";
  detail: string;
  at: string;
}

/**
 * Placement in ONE academic domain. Instructional level sits between what
 * the learner does alone and what they do with support (the ZPD reading).
 */
export interface DomainPlacement {
  targetGrade: string;
  /** Band the learner engages best at during instruction. */
  currentInstructionalLevel: string;
  /** Band demonstrated WITHOUT support (independent theta). */
  currentIndependentLevel: string;
  /** Band reached WITH support in the dynamic (teach-prompt-retest) pass. */
  currentSupportedLevel: string;
  confidence: number;
  evidenceSources: string[];
  lastUpdatedAt: string;
}

export type ResponseMode =
  | "typing"
  | "speech"
  | "touch"
  | "switch"
  | "eye_gaze"
  | "aac"
  | "partner_assisted";

/** How material must be presented so this learner can engage with it. */
export interface AccessProfile {
  readingAccessLevel: string;
  languageComplexityLevel: string;
  visualSupportLevel: "none" | "light" | "moderate" | "high";
  audioSupportRequired: boolean;
  responseMode: ResponseMode;
  choiceCountMax: number;
  instructionChunkSize: "short" | "medium" | "long";
  processingTimeMultiplier: number;
  requiresReadAloud: boolean;
  requiresVisualSchedule: boolean;
  requiresSensoryBreaks: boolean;
  requiresAAC: boolean;
  reducedMotion: boolean;
}

export interface CognitiveLearningProfile {
  attentionEnduranceMinutes: number;
  workingMemorySupport: "none" | "light" | "moderate" | "high";
  taskInitiationSupport: "none" | "light" | "moderate" | "high";
  cognitiveFlexibilitySupport: "none" | "light" | "moderate" | "high";
  frustrationTriggers: string[];
  calmingStrategies: string[];
  motivationThemes: string[];
  specialInterests: string[];
}

export interface AccommodationEntry {
  source: "parent" | "teacher" | "therapist" | "iep" | "baseline" | "system";
  accommodation: string;
  /**
   * Required accommodations (IEP/therapist/parent-sourced) are a contract:
   * the platform never fades or removes them automatically.
   */
  required: boolean;
  confidence: number;
}

export interface PrerequisiteGap {
  skillId: string;
  subjectKey: string;
  description: string;
  evidence: string;
}

export interface LearnerAdaptiveProfile {
  learnerId: string;
  profileVersion: number;
  enrolledGrade: string;
  targetCurriculumGrade: string;
  curriculumFramework: string;
  schoolingMode: "in_school" | "homeschool" | "hybrid" | "not_in_school";
  /** Keyed by canonical subject key (@aivo/scoring canonicalSubjectKey). */
  academicPlacements: Record<string, DomainPlacement>;
  accessProfile: AccessProfile;
  cognitiveAndLearningProfile: CognitiveLearningProfile;
  accommodations: AccommodationEntry[];
  prerequisiteGaps: PrerequisiteGap[];
  evidenceProvenance: EvidenceSource[];
}

// ---------------------------------------------------------------------------
// Curriculum target
// ---------------------------------------------------------------------------

export type CurriculumSource =
  | "teacher_plan"
  | "school_curriculum"
  | "district_curriculum"
  | "jurisdictional_curriculum"
  | "homeschool_curriculum"
  | "aivo_default";

export interface CurriculumTarget {
  subjectId: string;
  /** The grade the OBJECTIVE is anchored to — never silently lowered. */
  targetGrade: string;
  framework: string;
  standardCode: string;
  standardDescription: string;
  unit: string;
  lessonObjective: string;
  prerequisiteSkills: string[];
  targetSkillId: string;
  curriculumSource: CurriculumSource;
}

// ---------------------------------------------------------------------------
// Access plan (per lesson, subject-specific)
// ---------------------------------------------------------------------------

export type ScaffoldTier = "high" | "moderate" | "light" | "independent";

export interface AccessPlan {
  /** Band the learner-facing LANGUAGE is written at (≠ the target grade). */
  languageComplexity: string;
  /** Band the reading LOAD must not exceed (word problems, instructions). */
  readingDemand: string;
  visualSupport: "none" | "light" | "moderate" | "high";
  audioSupport: boolean;
  responseMode: ResponseMode;
  choiceCount: number;
  stepSize: "micro" | "small" | "standard";
  examplesRequired: number;
  hintPolicy: "immediate" | "after_first_error" | "on_request";
  promptHierarchy: string[];
  breakPolicy: "frequent" | "standard" | "minimal";
  estimatedSessionLengthMinutes: number;
  scaffoldLevel: ScaffoldTier;
}

// ---------------------------------------------------------------------------
// Explainability — every adaptation must be answerable
// ---------------------------------------------------------------------------

export interface AdaptationExplanation {
  decision: string;
  reason: string;
  evidenceSources: EvidenceSource[];
  confidence: number;
  learnerFacingSummary: string;
  parentFacingSummary: string;
  teacherFacingSummary: string;
}

// ---------------------------------------------------------------------------
// Mastery evidence outcomes
// ---------------------------------------------------------------------------

/**
 * The six honest mastery states. A Grade-4 skill is never "mastered"
 * because a Grade-2 prerequisite was completed; a learner is never
 * "below grade" because the barrier was reading or motor access.
 */
export type MasteryEvidenceOutcome =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier"
  | "not_assessed";

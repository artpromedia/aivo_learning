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
  /**
   * @deprecated An item-count ramp (0.25 → 1.0 by 8 items), not an
   * uncertainty (review B5). Null on new rows once the writer stops
   * producing it; read the subject's evidence sufficiency instead
   * (@aivo/scoring `assessEvidenceSufficiency`, contract §5.7).
   */
  confidence: number | null;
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

/**
 * Response modes through which a learner reaches AAC: the AAC mode itself
 * and the motor/partner access routes an AAC system is operated by. When an
 * AAC need is on file, one of these named explicitly is kept (it is HOW the
 * learner uses their AAC); any other mode — including the assessment
 * writer's neutral "touch" default — yields to "aac". None of them is ever
 * read as comprehension or lowers the language band.
 */
export const AAC_COMPATIBLE_RESPONSE_MODES: ReadonlySet<ResponseMode> = new Set<ResponseMode>([
  "aac",
  "switch",
  "eye_gaze",
  "partner_assisted",
]);

/**
 * Who may set `AccessProfile.languageComplexityLevel` as a CAP: an adult
 * (parent / teacher / therapist report, an IEP, or a guardian-approved
 * recommendation) choosing simplified language on purpose. The baseline is
 * deliberately absent — what it measures is `baselineLanguageLevel`.
 */
export type LanguageComplexityCapSource =
  | "parent"
  | "teacher"
  | "therapist"
  | "iep"
  | "parent_approved_recommendation";

export const LANGUAGE_COMPLEXITY_CAP_SOURCES: ReadonlySet<string> = new Set<LanguageComplexityCapSource>([
  "parent",
  "teacher",
  "therapist",
  "iep",
  "parent_approved_recommendation",
]);

/** How material must be presented so this learner can engage with it. */
export interface AccessProfile {
  /**
   * The learner's measured reading access (the reading placement's
   * independent level). May FLOOR a subject's reading demand — access, never
   * the target. Absent when no reading placement is on file: a global θ band
   * is not a reading-access measure (D7).
   */
  readingAccessLevel?: string;
  /**
   * An adult-set language-complexity CAP (simplified language). It caps a
   * subject's delivery band only when `languageComplexitySource` names an
   * adult source; without one (every revision written before D7, where the
   * baseline stored its GLOBAL θ band here) it is not a cap and is ignored —
   * the subject's own delivery band drives language. Never raises the band.
   */
  languageComplexityLevel?: string;
  /** Who set `languageComplexityLevel`; only an adult source makes it a cap. */
  languageComplexitySource?: LanguageComplexityCapSource | "baseline";
  /**
   * The baseline's GLOBAL θ-derived language band — evidence on record, never
   * a cap: each subject's language follows that subject's delivery band.
   */
  baselineLanguageLevel?: string;
  visualSupportLevel: "none" | "light" | "moderate" | "high";
  audioSupportRequired: boolean;
  responseMode: ResponseMode;
  supportedResponseModes?: ResponseMode[];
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
  /** True when cognitive defaults were emitted without direct/informant measurement (AA-05). */
  isDefault?: boolean;
  /** Specific cognitive fields populated via unmeasured platform defaults (AA-05). */
  defaultedFields?: string[];
}

export interface AccommodationEntry {
  /**
   * Where the entry's authority comes from. `parent_approved_recommendation`
   * is a platform recommendation a guardian approved (recommendation-svc
   * apply) — distinct from `parent` (a parent-REPORTED accommodation), so a
   * later removal can tell an approved AI proposal from a family report.
   */
  source: "parent" | "teacher" | "therapist" | "iep" | "baseline" | "system" | "parent_approved_recommendation";
  /**
   * The accommodation named. Legacy rows written before the canonical shape
   * carry `token` instead; history is append-only, so readers take the name
   * through @aivo/db `accommodationNameOf`.
   */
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
// Evidence-synthesis extensions (ADR 0009)
// ---------------------------------------------------------------------------

/** Contributor roles the evidence ledger recognises. */
export type EvidenceContributorRole =
  | "learner"
  | "parent"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "official"
  | "system";

/** The evidence taxonomy, ordered roughly by directness. */
export type EvidenceKind =
  | "self_report"
  | "informant_report"
  | "direct_observation"
  | "direct_task"
  | "standardized_record"
  | "official_iep_504";

/**
 * Field-level provenance for one synthesized profile assertion. Every
 * assertion must cite at least one immutable evidence id; contradictions are
 * retained and published, never averaged away.
 */
export interface FieldProvenance {
  evidenceIds: string[];
  evidenceKinds: EvidenceKind[];
  sourceRoles: EvidenceContributorRole[];
  /** Settings the evidence was observed in (home, classroom, therapy…). */
  settings: string[];
  confidence: number;
  /** "none" | "range_published" — a range is shown per-setting, never blended. */
  contradiction: "none" | "range_published";
  /** verified = official record; reported = adult report awaiting verification. */
  verification: "verified" | "reported" | "demonstrated" | "derived";
  limitations?: string[];
}

/** Map of dotted field path → provenance (e.g. "accessProfile.responseMode"). */
export type ProfileFieldProvenance = Record<string, FieldProvenance>;

/**
 * Communication profile: HOW the learner communicates, per setting where
 * sources differ. Access/communication method NEVER implies ability.
 */
export interface CommunicationProfile {
  /** Observed communication forms (spoken, aac, sign, gesture, symbols…). */
  expressiveForms: string[];
  aacAvailable: boolean;
  /** Per-setting observations when contributors reported different pictures. */
  bySetting: Array<{ setting: string; forms: string[]; sourceRole: EvidenceContributorRole }>;
  receptiveNotes?: string;
  languageOfInstruction?: string;
  languagesOfInstruction?: string[];
  homeLanguage?: string;
}

/** A retained contradiction: both sides stay visible with their contexts. */
export interface ProfileContradiction {
  constructId: string;
  domain: string;
  summary: string;
  positions: Array<{
    evidenceIds: string[];
    sourceRole: EvidenceContributorRole;
    setting?: string;
    value: unknown;
  }>;
  /** Deterministic rule that classified this as a contradiction. */
  rule: string;
  /** True only when conflicting observations come from distinct settings. */
  settingDifference?: boolean;
  status:
    | "open"
    | "explained_by_setting"
    | "unresolved_context_difference"
    | "unresolved_same_setting_conflict"
    | "resolved_by_review";
}

/** A declared or detected coverage gap — never treated as "no need". */
export interface MissingEvidenceEntry {
  constructId: string;
  domain: string;
  reason: "no_contributor" | "not_observed" | "not_applicable" | "unsure" | "insufficient_items";
  requestedFromRoles?: EvidenceContributorRole[];
}

/** Per-domain evidence sufficiency, replacing any binary coverage score. */
export interface EvidenceSufficiency {
  domain: string;
  independentContexts: number;
  contributorRoles: EvidenceContributorRole[];
  hasDirectEvidence: boolean;
  recencyDays: number | null;
  level: "sufficient" | "provisional" | "insufficient" | "not_assessed";
}

/** Learner self-report captured where developmentally appropriate. */
export interface LearnerVoiceEntry {
  constructId: string;
  quoteOrChoice: string;
  capturedVia: "exit_ticket" | "choice" | "narrative" | "aac_selection";
  evidenceIds: string[];
}

/**
 * The synthesized (non-baseline) sections of a profile revision. Persisted as
 * learner_adaptive_profiles.synthesis_profile jsonb.
 */
export interface SynthesizedProfileExtras {
  communicationProfile: CommunicationProfile | null;
  strengths: string[];
  interestsAndMotivators: string[];
  regulationSupports: string[];
  sensoryAccessNeeds: string[];
  contextualBarriers: string[];
  /** Hypotheses that require confirmation — labeled, never asserted as fact. */
  hypotheses: Array<{ text: string; evidenceIds: string[]; testVia: string }>;
  learnerVoice: LearnerVoiceEntry[];
  contradictions: ProfileContradiction[];
  missingEvidence: MissingEvidenceEntry[];
  evidenceSufficiency: EvidenceSufficiency[];
  limitations: string[];
  /** Reported-but-unverified context (e.g. parent-reported diagnoses). */
  reportedContext: Array<{
    label: string;
    reportedByRole: EvidenceContributorRole;
    evidenceIds: string[];
    verificationStatus: "unverified_report" | "verified_official";
  }>;
}

/** Review lifecycle of a synthesized revision. */
export type ProfileReviewStatus = "pending_review" | "approved" | "superseded";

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

/**
 * Whether the objective the resolver carries IS the validated target, or
 * only a below-target bridge toward it (R02, red-team review Oct 2026).
 *
 *   validated   — the carried objective is anchored at the target grade
 *                 (a complete canonical objective, an on-grade graph skill,
 *                 or an authorized modified-curriculum target). Mastery of
 *                 it credits the target.
 *   bridge_only — the skill walk supplied a LOWER-grade skill and no
 *                 canonical objective was pinned. The target grade is still
 *                 the enrolled grade, but the carried standard/objective is
 *                 a prerequisite bridge. It may be taught; it must never be
 *                 credited as the target-grade objective, and adults must be
 *                 told it is a bridge.
 *   unresolved  — no objective at the target grade can be established and
 *                 the carried skill is not a prerequisite either (e.g. above
 *                 the target with no stretch authorization). The caller must
 *                 surface a truthful state and the remediation.
 */
export type CurriculumTargetStatus = "validated" | "bridge_only" | "unresolved";

export type CurriculumTargetRemediation =
  | "pin_canonical_objective_or_sequence_on_grade_skill"
  | "authorize_stretch_or_sequence_on_grade_skill"
  | "unresolvable_objective_grade_band"
  /** BX06: the class objective has no steering graph skill (unmapped, or a
   *  proposal the tenant does not let steer) — map it, then it steers. */
  | "map_objective_to_graph_skill"
  /** BX06: the objective's mapped skill is neither reachable on this
   *  learner's path nor a prerequisite of it (e.g. already mastered, or the
   *  graph has no route) — the lesson is honest practice, not the objective. */
  | "objective_skill_not_on_learner_path";

/**
 * BX06 — how the served walk relates to the class (teacher/school) objective.
 *   bound   — the walked skill IS the objective's mapped skill (or carries
 *             its validated standard code): the lesson teaches the objective.
 *   bridge  — the walked skill is the nearest prerequisite of the mapped
 *             skill on this learner's path: the lesson builds TOWARD the
 *             objective (destinationSkillId) and never credits it.
 *   unbound — neither: the default walk ran; the lesson is practice and no
 *             learner copy may claim it comes from the class.
 */
export type ObjectiveBindingState = "bound" | "bridge" | "unbound";

export interface CurriculumObjectiveBinding {
  state: ObjectiveBindingState;
  basis: "skill_ref" | "standard_code" | "prerequisite_path" | null;
  /** Why an objective is unbound (null for bound/bridge). */
  reason: "teacher_objective_unbound" | "walk_outside_objective" | null;
  objectiveId: string | null;
  objectiveText: string | null;
  unitTitle: string | null;
  /** Resolver vocabulary of the objective's source (teacher_uploaded_plan …). */
  sourceType: string | null;
  /** proposed | confirmed | unmapped (null = not reported). */
  mappingStatus: string | null;
  /** The steering graph skill ids the objective maps onto. */
  mappedSkillIds: string[];
  /** bridge: the mapped objective skill this lesson builds toward. */
  destinationSkillId: string | null;
  /** bridge: prerequisite hops from the walked skill to the destination. */
  pathDistance: number | null;
  walkedSkillId: string;
  /**
   * True ONLY for bound/bridge: learner-facing copy may say the lesson is
   * from (or builds toward) the class's objective. Unbound → practice.
   */
  classClaimAllowed: boolean;
}

/**
 * SG08 — where the class objective sits in the teacher's/school's own source
 * (wire contract §2 `SourceAnchor`). Display/provenance data, never
 * instructions.
 */
export interface CurriculumSourceAnchor {
  label: string;
  page: number | null;
  locator: string | null;
}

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
  /**
   * The grade band the CARRIED objective/standard actually belongs to
   * (canonical gradeTarget, or the walked skill's own band). Equal to
   * `targetGrade` iff the objective is on target. Null when unparseable.
   */
  objectiveGradeBand: string | null;
  /** See CurriculumTargetStatus. */
  targetStatus: CurriculumTargetStatus;
  /** True iff demonstrated mastery of the carried objective credits the
   *  target grade. Always false for a bridge. */
  creditsTargetGrade: boolean;
  /** Operator/teacher action when the status is not `validated`. */
  remediation: CurriculumTargetRemediation | null;
  /**
   * BX06: how the walked skill relates to the canonical objective. Absent /
   * null when no canonical objective was supplied, or for a legacy canonical
   * target that carries neither skill refs nor a binding verdict.
   */
  objectiveBinding?: CurriculumObjectiveBinding | null;
  /**
   * SG08: method/material lines the class source REQUIRES for the class
   * objective (reviewed, verbatim, bounded). Present only when the class
   * objective is in play (taught or bridged toward) and the source states
   * some — never invented, never carried by an unbound practice target.
   */
  teacherConstraints?: string[];
  /** SG08: the class objective's source anchor, under the same rule. */
  sourceAnchor?: CurriculumSourceAnchor;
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

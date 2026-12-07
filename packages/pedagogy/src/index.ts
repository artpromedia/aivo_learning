/**
 * @aivo/pedagogy — pedagogical strategy primitives (§9.3 Greenfield 6–8w).
 *
 * The tutor runtime consumes these strategies to decide what to do next
 * given a learner's recent answer history. All strategies are *pure* —
 * inputs in, decision out, no side effects — so a session can be
 * deterministically replayed for QA / regression tests.
 */
export type { MasteryRecord, AnswerOutcome } from "./types.js";
export { scaffold, type ScaffoldDecision, type ScaffoldInput } from "./strategies/scaffolding.js";
export { retrieve, type RetrievalDecision, type RetrievalInput } from "./strategies/retrieval.js";
export {
  schedule,
  initialMasteryRecord,
  type SpacedRepetitionDecision,
  type SpacedRepetitionInput,
} from "./strategies/spacedRepetition.js";
export {
  correctError,
  type ErrorCorrectionDecision,
  type ErrorCorrectionInput,
} from "./strategies/errorCorrection.js";

// Adaptive Correction Initiative — canonical adaptive-learning contracts:
// the three-concept separation (curriculum target / access plan / mastery)
// plus the two pure resolvers every lesson path must consume.
export type {
  AccessPlan,
  AccessProfile,
  AccommodationEntry,
  AdaptationExplanation,
  CognitiveLearningProfile,
  CurriculumSource,
  CurriculumObjectiveBinding,
  CurriculumSourceAnchor,
  CurriculumTarget,
  CurriculumTargetRemediation,
  CurriculumTargetStatus,
  DomainPlacement,
  ObjectiveBindingState,
  EvidenceSource,
  LanguageComplexityCapSource,
  LearnerAdaptiveProfile,
  MasteryEvidenceOutcome,
  PrerequisiteGap,
  ResponseMode,
  ScaffoldTier,
} from "./adaptive/types.js";
export { AAC_COMPATIBLE_RESPONSE_MODES, LANGUAGE_COMPLEXITY_CAP_SOURCES } from "./adaptive/types.js";
export {
  adultLanguageComplexityCap,
  resolveAccessLevel,
  type ResolveAccessLevelInput,
  type ResolvedAccessLevel,
} from "./adaptive/access-plan.js";
export {
  supportPresentationFor,
  presentationFor,
  academicTargetFor,
  UNREDUCED_PRESENTATION,
  type SupportPresentation,
  type SupportPresentationInput,
  type SupportAcademicTargetKind,
  type LearnerSupportProfile,
  type LearnerPresentation,
  type AcademicTarget,
} from "./adaptive/support-presentation.js";
export {
  resolveCurriculumTarget,
  objectiveBridgeGoal,
  TEACHER_OBJECTIVE_UNBOUND,
  normalizeTeacherConstraints,
  normalizeSourceAnchor,
  TEACHER_CONSTRAINT_MAX_CHARS,
  TEACHER_CONSTRAINTS_MAX,
  type CanonicalCurriculumTargetLike,
  type ResolveCurriculumTargetInput,
  type SkillNodeLike,
  type TeacherPlanLike,
} from "./adaptive/curriculum-target.js";
export {
  resolveGradeTargets,
  type GradeTargetFallbackReason,
  type GradeTargetResolution,
  type GradeTargetSource,
} from "./adaptive/grade-target.js";
export {
  resolveSubjectInstructionalContext,
  canonicalContextJson,
  type ResolveInstructionalContextInput,
  type GoverningProfileRevisionInput,
} from "./adaptive/instructional-context.js";
export {
  countSyllables,
  extractProseFromLesson,
  fleschKincaidGrade,
  readabilityBandFor,
  FK_GRADE_MAX,
  FK_MIN_WORDS,
  READABILITY_BANDS,
  type ReadabilityBand,
} from "./adaptive/readability.js";

// Devin mission WS1/WS5 — the ONE enforceable instruction contract every
// serving path proves conformity to, and the shared progression policy.
export {
  buildLessonInstructionContract,
  checkLessonConformance,
  contentAccessFingerprint,
  lessonInstructionContractDigest,
  normalizeSkillCode,
  skillCodeMatchesSkill,
  graphSkillIdsMatchSkill,
  canonicalGraphSkillId,
  LESSON_INSTRUCTION_CONTRACT_VERSION,
  READING_DEMAND_TOLERANCE_GRADES,
  type LessonInstructionContractVersion,
  type BuildLessonInstructionContractInput,
  type ConformanceCheck,
  type ConformanceVerdict,
  type ContractAccess,
  type ContractBridgeSkillRef,
  type ContractCurriculum,
  type ContractKnowledge,
  type ContractLanguage,
  type ContractObjective,
  type ContractProvenance,
  type ContractScope,
  type ContractSequence,
  type ContractSkillRef,
  type ContractSkills,
  type ContractSources,
  type KnowledgeEstimateState,
  type LessonConformanceResult,
  type LessonInstructionContract,
  type ServedLessonFacts,
} from "./adaptive/instruction-contract.js";
export {
  PROGRESSION_POLICY,
  PROGRESSION_POLICY_VERSION,
  PREK_OBSERVATION_LEVELS,
  classifyPreKEvidence,
  type PreKObservation,
  type PreKObservationLevel,
  type PreKEvidenceState,
  type ProgressionPolicy,
} from "./adaptive/progression-policy.js";

// Child-Profile Adaptive Teaching pack (Oct 2026): the bounded prerequisite
// walk, the deterministic help/attempt action policy and concept intake.
export {
  walkPrerequisites,
  PREREQUISITE_WALK_POLICY,
  PREREQUISITE_WALK_VERSION,
  type FrontierItem,
  type PrerequisiteEvidenceStatus,
  type PrerequisiteGraphNode,
  type PrerequisiteWalkInput,
  type PrerequisiteWalkPolicy,
  type PrerequisiteWalkResult,
  type PrerequisiteWalkStatus,
  type PriorWalkState,
  type WalkNode,
  type WalkNodeClassification,
} from "./adaptive/prerequisite-walk.js";
export {
  decideAdaptiveAction,
  ADAPTIVE_ACTION_KINDS,
  ADAPTIVE_ACTION_LIMITS,
  ADAPTIVE_ACTION_POLICY_VERSION,
  LEARNER_SIGNALS,
  REPRESENTATION_LADDER,
  type AdaptiveActionDecision,
  type AdaptiveActionInput,
  type AdaptiveActionKind,
  type AdaptiveActionPolicyLimits,
  type EvidenceEffect,
  type ItemStrategyHistory,
  type LearnerSignal,
  type RepresentationAction,
  type StepAffordances,
  type SupportClass,
} from "./adaptive/adaptive-action-policy.js";
export {
  resolveConceptRequest,
  normalizeConceptText,
  CONCEPT_INTAKE_VERSION,
  CONCEPT_REQUEST_MAX_CHARS,
  type ConceptCoverageTask,
  type ConceptMapping,
  type ConceptObjectiveRef,
  type ConceptRegistry,
  type ConceptRequestInput,
  type ConceptResolution,
  type ConceptReviewStatus,
  type ConceptSenseOption,
} from "./adaptive/concept-intake.js";

// Profile Visibility & Recap pack (Oct 2026): required / recommended /
// learner-selected supports with authority and task validity, delivery
// readiness with honest verification, and the canonical per-subject access
// policy (one explicit row per brand subject).
export {
  accessBarrierFor,
  applyRequiredSupportFloor,
  evaluateSupportReadiness,
  hasSupportToken,
  normalizeSupportToken,
  requiredRenderFlags,
  resolveSupportRequirements,
  supportKeyForToken,
  SUPPORT_TOKEN_SYNONYMS,
  CLIENT_CAPABILITIES,
  CLIENT_SUPPORT_DELIVERY_STATES,
  LEARNING_CONSTRUCTS,
  SUPPORT_CATALOG,
  SUPPORT_CONFORMANCE_POLICY,
  SUPPORT_CONFORMANCE_POLICY_VERSION,
  SUPPORT_KEYS,
  SUPPORT_READINESS_REASON_CODES,
  SUPPORT_READINESS_VERSION,
  SUPPORT_RECOVERY_ACTIONS,
  SUPPORT_REQUIREMENTS_VERSION,
  SUPPORT_UNAVAILABLE_CAUSES,
  type ClientCapability,
  type ClientSupportDeliveryState,
  type ContractSupports,
  type EvaluateSupportReadinessInput,
  type LearnerSupportPreference,
  type LearningConstruct,
  type RequiredSupportCheck,
  type ResolveSupportRequirementsInput,
  type ServedTaskSupportFacts,
  type SupportAuthority,
  type SupportChannel,
  type SupportConflict,
  type SupportDefinition,
  type SupportDelivery,
  type SupportDeliveryState,
  type SupportEquivalent,
  type SupportKey,
  type SupportLevel,
  type SupportReadiness,
  type SupportReadinessReasonCode,
  type SupportReadinessStatus,
  type SupportRecoveryAction,
  type SupportRenderFlag,
  type SupportRequirement,
  type SupportRequirementSource,
  type SupportRoute,
  type SupportTaskValidity,
  type SupportUnavailableCause,
  type SupportVerification,
} from "./adaptive/support-requirements.js";
export {
  responseMethodEvidences,
  subjectAccessPolicyFor,
  subjectAccessPolicyForTask,
  SUBJECT_ACCESS_POLICY,
  SUBJECT_ACCESS_POLICY_VERSION,
  type SubjectAccessPolicyRow,
  type SubjectScoringMode,
} from "./adaptive/subject-access-policy.js";

// Cross-domain learning transfer: typed reviewed relations, learner-scoped
// shared-capability projection, support planner, transfer hypotheses and
// multi-facet artifact receipts. Nothing in it credits target mastery.
export * from "./cross-domain/index.js";

export {
  TEACHING_CONTRACT_DEFAULT_MAX_AGE_SECONDS,
  TEXT_CHECKABLE_SUPPORTS,
  buildTeachingContract,
  unmappedSupportRef,
  type BuildTeachingContractInput,
  type BuildTeachingContractResult,
  type TeachingContractObjectiveInput,
} from "./adaptive/teaching-contract.js";

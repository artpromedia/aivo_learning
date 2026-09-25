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
  CurriculumTarget,
  DomainPlacement,
  EvidenceSource,
  LearnerAdaptiveProfile,
  MasteryEvidenceOutcome,
  PrerequisiteGap,
  ResponseMode,
  ScaffoldTier,
} from "./adaptive/types.js";
export {
  resolveAccessLevel,
  type ResolveAccessLevelInput,
  type ResolvedAccessLevel,
} from "./adaptive/access-plan.js";
export {
  resolveCurriculumTarget,
  type CanonicalCurriculumTargetLike,
  type ResolveCurriculumTargetInput,
  type SkillNodeLike,
  type TeacherPlanLike,
} from "./adaptive/curriculum-target.js";
export {
  resolveGradeTargets,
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

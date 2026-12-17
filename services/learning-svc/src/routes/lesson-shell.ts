import { enterpriseFeatureFlags, killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";
/**
 * Adaptive Lesson Shell runtime — the structured-lesson replacement for the
 * chat-only tutor stage (design handoff specs/01–05).
 *
 * Responsibilities:
 *  - prepare: full gate chain (learner access → entitlement/usage → brain →
 *    baseline → curriculum) returning EXPLICIT shell states — never a bare
 *    chat prompt — then lesson selection + composition via @aivo/lesson-shell;
 *  - answer: server-side scoring (hint ladder, solve-together, partial
 *    credit), idempotent by (stepId, clientEventId), usage heartbeat, durable
 *    event log, adaptive continuation;
 *  - event: retry-safe support-tool logging (breaks pause the session clock);
 *  - pause / resume / abandon: 7-day resumable partial sessions;
 *  - complete: reuses the platform completion rollup (usage reconcile, brain
 *    mastery fold, gradebook, BKT observations, engagement, co-view) and
 *    persists the one-payload SessionSummary all adult dashboards render.
 *
 * The lesson script + shell state live in lesson_sessions.session_data under
 * the `lessonShell` key, so all existing session reads/rollups keep working.
 */
import { enqueueLessonMisconception, readLessonLearnerHistory } from "../services/lesson-learner-history.js";
import { assignmentPlannerTarget } from "../services/teacher-assignment-objective.js";
import { initialTeachingVariantFor, realizeTeachingForLearner, resolveHomeworkInterestTheme, type TeachingRealizationReceipt } from "../services/teaching-personalization.js";
import { emitTransferTrials, planCrossDomainForPrepare, type CrossDomainReceipt } from "../services/cross-domain-support.js";
import { createHash, randomUUID } from "node:crypto";
import { projectLearnerStageScaffold, LearnerStageCapabilitiesSchema, type LearnerStageScaffoldResult } from "@aivo/lesson-shell";
import { coLearningPracticeForStep } from "../services/co-learning/practice.js";
import { verifyScratchPadReceiptInDb } from "../services/scratch-pad-policy.js";
import { FastifyInstance } from "fastify";
import { and, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { LessonEnvelope } from "@aivo/lesson-studio";
import {
  gateServedShellLesson,
  lessonShellEnvelopeGateMeasured,
  scheduleMeasuredShellGate,
  servedObjectiveContextOf,
  unifiedEnvelopeGatesEnabled,
  type ServedLessonGateResult,
  type ServedLessonGateTelemetry,
} from "../services/served-lesson-gate.js";
import { buildLessonGateRefusal, classifyServedGateFailure } from "../services/lesson-gate-refusal.js";
import {
  classifyPrepareOperationRow,
  computePrepareIntentHash,
  PrepareLeaseLostError,
  prepareHardDeadlineMs,
  prepareIdempotencyRoute,
  prepareInteractiveBudgetMs,
  publishPrepareReady,
  publishPrepareRefused,
  readPrepareOperationRow,
  reclaimPrepareOperation,
  releasePendingPrepareOperation,
  reservePrepareOperation,
  waitForPrepareOperation,
  type PrepareOperationRecord,
  type StoredIdempotencyRow,
} from "../services/prepare-operation.js";
import {
  adaptiveLessonPlans,
  assignmentCompletionLedger,
  brainStates,
  enqueueAdaptiveEvent,
  homeworkIntakes,
  districtSettings,
  learnerAdaptiveProfiles,
  learners,
  learnerProfiles,
  lessonSessions,
  lessonShellEvents,
  lessonSessionSummaries,
  lessonShellPlanRevisions,
  lessonSessionExplainers,
  lessonSessionExplanationRequests,
  lessonPreparationRequests,
  idempotencyKeys,
  adaptiveMasteryEvidence,
  learnerPlanTaskOccurrences,
} from "@aivo/db";
import {
  decideLessonReadiness,
  loadEvidenceByTutorSku,
  recentSkillIdsOf,
  loadPreparationRequests,
  markPreparationsReady,
  preparationFor,
  type ReadinessV2,
} from "../services/lesson-readiness.js";
import { resolveAssignmentEntry, type HomeworkSourceItemSnapshot } from "../services/assignment-entry.js";
import { EVENTS, type ContentSourceServedPayload } from "@aivo/events";
import {
  ANSWER_KEY_COLLISION,
  ANSWER_KEY_REUSED,
  ANSWER_NOT_SAVED,
  ATTEMPT_EVENT_SUFFIXES,
  ATTEMPT_KEY_INVALID_MESSAGE,
  isValidAttemptKey,
  answerRequestSchema,
  applyAnswer,
  buildSessionSummary,
  verdictClientEventId,
  type AnswerReceipt,
  type AnswerResponse,
  type AnswerResult,
  classifyPracticeEvidence,
  composeLesson,
  type ComposedLesson,
  revalidateTeachingAttachment,
  resolveStudioReadingDemand,
  teachingAttachContextFor,
  teachingShowsAnswer,
  lateScoredAnswers,
  servedContentPin,
  verifyServedContentPin,
  withoutInvalidTeaching,
  teachingSegmentTextOf,
  withStoredTeachingSegmentText,
  type ServedContentPin,
  type TeachingAttachContext,
  teachingPracticeFor,
  applyCrossDomainPlan,
  deriveAdaptationProfile,
  subjectAggregateMastery,
  detectHomeworkTutor,
  effectiveScaffolds,
  endBreak,
  getTutorShell,
  independentMasteryEstimate,
  initShellState,
  isMovementParticipationStep,
  isResumable,
  isScoredKind,
  listTutorShells,
  MOVEMENT_PARTICIPATION_REASON,
  mayBeNarratedItem,
  narratedWorkedExample,
  nextStuckSupport,
  pauseForExit,
  planContinuation,
  HOMEWORK_TEMPLATE,
  learnerProjectors,
  shuffleLessonChoices,
  shuffleInsertedSteps,
  type ChoiceShuffleSeed,
  LEARNER_STAGE_CAPABILITIES,
  projectSummaryForAudience,
  recordHint,
  adaptiveLedgerOf,
  applyAdaptation,
  isItemExposed,
  markItemExposed,
  isItemAudioExposed,
  markItemAudioExposed,
  scoredLessonFreshChecks,
  scoredLessonPracticeFor,
  rootItemId,
  applyTeachingEvent,
  isTeachingShellEventType,
  teachingLedgerOf,
  teachingWireForClient,
  teachingWireForLesson,
  validateTeachingEvent,
  composeAdaptation,
  inPlaceTextOf,
  itemHistoryFor,
  stepAffordancesFor,
  revealFor,
  RESPONSE_METHODS,
  resumeShell,
  scoreAnswer,
  gentleAttemptValidity,
  scoredAnswersOfSteps,
  standardRenderProfile,
  getTemplateById,
  getTemplatesForTutor,
  allowedGradeRange,
  selectLesson,
  selectStudioPracticeForEmptyGrade,
  templateBindsSkill,
  shellEventRequestSchema,
  splitIndependentEvidence,
  startBreak,
  summaryAudienceForRole,
  tickClock,
  HOMEWORK_SHELL,
  clientCapabilitiesSchema,
  clientRendersEvidenceForm,
  isSessionExperienceV2,
  resolveExperienceVersion,
  type ExperienceVersion,
  type LearnerWorkReceipt,
  type Lesson,
  type LessonShellState,
  type PrepareLessonResponse,
  type TodayLessonBinding,
  type ResumeUnavailableReason,
  type ResumeUnavailableRefusal,
  RESUME_UNAVAILABLE_CODE,
  type RenderProfile,
  type ResponseMethod,
  type Step,
  type TaskDraftRecord,
  type PracticeGuidedReason,
  type SpeechEvidence,
  type TutorAdaptationProfile,
  scoreTaskSupportAttempt,
  scorerUnavailableReceipt,
  targetIndependence,
  taskDraftRequestSchema,
  taskSupportRequestSchema,
  TASK_DRAFT_MAX_BYTES,
  LEARNER_WORK_MAX_BYTES,
  isGradedStep,
  activityAllowsSkip,
  activityGuidedByDesign,
  groupedResponseFromWire,
  hasEvidenceBinding,
  TASK_SUPPORT_KEY_SCHEMAS,
  TASK_SUPPORT_PAYLOAD_SCHEMAS,
  TASK_SUPPORT_RESPONSE_SCHEMAS,
  WITH_SUPPORT,
  ASSISTANCE_EFFECTS,
  annotateLessonTaskUnderstanding,
  stableStringify,
  type AnswerRequest,
  type AssistanceRecord,
  type CompositionMethod,
  type ResponseInterpretation,
  type StepTaskEvidence,
  type TaskEvidenceReceipt,
  type TaskSupportSchema,
  type LessonTemplate,
} from "@aivo/lesson-shell";
import {
  getSubjectsForTutor,
  usageWeekKey,
  TUTOR_KEY_TO_SKU,
  type TutorKey,
  ALL_TUTOR_KEYS,
} from "@aivo/billing-entitlements";
import {
  resolveSessionAccess,
  reserve as reserveUsage,
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import { requireLearnerAccess } from "../lib/tenant.js";
import { fixtureDiagnosticsAllowed } from "../lib/fixture-diagnostics.js";
import { resolveSelfLearner } from "../lib/learning-experience.js";
import { readTodayResumeSource } from "../services/today-resume.js";
import { matchesInternalServiceToken } from "@aivo/security";
import { countNotYetResponses, hydrateDomainItemPayloads, loadDomainItem, scoreBankedDomainResponse, updateCalibrationStats, type DomainScoreOutcome } from "../services/domain-item-bank.js";
import { BANKED_REPAIR_FEEDBACK, bankedPassReason, bankedResponseReceiptFor, bankedStepDeferral, type BankedResponseReceipt } from "../services/banked-domain-response.js";
import { RELEASE_VERSION, isCompiledHomeworkProgram, releaseHomeworkProgram } from "../services/homework-program-release.js";
import { RELEASE_VERSION as HOMEWORK_STEP_RELEASE_VERSION, homeworkEntryForClient, homeworkStageTaskOf, resolveHomeworkStep } from "../services/homework-step-evidence.js";
import { practiceTurnWithReturnedWork, resolveStudioPracticeTurn, studioPracticeDraftGate, type StudioPracticeTurnResolution } from "../services/studio-practice-turn.js";
import type { HomeworkEvidenceReceipt } from "@aivo/lesson-shell";
import { defaultCodeRunnerClient } from "../services/code-run-client.js";
import { readDiscoveryRelease, sessionMatchesRelease } from "../services/discovery-release.js";
import { handlePracticeRun } from "../services/practice-run.js";
import { defaultSpeechEvalClient, scoreSpeechAttempt, typedFallbackOutcome, verifySpeechReceipt, type SpeechOutcome } from "../services/speech-response.js";
import {
  assistanceForAttempt,
  bindTaskSupportStep,
  persistTaskResponse,
  requiredTaskSupportResponseMethod,
  taskLedgerOf,
  taskObservationFields,
  taskSchemaOf,
  taskSupportBindingEnabledForTenant,
  withAssistanceRecord,
  withDraft,
} from "../services/task-support/runtime.js";
import {
  checkBankedDomainDraft,
  checkLearnerWorkBinding,
  isLearnerWorkRefusal,
  learnerDraftSurfaceOf,
  learnerWorkAttemptRef,
  learnerWorkContext,
  learnerWorkHistory,
  learnerWorkLogFields,
  learnerWorkResumeReceipts,
  learnerWorkStepGate,
  recordedStepAssistance,
  resolveWorkSubmission,
  saveLearnerWorkDraft,
  stepAssistance,
  submittedWorkReceipt,
  type WorkCommit,
} from "../services/learner-work.js";
import {
  CLARIFICATION_LINES,
  countClarificationHolds,
  evidenceFormScorer,
  readWorkEvidence,
  scoredWorkEvidence,
  studioDraftWire,
  studioLogFields,
  studioRequestRefusal,
  studioResumeWire,
  studioScoringInput,
  studioWorkFor,
  workEvidenceBlock,
  type WorkEvidenceReading,
} from "../services/work-evidence.js";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import {
  ADJUST_EVENT_TYPE,
  ATTEMPT_EVENT_TYPE,
  ShellEventCollision,
  aggregateAttemptTelemetry,
  answerFaultPoint,
  answerInputDigest,
  findShellEvent,
  isVerdictEventType,
  recordShellEventStrict,
  resultForVerdictRow,
  verdictEventTypeFor,
} from "../lib/lesson-shell-answer-persistence.js";
import { emitLessonAudit } from "../lib/audit.js";
import {
  WHOLE_LEARNER_SAFETY_AUDIENCE,
  WHOLE_LEARNER_SAFETY_EVENT_TYPE,
  screenWholeLearnerAttempt,
  wholeLearnerSafetyEventPayload,
  wholeLearnerSafetyIdempotencyKey,
} from "../services/whole-learner-safety.js";
import { requestWholeLearnerShare } from "../services/whole-learner-share.js";
import { classifyWholeLearnerEvidence } from "../services/whole-learner-approval.js";
import {
  wholeLearnerBankedStepGate,
  wholeLearnerServePolicy,
  wholeLearnerServePolicyMemo,
  withholdWholeLearnerStepListResolved,
  withholdWholeLearnerStepsResolved,
} from "../services/whole-learner-policy.js";
import {
  contentLocaleOfSource,
  lessonSubjectsFor,
  reconcileServedContentLocale,
  resolveInstructionalLanguageState,
  type InstructionalLanguageState,
} from "../services/instructional-locale.js";
import { setLessonShellResponseMethodSchema } from "./schemas.js";
import {
  familySubjectKey,
  foldSubjectMastery,
  recordLessonEngagement,
  proposeSessionMasteryToBrainState,
} from "../services/completion-rollup.js";
import { enqueueScaffoldEvidenceCommand } from "../services/brain-command-emitter.js";
import {
  deliverLessonCompletedNow,
  emitLessonCompletedEvent,
  emitMasteryObservations,
  type LessonCompletedEventPayload,
  type MasteryMovement,
} from "../services/mastery-signal-emitter.js";
import { resolveGraphEvidenceKeying } from "../services/graph-evidence.js";
import {
  applyPlacementProbeResult,
  placementProbeFor,
  probeBandFromAccuracy,
  probeDeliveryLevel,
  type PlacementProbeContext,
} from "../services/placement-probe.js";
import {
  decideBaselineGate,
  fetchBaselineBankCoverage,
  placementDeferralWire,
  placementFreeAlignment,
  readPlacementDeferralMarker,
} from "../services/placement-deferral.js";
import { resolveServedLessonPlacement } from "../services/served-lesson-level.js";
import { activeQuarantinesFor } from "../services/corrections/quarantine.js";
import { servedContentVersion } from "../services/mastery-observation-contract.js";
import { writeMasteryToWebStore } from "../services/web-mastery-writer.js";
import {
  completionNotSavedBody,
  completionStage,
  logShellEventInTransaction,
  recordCompletionFailure,
  sanitizeDbFailure,
  type CompletionStage,
} from "../lib/lesson-shell-completion.js";
import { completionReceipt, outboxDeliveryFreshness } from "../services/completion-receipt.js";
import {
  deriveCompletionEvidenceOutcome,
  learnerMasteryStatus,
  projectLearnerCompletion,
  projectLearnerCompletionV2,
  learnerRecognitionResponseSchema,
  learnerRecognitionV2ResponseSchema,
  type GovernedCompletionContext,
} from "../services/learner-completion-projection.js";
import { deriveCompletionId, deriveTaskActivationCommandId } from "@aivo/tutor-surface-protocol";
import { canonicalSubjectKey } from "@aivo/scoring";
import { getSkillCatalogue } from "../services/skill-catalogue.js";
import { learnerSkillState } from "../services/learner-skill-progress.js";
import {
  applyRequiredSupportFloor,
  buildLessonInstructionContract,
  checkLessonConformance,
  decideAdaptiveAction,
  skillCodeMatchesSkill,
  type AdaptiveActionDecision,
  type PrerequisiteEvidenceStatus,
  extractProseFromLesson,
  fleschKincaidGrade,
  READING_DEMAND_TOLERANCE_GRADES,
  readabilityBandFor,
  resolveSubjectInstructionalContext,
  type LessonConformanceResult,
  type LessonInstructionContract,
} from "@aivo/pedagogy";
import {
  decideServingQualification,
  instructionContractEnforcementConfig,
  type ServingQualification,
} from "../services/instruction-contract-enforcement.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import { governedPlanningInputs, readLearnerAccessibilityPrefs, readLearnerSensoryProfile } from "../services/governed-planning-inputs.js";
import { createLearnerContextResolver } from "../services/generation-learner-context.js";
import { effectiveExperienceVersionForCell, lessonServeState, type LessonServeState } from "../services/generated-activity.js";
import {
  RESERVE_CURRENT_OBJECTIVE_LESSONS,
  RESERVE_FILL_SERVICE_NAME,
  RESERVE_NEXT_OBJECTIVE_LESSONS,
  bindReserveSession,
  boundReserveSession,
  claimShellReserve,
  fillShellReserve,
  freshGenerationHealthy,
  hasReadyShellReserve,
  countClaimableShellReserve,
  pinShellReserve,
  lessonFreshDeadlineMs,
  readyTutorsFor,
  recordFreshOutcome,
  releaseReserveClaim,
  invalidateRejectedReserveClaim,
  reserveDepthByTutor,
  reserveProfileRevision,
  reserveWireOf,
  shellReserveMatch,
  scheduleShellRefill,
  withFreshDeadline,
  type ClaimedShellReserve,
  type ReserveFillTrigger,
  type ShellFillInput,
  type ShellReserveContext,
  type ShellReserveReviewCandidate,
} from "../services/lesson-reserve.js";
import { recordPrepareGateAttempt, recordReserveClaimed, recordReserveEmpty } from "../lib/metrics.js";
import { backgroundRefillEnabled, resolveReserveExperienceVersion } from "../services/lesson-reserve.js";
import { requestReserveFill } from "../services/lesson-reserve-runner.js";
import type { GoverningProfileLookup } from "@aivo/db";
import type { SupportUnavailableCause as SupportDeliveryCause } from "@aivo/pedagogy";
import {
  attestationsFor,
  capabilitiesOrNull,
  enforceRequiredRenderFlags,
  newSupportLedger,
  projectSupportsForClient,
  reconcileShellSupports,
  recordAccessBarrier,
  recordSupportDecision,
  reevaluateReadiness,
  requiredKeysOf,
  resolveSessionSupports,
  type SessionSupportLedger,
} from "../services/support-delivery.js";
import {
  conceptTargetFrom,
  loadEntryCheckPrerequisiteEvidence,
  loadEntryCheckPrerequisiteEvidenceWithMeta,
  loadPriorWalk,
  persistPrerequisiteFrontier,
  servedCurriculumFromContext,
  servingCellFor,
  type PriorFrontierRow,
} from "../services/adaptive-teaching-prepare.js";
import { learnerMayNameClassGoal, learnerSessionProvenance, loadHolidayLaunch, type HolidayLaunch } from "../services/holiday-target.js";
import { conceptBundleById, conceptCatalogEntry, draftContentDecision, resolveEffectiveConceptBundle } from "../services/concepts/registry.js";
import { conceptBundleGroundingMaterials } from "../services/concepts/grounding.js";
import { effectiveReviewStatus } from "../services/content-review/status.js";
import { findObjectiveTeachingPackBySkill, findObjectiveTeachingPackByTemplateId } from "../services/objective-teaching-packs.js";
import { readTeacherAlignmentPolicy } from "../services/objective-skill-mapping.js";
import {
  adaptiveContextFor,
  CLIENT_ADAPT_SIGNALS,
  isClientAdaptSignal,
  revisionReasonFor,
} from "../services/lesson-shell-adaptive.js";
import type { ConceptContentBundle } from "../services/concepts/types.js";
import {
  assumedMasteredEvidence,
  deriveSkillEvidenceState,
  generationCurrentMastery,
  masteredSkillIdsFrom,
} from "../services/skill-evidence-state.js";
import { deriveRecommendationSignalContext, emitCompletionMasterySignals, rewardBandsFor } from "../services/lesson-completion-effects.js";
import { loadBaselinePrerequisiteEvidence } from "../services/baseline-skill-evidence.js";
import { PROGRESSION_POLICY } from "@aivo/pedagogy";
import {
  authoredServeDecision,
  gradeNumberOf,
  queueContentVariantRequest,
  selectCertifiedVariant,
} from "../services/content-variant-gate.js";
import { resolveGradeTargets } from "../services/grade-target.js";
import { generateLessonContent } from "../services/content-generator.js";
import {
  classifyAccessPlan,
  dbScriptStore,
  retireRejectedGeneratedScript,
  lessonContentHash,
  resolveCertifiedTemplate,
  resolveLeveledTemplate,
  storedGenerationServing,
  type LeveledCell,
  type LessonGenerationFailureReason,
  type LessonServingReceipt,
} from "../services/lesson-script-generator.js";
import { recordAuthoredFallback, recordContentVariantRefusal, recordLessonServe, recordLessonServingRefusal, recordParticipationAdvisory } from "../lib/metrics.js";
import {
  explainerAdultRollupForSession,
  getExplainerForSession,
  lessonExplainersEnabledForTenant,
  teachingProgramsEnabledForTenant,
  scoredLessonsEnabledForTenant,
  studioPracticeLessonsEnabledForTenant,
  crossDomainSupportEnabledForTenant,
  recordExplainerEvent,
} from "../services/lesson-explainer.js";
import { scoredLessonServeFor } from "../services/scored-lesson-serve.js";
import { resolveServedShellOverviewCell, resolveServedShellOverviewLevel } from "../services/lesson-overview-level.js";
import { OVERVIEW_PREWARM_SERVICE, prewarmNeutralOverview, requestCompletionOverviewPrewarm } from "../services/lesson-overview-prewarm.js";
import { learnerEnrolledCourses } from "../services/course-enrollment.js";
import {
  explainerEventRequestSchema,
  type ExpandedExplainerDescriptor,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import {
  getExpandedExplanation,
  recordExpandedExplanationEvent,
  renderInfoFor,
} from "../services/lesson-explanations.js";
import {
  generatedExplainerLanguageUnsupported,
  lessonExplainerOffer,
  prepareSessionExplainerOffer,
  type PreparedExplainerOffer,
} from "../services/lesson-explainer-offer.js";
import { readExplainerPresentationPreference } from "../services/explainer-presentation.js";
import {
  LESSON_GENERATION_PAUSED_CODE,
  LESSON_GENERATION_PAUSED_REASON,
  readinessScriptMode,
  servedStageKind,
  LESSON_PLAN_MISSING_GRADE_TARGET,
  LESSON_PLAN_UNAVAILABLE_REASON,
  NO_GENERATED_LESSON_REASON,
  generationOwnsLessonStart,
  effectiveLessonScriptModeForTenant,
  lessonScriptMode,
  lessonServingDecision,
  servesGeneratedLessonsOnly,
  type LessonScriptMode,
} from "../services/lesson-script-mode.js";
import { buildLessonServingDecisionReceipt } from "../services/lesson-serving-receipt.js";
import { pickNextSkill } from "../services/skill-sequencer.js";
import {
  alignmentWithGovernedPlacements,
  brainStateSeqOf,
  classifyMasteryOutcome,
  completeAdaptiveLessonPlan,
  persistAdaptiveLessonPlan,
  persistMasteryEvidence,
  planAdaptiveLesson,
  planHomeworkSupport,
  prerequisiteEvidenceFromSkillState,
  walkGraphFor,
  type ConceptTargetInput,
  type PlannedAdaptiveLesson,
} from "../services/adaptive-lesson-planner.js";
import {
  openTopicDailyCap,
  openTopicLessonsEnabled,
  openTopicSkillCode,
  openTopicSlug,
  resolveTopicToSkill,
} from "../services/topic-intake.js";
import { decideNextSkill, graphsForSubject } from "../services/skill-sequencer.js";
import {
  foundationBridgeDescriptor,
  medianSessionGain,
  resolveFoundationPolicy,
} from "../services/foundation-plan.js";
import {
  AUTHORITATIVE_CURRICULUM_SOURCES,
  resolveInstructionalTarget,
  taughtCurriculumPins,
  type ResolvedTargetBundle,
} from "../services/instructional-target.js";
import { assembleWhyLessonDescriptor } from "../services/why-lesson.js";
import {
  applyScaffoldEvidence,
  scaffoldLevelFor,
  type ScaffoldLevels,
  type SessionSkillEvidence,
} from "../services/scaffold-fading.js";
import { getRealtimeBus, subjects as busSubjects } from "../realtime/bus.js";
import { answerNumeralLocale } from "../services/answer-locale.js";
import { effortRewardFor, rapidGuessExemptAtServe, rapidGuessSlowdown } from "../services/answer-pace.js";
import {
  type ActiveAppliedVariation,
  renderProfileWithAppliedVariation,
} from "../services/applied-variations.js";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";
import { resolveLanguageContext, type LanguageContext } from "../services/language-context.js";
import { fetchCurriculumVersion } from "../services/curriculum-version-client.js";
import { resolveAgenticForPrepare } from "../services/agentic-discovery.js";
import { TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import { learningRouteLog, loggableLocaleTag } from "../lib/route-log.js";
import { fetchTeacherMaterial } from "../services/teacher-material.js";
import type { LearnerSupportProfile } from "@aivo/pedagogy";
import { readStoredSupportProfile, supportProfileOrNull } from "../services/learner-support-profile.js";
import { lessonSupportContextFor, supportContextForCell } from "../services/support-context.js";

const IS_PROD = process.env.NODE_ENV === "production";
const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";


/** choice-shuffle/v1 is on unless `LESSON_CHOICE_SHUFFLE=off` (an operator kill switch). */
export function choiceShuffleEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.LESSON_CHOICE_SHUFFLE ?? "").trim().toLowerCase() !== "off";
}

/** The envelope render flags this serve's render profile turns on (the keys both contracts share). */
const SERVED_CONTENT_SOURCES = new Set(["generated", "authored", "authored_variant", "authored_fallback"]);

/**
 * The serve provenance a replayed prepare answers with, read from the stored
 * session: the same `contentSource`, `generationMode` and `serveState` the
 * first answer carried (ADR 0014). A client that lost the first answer and
 * reconciled through the status GET or a POST retry otherwise had no source
 * to label the lesson with, and the staging lesson-servability probe read a
 * reserve-served generated lesson as `contentSource: unknown`. A reserve
 * session's `serveState: "reserve"` comes from `reserveWireOf`, spread after.
 */
function replayServeProvenance(row: { contentSource?: string | null; generationMode?: string | null; qualityGateResult?: unknown }): {
  contentSource?: string;
  generationMode?: string;
  serveState: LessonServeState;
} {
  const contentSource = typeof row.contentSource === "string" && SERVED_CONTENT_SOURCES.has(row.contentSource) ? row.contentSource : null;
  const stored = (row.qualityGateResult as { serveState?: LessonServeState } | null | undefined)?.serveState;
  return {
    ...(contentSource ? { contentSource } : {}),
    ...(row.generationMode ? { generationMode: row.generationMode } : {}),
    serveState: stored ?? lessonServeState({ contentSource: contentSource as Parameters<typeof lessonServeState>[0]["contentSource"] }),
  };
}

function envelopeRenderProfileOf(profile: Record<string, unknown> | null | undefined): Partial<Record<string, boolean>> {
  const keys = ["readAloudAuto", "largeText", "reducedChoices", "chunking", "extraWaitTime", "highContrast", "reducedMotion", "simplifiedCopy", "visualsFirst"];
  return Object.fromEntries(keys.filter((k) => typeof profile?.[k] === "boolean").map((k) => [k, profile![k] as boolean]));
}

/** The seed for steps a session adds mid-lesson: the serve's own, or (for a session prepared before the shuffle) the session id. */
function insertedStepShuffleSeed(
  shell: { choiceShuffle?: { attempt: string } | null },
  learnerId: string,
  sessionId: string,
): ChoiceShuffleSeed | null {
  if (!choiceShuffleEnabled()) return null;
  return { learnerId, attempt: shell.choiceShuffle?.attempt ?? sessionId };
}

/** IX04: the source of a session's mastery start (see `masteryStartBasis`). */
export type MasteryStartBasis = "skill_evidence" | "subject_aggregate" | "neutral_prior";

export interface ShellSessionData {
  lessonShell: {
    lesson: Lesson;
    state: LessonShellState;
    renderProfile: RenderProfile;
    adaptation: TutorAdaptationProfile;
    tutorSlug: TutorKey;
    /** D7-B2: Pinned at prepare so mid-lesson flag flips never change an active session. */
    experienceVersion?: ExperienceVersion;
    activityContractVersion?: "generated-activity/v1" | "generated-activity/v2";
    mode: "lesson" | "homework";
    templateId: string;
    lessonVersion: number;
    /** Locale of the lesson content this session actually served. */
    contentLocale?: string;
    composer: { name: string; version: string };
    selectionRationale: string;
    /**
     * served-content-pin/v1: the identity of the teaching and assessment
     * content this session was served, recorded at prepare. Absent on
     * sessions prepared before pins existed; those resume as stored.
     */
    servedContentPin?: ServedContentPin;
    /**
     * choice-shuffle/v1: the per-serve id keyed choices were shuffled with.
     * Steps added mid-session are shuffled with the same seed. Absent on
     * sessions prepared before the shuffle and when it is switched off.
     */
    choiceShuffle?: { version: string; attempt: string } | null;
    /**
     * Each teaching segment exactly as composed, by step id. JSONB does not
     * keep key order and some segment validators depend on it; this text is
     * restored on resume so a stored studio stays valid. Absent on older
     * sessions.
     */
    teachingSegmentText?: Record<string, string>;
    /** Devin WS1: the instruction contract this serve was bound to. */
    instructionContractDigest?: string | null;
    /** How the served template relates to the contract's objective. */
    objectiveBinding?: string | null;
    servedRole?: "target" | "bridge" | "unbound" | "open_topic" | null;
    /** BX01: the served template's skill-graph ids — the keys the completion
     * fold records evidence under (first = primary). Absent on sessions
     * prepared before BX01 (the fold falls back to the template registry,
     * then to the legacy display skillCode). */
    graphSkillIds?: string[] | null;
    /** BX01: "practice_only" = no graph-skill evidence from this session. */
    evidenceRole?: "graph" | "practice_only" | null;
    /**
     * IX04: where `state.masteryStart` came from — the served skill's own
     * durable evidence, the brain's subject aggregate, or the neutral prior
     * (no evidence at all). The completion's LMS passback reads it: only a
     * fold from the skill's own evidence is a number the child's work on
     * that skill produced (a subject aggregate may be the brain template's
     * seed). Absent on sessions prepared before IX04 recorded it.
     */
    masteryStartBasis?: MasteryStartBasis | null;
    /** LS4: recorded at prepare — this learner is never flagged for rapid guessing (AAC, switch, NON_VERBAL, PRE_SYMBOLIC, extra wait time). */
    rapidGuessExempt?: boolean;
    /** D-08: the approved difficulty variation this serve applied. */
    appliedVariation?: ActiveAppliedVariation | null;
    /** IX04: skill_evidence only — the skill key whose own evidence it is
     * (every other skill keyed this session borrowed that start). */
    masteryStartSkill?: string | null;
    /** BX02 item 5: this session IS the subject's placement probe — the
     * completion derives the subject's starting band from it. */
    placementProbe?: {
      subjectKey: string;
      reason: string;
      /** The band the probe was served at (IX02): a GENERATED probe lesson
       * has no registry span, so completion falls back to this. */
      deliveryLevel?: string | null;
    } | null;
    /** BX03 item 7: a learner-presented open topic. Its evidence keys are
     * `open:<slug>` (the lesson's own skillCode — not a graph id), so
     * delivery levels / progress-to-grade / raise-level never consume it. */
    openTopic?: { subjectText: string; slug: string } | null;
    /**
     * B3/B8: the concept request + reviewed bundle this serve teaches; the
     * adaptive-action route reads the bundle's representations and
     * prerequisite teaching from it. Null/absent for other lessons.
     */
    concept?: { conceptId: string; bundleId: string | null; bundleVersion: string | null; groundedInBundle?: { bundleId: string; version: string } } | null;
    /** A07: the governing profile revision the plan was built from (resume reconciliation). */
    governingProfileRevisionId?: string | null;
    /**
     * Profile Visibility & Recap pack: the support plan in force, its
     * readiness verdict and the validated delivery claims (support-ledger/1).
     * Absent on sessions prepared before it (read as "not evaluated").
     */
    supportLedger?: SessionSupportLedger | null;
    /** G2: immutable Today task occurrence bound to this launched session. */
    taskOccurrenceId?: string | null;
    todayBinding?: TodayLessonBinding;
    /** D05: the entry provenance (teacher_assigned | homework_upload) the
     * serve was bound under — persisted with the session so a deep-link
     * replay resolves it and the completion ledger cites the version. */
    entry?: {
      entrySource: "teacher_assigned" | "homework_upload";
      assignmentId: string | null;
      assignmentVersion: number | null;
      intakeId: string | null;
      objective: Record<string, unknown> | null;
      taskOccurrenceId?: string | null;
      objectiveBinding?: {
        state: "bound" | "bridge" | "unbound" | "disabled_by_policy";
        reason: string | null;
        teacherAlignment: "on" | "off";
        matchedSkillIds: string[];
        classClaimAllowed?: boolean;
      } | null;
    } | null;
  };
  [key: string]: unknown;
}

function isTutorKey(value: string): value is TutorKey {
  return (ALL_TUTOR_KEYS as readonly string[]).includes(value);
}

/**
 * D05 progress rows (§16): `assignment.answered/total` counts ONLY
 * target-role steps — bridge/warm-up work never increments it. `warmup`
 * names the bridge skill and its state; null when no bridge is on the plan.
 */
function progressFor(
  shell: ShellSessionData["lessonShell"],
): { warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null; assignment: { answered: number; total: number } | null } {
  const steps = (shell.lesson.steps ?? []) as Array<{ id: string; objectiveRole?: string; bridgeSkillId?: string | null; skillId?: string | null; stage?: string }>;
  const outcomes = (shell.state.outcomes ?? []) as Array<{ stepId?: string }>;
  const answeredIds = new Set(outcomes.map((o) => o.stepId).filter(Boolean));
  const target = steps.filter((s) => (s.objectiveRole ?? "target") === "target" && s.stage !== "ready" && s.stage !== "wrapup");
  const bridge = steps.filter((s) => s.objectiveRole === "bridge");
  const bridgeDone = bridge.length > 0 && bridge.every((s) => answeredIds.has(s.id));
  const bridgeStarted = bridge.some((s) => answeredIds.has(s.id));
  const skill = bridge[0]?.bridgeSkillId ?? bridge[0]?.skillId ?? null;
  return {
    warmup: bridge.length
      ? { skill: skill ?? "warmup", state: bridgeDone ? "done" : bridgeStarted ? "in_progress" : "not_started" }
      : null,
    assignment: shell.entry?.entrySource === "teacher_assigned" && target.length
      ? { answered: target.filter((s) => answeredIds.has(s.id)).length, total: target.length }
      : null,
  };
}

/**
 * Serve provenance (ADR 0014 Decision 6) — filled by the mode-driven
 * content-source resolution and persisted verbatim on the lesson_sessions
 * row + the lesson.source_served outbox event. A fallback ALWAYS carries
 * its typed reason; silent substitution is structurally impossible.
 */
interface ServeProvenance {
  contentSource: "generated" | "authored" | "authored_variant" | "authored_fallback";
  generationMode: LessonScriptMode;
  generatedScriptId: string | null;
  contentModel: string | null;
  promptVersion: string | null;
  modelPolicyVersion: string | null;
  qualityGateResult: Record<string, unknown> | null;
  safetyGateResult: Record<string, unknown> | null;
  fallbackReason: LessonGenerationFailureReason | null;
  contentGeneratedAt: Date | null;
  contentHash: string | null;
}

/**
 * Workstream 8/9 — nest the deterministic grounding receipt and the
 * resolved LanguageContext inside the SAME `quality_gate_result` jsonb
 * column the session row already persists on every serve. No new column:
 * packages/db is out of this workstream's ownership, and this column is
 * already the honest home for gate-chain output.
 */
function mergeServeExtras(
  base: Record<string, unknown> | null,
  extras: Record<string, unknown | null | undefined>,
): Record<string, unknown> | null {
  const present = Object.fromEntries(Object.entries(extras).filter(([, v]) => v != null));
  if (Object.keys(present).length === 0) return base;
  return { ...(base ?? {}), ...present };
}

/**
 * Stable, PII-free version string for the access plan that shaped this
 * serve: a short hash over the resolved plan shape (varchar(60) column).
 * Two learners with identical presentation needs share a value; no learner
 * id ever enters it.
 */
function accessPlanVersionOf(plan: unknown): string {
  const sortKeysDeep = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortKeysDeep);
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(value as Record<string, unknown>).sort()) {
        out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
      }
      return out;
    }
    return value;
  };
  const hash = createHash("sha256").update(JSON.stringify(sortKeysDeep(plan))).digest("hex");
  return `access-plan/${hash.slice(0, 16)}`;
}

/**
 * Adaptation profile: brain-svc's versioned model when reachable, the
 * deterministic engine derivation otherwise. Both produce the same
 * learner-safe shape; the provenance block records which one ran.
 */
async function fetchAdaptationProfile(args: {
  learnerId: string;
  tenantId: string;
  tutorSlug: TutorKey;
  brainRow: Record<string, unknown> | null;
  baseline: { baselineAssessmentId: string | null; baselineCompletedAt: string | null; subjectThetas: Record<string, number> | null } | null;
  gradeLevel: string | null;
  supportProfile?: LearnerSupportProfile | null;
  log: { warn: (obj: unknown, msg: string) => void };
}): Promise<TutorAdaptationProfile> {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (token) {
    try {
      const res = await fetch(
        `${BRAIN_SVC_URL}/api/brain/${args.learnerId}/tutor-adaptation/${args.tutorSlug}`,
        { headers: { "X-Service-Token": token }, signal: AbortSignal.timeout(3000) },
      );
      if (res.ok) {
        const data = (await res.json()) as TutorAdaptationProfile;
        if (data && data.renderProfile && data.difficultyBand) return data;
      }
    } catch (err) {
      args.log.warn({ event: "lesson_shell.adaptation_degraded", err }, "brain-svc adaptation unavailable; using deterministic fallback");
    }
  }
  return deriveAdaptationProfile({
    learnerTenantId: args.tenantId,
    tutorSlug: args.tutorSlug,
    brain: args.brainRow as never,
    baseline: args.baseline,
    gradeLevel: args.gradeLevel,
    supportProfile: args.supportProfile ?? null,
  });
}

function publishShellCoview(learnerId: string, event: "created" | "updated" | "completed", snapshot: Record<string, unknown>): void {
  void (async () => {
    try {
      const bus = await getRealtimeBus();
      await bus.publish(busSubjects.sessionCoview(learnerId), {
        type: `session.${event}`,
        learnerId,
        session: snapshot,
        at: new Date().toISOString(),
      });
    } catch {
      /* best-effort */
    }
  })();
}

/**
 * Best-effort engagement logging (hints, breaks, read-alouds, chat, …).
 * NOT for anything a downstream consumer resolves as a receipt: the answer
 * route's attempt / verdict / scaffold / stage / adjust rows are correctness
 * data and go through `recordShellEventStrict` inside the answer transaction
 * (C04, lib/lesson-shell-answer-persistence.ts) — never through here.
 */
const RESUME_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The most skill ids a reserve fill may ask prepare to assume mastered (the filler sends one: the current objective). */
const RESERVE_ASSUME_MASTERED_MAX = 4;
/** CC9: how far ahead a reserve fill may resolve its target (`reserveOn`). */
const RESERVE_ON_MAX_DAYS_AHEAD = 45;

/**
 * teaching-runtime/v1 (request 5): why a requested session cannot be resumed.
 * Another learner's session reads exactly like an unknown id (`not_found`),
 * so the refusal never confirms that someone else's session exists.
 */
async function resumeMissReason(
  db: any,
  input: { sessionId: string; learnerId: string; tutorSku: string; mode: string },
): Promise<ResumeUnavailableReason> {
  if (!RESUME_ID_RE.test(input.sessionId)) return "not_found";
  const [r] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, input.sessionId)).limit(1);
  if (!r || r.learnerId !== input.learnerId) return "not_found";
  const s = shellOf(r);
  if (!s) return "not_found";
  if (r.tutorSku !== input.tutorSku) return "different_tutor";
  if (r.status === "COMPLETED" || s.state.completedAt) return "completed";
  if (r.status !== "CONTENT_READY" && r.status !== "IN_PROGRESS") return "ended";
  if (s.mode !== input.mode) return "different_mode";
  return "expired";
}

export async function logShellEvent(
  db: any,
  args: {
    sessionId: string; tenantId: string; learnerId: string; tutorSlug: string;
    eventType: string; stepId?: string | null; payload?: Record<string, unknown>; clientEventId?: string | null;
  },
): Promise<void> {
  try {
    await db
      .insert(lessonShellEvents)
      .values({
        lessonSessionId: args.sessionId,
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        tutorSlug: args.tutorSlug,
        eventType: args.eventType,
        stepId: args.stepId ?? null,
        payload: args.payload ?? {},
        clientEventId: args.clientEventId ?? null,
      })
      .onConflictDoNothing();
  } catch {
    // The event log is observability, not correctness — never fail the learner.
  }
}

export function shellOf(row: { sessionData: unknown }): ShellSessionData["lessonShell"] | null {
  const data = row.sessionData as ShellSessionData | null;
  return data?.lessonShell ?? null;
}

export async function saveShell(db: any, sessionId: string, row: { sessionData: unknown }, shell: ShellSessionData["lessonShell"], extra?: Record<string, unknown>): Promise<void> {
  await db
    .update(lessonSessions)
    .set({
      sessionData: { ...((row.sessionData as Record<string, unknown>) ?? {}), lessonShell: shell },
      ...(extra ?? {}),
    })
    .where(eq(lessonSessions.id, sessionId));
}

/** The session row as every shell writer sees it under the row lock. */
interface LockedSessionRow {
  id: string;
  learnerId: string;
  status: string;
  sessionData: unknown;
  contentHash?: string | null;
  /** The serve's provenance, incl. `languageContext` (read by K-T3 answer locale). */
  qualityGateResult?: unknown;
}

/**
 * C04 (fix 2): EVERY writer of `session_data.lessonShell` — answer, support
 * event, response method, pause, resume, completion claim — runs inside one
 * transaction and re-reads the row under `SELECT … FOR UPDATE` BEFORE it
 * computes the new shell. A writer that read the row unlocked and wrote the
 * whole blob back could carry a stale copy over an answer that committed in
 * between (the attempt row and its verdict receipt survived while the state
 * forgot the attempt: the learner was stuck on 409 step_out_of_order and the
 * next key recorded a second independent attempt). Under the lock the
 * read-modify-write is serialized against the answer commit, so state and
 * receipt stay one record. `fn` receives the locked row (null when it is
 * gone) and its shell (null when the row is not a lesson-shell session);
 * whatever `fn` returns is the transaction's result.
 */
export async function withLockedShell<T>(
  db: any,
  sessionId: string,
  fn: (tx: any, locked: LockedSessionRow | null, shell: ShellSessionData["lessonShell"] | null) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx: any) => {
    const [locked] = await tx.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId)).for("update");
    return fn(tx, (locked as LockedSessionRow | undefined) ?? null, locked ? shellOf(locked) : null);
  });
}

/** Record worked-example exposure before returning the bound script. */
export async function applyExpandedExplanationExposure(
  db: any,
  sessionId: string,
  expanded: ExpandedExplainerDescriptor,
  focusStepId: string | null = null,
): Promise<boolean> {
  const narrated = expanded.narratedStepIds ?? [];
  if (expanded.status !== "ready" || narrated.length === 0) return true;
  return withLockedShell(db, sessionId, async (tx, locked, current) => {
    if (!locked || !current || locked.contentHash !== expanded.contentHash || !expanded.explainerId) return false;
    const stamped = await tx
      .update(lessonSessionExplanationRequests)
      .set({ exposureAppliedAt: new Date() })
      .where(and(
        eq(lessonSessionExplanationRequests.lessonSessionId, sessionId),
        eq(lessonSessionExplanationRequests.purpose, expanded.purpose),
        eq(lessonSessionExplanationRequests.focusStepId, focusStepId ?? ""),
        eq(lessonSessionExplanationRequests.assetId, expanded.explainerId),
        eq(lessonSessionExplanationRequests.lessonContentHash, expanded.contentHash),
      ))
      .returning({ id: lessonSessionExplanationRequests.id });
    if (stamped.length === 0) return false;

    const ledger = current.state.adaptive ?? { planVersion: 0, exposedItemIds: [], items: {}, reteachesInSession: 0, lastAction: null };
    const exposedItemIds = [...new Set([...ledger.exposedItemIds, ...narrated])];
    if (exposedItemIds.length !== ledger.exposedItemIds.length) {
      await saveShell(tx, sessionId, locked, { ...current, state: { ...current.state, adaptive: { ...ledger, exposedItemIds } } });
    }
    return true;
  });
}

async function readWelcomeExplainer(
  db: any,
  input: {
    lessonSessionId: string;
    tenantId: string;
    learnerId: string;
    visualsFirst: boolean;
    pacingSupport: boolean;
  },
): Promise<LessonExplainerDescriptor | null> {
  const preview = await getExplainerForSession(db, input);
  if (preview?.status !== "ready") return preview;
  const readyPreview = { ...preview, ...(await renderInfoFor(db, {
    lessonSessionId: input.lessonSessionId, assetId: preview.explainerId, tenantId: input.tenantId, request: false,
  })) };
  const preference = await readExplainerPresentationPreference(db, input).catch(() => undefined);
  try {
    const overview = await getExpandedExplanation(db, { ...input, purpose: "preview", focusStepId: null, offerOnly: true });
    return lessonExplainerOffer(readyPreview, overview, { ...input, preference });
  } catch (err) {
    learningRouteLog.logger.warn({ event: "lesson_overview.fetch_failed", err }, "overview unavailable on read");
    return lessonExplainerOffer(readyPreview, null, { ...input, preference });
  }
}

const LOOSE = { type: "object", additionalProperties: true } as const;

/**
 * IX03: the session summary on the child's OWN read (the completion
 * response and both summary reads, where the LEARNER role is the "family"
 * audience) has no `templateId`: a generated lesson's id is
 * `gen-<tutor>-<skill>-g<gradeTarget>-d<deliveryLevel>`, the child's grade
 * target and delivery level. The stored summary and adult audiences keep it
 * (the parent session review's provenance row). Never mutates `summary`.
 */
function summaryForReader<T>(summary: T, self: boolean): T {
  if (!self || summary === null || typeof summary !== "object" || Array.isArray(summary)) return summary;
  const { templateId: _templateId, governedCompletion: _governedCompletion, ...rest } = summary as Record<string, unknown>;
  return rest as T;
}

/**
 * Red-team G02: ONE bound for the learner's homework task text, applied at
 * intake persistence, confirmation AND stage resolution. The pre-fix chain
 * (persist 4000 → confirm 400 → stage 300) silently discarded an essential
 * condition after character 300 of a long word problem. A task the bound
 * cannot hold is a segmentation problem, never a silent truncation.
 */
export const HOMEWORK_TASK_TEXT_MAX = 4000;

/** D2: the bound on one month of the summaries list. */
export const SUMMARY_MONTH_BOUND = 500;

/**
 * D2: a `month` query value as a UTC window (`start` in, `end` — the next
 * month's first instant — out), or null when it is not a real `YYYY-MM`.
 */
export function parseSummaryMonth(value: unknown): { key: string; start: Date; end: Date } | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const monthIndex = Number(value.slice(5, 7)) - 1;
  return { key: value, start: new Date(Date.UTC(year, monthIndex, 1)), end: new Date(Date.UTC(year, monthIndex + 1, 1)) };
}

function wholeLearnerSessionLocale(lesson: unknown, qualityGateResult?: unknown): string | null {
  const fromLesson =
    lesson &&
    typeof lesson === "object" &&
    "languages" in lesson &&
    (lesson as Record<string, unknown>).languages &&
    typeof ((lesson as Record<string, unknown>).languages as Record<string, unknown>).instructionLanguage === "string"
      ? (((lesson as Record<string, unknown>).languages as Record<string, unknown>).instructionLanguage as string).trim()
      : "";
  if (fromLesson) return fromLesson;
  const fromGate =
    qualityGateResult &&
    typeof qualityGateResult === "object" &&
    "languageContext" in qualityGateResult &&
    (qualityGateResult as Record<string, unknown>).languageContext &&
    typeof ((qualityGateResult as Record<string, unknown>).languageContext as Record<string, unknown>).instructionLanguage === "string"
      ? (((qualityGateResult as Record<string, unknown>).languageContext as Record<string, unknown>).instructionLanguage as string).trim()
      : "";
  if (fromGate) return fromGate;
  return answerNumeralLocale(lesson, qualityGateResult).answerLocale ?? null;
}

/**
 * Whether a readiness projection under `scriptModeNow` (readinessScriptMode,
 * the configured mode) describes generated-only serving for this tenant:
 * llm_required, or the test bridge for a bridge tenant without the authored
 * fallback (Phase A). A paused bridge resolves to authored_only for the tenant
 * and reads false; the pause block of each projection covers it.
 */
function readinessGeneratedOnly(scriptModeNow: LessonScriptMode, tenantId: string | null | undefined): boolean {
  if (scriptModeNow === "llm_required") return true;
  return scriptModeNow === "llm_test_bridge" && servesGeneratedLessonsOnly(effectiveLessonScriptModeForTenant(tenantId));
}

/**
 * Owner direction 2026-12-03: as a learner completes a lesson, the system
 * generates another for that subject. Queues one background reserve fill per
 * completed session (deduplicated by session id, so a replayed completion
 * asks once) where this tenant's lessons are generated-only. The filler still
 * refuses a pause, the discovery hold and a subject the learner is no longer
 * entitled to, and does nothing when the reserve is already at its target.
 */
export function requestCompletionReserveRefill(
  app: FastifyInstance,
  db: any,
  row: { id: string; tenantId: string | null; learnerId: string; status: string | null; sessionData: unknown } | undefined,
): boolean {
  if (!row || row.status !== "COMPLETED" || !row.tenantId) return false;
  const tutorSlug = (row.sessionData as { lessonShell?: { tutorSlug?: unknown } } | null)?.lessonShell?.tutorSlug;
  if (typeof tutorSlug !== "string" || !tutorSlug) return false;
  if (!backgroundRefillEnabled()) return false;
  if (!servesGeneratedLessonsOnly(effectiveLessonScriptModeForTenant(row.tenantId))) return false;
  const queued = requestReserveFill(app, db, {
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    tutorSlugs: [tutorSlug],
    trigger: "completion",
    studio: false,
    dedupeKey: `completion:${row.id}`,
  });
  return queued > 0;
}

export function registerLessonShellRoutes(app: FastifyInstance, db: any) {
  // abc-design §A: banked itemRef steps get their learner-visible payload
  // from the approved bank row at serve time (answer_key never leaves it).
  const hydrate = async (lesson: Lesson): Promise<Lesson> => {
    const cloned: Lesson = {
      ...lesson,
      steps: lesson.steps.map((s) => (s.domainTask ? { ...s, domainTask: { ...s.domainTask } } : s)),
    };
    await hydrateDomainItemPayloads(db, cloned);
    return cloned;
  };
  /**
   * The stored lesson a resume or replay serves, checked against the pin
   * recorded at prepare. A session without a pin is served as stored. A
   * segment that is no longer a valid, owned teaching-segment/v1 is left
   * off so the step renders its authored copy; a stored studio that
   * differs from the pinned one is served and reported. Evidence already
   * saved is untouched either way.
   */
  const storedLessonFor = (
    shell: { lesson: Lesson; servedContentPin?: unknown; teachingSegmentText?: unknown; templateId?: string },
    log: { warn: (obj: Record<string, unknown>, msg: string) => void },
    path: "replay" | "resume" | "reuse",
  ): Lesson => {
    // Storage does not keep key order; put each studio back in the form it
    // was composed in before it is validated or served.
    const stored = withStoredTeachingSegmentText(shell.lesson, shell.teachingSegmentText ?? null);
    const check = verifyServedContentPin(stored, shell.servedContentPin ?? null);
    if (!check.ok) {
      log.warn(
        { event: "lesson_shell.served_content_pin_mismatch", path, reason: check.reason, stepId: check.stepId, templateId: shell.templateId ?? null },
        "stored lesson does not match the content pinned at prepare",
      );
    }
    return withoutInvalidTeaching(stored);
  };
  /**
   * The teaching wire for a stored session: the saved studio cursor is
   * returned only while it still belongs to the studio being served. A
   * step whose stored studio was left off this serve gives up its cursor.
   */
  const teachingWireForStored = (shell: { lesson: Lesson; state: LessonShellState; teachingSegmentText?: unknown }) => {
    const served = withoutInvalidTeaching(withStoredTeachingSegmentText(shell.lesson, shell.teachingSegmentText ?? null));
    const servedStudios = new Set(served.steps.filter((step) => step.teaching).map((step) => step.id));
    const withheld = new Set(shell.lesson.steps.filter((step) => step.teaching && !servedStudios.has(step.id)).map((step) => step.id));
    return teachingWireForLesson(shell.state, served, { withheldStudioStepIds: withheld });
  };

  // ---- Tutor registry (backend-authoritative shell metadata) --------------
  app.get("/api/learning/lesson-shell/tutors", {
    schema: {
      tags: ["LessonShell"],
      operationId: "listLessonShellTutors",
      summary:
        "List the 14 tutor shell definitions (+ homework mode); with ?learnerId= each tutor carries its per-learner readiness",
      querystring: {
        type: "object",
        properties: { learnerId: { type: "string" }, clientCapabilities: { type: "string" } },
      },
      response: { 200: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, clientCapabilities: clientCapabilitiesRaw } = (request.query ?? {}) as {
      learnerId?: string;
      clientCapabilities?: string;
    };
    const base = { tutors: listTutorShells(), homework: HOMEWORK_SHELL };
    if (!learnerId) return base;

    let tutorsClientCapabilities: ReturnType<typeof capabilitiesOrNull> = null;
    if (typeof clientCapabilitiesRaw === "string" && clientCapabilitiesRaw.trim().length > 0) {
      let decoded: unknown;
      try {
        decoded = JSON.parse(clientCapabilitiesRaw);
      } catch {
        return reply.code(400).send({ error: "invalid_client_capabilities", code: "invalid_client_capabilities" });
      }
      const capParse = clientCapabilitiesSchema.safeParse(decoded);
      if (!capParse.success) {
        return reply.code(400).send({ error: "invalid_client_capabilities", code: "invalid_client_capabilities", issues: capParse.error.issues });
      }
      tutorsClientCapabilities = capabilitiesOrNull(capParse.data);
    }

    // IX01 item 5 (BX03/BX05): per-tutor readiness for the hub. A PROJECTION
    // from the learner's placement bands, the authored catalogue and the
    // generation mode — the same semantics the coverage matrix measures for
    // a fresh walk — not a served-lesson guarantee (prepare stays the
    // authority and may still refuse with its own typed states).
    //   ready          — an authored template in the learner's band teaches
    //                    the subject's projected next target;
    //   practice_only  — in-band templates exist but none binds the target;
    //   preparing      — nothing in band, but the generation pipeline is on
    //                    (llm modes) and can produce the cell;
    //   none           — nothing in band and generation is off.
    const access = await requireLearnerAccess(request, reply, db, learnerId, "read");
    if (!access) return;
    const release = await readDiscoveryRelease(db, access.tenantId, learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    const self = access.relationship === "self";
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learnerRow) return reply.status(404).send({ error: "Unknown learner" });
    const storedAlignment = (learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>;
    // CR-E: readiness describes what /prepare serves under the CONFIGURED
    // mode. A pause holds generation off (lessonScriptMode() then reads
    // authored_only), but a paused llm_required deployment does not serve
    // authored inventory, so it is not projected as if it did; the
    // `lessonServing: paused` block below tells the hub lessons are paused.
    const scriptModeNow = readinessScriptMode();
    // Generated-lesson reserve on the hub: under llm_required, and under the
    // bridge for a bridge tenant served generated lessons only (Phase A, no
    // authored fallback), a tutor is startable when its fresh path is healthy
    // or a reserve lesson is ready, and an empty reserve is filled. A paused
    // bridge reads authored_only here and is left to the pause block below.
    const reserveServingNow = readinessGeneratedOnly(scriptModeNow, access.tenantId);
    // studio-practice/v1: the same tenant verdict /prepare reads, so a grade
    // the serve fills with practice lessons is not listed as unavailable.
    const studioPracticeNow = await studioPracticeLessonsEnabledForTenant(db, access.tenantId);
    const now = new Date();

    // B01 (F02): the projection's inputs are the learner's REAL state — the
    // same canonical mastery evidence /prepare plans with (never an empty
    // set), the teach gate, the baseline, per-tutor entitlement and the
    // durable preparation records. One decision function
    // (decideLessonReadiness) turns them into the per-tutor verdict for BOTH
    // this projection and /prepare's empty-cell ordering.
    const [tutorsBrainRow] = await db
      .select({
        approvalStatus: brainStates.approvalStatus,
        activeAccommodations: brainStates.activeAccommodations,
        id: brainStates.id,
        version: brainStates.version,
        learningProfileRevisionId: brainStates.learningProfileRevisionId,
      })
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .orderBy(desc(brainStates.version))
      .limit(1);
    // K12-7 (trace drift D-3 / D-4): the SAME typed governing-profile lookup
    // /prepare runs before it plans. Two of its outcomes change what the
    // serve does, so the projection reads them too:
    //   - `authority_withdrawn` (consent withdrawn/expired, guardian asked
    //     for changes): /prepare answers `missing_brain` and creates no
    //     session, so the hub may not offer the lesson — it is locked with
    //     `consent_required`, the gate the family has to reopen;
    //   - `approved`: the revision's per-subject academicPlacements are laid
    //     over the delivery levels exactly as the planner lays them, so the
    //     hub's band and next lesson are the ones the serve will plan.
    // A failed read (`temporarily_unavailable`) keeps the projection on the
    // stored alignment: /prepare answers a retryable 503 there, and the hub
    // must not invent a lock or a placement from a read it could not make.
    const tutorsProfileLookup = await lookupGoverningProfile(db, { tenantId: access.tenantId, learnerId });
    const governedPlacementsNow =
      tutorsProfileLookup.status === "approved"
        ? ((tutorsProfileLookup.revision.academicPlacements ?? null) as Parameters<typeof alignmentWithGovernedPlacements>[1])
        : null;
    const consentReady =
      tutorsProfileLookup.status !== "authority_withdrawn" &&
      Boolean(
        tutorsBrainRow &&
          (!tutorsBrainRow.approvalStatus ||
            tutorsBrainRow.approvalStatus === "approved" ||
            tutorsBrainRow.approvalStatus === "amended"),
      );
    const tutorsAccessibilityPrefs = tutorsClientCapabilities
      ? await readLearnerAccessibilityPrefs(db, learnerId, learningRouteLog.logger)
      : null;
    const tutorsExplainerPlanned = tutorsClientCapabilities
      ? await lessonExplainersEnabledForTenant(db, access.tenantId)
      : false;
    const governedLookupForTutors = (
      tutorsProfileLookup.status === "approved" ? tutorsProfileLookup : { status: "none_on_file" }
    ) as Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;
    const tutorsBrainAccommodations = ((tutorsBrainRow?.activeAccommodations as string[] | undefined) ?? []);
    const [tutorsProfileRow] = await db
      .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
      .from(learnerProfiles)
      .where(eq(learnerProfiles.learnerId, learnerId));
    const baselineCompleted = Boolean(release.active_revision_id || tutorsProfileRow?.baselineCompletedAt);
    // Onboarding decision 5: the SAME baseline-gate verdict /prepare serves
    // by (the projection only reads it; /prepare writes the marker), so the
    // hub never says "baseline required" for a learner /prepare would teach.
    const tutorsBaselineGate = baselineCompleted
      ? null
      : decideBaselineGate({
          mode: "lesson",
          baselineCompleted,
          enrolledGrade: learnerRow.gradeLevel ?? null,
          coverage: await fetchBaselineBankCoverage(learnerRow.gradeLevel ?? null),
          existingMarker: readPlacementDeferralMarker(storedAlignment),
          now,
        });
    const placementDeferredNow = tutorsBaselineGate?.kind === "placement_deferred" ? tutorsBaselineGate.marker : null;
    const alignment = placementDeferredNow ? placementFreeAlignment(storedAlignment, placementDeferredNow) : storedAlignment;
    const evidenceBySku = await loadEvidenceByTutorSku(db, learnerId, now);
    const preparationRows = await loadPreparationRequests(db, learnerId);
    const callerRole = (request as any).auth?.role;
    const allowUngated = String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";
    const gradeTargetNow =
      (typeof alignment.grade_band === "string" && alignment.grade_band) ||
      learnerRow.gradeLevel ||
      null;

    // Generated-lesson reserve: under llm_required a tutor is startable now
    // when its fresh path is healthy OR a reserve lesson is ready for the
    // learner's current profile revision. Adults also see the depth.
    const reserveByTutor =
      reserveServingNow
        ? await reserveDepthByTutor(db, {
            tenantId: access.tenantId,
            learnerId,
            profileRevision: reserveProfileRevision({
              approvedRevisionId: tutorsProfileLookup.status === "approved" ? tutorsProfileLookup.revision.id : null,
              brain: tutorsBrainRow ?? null,
              confirmedSupports:
                tutorsProfileLookup.status === "approved" || tutorsProfileLookup.status === "none_on_file"
                  ? tutorsProfileLookup.confirmedSupports
                  : undefined,
            }),
          }).catch(() => new Map<string, { readyDays: number; oldestCreatedAt: string | null; nextLessonTitle: string | null }>())
        : new Map<string, { readyDays: number; oldestCreatedAt: string | null; nextLessonTitle: string | null }>();
    const firstFillTutors: Array<{ slug: string; worked: boolean }> = [];
    const readinessByTutor: Record<
      string,
      {
        readiness: "ready" | "practice_only" | "preparing" | "none";
        nextLessonTitle: string | null;
        deliveryBand: string | null;
        readinessV2: ReadinessV2 & { reserve?: { readyDays: number; oldestCreatedAt: string | null } };
      }
    > = {};
    await Promise.all(
      listTutorShells().map(async (shellDef) => {
        const slug = shellDef.slug as TutorKey;
        const sku = TUTOR_KEY_TO_SKU[slug];
        const evidence = evidenceBySku.get(sku) ?? {
          masteredSkillIds: new Set<string>(),
          recentSkillIds: new Set<string>(),
          hasEvidence: false,
          fingerprint: null,
        };
        // Entitlement: the same server-side resolution /prepare gates with.
        // quota_exhausted is still entitled (a usage window, not a lock);
        // a read failure never hides the tutor.
        let entitlement: "entitled" | "not_entitled" = "entitled";
        if (callerRole !== "service" && !allowUngated) {
          const subjectId = getSubjectsForTutor(slug)[0] ?? null;
          if (subjectId) {
            try {
              const { access: a } = await resolveSessionAccess(db, {
                learnerId,
                tenantId: access.tenantId,
                tutorKey: slug,
                subjectId,
                requestedAt: now,
              });
              if (!a.allowed && a.denialReason !== "quota_exhausted") entitlement = "not_entitled";
            } catch (err) {
              learningRouteLog.logger.warn(
                { event: "lesson_shell.readiness_entitlement_unreadable", tutorSlug: slug, err },
                "entitlement unreadable for readiness projection; reported as entitled",
              );
            }
          }
        }
        let servingDecision: { cellState: "supported" | "evaluated-limited" | "unsupported" } | null = null;
        if (gradeTargetNow) {
          try {
            const cell = servingCellFor({
              subject: shellDef.subject,
              targetGrade: gradeTargetNow,
              servedLocale: "en",
              curriculumFramework: null,
            });
            servingDecision = { cellState: cell.cellState };
          } catch {
            servingDecision = null;
          }
        }
        const baseInput = {
          tutorSlug: slug,
          subject: shellDef.subject,
          // D-3: the band is resolved from the alignment the planner uses —
          // stored levels with the governed placements laid over them. The
          // placement probe below keeps reading the STORED statuses, as
          // /prepare does.
          learner: {
            gradeLevel: learnerRow.gradeLevel ?? null,
            curriculumAlignment: alignmentWithGovernedPlacements(alignment, governedPlacementsNow) as Record<string, unknown>,
          },
          masteredSkillIds: evidence.masteredSkillIds,
          // The rotation /prepare's planner applies to the same sessions.
          recentSkillIds: evidence.recentSkillIds,
          hasEvidence: evidence.hasEvidence,
          evidenceFingerprint: evidence.fingerprint,
          scriptMode: scriptModeNow,
          generatedOnly: reserveServingNow,
          studioPracticeLessons: studioPracticeNow,
          servingDecision,
          entitlement,
          baselineCompleted,
          placementDeferred: placementDeferredNow !== null,
          consentReady,
          certifiedAvailable: null,
          preparation: null,
          // BX02 item 5: an unmeasured subject's first serve IS the placement
          // probe, so the projection mirrors /prepare's probe path instead of
          // claiming unavailable for a cell the serve authority would teach.
          placementProbe: placementProbeFor(
            alignment,
            canonicalSubjectKey(shellDef.subject) ?? shellDef.subject,
            "lesson",
          ),
          now,
        } as const;
        // The preparation record is keyed by the projected objective, which
        // the decision itself computes — resolve the objective first, then
        // decide again with the matching durable record.
        const firstPass = decideLessonReadiness(baseInput);
        let supportNotReady = false;
        if (tutorsClientCapabilities && tutorsProfileLookup.status !== "authority_withdrawn" && tutorsBrainRow) {
          const tutorSupports = resolveSessionSupports({
            lookup: governedLookupForTutors,
            tutorSlug: slug,
            skillCode: firstPass.readinessV2.objective?.id ?? null,
            activeAccommodations: tutorsBrainAccommodations,
            accessPlan: null,
            prefs: tutorsAccessibilityPrefs,
          });
          const tutorRenderProf = enforceRequiredRenderFlags(standardRenderProfile(), tutorSupports.supports);
          const tutorDescribedVariant =
            Boolean((tutorsAccessibilityPrefs as { audioFirst?: unknown } | null)?.audioFirst) ||
            requiredKeysOf(tutorSupports).includes("audio_description");
          const supportReadiness = reevaluateReadiness({
            supports: tutorSupports.supports,
            renderProfile: tutorRenderProf,
            explainerServed: tutorsExplainerPlanned,
            describedVariant: tutorDescribedVariant,
            clientCapabilities: tutorsClientCapabilities,
            adultAttestations: [],
          });
          supportNotReady = supportReadiness.status === "blocked_recoverable";
        }
        const preparation = preparationFor(
          preparationRows,
          slug,
          firstPass.readinessV2.objective?.id ?? null,
        );
        const decision =
          preparation || supportNotReady
            ? decideLessonReadiness({ ...baseInput, preparation, supportNotReady })
            : firstPass;
        // IX03: the child's own read carries no band (the frozen field is
        // nullable); the parent's hub keeps the child's delivery level.
        let readinessV2: ReadinessV2 & { reserve?: { readyDays: number; oldestCreatedAt: string | null } } = decision.readinessV2;
        let legacyReadiness = decision.readiness;
        if (reserveServingNow) {
          const reserve = reserveByTutor.get(slug) ?? null;
          const reserveReady = Boolean(reserve && reserve.readyDays > 0);
          if (readinessV2.state === "ready" && !reserveReady && !freshGenerationHealthy(slug)) {
            // Fresh generation is failing and nothing is ready ahead: not startable now.
            readinessV2 = { ...readinessV2, state: "preparing" };
            legacyReadiness = "preparing";
          }
          if (!self) readinessV2 = { ...readinessV2, reserve: { readyDays: reserve?.readyDays ?? 0, oldestCreatedAt: reserve?.oldestCreatedAt ?? null } };
          if (!reserveReady && decision.readinessV2.state === "ready" && entitlement === "entitled") firstFillTutors.push({ slug, worked: evidence.hasEvidence });
        }
        readinessByTutor[slug] = {
          readiness: legacyReadiness,
          nextLessonTitle: decision.nextLessonTitle,
          deliveryBand: self ? null : decision.deliveryBand,
          readinessV2,
        };
      }),
    );
    // C10: a paused deployment refuses fresh lessons. Say so here, so a hub
    // can show "lessons are paused" instead of offering a lesson /prepare
    // will refuse with the same code. Absent whenever lessons are being
    // served. (CR-E: the per-tutor readiness above is projected under the
    // configured mode, so a paused llm_required hub shows generated-lesson
    // readiness, never authored inventory.)
    const tutorsLessonServing = lessonServingDecision();
    // The hub's lazy first fill (a learner just released from discovery, or
    // newly enrolled, has no reserve yet): a background fill, never awaited.
    if (
      firstFillTutors.length &&
      (tutorsLessonServing.state === "llm_required" || (tutorsLessonServing.state === "llm_test_bridge" && reserveServingNow)) &&
      backgroundRefillEnabled()
    ) {
      // Subjects the learner already works in first; at most three per read.
      const ordered = [...firstFillTutors].sort((a, b) => Number(b.worked) - Number(a.worked)).map((t) => t.slug);
      requestReserveFill(app, db, { tenantId: access.tenantId, learnerId, tutorSlugs: ordered.slice(0, 3), trigger: "hub_first_fill", studio: true });
    }
    return {
      ...base,
      learnerId,
      readiness: readinessByTutor,
      ...(tutorsLessonServing.state === "paused"
        ? { lessonServing: { state: "paused" as const, code: LESSON_GENERATION_PAUSED_CODE, retryable: true } }
        : {}),
    };
  });

  // ---- Preparation request (B01) -------------------------------------------
  // "Preparing" is only honest when a durable record stands behind it. This
  // route creates that record, idempotently per (learner, tutor, objective,
  // version): a repeat request returns the SAME row. When nothing can
  // fulfil a request (authored_only with no inventory), it refuses with a
  // typed 409 instead of parking the learner behind a spinner forever.
  app.post("/api/learning/lesson-shell/prepare-request", {
    schema: {
      tags: ["LessonShell"],
      operationId: "requestLessonShellPreparation",
      summary: "Create (idempotently) the durable preparation record behind a 'preparing' readiness state",
      body: {
        type: "object",
        required: ["learnerId", "tutorSlug"],
        additionalProperties: false,
        properties: {
          learnerId: { type: "string" },
          tutorSlug: { type: "string" },
        },
      },
      response: { 200: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, tutorSlug } = request.body as { learnerId: string; tutorSlug: string };
    if (!isTutorKey(tutorSlug)) {
      return reply.code(404).send({ error: "Unknown tutor", tutorSlug });
    }
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const release = await readDiscoveryRelease(db, access.tenantId, learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learnerRow) return reply.status(404).send({ error: "Unknown learner" });
    const shellDef = getTutorShell(tutorSlug)!;
    const now = new Date();
    const evidence = (await loadEvidenceByTutorSku(db, learnerId, now)).get(TUTOR_KEY_TO_SKU[tutorSlug]) ?? {
      masteredSkillIds: new Set<string>(),
      recentSkillIds: new Set<string>(),
      hasEvidence: false,
      fingerprint: null,
    };
    // CR-E: the same configured-mode reading the /tutors projection uses, so
    // a request made during a pause is judged against generated-lesson
    // serving, not against authored inventory the deployment does not serve.
    const preparationScriptMode = readinessScriptMode();
    const preparationGeneratedOnly = readinessGeneratedOnly(preparationScriptMode, access.tenantId);
    const preparationPaused = lessonServingDecision().state === "paused";
    const decision = decideLessonReadiness({
      tutorSlug,
      subject: shellDef.subject,
      learner: {
        gradeLevel: learnerRow.gradeLevel ?? null,
        curriculumAlignment: (learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>,
      },
      masteredSkillIds: evidence.masteredSkillIds,
      recentSkillIds: evidence.recentSkillIds,
      hasEvidence: evidence.hasEvidence,
      evidenceFingerprint: evidence.fingerprint,
      scriptMode: preparationScriptMode,
      generatedOnly: preparationGeneratedOnly,
      servingDecision: null,
      entitlement: "entitled",
      baselineCompleted: true,
      consentReady: true,
      certifiedAvailable: null,
      preparation: null,
      now,
    });
    // Nothing will ever fulfil a request this configuration cannot serve:
    // say so rather than recording a job that cannot finish. Under
    // llm_required that is a cell with nothing to generate FOR (CR-E).
    if (decision.readinessV2.inventory === "none") {
      return reply.code(409).send({
        error: "nothing can prepare this cell in the current configuration",
        code: "preparation_unavailable",
        reasons: decision.readinessV2.reasons,
      });
    }
    const objectiveId = decision.readinessV2.objective?.id ?? "";
    // A cell that is already servable needs no job: the record is created
    // (so "tell me when it's ready" subscribers have an anchor) but born
    // fulfilled.
    // CR-E: while lessons are paused nothing is servable, so the record is
    // not born fulfilled; the first serve after the pause fulfils it.
    const initialStatus = decision.readinessV2.state === "ready" && !preparationPaused ? "ready" : "requested";
    const [row] = await db
      .insert(lessonPreparationRequests)
      .values({
        tenantId: access.tenantId,
        learnerId,
        tutorSlug,
        objectiveId,
        objectiveVersion: "",
        status: initialStatus,
        requestedBy: (request as any).auth?.sub ?? null,
      })
      .onConflictDoUpdate({
        target: [
          lessonPreparationRequests.learnerId,
          lessonPreparationRequests.tutorSlug,
          lessonPreparationRequests.objectiveId,
          lessonPreparationRequests.objectiveVersion,
        ],
        set: { updatedAt: now },
      })
      .returning();
    const preparation = {
      requestId: row.id,
      status: row.status,
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    };
    return {
      preparation,
      readinessV2: preparation
        ? decideLessonReadiness({
            tutorSlug,
            subject: shellDef.subject,
            learner: {
              gradeLevel: learnerRow.gradeLevel ?? null,
              curriculumAlignment: (learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>,
            },
            masteredSkillIds: evidence.masteredSkillIds,
            recentSkillIds: evidence.recentSkillIds,
            hasEvidence: evidence.hasEvidence,
            evidenceFingerprint: evidence.fingerprint,
            scriptMode: preparationScriptMode,
            generatedOnly: preparationGeneratedOnly,
            servingDecision: null,
            entitlement: "entitled",
            baselineCompleted: true,
            consentReady: true,
            certifiedAvailable: null,
            preparation: preparation as never,
            now,
          }).readinessV2
        : null,
    };
  });

  // ---- Homework intake (deterministic v1 subject detection) --------------
  app.post("/api/learning/lesson-shell/homework/intake", {
    schema: {
      tags: ["LessonShell"],
      operationId: "lessonShellHomeworkIntake",
      summary: "Detect the homework subject and route to the subject tutor's shell in homework mode",
      body: {
        type: "object",
        required: ["learnerId"],
        additionalProperties: true,
        properties: {
          learnerId: { type: "string" },
          subject: { type: "string" },
          text: { type: "string" },
        },
      },
      response: { 200: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, subject, text } = request.body as { learnerId: string; subject?: string; text?: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const release = await readDiscoveryRelease(db, access.tenantId, learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    const detection = detectHomeworkTutor({ subject: subject ?? null, text: text ?? null });
    const shell = getTutorShell(detection.tutorSlug)!;
    // Red-team HW-01: persist the learner's ACTUAL typed question, not only
    // the detected subject. Sanitized (control chars stripped) and bounded;
    // stored in its own column as untrusted task CONTENT, never merged into
    // the routing/policy fields of objectiveGuess.
    const taskText = typeof text === "string"
      ? text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, HOMEWORK_TASK_TEXT_MAX) || null
      : null;
    // D05: the intake is PERSISTED as pending — no objective binds until the
    // learner confirms it below (confirm/reject).
    const [intake] = await db
      .insert(homeworkIntakes)
      .values({
        tenantId: access.tenantId,
        learnerId,
        detectedSubject: detection.detectedSubject,
        tutorSlug: detection.tutorSlug,
        taskText,
        objectiveGuess: {
          subject: detection.detectedSubject,
          tutorSlug: detection.tutorSlug,
          domainKey: detection.domainKey,
          confidence: detection.confidence,
          needsSubjectConfirmation: detection.needsSubjectConfirmation,
        },
        // Confidence is a label in the detector ("low"|"medium"|"high"|…);
        // the column is numeric — non-numeric labels persist as NULL and
        // travel verbatim in objectiveGuess.confidence for the client.
        confidence: typeof detection.confidence === "number" ? String(detection.confidence) : null,
        status: "pending",
      })
      .returning();
    await logShellEvent(db, {
      sessionId: "00000000-0000-0000-0000-000000000000",
      tenantId: access.tenantId,
      learnerId,
      tutorSlug: detection.tutorSlug,
      eventType: "chat_message",
      payload: {
        kind: "homework_intake",
        intakeId: intake.id,
        detectedSubject: detection.detectedSubject,
        domainKey: detection.domainKey,
        confidence: detection.confidence,
      },
    }).catch(() => {});
    return {
      intakeId: intake.id,
      tutorSlug: detection.tutorSlug,
      detectedSubject: detection.detectedSubject,
      domainKey: detection.domainKey,
      confidence: detection.confidence,
      needsSubjectConfirmation: detection.needsSubjectConfirmation,
      objectiveGuess: intake.objectiveGuess,
      // HW-01: echo the persisted question so the confirm surface can show
      // the learner the actual interpreted task, not just the subject.
      taskText: intake.taskText ?? null,
      // No "Found it:" prefix here — the client's i18n template
      // (learner.lesson.homework.detected = "Found it: {banner}") supplies a
      // localized prefix; baking one in doubled it on screen.
      banner: `${detection.detectedSubject} · matches ${shell.name}'s shelf`,
    };
  });

  // ---- Topic intake (BX03 item 3) ----------------------------------------
  // A learner-presented topic → the tutor + graph skill that teaches it.
  // Deterministic: the homework subject detector picks the tutor, then the
  // rarity-weighted resolver binds the text to one of that tutor's OWN graph
  // skills (validated graph ids only — never a model-invented skill). No
  // match is the typed `unresolved` state, which routes to the open-topic
  // path (item 7) when AIVO_OPEN_TOPIC_LESSONS is on instead of ending the
  // request. The client then calls prepare with `objectiveGraphSkillId` (or
  // `openTopic`), and the server re-validates either — this response is a
  // suggestion, never an authority.
  app.post("/api/learning/lesson-shell/intake", {
    schema: {
      tags: ["LessonShell"],
      operationId: "lessonShellTopicIntake",
      summary: "Resolve a learner-presented topic to a tutor + graph skill (or the typed unresolved/open-topic state)",
      body: {
        type: "object",
        required: ["learnerId"],
        additionalProperties: true,
        properties: {
          learnerId: { type: "string" },
          text: { type: "string", maxLength: 2000 },
          photoRef: { type: "string" },
        },
      },
      response: { 200: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId, text, photoRef } = request.body as {
      learnerId: string;
      text?: string;
      photoRef?: string;
    };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const release = await readDiscoveryRelease(db, access.tenantId, learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    const cleanText = typeof text === "string"
      ? text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 2000)
      : "";
    if (!cleanText) {
      // Photo-only intake: no OCR/vision subject resolution exists on this
      // route today (the homework photo path is a separate, unbuilt lane) —
      // say so instead of guessing a subject from nothing.
      return {
        state: "unresolved",
        reason: photoRef ? "photo_resolution_unavailable" : "empty_text",
        openTopicAvailable: false,
      };
    }
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const enrolledGrade: string | null = learnerRow?.gradeLevel ?? null;

    const detection = detectHomeworkTutor({ subject: null, text: cleanText });
    const shell = getTutorShell(detection.tutorSlug)!;
    const resolved = resolveTopicToSkill(shell.subject, cleanText, enrolledGrade);
    if (resolved) {
      return {
        state: "resolved",
        tutorSlug: detection.tutorSlug,
        graphSkillId: resolved.graphSkillId,
        // The SKILL's own grade band — "fractions on a number line" is a
        // grade-3 objective whatever grade the learner is enrolled in; the
        // prepare plan still bridges prerequisites and honours delivery.
        gradeTarget: resolved.gradeBand,
        confidence: resolved.confidence,
        skillTitle: resolved.title,
        standardCode: resolved.standardCode,
      };
    }
    // Unresolved → the open-topic path (kill-switched, default off).
    const alignment = (learnerRow?.curriculumAlignment ?? {}) as Record<string, unknown>;
    const levels =
      alignment.delivery_levels && typeof alignment.delivery_levels === "object"
        ? (alignment.delivery_levels as Record<string, unknown>)
        : {};
    const subjectKey = canonicalSubjectKey(shell.subject) ?? shell.subject;
    const deliveryLevel =
      (typeof levels[subjectKey] === "string" ? (levels[subjectKey] as string) : null) ??
      (typeof alignment.delivery_level === "string" ? (alignment.delivery_level as string) : null) ??
      enrolledGrade;
    if (openTopicLessonsEnabled()) {
      // IX03: the enrolled grade beside the delivery level is a readable
      // grade gap, so the child's own read carries neither (both are
      // nullable in the frozen shape, and prepare re-derives them from the
      // learner row — it reads only `openTopic.subjectText`).
      const self = access.relationship === "self";
      return {
        state: "open_topic",
        openTopic: {
          subjectText: cleanText.slice(0, 200),
          tutorSlug: detection.confidence === "fallback" ? "general" : detection.tutorSlug,
          gradeTarget: self ? null : enrolledGrade,
          deliveryLevel: self ? null : deliveryLevel,
        },
        // "general" has no shell of its own; prepare takes the fallback tutor.
        prepareTutorSlug: detection.tutorSlug,
      };
    }
    return {
      state: "unresolved",
      reason: "no_graph_skill_match",
      tutorSlug: detection.tutorSlug,
      openTopicAvailable: false,
    };
  });

  // ---- Homework intake confirm / reject (D05) ------------------------------
  // If a correction rebinds a pending intake while a decision is in
  // flight, the new worksheet must receive its own decision.
  const pendingIntake = (row: typeof homeworkIntakes.$inferSelect) => and(
    eq(homeworkIntakes.id, row.id), eq(homeworkIntakes.tenantId, row.tenantId),
    eq(homeworkIntakes.learnerId, row.learnerId), eq(homeworkIntakes.status, "pending"),
    row.assignmentId === null ? isNull(homeworkIntakes.assignmentId) : eq(homeworkIntakes.assignmentId, row.assignmentId),
    row.assignmentVersion === null ? isNull(homeworkIntakes.assignmentVersion) : eq(homeworkIntakes.assignmentVersion, row.assignmentVersion),
  );
  app.post("/api/learning/lesson-shell/homework/intake/:intakeId/confirm", {
    schema: {
      tags: ["LessonShell"],
      operationId: "confirmHomeworkIntake",
      summary: "Confirm the detected homework objective — binds the lesson objective",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { intakeId } = request.params as { intakeId: string };
    const body = (request.body ?? {}) as {
      objective?: unknown;
      assignmentId?: string;
      version?: number;
      subject?: string;
      questionNumber?: number;
    };
    const [intake] = await db.select().from(homeworkIntakes).where(eq(homeworkIntakes.id, intakeId));
    if (!intake) return reply.code(404).send({ error: "not found" });
    const access = await requireLearnerAccess(request, reply, db, intake.learnerId, "write");
    if (!access) return;
    if (intake.tenantId !== access.tenantId) return reply.code(404).send({ error: "not found" });
    const release = await readDiscoveryRelease(db, access.tenantId, intake.learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    // A correction can bind the intake before the client confirms. A bare
    // confirm must still name the same current worksheet and revision.
    if (body.assignmentId !== undefined || body.version !== undefined) {
      if (typeof body.assignmentId !== "string" || !body.assignmentId ||
          typeof body.version !== "number" || !Number.isInteger(body.version) || body.version < 1) {
        return reply.code(400).send({ error: "assignmentId and version bind together", code: "assignment_binding_invalid" });
      }
      if (intake.assignmentId && (intake.assignmentId !== body.assignmentId || intake.assignmentVersion !== body.version)) {
        return reply.code(409).send({ code: "stale_version", currentVersion: intake.assignmentVersion });
      }
    }
    const assignmentId = intake.assignmentId ?? body.assignmentId;
    const assignmentVersion = intake.assignmentVersion ?? body.version;
    if ((assignmentId == null) !== (assignmentVersion == null)) {
      return reply.code(409).send({ code: "assignment_binding_invalid" });
    }
    if (intake.status !== "pending") {
      return reply.code(409).send({ error: "intake is not pending", code: "intake_not_pending", status: intake.status });
    }
    const guess = (intake.objectiveGuess ?? {}) as Record<string, unknown>;
    const stated = (key: "title" | "objectiveText"): string => {
      const o = body.objective as Record<string, unknown> | null | undefined;
      const v = o && typeof o === "object" ? o[key] : undefined;
      const bound = key === "title" ? 200 : HOMEWORK_TASK_TEXT_MAX;
      return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, bound) : "";
    };
    const clientTitle = stated("title");
    const clientObjectiveText = stated("objectiveText");
    const storedTaskText = typeof intake.taskText === "string"
      ? intake.taskText.trim().slice(0, HOMEWORK_TASK_TEXT_MAX)
      : "";
    const objectiveText = clientObjectiveText || storedTaskText;
    // Allow explicit subject confirmation through the server's closed 16-domain
    // detector (never raw standard codes, skill ids, or grades), and ONLY when
    // the server itself flagged the intake as needing it. A confidently
    // detected intake keeps its server-derived subject/tutor (R2 entry integrity).
    const requestedSubject =
      guess.needsSubjectConfirmation !== true
        ? null
        : typeof body.subject === "string" && body.subject.trim()
          ? body.subject.trim()
          : typeof (body.objective as Record<string, unknown> | null)?.subject === "string"
            ? String((body.objective as Record<string, unknown>).subject).trim()
            : null;
    const redetected = requestedSubject
      ? detectHomeworkTutor({ subject: requestedSubject, text: objectiveText || null })
      : null;
    const subjectConfirmed = redetected?.confidence === "chip" && !redetected.needsSubjectConfirmation;
    const resolvedTutorSlug =
      subjectConfirmed
        ? redetected.tutorSlug
        : (intake.tutorSlug as TutorKey);
    const resolvedDetectedSubject =
      subjectConfirmed
        ? redetected.detectedSubject
        : intake.detectedSubject;
    const resolvedDomainKey =
      subjectConfirmed
        ? redetected.domainKey
        : typeof guess.domainKey === "string"
          ? guess.domainKey
          : detectHomeworkTutor({ subject: resolvedDetectedSubject, text: objectiveText || null }).domainKey;

    const confirmedObjective = {
      ...guess,
      subject: resolvedDetectedSubject,
      tutorSlug: resolvedTutorSlug,
      domainKey: resolvedDomainKey,
      needsSubjectConfirmation: false,
      ...(typeof body.questionNumber === "number" && Number.isInteger(body.questionNumber) && body.questionNumber >= 1
        ? { questionNumber: body.questionNumber }
        : {}),
      ...(clientTitle ? { title: clientTitle } : {}),
      ...(objectiveText ? { objectiveText } : {}),
    };
    const outcome = await db.transaction(async (tx: any) => {
      if (assignmentId) {
        // Match the tutor correction writer's lock order. A concurrent edit
        // cannot change the worksheet between this check and the decision.
        const { homeworkAssignments } = await import("@aivo/db");
        const [assignment] = await tx.select({
          status: homeworkAssignments.status, currentVersion: homeworkAssignments.currentVersion,
        }).from(homeworkAssignments).where(and(
          eq(homeworkAssignments.id, assignmentId), eq(homeworkAssignments.learnerId, intake.learnerId),
        )).for("share");
        if (!assignment) return { status: 404, error: { code: "assignment_not_found" } } as const;
        if (assignment.status === "CANCELLED" || assignment.status === "FAILED") {
          return { status: 409, error: { code: "assignment_withdrawn", status: assignment.status } } as const;
        }
        if ((assignment.currentVersion ?? 1) !== assignmentVersion) {
          return { status: 409, error: { code: "stale_version", currentVersion: assignment.currentVersion ?? 1 } } as const;
        }
      }
      const [confirmed] = await tx.update(homeworkIntakes).set({
        status: "confirmed",
        tutorSlug: resolvedTutorSlug,
        detectedSubject: resolvedDetectedSubject,
        ...(clientObjectiveText ? { taskText: clientObjectiveText } : {}),
        confirmedObjective,
        confirmedBy: (request as any).auth?.sub ?? null,
        confirmedAt: new Date(),
        ...(assignmentId ? { assignmentId, assignmentVersion } : {}),
      }).where(pendingIntake(intake)).returning();
      if (!confirmed) return { status: 409, error: { error: "intake is not pending", code: "intake_not_pending" } } as const;
      return { status: 200, confirmed } as const;
    });
    if (outcome.status !== 200) return reply.code(outcome.status).send(outcome.error);
    const { confirmed } = outcome;
    return {
      intakeId: confirmed.id,
      status: confirmed.status,
      objective: confirmed.confirmedObjective,
      tutorSlug: confirmed.tutorSlug,
      domainKey: resolvedDomainKey,
      assignmentId: confirmed.assignmentId ?? null,
      assignmentVersion: confirmed.assignmentVersion ?? null,
      // C18: the confirmed question's identity for the stage entry. A typed
      // intake is confirmed once and never edited (a fix is a reject and a
      // new intake), so its revision is the learner-work stimulus revision
      // 1. An intake bound to an uploaded assignment takes the question
      // identity of that assignment's item from tutor-svc (recognition read
      // or confirmation), not a second one from here.
      ...(confirmed.assignmentId ? {} : { questionId: `hw-intake:${confirmed.id}`, questionRevision: 1 }),
    };
  });

  app.post("/api/learning/lesson-shell/homework/intake/:intakeId/reject", {
    schema: {
      tags: ["LessonShell"],
      operationId: "rejectHomeworkIntake",
      summary: "Reject the detected homework objective — nothing binds",
      response: { 200: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { intakeId } = request.params as { intakeId: string };
    const [intake] = await db.select().from(homeworkIntakes).where(eq(homeworkIntakes.id, intakeId));
    if (!intake) return reply.code(404).send({ error: "not found" });
    const access = await requireLearnerAccess(request, reply, db, intake.learnerId, "write");
    if (!access) return;
    if (intake.tenantId !== access.tenantId) return reply.code(404).send({ error: "not found" });
    const release = await readDiscoveryRelease(db, access.tenantId, intake.learnerId);
    if (release.managed && !release.active_revision_id) return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    const [rejected] = await db
      .update(homeworkIntakes)
      .set({ status: "rejected", confirmedAt: new Date() })
      .where(pendingIntake(intake))
      .returning();
    if (!rejected) return reply.code(409).send({ error: "intake is not pending", code: "intake_not_pending" });
    return { intakeId: rejected.id, status: rejected.status };
  });

  app.post("/api/learning/lesson-shell/internal/today-occurrences", {
    schema: {
      tags: ["LessonShell"],
      operationId: "registerTodayLessonOccurrence",
      body: {
        type: "object",
        additionalProperties: false,
        required: ["id", "tenantId", "learnerId", "planId", "civilDay", "timeZone", "slotKey", "category", "targetKind", "tutorSlug", "objectiveId", "graphSkillId", "contentVersion", "evidenceMode"],
        properties: {
          id: { type: "string", format: "uuid" },
          tenantId: { type: "string", format: "uuid" },
          learnerId: { type: "string", format: "uuid" },
          planId: { type: "string", minLength: 1, maxLength: 200 },
          civilDay: { type: "string", format: "date" },
          timeZone: { type: "string", minLength: 1, maxLength: 100 },
          slotKey: { type: "string", minLength: 1, maxLength: 200 },
          category: { type: "string", enum: ["required", "selected", "optional", "enrichment"] },
          targetKind: { type: "string", enum: ["lesson", "targeted"] },
          tutorSlug: { type: "string", minLength: 1, maxLength: 64 },
          objectiveId: { type: ["string", "null"], minLength: 1, maxLength: 200 },
          graphSkillId: { type: ["string", "null"], minLength: 1, maxLength: 200 },
          contentVersion: { type: ["string", "null"], minLength: 1, maxLength: 200 },
          evidenceMode: { type: "string", enum: ["scored", "practice_only", "observation", "participation", "unscored"] },
        },
      },
    },
  }, async (request, reply) => {
    const token = request.headers["x-service-token"];
    if (request.headers["x-internal-service"] !== "web-bff" || typeof token !== "string" || !matchesInternalServiceToken(token)) {
      return reply.code(403).send({ code: "forbidden" });
    }
    const input = request.body as Pick<typeof learnerPlanTaskOccurrences.$inferInsert,
      "id" | "tenantId" | "learnerId" | "planId" | "civilDay" | "timeZone" | "slotKey" |
      "category" | "targetKind" | "tutorSlug" | "objectiveId" | "graphSkillId" | "contentVersion" | "evidenceMode">;
    if (!input.id || !input.tutorSlug || !isTutorKey(input.tutorSlug)) return reply.code(422).send({ code: "unknown_tutor" });
    const [learner] = await db.select({ id: learners.id }).from(learners).where(and(
      eq(learners.id, input.learnerId), eq(learners.tenantId, input.tenantId),
    )).limit(1);
    if (!learner) return reply.code(409).send({ code: "objective_unconfirmed" });
    await db.insert(learnerPlanTaskOccurrences).values(input).onConflictDoNothing();
    const [occurrence] = await db.select().from(learnerPlanTaskOccurrences).where(and(
      eq(learnerPlanTaskOccurrences.id, input.id),
      eq(learnerPlanTaskOccurrences.tenantId, input.tenantId),
      eq(learnerPlanTaskOccurrences.learnerId, input.learnerId),
    )).limit(1);
    if (!occurrence || Object.keys(input).some((key) => occurrence[key] !== input[key as keyof typeof input])) {
      return reply.code(409).send({ code: "objective_unconfirmed" });
    }
    return { taskOccurrenceId: input.id };
  });

  // ---- Prepare -------------------------------------------------------------
  app.post("/api/learning/lesson-shell/prepare", {
    schema: {
      tags: ["LessonShell"],
      operationId: "prepareLessonShellSession",
      summary: "Prepare (or resume) a structured adaptive lesson for a tutor",
      description:
        "Runs the full gate chain — learner access, entitlement + weekly usage, learning brain, baseline, curriculum — and returns either a composed six-stage lesson script or an explicit setup state. Never returns a bare chat prompt.",
      body: {
        type: "object",
        required: ["learnerId", "tutorSlug"],
        additionalProperties: true,
        properties: {
          learnerId: { type: "string" },
          tutorSlug: { type: "string" },
          mode: { type: "string", enum: ["lesson", "homework"] },
          resumeSessionId: { type: "string" },
          startFresh: { type: "boolean" },
          entrySource: { type: "string", enum: ["teacher_assigned", "homework_upload"] },
          assignmentId: { type: "string" },
          /** IX04: the LMS assignment this launch came from (provenance hint). */
          lmsAssignmentId: { type: "string", format: "uuid" },
          assignmentVersion: { type: "number" },
          intakeId: { type: "string" },
          /** G2: immutable Today task occurrence bound to this launch. */
          taskOccurrenceId: { type: "string", maxLength: 160 },
          todayCommandId: { type: "string", minLength: 1, maxLength: 200 },
          todayLessonId: { type: "string", minLength: 1, maxLength: 200 },
          todayObjectiveId: { type: "string", minLength: 1, maxLength: 200 },
          /**
           * A concept resolved through concept intake (POST
           * /api/learning/learners/:learnerId/concepts/resolve). The server
           * re-validates it against the registry and the tutor's domain.
           */
          conceptId: { type: "string" },
          /**
           * BX03 item 3: a graph skill the topic-intake resolver bound
           * (POST /api/learning/lesson-shell/intake). Re-validated here
           * against the tutor's own graphs; pins the plan's objective so the
           * learner-presented topic becomes a BOUND lesson.
           */
          objectiveGraphSkillId: { type: "string" },
          /**
           * BX03 item 7: an open-topic request — any subject the learner
           * presents that no graph skill covers. Gated by
           * AIVO_OPEN_TOPIC_LESSONS (default off) and a per-learner daily
           * cap; served as servedRole "open_topic" practice that claims no
           * standard and feeds no delivery level.
           */
          openTopic: {
            type: "object",
            required: ["subjectText"],
            properties: { subjectText: { type: "string", minLength: 2, maxLength: 200 } },
          },
          /**
           * The locale the CLIENT's chrome is rendering in. Recorded, never
           * authoritative: the lesson's language comes from the learner's
           * stored instructional axis, and the response says which language
           * it actually served (`languageState`).
           */
          locale: { type: "string" },
          /**
           * Additive prepare statuses the client handles
           * (OPT_IN_PREPARE_STATUSES: `placement_deferred`). A status the
           * client did not list is answered with its compatible fallback
           * (`ready`, same payload), so an older build still starts the
           * lesson instead of rendering an unknown gate.
           */
          acceptsStatuses: { type: "array", maxItems: 16, items: { type: "string", maxLength: 64 } },
        },
      },
      response: { 200: LOOSE, 202: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 429: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const body = request.body as {
      learnerId: string; tutorSlug: string; mode?: "lesson" | "homework";
      resumeSessionId?: string; startFresh?: boolean;
      /** Explicit supplemental-practice launch (WS3 rule C). */
      supplemental?: boolean;
      /** Launch a parent-approved holiday-plan item (WS3 rule F). */
      holidayPlanItemId?: string;
      /** IX04: the LMS assignment this launch came from (provenance hint only). */
      lmsAssignmentId?: string;
      /** Client chrome locale hint (requirement 9); never steers instruction. */
      locale?: string;
      /** D05 assigned / homework entry (§15). A teacher-assigned start names
       * the assignment + the version the client displayed; a homework upload
       * names the CONFIRMED intake. The server binds the objective — never
       * the client's copy. */
      entrySource?: "teacher_assigned" | "homework_upload";
      assignmentId?: string;
      assignmentVersion?: number;
      intakeId?: string;
      /** G2: immutable Today task occurrence bound to this launch. */
      taskOccurrenceId?: string;
      todayCommandId?: string;
      todayLessonId?: string;
      todayObjectiveId?: string;
      /** B3: a concept resolved through concept intake (server re-validates). */
      conceptId?: string;
      /** BX03: intake-resolved graph objective (server re-validates). */
      objectiveGraphSkillId?: string;
      /** BX03 item 7: open-topic request (kill-switched, capped, unbound). */
      openTopic?: { subjectText?: string };
      /** Profile Visibility & Recap pack: capabilities this client declares (absent key = undeclared). */
      clientCapabilities?: unknown;
      /** Supports an ADULT caller attests they are providing (ignored from a learner token). */
      supportAttestations?: unknown;
      /** Additive prepare statuses this client handles (see the body schema). */
      acceptsStatuses?: string[];
    };
    const mode = body.mode === "homework" ? "homework" : "lesson";
    const taskOccurrenceId =
      typeof body.taskOccurrenceId === "string" && body.taskOccurrenceId.trim().length > 0
        ? body.taskOccurrenceId.trim().slice(0, 160)
        : null;

    if (!isTutorKey(body.tutorSlug)) {
      return reply.code(404).send({ error: "Unknown tutor", tutorSlug: body.tutorSlug });
    }
    const tutorSlug = body.tutorSlug;
    const shell = getTutorShell(tutorSlug)!;
    const identity = mode === "homework"
      ? { ...HOMEWORK_SHELL, name: shell.name, emoji: shell.emoji, subject: shell.subject, slug: shell.slug }
      : shell;

    const access = await requireLearnerAccess(request, reply, db, body.learnerId, "write");
    if (!access) return;
    const tenantId = access.tenantId;
    const learnerId = body.learnerId;
    // Generated-lesson reserve: the reserve filler drives THIS route in-process
    // (internal service identity + `reserveFill`) so a reserve lesson is
    // planned through exactly the gates and planner a fresh start uses. It
    // composes and reviews candidates for the reserve without creating a
    // session, changing a saved one, or claiming inventory.
    const reserveFillRequest =
      (request.body as { reserveFill?: unknown }).reserveFill === true &&
      access.relationship === "service" &&
      request.headers["x-internal-service"] === RESERVE_FILL_SERVICE_NAME &&
      !body.todayCommandId && !body.entrySource && !body.resumeSessionId;
    const overviewPrewarmRequest =
      (request.body as { overviewPrewarm?: unknown }).overviewPrewarm === true &&
      access.relationship === "service" &&
      request.headers["x-internal-service"] === OVERVIEW_PREWARM_SERVICE &&
      mode === "lesson" && !body.todayCommandId && !body.entrySource && !body.resumeSessionId && !body.startFresh;
    const reserveFillTrigger = (((request.body as { reserveFillTrigger?: unknown }).reserveFillTrigger as ReserveFillTrigger | undefined) ?? "nightly");
    // The filler's plan lookahead (lesson-reserve-runner.ts), honoured ONLY
    // for a reserve fill: `reserveShare` names which share of the store this
    // fill is for (the current objective's or the next one's), and
    // `reserveAssumeMastered` the skill ids the planner treats as mastered so
    // it picks the NEXT objective in the learner's plan. Any other caller's
    // fields are ignored.
    // CC9: `reserveOn` (an ISO date after today) resolves the target as it
    // will stand that day, so the filler can prepare the next unit's lessons
    // before the class reaches it. The rows record the day and wait for it.
    let reserveShare: "current" | "next" | "depth" | "pin" | null = null;
    let reserveCopies = 2;
    let reserveExpectedObjectivePrefix: string | undefined;
    let reserveAssumeMastered: string[] = [];
    let reserveOn: string | null = null;
    if (reserveFillRequest) {
      const rawShare = (request.body as { reserveShare?: unknown }).reserveShare;
      const rawAssumed = (request.body as { reserveAssumeMastered?: unknown }).reserveAssumeMastered;
      const rawOn = (request.body as { reserveOn?: unknown }).reserveOn;
      const rawCopies = (request.body as { copies?: unknown }).copies;
      const rawExpectedObjectivePrefix = (request.body as { expectObjectivePrefix?: unknown }).expectObjectivePrefix;
      const shareOk = rawShare === undefined || rawShare === "current" || rawShare === "next" || rawShare === "depth" || rawShare === "pin";
      const copiesOk = rawCopies === undefined || (Number.isInteger(rawCopies) && Number(rawCopies) >= 1 && Number(rawCopies) <= 4);
      const expectedObjectivePrefixOk = rawExpectedObjectivePrefix === undefined ||
        (typeof rawExpectedObjectivePrefix === "string" && rawExpectedObjectivePrefix.trim().length > 0);
      const assumedOk =
        rawAssumed === undefined ||
        (Array.isArray(rawAssumed) &&
          rawAssumed.length <= RESERVE_ASSUME_MASTERED_MAX &&
          rawAssumed.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= 200));
      const todayUtc = new Date().toISOString().slice(0, 10);
      const latestOn = new Date(Date.now() + RESERVE_ON_MAX_DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10);
      const onOk =
        rawOn === undefined ||
        (typeof rawOn === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(rawOn) &&
          !Number.isNaN(Date.parse(`${rawOn}T00:00:00Z`)) &&
          rawOn > todayUtc &&
          rawOn <= latestOn);
      if (!shareOk || !copiesOk || !expectedObjectivePrefixOk || !assumedOk || !onOk) {
        return reply.code(400).send({ error: "invalid_reserve_fill_request", code: "invalid_reserve_fill_request" });
      }
      reserveShare = (rawShare as "current" | "next" | "depth" | "pin" | undefined) ?? null;
      reserveCopies = (rawCopies as number | undefined) ?? 2;
      reserveExpectedObjectivePrefix = (rawExpectedObjectivePrefix as string | undefined)?.trim();
      reserveAssumeMastered = [...new Set(((rawAssumed as string[] | undefined) ?? []).map((id) => id.trim()))];
      reserveOn = (rawOn as string | undefined) ?? null;
    }
    const reserveFillTarget =
      reserveShare === "current" ? RESERVE_CURRENT_OBJECTIVE_LESSONS : reserveShare === "next" ? RESERVE_NEXT_OBJECTIVE_LESSONS : undefined;
    // Gate before assignment replay and idempotent responses, which precede the ordinary setup gates.
    const release = await readDiscoveryRelease(db, tenantId, learnerId);
    const todayRefusal = () => reply.code(409).send({ error: "objective_unconfirmed", code: "objective_unconfirmed" });
    let todayOccurrence: typeof learnerPlanTaskOccurrences.$inferSelect | undefined;
    if (body.todayCommandId) {
      if (!taskOccurrenceId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskOccurrenceId) ||
          body.todayCommandId !== deriveTaskActivationCommandId({ tenantId, learnerId, occurrenceId: taskOccurrenceId, attemptOrdinal: 1 })) {
        return todayRefusal();
      }
      [todayOccurrence] = await db.select().from(learnerPlanTaskOccurrences).where(and(
        eq(learnerPlanTaskOccurrences.id, taskOccurrenceId),
        eq(learnerPlanTaskOccurrences.tenantId, tenantId),
        eq(learnerPlanTaskOccurrences.learnerId, learnerId),
      )).limit(1);
      if (!todayOccurrence || todayOccurrence.tutorSlug !== tutorSlug ||
          !["ready", "in-progress"].includes(todayOccurrence.state) ||
          (body.todayObjectiveId && todayOccurrence.objectiveId !== body.todayObjectiveId) ||
          (body.objectiveGraphSkillId && todayOccurrence.graphSkillId !== body.objectiveGraphSkillId) ||
          (body.resumeSessionId && todayOccurrence.launchedSessionId !== body.resumeSessionId)) return todayRefusal();
      if (todayOccurrence.launchedSessionId) body.resumeSessionId = todayOccurrence.launchedSessionId;
      if (todayOccurrence.graphSkillId) body.objectiveGraphSkillId = todayOccurrence.graphSkillId;
    }
    // BH-09: the whole-learner serve policy for THIS learner, resolved once
    // per prepare request (fresh from the database; never held across
    // requests) and shared by whichever wire exit below answers.
    const servePolicyFor = wholeLearnerServePolicyMemo(db, { tenantId, learnerId });
    const tutorSku = TUTOR_KEY_TO_SKU[tutorSlug];
    // Agentic discovery runs alongside the gate chain (bounded, never
    // throws) and is only awaited on the ready paths: a lesson the learner
    // can start tells the client whether tutor-svc may run an agent session
    // over it. Absent/unavailable keeps the deterministic lesson unchanged.
    const agenticProbe = resolveAgenticForPrepare(tutorSlug);

    // ---- D05 entry source (additive) ---------------------------------------
    // Resolved BEFORE the gate chain: a withdrawn or re-versioned assignment
    // and an unconfirmed upload deny the start outright.
    let assignmentEntry: {
      entrySource: "teacher_assigned" | "homework_upload";
      assignmentId: string | null;
      assignmentVersion: number | null;
      intakeId: string | null;
      objective: Record<string, unknown> | null;
      homeworkItem?: HomeworkSourceItemSnapshot | null;
      objectiveBinding?: NonNullable<PrepareLessonResponse["entry"]>["objectiveBinding"];
    } | null = null;
    if (body.entrySource === "teacher_assigned" || body.entrySource === "homework_upload") {
      const resolution = await resolveAssignmentEntry(db, {
        learnerId,
        tenantId,
        entrySource: body.entrySource,
        assignmentId: body.assignmentId,
        assignmentVersion: body.assignmentVersion,
        intakeId: body.intakeId,
      });
      if (!resolution.ok) {
        return reply.code(resolution.status).send(resolution.body);
      }
      // Deep-link replay / cross-device resume: an OPEN session under this
      // assignment+version is returned, never duplicated.
      let replaySession: { id: string; shell: ShellSessionData["lessonShell"]; locale: string | null } | null = null;
      if (resolution.resumeSessionId) {
        const [existing] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, resolution.resumeSessionId));
        const existingShell = existing ? shellOf(existing) : null;
        if (existing && existing.learnerId === learnerId && existingShell && sessionMatchesRelease(release, existing)) {
          replaySession = {
            id: existing.id,
            shell: existingShell,
            locale: wholeLearnerSessionLocale(existingShell.lesson, (existing as any).qualityGateResult),
          };
        }
      }
      if (replaySession) {
        // The replay path returns the stored session's own progress — never
        // a rebuilt one (state() is not yet defined at this point in the route).
        return {
          status: "ready" as const,
          sessionId: replaySession.id,
          lesson: learnerProjectors(isSessionExperienceV2(replaySession.shell)).lesson(
            await withholdWholeLearnerStepsResolved(
              db,
              await hydrate(storedLessonFor(replaySession.shell, learningRouteLog.logger, "replay")),
              await servePolicyFor(),
              { locale: replaySession.locale },
            ),
            replaySession.shell.renderProfile,
          ),
          renderProfile: replaySession.shell.renderProfile,
          shellState: pickShellState(replaySession.shell.state),
          // The saved studio cursor is returned only while it still belongs
          // to the studio on its step (teachingWireForLesson).
          ...teachingWireForStored(replaySession.shell),
          entry: homeworkEntryForClient(replaySession.shell.entry ?? null),
          progress: progressFor(replaySession.shell),
          stepIndex: replaySession.shell.state.stepIndex ?? 0,
          agentic: await agenticProbe,
        };
      }
      assignmentEntry = {
        entrySource: body.entrySource,
        assignmentId: resolution.assignmentId ?? null,
        assignmentVersion: resolution.assignmentVersion ?? null,
        intakeId: resolution.intakeId ?? body.intakeId ?? null,
        objective: (resolution.objective as Record<string, unknown> | null) ?? null,
        homeworkItem: resolution.homeworkItem ?? null,
      };
    }

    learningRouteLog.logger.info({ event: "tutor_prepare_started", learnerId, tutorSlug, mode }, "lesson-shell prepare started");

    // ---- Instructional language (requirement 9 / D9) ------------------------
    // Resolved ONCE, before any gate can return, so EVERY prepare outcome
    // carries the language state. That is what makes a silent English
    // fallback structurally impossible rather than merely discouraged: there
    // is no response shape without the field. K-T0: decided per subject of
    // this tutor by the locale certification gate; `let` because the served
    // content's own language is reconciled into it after composition.
    let languageState = await resolveInstructionalLanguageState(db, {
      learnerId,
      tenantId,
      clientLocale: body.locale ?? null,
      log: learningRouteLog.logger,
      subjects: lessonSubjectsFor(tutorSlug),
    });
    if (
      languageState.clientLocale &&
      languageState.clientLocale !== languageState.requestedLocale
    ) {
      // Legitimate and common (a parent reads the dashboard in one language
      // while their child is taught in another), so this is an observation,
      // not a problem. Logged because a large divergence usually means a
      // family's instructional axis was never set.
      learningRouteLog.logger.info(
        {
          event: "lesson_shell.locale_hint_diverges",
          learnerId,
          clientLocale: loggableLocaleTag(languageState.clientLocale),
          instructionalLocale: languageState.requestedLocale,
        },
        "client chrome locale differs from the learner's instructional locale (instruction wins)",
      );
    }
    /**
     * The locale the gate allows for this tutor's subject(s); every content
     * cache key and matrix lookup below is keyed by it. Today always English.
     */
    const servedLocale = languageState.servedLocale;

    // Every prepare outcome funnels through here, so this is the one seam
    // that guarantees the canonical event taxonomy: ready/resume/setup states
    // → tutor_prepare_completed, entitlement denials → entitlement_blocked
    // (weekly_limit_reached keeps its own name too), composition failure →
    // tutor_prepare_failed.
    const state = (
      status: PrepareLessonResponse["status"],
      extra?: Partial<PrepareLessonResponse>,
    ): PrepareLessonResponse & { languageState: InstructionalLanguageState } => {
      const canonical =
        status === "weekly_limit_reached" ? "weekly_limit_reached"
        : status === "subscription_needed" ? "entitlement_blocked"
        : status === "tutor_unavailable" ? "tutor_prepare_failed"
        : status === "content_variant_unavailable" ? "content_variant_unavailable"
        : "tutor_prepare_completed";
      learningRouteLog.logger.info({ event: canonical, status, learnerId, tutorSlug, mode }, "lesson-shell prepare resolved");
      // B01: every prepare outcome carries asOf + a content etag so clients
      // can drop stale responses after a double tap or a slow retry.
      const asOf = new Date().toISOString();
      const responseEtag = createHash("sha256")
        .update(
          stableStringify({
            status,
            learnerId,
            tutorSlug,
            sessionId: (extra as { sessionId?: unknown } | undefined)?.sessionId ?? null,
            stepIndex: (extra as { stepIndex?: unknown } | undefined)?.stepIndex ?? null,
            stateContext: (extra as { stateContext?: unknown } | undefined)?.stateContext ?? null,
          }),
        )
        .digest("hex")
        .slice(0, 16);
      return {
        status,
        asOf,
        etag: responseEtag,
        // Honest language state on EVERY outcome: what the learner should be
        // taught in, what we could actually serve, and whether those differ.
        languageState,
        ...(status === "ready" && typeof extra?.planVersion === "number" ? { learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES } : {}),
        tutor: {
          slug: identity.slug, name: identity.name, emoji: identity.emoji, subject: identity.subject,
          color: identity.color, tint: identity.tint, border: identity.border,
          promise: identity.promise, shell: identity.shell,
          // Registry-driven identity (design: AIVO Learner Shell spec §2):
          // meterLabel + shellName travel with the payload so clients never
          // hardcode per-tutor special cases.
          meterLabel: identity.meterLabel, shellName: identity.shellName,
        },
        ...extra,
      };
    };

    // ---- B01 / Staging #1260: durable prepare operation & idempotency ------
    // Bind one opaque Idempotency-Key to one exact authorized intent BEFORE
    // any generation, review or session insert runs. Simultaneous starts with
    // the same key serialize on Postgres; a rejected review, abandoned row, or
    // pending operation NEVER replays as `"ready"`; a cold prepare that exceeds
    // the interactive budget returns HTTP 202 `preparing` (when opted in) while
    // finishing durably in the background for `GET /lesson-shell/prepare`.
    if (release.managed && !release.active_revision_id) {
      return state("missing_brain", { stateContext: { reason: "pending_parent_approval" } });
    }
    const prepareStartedAt = Date.now();
    const reqIdHeader = request.headers["x-request-id"];
    const prepareRequestId =
      typeof reqIdHeader === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(reqIdHeader.trim())
        ? reqIdHeader.trim()
        : String(request.id ?? randomUUID());
    reply.header("x-request-id", prepareRequestId);
    const idempotencyKeyRaw = request.headers["idempotency-key"] ?? request.headers["x-idempotency-key"];
    const prepareIdempotencyKey =
      typeof idempotencyKeyRaw === "string" && idempotencyKeyRaw.trim()
        ? idempotencyKeyRaw.trim().slice(0, 200)
        : null;
    const prepareIdemRoute = prepareIdempotencyRoute(learnerId, tutorSlug, release);
    const prepareIntentHash = prepareIdempotencyKey
      ? computePrepareIntentHash({
          learnerId,
          tutorSlug,
          mode,
          startFresh: body.startFresh ?? false,
          resumeSessionId: body.resumeSessionId ?? null,
          supplemental: body.supplemental ?? false,
          holidayPlanItemId: body.holidayPlanItemId ?? null,
          entrySource: body.entrySource ?? null,
          assignmentId: body.assignmentId ?? null,
          assignmentVersion: body.assignmentVersion ?? null,
          intakeId: body.intakeId ?? null,
          taskOccurrenceId,
          todayCommandId: body.todayCommandId ?? null,
          todayLessonId: body.todayLessonId ?? null,
          todayObjectiveId: body.todayObjectiveId ?? null,
          conceptId: body.conceptId ?? null,
          objectiveGraphSkillId: body.objectiveGraphSkillId ?? null,
          openTopicSubjectText: body.openTopic?.subjectText ?? null,
          locale: body.locale ?? null,
          releaseRevisionId: release.managed ? (release.active_revision_id ?? null) : null,
        })
      : null;

    const buildPreparingPayload = (operationKey: string, rec?: { startedAt?: string; leaseExpiresAt?: string } | null) => ({
      status: "preparing" as const,
      operationState: "pending" as const,
      operationKey,
      retryAfterMs: 2000,
      requestId: prepareRequestId,
      ...(rec?.startedAt ? { startedAt: rec.startedAt } : {}),
      ...(rec?.leaseExpiresAt ? { leaseExpiresAt: rec.leaseExpiresAt } : {}),
      asOf: new Date().toISOString(),
      languageState,
      tutor: {
        slug: identity.slug, name: identity.name, emoji: identity.emoji, subject: identity.subject,
        color: identity.color, tint: identity.tint, border: identity.border,
        promise: identity.promise, shell: identity.shell,
        meterLabel: identity.meterLabel, shellName: identity.shellName,
      },
    });

    // The committed, gate-approved session a retry replays (Idempotency-Key or
    // reserve claim). An ABANDONED or gate-refused row NEVER replays as ready.
    const replayStoredSession = async (
      sessionId: string,
      replayOpts?: { servedStatus?: string; requireEnvelopeGate?: boolean },
    ) => {
      const [existing] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
      const existingShell = existing ? shellOf(existing) : null;
      if (
        !(
          existing &&
          existing.tenantId === tenantId &&
          existing.learnerId === learnerId &&
          existing.status !== "ABANDONED" &&
          existingShell &&
          sessionMatchesRelease(release, existing)
        )
      ) {
        return null;
      }
      const qgr = (existing as any).qualityGateResult as { unifiedEnvelopeGate?: { passed?: unknown } } | null | undefined;
      if (qgr?.unifiedEnvelopeGate?.passed === false) return null;
      if (replayOpts?.requireEnvelopeGate && unifiedEnvelopeGatesEnabled() && qgr?.unifiedEnvelopeGate?.passed !== true) {
        return null;
      }
      const targetStatus =
        replayOpts?.servedStatus === "placement_deferred" &&
        Array.isArray(body.acceptsStatuses) &&
        body.acceptsStatuses.includes("placement_deferred")
          ? "placement_deferred"
          : "ready";
      return state(targetStatus, {
        sessionId: existing.id,
        lesson: learnerProjectors(isSessionExperienceV2(existingShell)).lesson(
          await withholdWholeLearnerStepsResolved(
            db,
            await hydrate(storedLessonFor(existingShell, learningRouteLog.logger, "reuse")),
            await servePolicyFor(),
            { locale: wholeLearnerSessionLocale(existingShell.lesson, (existing as any).qualityGateResult) },
          ),
          existingShell.renderProfile,
        ),
        renderProfile: existingShell.renderProfile,
        shellState: pickShellState(existingShell.state),
        ...(existingShell.todayBinding ? { todayBinding: existingShell.todayBinding } : {}),
        ...teachingWireForStored(existingShell),
        stepIndex: existingShell.state.stepIndex ?? 0,
        ...replayServeProvenance(existing as any),
        // A reserve-served session says so on every replay (adult provenance).
        ...reserveWireOf((existing as any).qualityGateResult),
        replayed: true,
        operationState: "ready",
        ...(prepareIdempotencyKey ? { operationKey: prepareIdempotencyKey } : {}),
      });
    };

    const acceptsPreparing =
      Boolean(prepareIdempotencyKey) &&
      !reserveFillRequest &&
      Array.isArray(body.acceptsStatuses) &&
      body.acceptsStatuses.includes("preparing");

    let activeReservation: PrepareOperationRecord | null = null;
    if (prepareIdempotencyKey && prepareIntentHash && !reserveFillRequest) {
      const reservation = await reservePrepareOperation(db, {
        tenantId,
        route: prepareIdemRoute,
        idempotencyKey: prepareIdempotencyKey,
        intentHash: prepareIntentHash,
        requestId: prepareRequestId,
      });
      if (reservation.kind === "existing") {
        // A dead operation under a reused key (the Today-plan client keys every
        // Retry of a task by the same activation command id) is taken over by
        // this attempt instead of answering its stale outcome for the TTL.
        const reclaimOrExpired = async (observed: StoredIdempotencyRow | null, unreplayableSessionId?: string) => {
          const reclaimed = observed && await reclaimPrepareOperation(db, {
            tenantId,
            route: prepareIdemRoute,
            idempotencyKey: prepareIdempotencyKey,
            intentHash: prepareIntentHash,
            requestId: prepareRequestId,
            observed,
            unreplayableSessionId,
          });
          if (reclaimed) {
            activeReservation = reclaimed;
            return null;
          }
          return reply.code(409).send({
            error: "prepare_operation_expired",
            code: "prepare_operation_expired",
            operationState: "expired",
            operationKey: prepareIdempotencyKey,
            retryable: true,
            requestId: prepareRequestId,
          });
        };
        let classified = classifyPrepareOperationRow(reservation.row, { expectedIntentHash: prepareIntentHash });
        if (classified.state === "intent_mismatch") {
          return reply.code(409).send({
            error: "idempotency_key_conflict",
            code: "idempotency_key_conflict",
            retryable: false,
            operationKey: prepareIdempotencyKey,
            requestId: prepareRequestId,
          });
        }
        if (classified.state === "pending") {
          classified = await waitForPrepareOperation(db, {
            tenantId,
            route: prepareIdemRoute,
            idempotencyKey: prepareIdempotencyKey,
            expectedIntentHash: prepareIntentHash,
            waitBudgetMs: acceptsPreparing ? prepareInteractiveBudgetMs() : prepareHardDeadlineMs(),
          });
        }
        if (classified.state === "ready") {
          const replayed = await replayStoredSession(classified.sessionId, {
            servedStatus: classified.servedStatus,
            requireEnvelopeGate: classified.envelopeGatePassed === true,
          });
          if (replayed) return replayed;
          // The published session no longer replays (abandoned, release
          // moved): the key names nothing deliverable, so this attempt
          // takes the row over and prepares afresh.
          const observed = await readPrepareOperationRow(db, {
            tenantId,
            route: prepareIdemRoute,
            idempotencyKey: prepareIdempotencyKey,
          });
          const refused = await reclaimOrExpired(observed, classified.sessionId);
          if (refused) return refused;
        } else if (classified.state === "refused") {
          // Only a NON-retryable refusal reaches here (reservePrepareOperation
          // takes retryable ones over), or one a concurrent owner just
          // published while this request waited on it — replay that verdict
          // rather than immediately re-running the same review.
          return reply.code(classified.statusCode as 409 | 503).send({
            ...classified.body,
            operationState: "refused",
            operationKey: prepareIdempotencyKey,
            requestId: prepareRequestId,
          });
        } else if (classified.state === "pending") {
          if (acceptsPreparing) {
            return reply.code(202).send(buildPreparingPayload(prepareIdempotencyKey, classified.record));
          }
          // A client that did not opt into `preparing` must never receive a
          // 202 it would read as a malformed success.
          return reply.code(503).send({
            error: "prepare_in_progress",
            code: "prepare_in_progress",
            operationState: "pending",
            operationKey: prepareIdempotencyKey,
            retryable: true,
            retryAfterMs: 2000,
            requestId: prepareRequestId,
          });
        } else {
          const observed = await readPrepareOperationRow(db, {
            tenantId,
            route: prepareIdemRoute,
            idempotencyKey: prepareIdempotencyKey,
          });
          if (!observed) {
            // Released underneath us (owner cleaned up): a plain retry wins the insert.
            const again = await reservePrepareOperation(db, {
              tenantId,
              route: prepareIdemRoute,
              idempotencyKey: prepareIdempotencyKey,
              intentHash: prepareIntentHash,
              requestId: prepareRequestId,
            });
            if (again.kind === "acquired") activeReservation = again.record;
            else {
              return reply.code(503).send({
                error: "prepare_in_progress",
                code: "prepare_in_progress",
                operationState: "pending",
                operationKey: prepareIdempotencyKey,
                retryable: true,
                retryAfterMs: 2000,
                requestId: prepareRequestId,
              });
            }
          } else {
            const refused = await reclaimOrExpired(observed);
            if (refused) return refused;
          }
        }
      } else {
        activeReservation = reservation.record;
      }
    }

    const CAPTURED_REPLY = Symbol("captured_prepare_reply");
    interface CapturedReplyResult {
      [CAPTURED_REPLY]: true;
      statusCode: number;
      payload: unknown;
    }
    const createReplySink = () => {
      let statusCode = 200;
      const sink = {
        code(n: number) {
          statusCode = n;
          return sink;
        },
        status(n: number) {
          statusCode = n;
          return sink;
        },
        send(payload: unknown): CapturedReplyResult {
          return { [CAPTURED_REPLY]: true, statusCode, payload };
        },
      };
      return sink;
    };
    const isCapturedReply = (value: unknown): value is CapturedReplyResult =>
      Boolean(value && typeof value === "object" && (value as Record<PropertyKey, unknown>)[CAPTURED_REPLY] === true);

    const outerReply = reply;
    const prepareDeadlineCtrl = new AbortController();
    const prepareHardTimer = setTimeout(() => {
      prepareDeadlineCtrl.abort(new Error("prepare_hard_deadline_exceeded"));
    }, prepareHardDeadlineMs());
    let publishedOperationTerminal = false;
    // Staging 1262: when the served-lesson gate refuses a GENERATED lesson in
    // a mode that allows an authored fallback, the body runs once more with
    // generation forced to "failed", so the authored template is selected by
    // the existing authored_fallback branch and goes through the same gate.
    // Set by the first pass at the gate; read by the second at selection.
    const GATE_FALLBACK_RERUN = Symbol("prepare_gate_fallback_rerun");
    // Bound for the gate ids and verdict id carried into the fallback's
    // generation record. Named, because this file's task-text path must carry
    // no literal 300-character clamp (hw01 source contract).
    const GATE_FALLBACK_DETAIL_MAX = 300;
    let gateFallback: { detail: string; scriptRetired: boolean } | null = null;
    const GATE_RECOVERY_RERUN = Symbol("prepare_gate_recovery_rerun");
    const MAX_GENERATED_GATE_ATTEMPTS = 2;
    let generatedGateAttempts = 0;
    let gateRecovery: {
      refusal: ReturnType<typeof buildLessonGateRefusal>;
      rejectedScriptId: string | null;
      rejectedReserveItemId: string | null;
      forceFresh: boolean;
    } | null = null;

    const runPrepareBody = async (
      reply: ReturnType<typeof createReplySink>,
      reserveReview?: {
        match: ReturnType<typeof shellReserveMatch>;
        candidate: ShellReserveReviewCandidate;
        onVerdict: (gate: ServedLessonGateResult) => void;
      },
    ) => {
    const todayRefusal = () => reply.code(409).send({ error: "objective_unconfirmed", code: "objective_unconfirmed" });

    // Learner row (also the learner_inactive / grade source).
    const [learnerRow] = await db
      .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment, supportProfile: learners.supportProfile, dateOfBirth: learners.dateOfBirth })
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!learnerRow) return state("learner_inactive");

    // Gate priority (design §3): learner_inactive → missing_brain →
    // baseline_required → empty_curriculum → subscription_needed →
    // weekly_limit_reached → tutor_unavailable. Setup gates outrank the
    // commerce gates — a learner missing setup sees the actionable setup
    // screen, never a locked door first.

    // Learning brain: read the durable row directly (absent ≠ svc-down).
    const [brainRow] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .orderBy(desc(brainStates.version))
      .limit(1);
    if (!brainRow || (release.managed && (brainRow.id !== release.brain_id || brainRow.learningProfileRevisionId !== release.active_revision_id))) {
      return state("missing_brain", { stateContext: { reason: "no_brain_state" } });
    }
    if (brainRow.approvalStatus && brainRow.approvalStatus !== "approved" && brainRow.approvalStatus !== "amended") {
      return state("missing_brain", { stateContext: { reason: "pending_parent_approval" } });
    }

    // Baseline (skippable for homework mode — the assignment anchors level).
    const [profileRow] = await db
      .select({
        baselineCompletedAt: learnerProfiles.baselineCompletedAt,
        subjectThetas: learnerProfiles.subjectThetas,
        modalityFit: learnerProfiles.modalityFit,
        frustrationTolerance: learnerProfiles.frustrationTolerance,
      })
      .from(learnerProfiles)
      .where(eq(learnerProfiles.learnerId, learnerId));
    // Onboarding decision 5: a learner with no baseline is asked for one —
    // unless the approved bank cannot measure their enrolled grade, in which
    // case /start would refuse it and the gate would never open. Then the
    // lesson serves at the grade's entry level with placement DEFERRED, and a
    // durable marker records it so the baseline is asked for again once the
    // bank covers the grade. Placement is deferred only on assessment-svc's
    // own verdict (no answer keeps baseline_required); the teach / consent
    // gate above has already run and is unchanged.
    const { baselineGate, alignment, appliedVariation } = await resolveServedLessonPlacement(db, {
      learnerId,
      subject: identity.subject,
      mode,
      learner: learnerRow,
      brainAlignment: brainRow.curriculumAlignment,
      baselineCompleted: Boolean(release.active_revision_id || profileRow?.baselineCompletedAt),
      recordMarker: !reserveReview,
    });
    if (baselineGate.kind === "baseline_required") {
      return state("baseline_required", { stateContext: { subject: identity.subject } });
    }
    const placementDeferral = baselineGate.kind === "placement_deferred" ? baselineGate.marker : null;
    // The served status: `placement_deferred` for a client that opted into
    // it, else `ready` — the SAME lesson and `placementDeferral` block, so a
    // build that predates the status still starts the lesson.
    const servedStatus =
      placementDeferral && Array.isArray(body.acceptsStatuses) && body.acceptsStatuses.includes("placement_deferred")
        ? ("placement_deferred" as const)
        : ("ready" as const);

    // BX02 item 5: a subject the baseline could not measure (status
    // insufficient_items / not_measured) is NOT blocked — its first lesson
    // serves as a labelled PLACEMENT PROBE and the completion writes the
    // resulting band (see services/placement-probe.ts).
    // The learner row carries a pending probe marker immediately; the brain
    // mirror lands when brain-svc applies the inbox command (J4.2).
    const learnerPending = ((learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>).placement_probe_pending;
    const brainPending = alignment.placement_probe_pending;
    const placementProbe = placementDeferral ? null : placementProbeFor(
      {
        ...alignment,
        placement_probe_pending: {
          ...(learnerPending && typeof learnerPending === "object" ? learnerPending : {}),
          ...(brainPending && typeof brainPending === "object" ? brainPending : {}),
        },
      },
      canonicalSubjectKey(identity.subject),
      mode,
    );
    const gradeLevel =
      (typeof alignment.grade_band === "string" && alignment.grade_band) ||
      (learnerRow.gradeLevel ?? null);
    if (!gradeLevel) {
      return state("empty_curriculum", { stateContext: { reason: "grade_unresolvable" } });
    }

    // ---- Governing profile (Child-Profile Adaptive Teaching pack, A07) ----
    // Typed outcomes, for lessons AND homework, BEFORE resume or planning: a
    // temporary read failure is a recoverable "preparing" state (the lesson
    // may not be served without its required accommodations), positive
    // evidence of withdrawn authority (consent withdrawn/expired, guardian
    // requested changes) blocks new processing, and "none on file" is the
    // only case that plans without an approved revision.
    const profileLookup = await lookupGoverningProfile(db, { tenantId, learnerId });
    if (profileLookup.status === "temporarily_unavailable") {
      learningRouteLog.logger.warn(
        { event: "lesson_shell.profile_temporarily_unavailable", learnerId, tutorSlug, mode, err: profileLookup.error },
        "governing profile read failed after retry; returning a recoverable preparing state (no lesson served without its accommodations)",
      );
      return reply.code(503).send({
        error: "profile_temporarily_unavailable",
        code: "profile_temporarily_unavailable",
        retryable: true,
        state: "preparing",
        languageState,
      });
    }
    if (profileLookup.status === "authority_withdrawn") {
      learningRouteLog.logger.info(
        { event: "lesson_shell.profile_authority_withdrawn", learnerId, tutorSlug, reason: profileLookup.reason },
        "governing profile authority withdrawn; no new adaptive processing",
      );
      return state("missing_brain", { stateContext: { reason: profileLookup.reason } });
    }
    if (release.managed && (profileLookup.status !== "approved" || profileLookup.revision.id !== release.active_revision_id)) {
      return state("missing_brain", { stateContext: { reason: "pending_parent_approval" } });
    }
    const governedLookup = profileLookup as Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;

    // ---- Supports (Profile Visibility & Recap pack, B3/P06/P07) -----------
    // The client may DECLARE what it can do (TTS, switch scanning, …) and an
    // adult may ATTEST a support they are providing; neither is authority
    // over the profile. Undeclared = unknown, never assumed delivered.
    const capabilityParse = body.clientCapabilities === undefined ? null : clientCapabilitiesSchema.safeParse(body.clientCapabilities);
    if (capabilityParse && !capabilityParse.success) {
      return reply.code(400).send({ error: "invalid_client_capabilities", code: "invalid_client_capabilities", issues: capabilityParse.error.issues });
    }
    const clientCapabilities = capabilityParse?.success ? capabilitiesOrNull(capabilityParse.data) : null;
    // D7-B2: Server-resolved per-learner/client eligibility for Learner Experience V2.
    // Computed once before planning/reserve/generation so every candidate uses the
    // matching contract and prompt version, and pinned into session_data at persist.
    const experienceResolution = resolveExperienceVersion({
      tenantEnabled: await isTenantFlagEnabled(db, tenantId, "learnerExperienceV2"),
      killSwitchActive: readBooleanFromSource(process.env, killSwitchEnvVar("learnerExperienceV2"), false),
      clientCapabilities: capabilityParse?.success ? capabilityParse.data : null,
      isHomework: mode === "homework",
    });
    let servedExperienceVersion: ExperienceVersion = experienceResolution.experienceVersion;
    // The reserve cell carries the experience version its plan is realized
    // under, so the fill, the background refill and the primary claim all key
    // on the same version (shellReserveMatch reads an unversioned cell as V1).
    // A V2 request whose cell the planner serves as V1 (for example an
    // AAC-first learner without generated actions) keys on V1. Only the
    // explicit V1 fallback claim (resolveShellCandidate) asks for V1 otherwise.
    const reserveVersionFor = (cell: LeveledCell): ExperienceVersion =>
      effectiveExperienceVersionForCell({ ...cell, experienceVersion: experienceResolution.experienceVersion });
    const reserveCellFor = <C extends LeveledCell>(cell: C): C & { experienceVersion: ExperienceVersion } => ({
      ...cell,
      experienceVersion: reserveVersionFor(cell),
    });
    const adultAttestations = attestationsFor(body.supportAttestations, (request as any).auth?.role);
    // The learner's own stored accessibility preferences (learner-selected
    // supports + the described-narration variant; best-effort).
    const accessibilityPrefs = await readLearnerAccessibilityPrefs(db, learnerId, learningRouteLog.logger);
    // CC2 (CS3): the sensory profile's hyper sensitivity or calm mode turns
    // on low-stimulation presentation (best-effort).
    const sensoryProfile = await readLearnerSensoryProfile(db, learnerId, learningRouteLog.logger);
    const brainAccommodations = ((normalizeRow(brainRow) as any).active_accommodations as string[] | undefined) ?? [];
    // D-C: the governing profile's planning inputs (accessProfile,
    // cognitiveProfile, brain + required accommodations, and the early
    // supports whose required entries floor the access plan) come from ONE
    // derivation shared with the access-plan preview route.
    const governed = governedPlanningInputs({ lookup: governedLookup, tutorSlug, brainAccommodations, prefs: accessibilityPrefs });
    const { approvedRevision, requiredAccommodations, earlySupports } = governed;
    // Generated-lesson reserve: the profile revision a reserve lesson is pinned to.
    const reserveProfileRev = reserveProfileRevision({
      approvedRevisionId: approvedRevision?.id ?? null,
      brain: brainRow as any,
      confirmedSupports: governedLookup.confirmedSupports,
    });
    let reserveClaim: ClaimedShellReserve | null = null;
    let reserveRefill: ShellFillInput | null = null;
    // True once this pass selected generated content in a mode where the
    // authored template may serve instead (never llm_required).
    let gateFallbackEligible = false;
    let freshDeadlineMissed = false;
    // Owner direction 2026-12-03: true when a lesson stored ahead was served
    // before any fresh generation (generated-only tenants).
    let reserveFirst = false;
    const reserveCause = (): "stored_first" | "fresh_deadline" | "fresh_failed" =>
      reserveFirst ? "stored_first" : freshDeadlineMissed ? "fresh_deadline" : "fresh_failed";
    /**
     * Claim the oldest ready reserve lesson matching this plan and profile
     * (one winner). `replayed` is the stored session's reply when the same
     * Idempotency-Key already holds the claim.
     */
    const claimReserveLesson = async (ctx: ShellReserveContext) => {
      let claim: ClaimedShellReserve | null = null;
      try {
        claim = await claimShellReserve(db, ctx, { requestKey: prepareIdempotencyKey });
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_reserve.claim_failed", tutorSlug, err }, "reserve claim failed; no stored lesson served");
      }
      if (claim?.joined) {
        // A retry with the same Idempotency-Key: the same claim, the same session.
        const bound = await boundReserveSession(db, claim.item.id, tenantId);
        if (bound) {
          const replayed = await replayStoredSession(bound, { requireEnvelopeGate: true });
          return { claim: replayed ? claim : null, replayed };
        }
      }
      return { claim, replayed: null };
    };
    const generateFreshShellLesson = async (cell: LeveledCell) => {
      const store = dbScriptStore(db);
      // A reviewer-rejected active script is retired before retry. The
      // recovery may exempt the store from cache lookup for this one call
      // (for example, when the rejection was a reserve or certified row).
      // Keep the existing repeated-content protection: if an identical
      // active script was previously withdrawn we do not buy another call.
      if (gateRecovery?.forceFresh) store.loadActive = async () => null;
      // Renderer declarations select a newly generated plan. They never
      // change support authority or rewrite an in-progress / reserve lesson.
      const baseCell: LeveledCell = {
        ...cell,
        experienceVersion: cell.experienceVersion ?? experienceResolution.experienceVersion,
      };
      const requestedCell = capabilityParse?.success && capabilityParse.data.generated_actions === true
        ? { ...baseCell, accessibleActions: true as const } : baseCell;
      const generated = await resolveLeveledTemplate(store, requestedCell, learningRouteLog.logger, (params) =>
        generateLessonContent({ ...params, signal: prepareDeadlineCtrl.signal }),
      );
      if (gateRecovery && generated.outcome === "generated" && generated.scriptId === gateRecovery.rejectedScriptId) {
        return { outcome: "failed", reason: "served_gate_rejected" } as const;
      }
      return generated;
    };

    const resolveShellCandidate = async (rawCtx: ShellReserveContext, useReserve: boolean) => {
      const ctx: ShellReserveContext = {
        ...rawCtx,
        cell: { ...rawCtx.cell, experienceVersion: reserveVersionFor(rawCtx.cell) },
      };
      const fallbackToV1Reserve = async () => {
        if (ctx.cell.experienceVersion !== "v2" || !useReserve || prepareDeadlineCtrl.signal.aborted) {
          return null;
        }
        const v1Ctx: ShellReserveContext = { ...rawCtx, cell: { ...rawCtx.cell, experienceVersion: "v1" } };
        const v1Claim = await claimReserveLesson(v1Ctx);
        if (v1Claim.claim) {
          const qgPlan = (v1Claim.claim.item.qualityGateResult as { activityPlan?: { contractVersion?: string; slots?: any[] } } | null)?.activityPlan;
          servedExperienceVersion = resolveReserveExperienceVersion("v2", {
            activityPlan: qgPlan && Array.isArray(qgPlan.slots) ? (qgPlan as any) : null,
          });
          return v1Claim;
        }
        return null;
      };
      if (gateRecovery) {
        if (prepareDeadlineCtrl.signal.aborted) return { generated: null, claim: null, replayed: null };
        const next = await claimReserveLesson(ctx);
        if (next.claim && next.claim.item.id !== gateRecovery.rejectedReserveItemId) {
          return { generated: null, claim: next.claim, replayed: next.replayed };
        }
        return {
          generated: prepareDeadlineCtrl.signal.aborted ? null : await generateFreshShellLesson(ctx.cell),
          claim: null,
          replayed: null,
        };
      }
      if (useReserve && generatedOnly) {
        const first = await claimReserveLesson(ctx);
        if (first.replayed) return { generated: null, claim: first.claim, replayed: first.replayed };
        if (first.claim) {
          reserveFirst = true;
          return { generated: null, claim: first.claim, replayed: null };
        }
      }

      // A short timer is useful only with a matching, claimable fallback.
      // If it is taken while fresh generation runs, keep waiting for the
      // same generation within the existing prepare deadline.
      const raceReserve = useReserve && !generatedOnly &&
        await hasReadyShellReserve(db, ctx).catch(() => false);
      const work = generateFreshShellLesson(ctx.cell);
      if (raceReserve) {
        const raced = await withFreshDeadline(work, lessonFreshDeadlineMs());
        if (raced.timedOut) {
          const after = await claimReserveLesson(ctx);
          if (after.claim) {
            freshDeadlineMissed = true;
            void raced.late.then((late) => {
              recordFreshOutcome(tutorSlug, late?.outcome === "generated");
              learningRouteLog.logger.info(
                { event: "lesson_shell.late_fresh_result", tutorSlug, outcome: late?.outcome },
                "a fresh generation answered after the reserve was claimed; kept as a cached artifact",
              );
            });
            return { generated: null, claim: after.claim, replayed: after.replayed };
          }
        }
      }
      const generated = await work;
      if (useReserve) {
        recordFreshOutcome(tutorSlug, generated?.outcome === "generated");
        if (generated?.outcome === "failed" && !prepareDeadlineCtrl.signal.aborted) {
          const after = await claimReserveLesson(ctx);
          if (after.claim) return { generated, claim: after.claim, replayed: after.replayed };
          const v1Fallback = await fallbackToV1Reserve();
          if (v1Fallback) return { generated, claim: v1Fallback.claim, replayed: v1Fallback.replayed };
          return { generated, claim: null, replayed: null };
        }
      }
      return { generated, claim: null, replayed: null };
    };

    // Run each candidate through this same prepare composition, ending at
    // the gate. Re-resolve the plan and require the original match so a fill
    // cannot approve an old candidate under a concurrently changed plan.
    const reviewReserveCandidate =
      (ctx: ShellReserveContext): NonNullable<ShellFillInput["reviewCandidate"]> =>
      async (candidate) => {
        let verdict: ServedLessonGateResult | null = null;
        await runPrepareBody(createReplySink(), {
          match: shellReserveMatch(ctx),
          candidate,
          onVerdict: (gate) => { verdict = gate; },
        });
        return verdict;
      };
    const reserveReviewMatches = (ctx: ShellReserveContext) =>
      reserveReview && stableStringify(reserveReview.match) === stableStringify(shellReserveMatch(ctx));

    const refuseGateRecovery = async () => {
      recordPrepareGateAttempt({ tutorSlug, candidate: "generated", outcome: "unavailable" });
      return reply.code(503).send({
        ...gateRecovery?.refusal,
        ...(await readyTutorsWire().catch(() => ({}))),
      });
    };

    const readyTutorsWire = async () => {
      const readyTutors = await readyTutorsFor(db, {
        tenantId,
        learnerId,
        profileRevision: reserveProfileRev,
        excludeTutorSlug: tutorSlug,
        subjectOf: (slug) => (isTutorKey(slug) ? getTutorShell(slug)?.subject ?? null : null),
      });
      return readyTutors.length ? { readyTutors } : {};
    };
    /**
     * The reserve filler's answer for the cell this start planned. Only a
     * generated-only start fills (llm_required, or the bridge without its
     * authored fallback; the skip code predates the bridge and is kept for
     * callers). A lookahead fill (`reserveAssumeMastered`) whose planner has
     * nothing after the assumed objectives answers `no_next_objective` and
     * stores nothing. The answer names the cell's objective (skill code), so
     * the filler knows which objective it filled.
     */
    const reserveFillAnswer = async (
      ctx: ShellReserveContext & { subject: string; curriculumPin?: ShellFillInput["curriculumPin"] },
      opts: { planned: boolean; certified: boolean },
    ) => {
      const objectiveId = ctx.cell.skillCode;
      // Depth probe (fixture controller): count what this start's claim would accept; store nothing.
      if (reserveShare === "depth") {
        if (!opts.planned) return { status: "reserve_depth", claimable: 0, objectiveId: null };
        const { claimable, mismatch } = await countClaimableShellReserve(db, ctx);
        return { status: "reserve_depth", claimable, mismatch, objectiveId };
      }
      if (reserveShare === "pin") {
        if (!opts.planned) {
          reply.code(409);
          return { error: "objective_unavailable", objectiveId: null };
        }
        if (reserveExpectedObjectivePrefix && !objectiveId.startsWith(reserveExpectedObjectivePrefix)) {
          reply.code(409);
          return { error: "objective_drift", objectiveId };
        }
        const pinned = await pinShellReserve(db, {
          ...ctx,
          subject: ctx.subject,
          copies: reserveCopies,
          curriculumPin: ctx.curriculumPin ?? null,
        }, { reviewCandidate: reviewReserveCandidate(ctx) });
        if (pinned.status !== "reserve_pinned") reply.code(409);
        return pinned.status === "reserve_pinned" ? pinned : { error: "reserve_refused", ...pinned };
      }
      // CC9: the class unit this cell was planned for (and the day a fill
      // ahead is due), so the filler can look ahead to the next unit.
      const share = { ...(reserveShare ? { share: reserveShare } : {}), curriculumPin: ctx.curriculumPin ?? null };
      if (reserveAssumeMastered.length > 0 && (!opts.planned || reserveAssumeMastered.includes(objectiveId))) {
        return { status: "reserve_fill", filled: 0, refused: 0, depth: 0, skipped: "no_next_objective", objectiveId: null, ...share };
      }
      if (!generatedOnly) return { status: "reserve_fill", filled: 0, refused: 0, depth: 0, skipped: "not_llm_required", objectiveId, ...share };
      if (opts.certified) return { status: "reserve_fill", filled: 0, refused: 0, depth: 0, skipped: "certified_serves", objectiveId, ...share };
      const filled = await fillShellReserve(db, {
        ...ctx,
        trigger: reserveFillTrigger,
        reviewCandidate: reviewReserveCandidate(ctx),
        ...(reserveFillTarget !== undefined ? { targetLessons: reserveFillTarget } : {}),
      });
      return { status: "reserve_fill", ...filled, objectiveId, ...share };
    };
    const reported = (approvedRevision?.synthesisProfile as { reported?: { theme?: unknown } } | null)?.reported;
    const approvedTheme = release.managed && typeof reported?.theme === "string" ? reported.theme : null;
    const preferredTaskResponseMethod = requiredTaskSupportResponseMethod({
      earlySupports,
      accessProfile: governed.plannerInputs.accessProfile,
      requiredAccommodations: governed.plannerInputs.activeAccommodations,
    });

    // ---- Concept request (B3): server re-validation of a resolved concept --
    // The client may only NAME a concept the intake route resolved; the
    // registry, the tutor's domain and the content review policy decide.
    let conceptTarget: ConceptTargetInput | null = null;
    let conceptBundle: ConceptContentBundle | null = null;
    if (typeof body.conceptId === "string" && body.conceptId) {
      const entry = conceptCatalogEntry(body.conceptId);
      if (!entry) {
        return reply.code(404).send({ error: "Unknown concept", code: "concept_unknown", conceptId: body.conceptId });
      }
      if (mode !== "lesson") {
        return reply.code(409).send({ error: "A concept request starts a lesson, not homework", code: "concept_requires_lesson_mode" });
      }
      if (entry.mapping.subjectKey !== canonicalSubjectKey(identity.subject)) {
        return reply.code(409).send({
          error: `“${entry.mapping.label}” belongs to another tutor`,
          code: "concept_outside_tutor_domain",
          conceptId: entry.mapping.conceptId,
          conceptSubjectKey: entry.mapping.subjectKey,
        });
      }
      if (entry.bundle) {
        const resolvedBundle = await resolveEffectiveConceptBundle(db, entry.bundle);
        const draft = draftContentDecision(resolvedBundle);
        if (!draft.serve) {
          return state("empty_curriculum", {
            stateContext: { reason: "concept_content_pending_review", subject: identity.subject, conceptId: entry.mapping.conceptId },
          });
        }
        conceptBundle = resolvedBundle;
      }
      conceptTarget = conceptTargetFrom(entry, identity.subject);
      if (!conceptTarget) {
        return state("empty_curriculum", {
          stateContext: { reason: "concept_content_unavailable", subject: identity.subject, conceptId: entry.mapping.conceptId },
        });
      }
    }

    // ---- BX03 item 3: intake-resolved graph objective -----------------
    // Re-validated against the tutor's OWN graphs — the client echo of the
    // intake response is never trusted as-is, and an id outside this
    // subject's graphs is a typed 422, not a silent fallback walk.
    let intakeObjectiveSkillId: string | null = null;
    if (body.objectiveGraphSkillId && mode === "lesson" && !conceptTarget) {
      const node = walkGraphFor(identity.subject).get(body.objectiveGraphSkillId);
      if (!node) {
        return reply.code(422).send({
          error: "unknown_graph_skill",
          code: "unknown_graph_skill",
          graphSkillId: body.objectiveGraphSkillId,
          subject: identity.subject,
        });
      }
      intakeObjectiveSkillId = node.id;
    }

    // ---- BX03 item 7: open-topic request (kill-switched) ---------------
    const openTopicText =
      mode === "lesson" && !conceptTarget && !intakeObjectiveSkillId
        ? (body.openTopic?.subjectText ?? "").trim().slice(0, 200) || null
        : null;
    if (body.openTopic && !openTopicText) {
      return reply.code(422).send({
        error: "open_topic_invalid",
        code: "open_topic_invalid",
        message: "openTopic.subjectText is required (lesson mode, no other objective in the same request)",
      });
    }
    if (openTopicText && !openTopicLessonsEnabled()) {
      // Default OFF — on only after the open-topic scorecard is sealed (D-24).
      return reply.code(403).send({
        error: "open_topic_disabled",
        code: "open_topic_disabled",
        retryable: false,
      });
    }

    // ---- Instructional LanguageContext (Workstream 9) ----------------
    // Resolved from the REAL learner language-preference authority
    // (language_profiles.preferred_instruction_language, falling through
    // to the tenant's organization_language_policies default) — never the
    // hard-coded "en" this route used to pass straight to generation.
    // learning-svc's own generation/authoring path can only teach in
    // English today (every authored template + the lesson-script
    // generator are English-only), so a non-English preference is an
    // EXPLICIT, recorded fallback — never a silent one. Best-effort: a
    // read failure degrades to the same honest "default" resolution the
    // no-preference-found case produces, and never blocks the lesson.
    const languageContext: LanguageContext = await resolveLanguageContext(db, {
      learnerId,
      tenantId,
    });
    if (languageContext.fallbackApplied && languageContext.requestedInstructionLanguage) {
      learningRouteLog.logger.info(
        {
          event: "lesson_shell.instruction_language_fallback",
          learnerId,
          tutorSlug,
          requestedInstructionLanguage: languageContext.requestedInstructionLanguage,
          servedInstructionLanguage: languageContext.instructionLanguage,
          fallbackReason: languageContext.fallbackReason,
        },
        "requested instruction language is not instructionally certified; serving the explicit English fallback",
      );
    }

    // ---- Curriculum retrieval binding (Workstream 8, point 4) ---------
    // Best-effort curriculum-svc version+digest pin so a GroundingReceipt
    // can cite a REAL curriculum source/version rather than none. Never
    // blocks: an unreachable curriculum-svc degrades to null pins, which
    // the grounding gates report as an honest "not-run", not a fabricated
    // pass (see grounding-gates.ts runSourceIntegrityGate).
    const curriculumVersionPin = await fetchCurriculumVersion();

    // Entitlement + weekly usage (server-side; same policy as the legacy path).
    const callerRole = (request as any).auth?.role;
    const allowUngated = String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";
    let sessionAccess: Awaited<ReturnType<typeof resolveSessionAccess>>["access"] | null = null;
    // The reserve filler is a service caller, but a reserve is only made for a
    // learner the entitlement would serve: it is gated like the learner.
    if ((callerRole !== "service" || reserveFillRequest || overviewPrewarmRequest) && !allowUngated) {
      const subjectId = getSubjectsForTutor(tutorSlug)[0] ?? null;
      if (subjectId) {
        const { access: a } = await resolveSessionAccess(db, {
          learnerId, tenantId, tutorKey: tutorSlug, subjectId, requestedAt: new Date(),
        });
        sessionAccess = a;
        if (!a.allowed) {
          const status = a.denialReason === "quota_exhausted" ? "weekly_limit_reached" : "subscription_needed";
          return state(status, {
            stateContext: {
              reason: a.denialReason,
              planId: a.planId,
              remainingSeconds: a.remainingSeconds ?? null,
              resetsAt: a.resetsAt ?? null,
              recommendedPlanId: a.recommendedPlanId ?? null,
              upgradeAction: a.upgradeAction ?? null,
            },
          });
        }
      }
    }

    // Resume path: an in-flight shell session for this tutor within 7 days.
    const candidates = await db
      .select()
      .from(lessonSessions)
      .where(and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tutorSku, tutorSku),
        inArray(lessonSessions.status, ["CONTENT_READY", "IN_PROGRESS"]),
      ))
      .orderBy(desc(lessonSessions.startedAt))
      .limit(5);
    const now = new Date();
    const resumable = candidates.find((row: any) => {
      const s = shellOf(row);
      return sessionMatchesRelease(release, row) && s && s.mode === mode && isResumable(s.state, s.lesson, now);
    });

    // Generated-only serving (C10). In a deployment configured for an llm
    // mode, the incident kill switch PAUSES the lessons generation writes —
    // it never switches the learner to an authored template. The decision is
    // taken here, after the saved-session lookup and before anything is
    // planned: resume stays exactly as it is (a session is pinned to the
    // version it was served), and only a FRESH start is refused, below. An
    // explicitly configured authored_only deployment is not paused by the
    // switch (there is no generation to stop) and serves as before while it
    // is pending certification.
    // CR-E: under llm_required a concept request is generated too (the
    // bundle is grounding, not the lesson), so the pause stops it as well.
    // Homework mode is the dedicated Socratic stage, not a lesson: never
    // paused, never generated.
    const lessonServing = lessonServingDecision();
    const freshStartPaused =
      lessonServing.state === "paused" &&
      generationOwnsLessonStart({ mode, reviewedConceptLesson: conceptBundle !== null, configuredMode: lessonServing.configuredMode });

    // teaching-runtime/v1 (request 5): a requested resume that did not happen.
    let resumeMiss: { requestedSessionId: string; reason: ResumeUnavailableReason } | null = null;
    if (body.resumeSessionId && !reserveReview) {
      // EXACT target only (D2 deep link). The former `?? resumable` fallback
      // meant a stale link silently resumed a DIFFERENT session than the one
      // the learner tapped: the card would say one lesson and the shell would
      // open another. An unknown id now falls through to a fresh prepare,
      // which is the honest answer to "that saved lesson is gone".
      const row = candidates.find((r: any) => r.id === body.resumeSessionId);
      // C04: the resume write re-reads the row under the lock so it can never
      // carry the candidate list's stale copy over a concurrent answer or
      // support-event commit; a row that vanished meanwhile falls through
      // to a fresh prepare like an unknown id.
      const resumed = row
        ? await withLockedShell(db, row.id, async (tx, locked, s) => {
            if (!locked || !s || (locked.status !== "CONTENT_READY" && locked.status !== "IN_PROGRESS")) return null;
            const savedBinding = s.todayBinding;
            if (todayOccurrence && (!savedBinding || savedBinding.taskOccurrenceId !== todayOccurrence.id ||
                savedBinding.commandId !== body.todayCommandId ||
                (body.todayLessonId && savedBinding.lessonId !== body.todayLessonId))) return null;
            // Profile Visibility & Recap pack (P12): resume is a safe
            // boundary — the CURRENT governing outcome re-resolves the
            // support plan before any new scored work; saved work is kept.
            const [assigned] = await tx
              .select({ id: lessonSessionExplainers.id })
              .from(lessonSessionExplainers)
              .where(eq(lessonSessionExplainers.lessonSessionId, row.id))
              .limit(1);
            const supportRec = reconcileShellSupports({
              previous: s.supportLedger ?? null,
              renderProfile: s.renderProfile,
              lookup: governedLookup,
              tutorSlug,
              skillCode: s.lesson.skillCode ?? null,
              activeAccommodations: brainAccommodations,
              accessPlan: null,
              prefs: accessibilityPrefs,
              clientCapabilities,
              adultAttestations,
              explainerServed: Boolean(assigned),
              describedVariant: Boolean((accessibilityPrefs as { audioFirst?: unknown } | null)?.audioFirst),
            });
            if (supportRec.ledger.readiness.status === "blocked_recoverable") {
              // A required support cannot be delivered here: keep the saved
              // session exactly as it was (clock not resumed), record the plan.
              await saveShell(tx, row.id, locked, { ...s, renderProfile: supportRec.renderProfile, supportLedger: supportRec.ledger });
              return { ...s, renderProfile: supportRec.renderProfile, supportLedger: supportRec.ledger, supportBlocked: true as const, supportChanged: supportRec.changed };
            }
            const next = { ...s, state: resumeShell(s.state, now), renderProfile: supportRec.renderProfile, supportLedger: supportRec.ledger };
            await saveShell(tx, row.id, locked, next, { status: "IN_PROGRESS" });
            return { ...next, supportBlocked: false as const, supportChanged: supportRec.changed };
          })
        : null;
      if (row && resumed && resumed.supportLedger) {
        await recordSupportDecision(db, { tenantId, learnerId, lessonSessionId: row.id, tutorSlug, boundary: "resume", ledger: resumed.supportLedger, log: learningRouteLog.logger });
        await logShellEvent(db, {
          sessionId: row.id, tenantId, learnerId, tutorSlug,
          eventType: resumed.supportChanged ? "profile_reconciled" : "support_readiness_evaluated",
          payload: {
            boundary: "resume",
            revision: resumed.supportLedger.revision,
            status: resumed.supportLedger.readiness.status,
            reasonCodes: resumed.supportLedger.readiness.reasonCodes,
            requiredKeys: requiredKeysOf(resumed.supportLedger),
          },
        });
      }
      if (row && resumed?.supportBlocked) {
        return state("support_unavailable", {
          sessionId: row.id,
          resume: {
            sessionId: row.id,
            stepIndex: resumed.state.stepIndex,
            lessonTitle: resumed.lesson.title,
            savedAt: resumed.state.pausedAt ?? resumed.state.clockAt,
            assignmentVersion: resumed.entry?.assignmentVersion ?? null,
          },
          supports: projectSupportsForClient(resumed.supportLedger!),
          profileStatus: profileLookup.status,
          reconciliation: resumeReconciliation(resumed.governingProfileRevisionId, approvedRevision?.id ?? null, requiredAccommodations),
          stateContext: { reason: "required_support_unavailable", subject: identity.subject },
        });
      }
      if (row && resumed) {
        await logShellEvent(db, {
          sessionId: row.id, tenantId, learnerId, tutorSlug,
          eventType: "lesson_resumed", payload: { stepIndex: resumed.state.stepIndex },
        });
        // Resumed sessions keep their explainer reachable (watch-again /
        // I'm-stuck support) but the client never re-offers a settled gate —
        // the server ledger inside the descriptor carries that state.
        let resumedOffer: PreparedExplainerOffer = {};
        if (await lessonExplainersEnabledForTenant(db, tenantId)) {
          try {
            const generated = row.contentSource === "generated" || row.contentSource === "generated_reviewed";
            const locale = resumed.contentLocale ?? (generated ? (await resolveServedShellOverviewCell(db, row))?.locale : undefined);
            if (generated && generatedExplainerLanguageUnsupported(locale)) {
              resumedOffer = { explainerUnavailableReason: "language_unsupported" };
            } else {
              const explainer = await readWelcomeExplainer(db, {
                lessonSessionId: row.id,
                tenantId,
                learnerId,
                visualsFirst: Boolean(resumed.renderProfile?.visualsFirst),
                pacingSupport: resumed.adaptation.pacing === "slow" || Boolean(resumed.renderProfile?.chunking),
              });
              if (explainer) resumedOffer = { explainer };
            }
          } catch (err) {
            learningRouteLog.logger.warn({ event: "lesson_explainer.resume_fetch_failed", err }, "explainer fetch failed on resume (non-fatal)");
          }
        }
        const resumedContentVersion = servedContentVersion(resumed.lesson.steps as unknown[]);
        const resumedQuarantine = (await activeQuarantinesFor(db, { contentVersion: resumedContentVersion }))[0] ?? null;
        // A resumed deferred-placement lesson says so too (same served shape).
        return state(servedStatus, {
          ...(placementDeferral ? { placementDeferral: placementDeferralWire(placementDeferral) } : {}),
          sessionId: row.id,
          lesson: learnerProjectors(isSessionExperienceV2(resumed)).lesson(
            await withholdWholeLearnerStepsResolved(
              db,
              await hydrate(storedLessonFor(resumed, learningRouteLog.logger, "resume")),
              await servePolicyFor(),
              { locale: wholeLearnerSessionLocale(resumed.lesson, (row as any).qualityGateResult) },
            ),
            resumed.renderProfile,
          ),
          stepIndex: resumed.state.stepIndex,
          renderProfile: resumed.renderProfile,
          shellState: pickShellState(resumed.state),
          ...(resumed.todayBinding ? { todayBinding: resumed.todayBinding } : {}),
          // F1: a resumed client learns here whether the served version is
          // under correction and what to do with saved work.
          contentVersion: resumedContentVersion,
          contentStatus: resumedQuarantine
            ? { serving: false, quarantined: true, incidentId: resumedQuarantine.incidentId, savedWorkPolicy: resumedQuarantine.savedWorkPolicy, replacementRef: resumedQuarantine.replacementRef }
            : { serving: true, quarantined: false },
          // The session comes back the way the learner left it (D1).
          ...(resumed.state.responseMethod ? { responseMethod: resumed.state.responseMethod } : {}),
          ...resumedOffer,
          // R5: the CURRENT governing revision is reconciled before new
          // scored work; a changed revision is reported with the required
          // accommodations now in force (saved work is kept).
          profileStatus: profileLookup.status,
          reconciliation: resumeReconciliation(resumed.governingProfileRevisionId, approvedRevision?.id ?? null, requiredAccommodations),
          supports: resumed.supportLedger ? projectSupportsForClient(resumed.supportLedger) : null,
          planVersion: resumed.state.adaptive?.planVersion ?? 0,
          // teaching-runtime/v1: the saved picture, demonstration position and help history.
          ...teachingWireForStored(resumed),
          // task-support@v1: saved partial work + served supports (classes only).
          // learner-work/v1: plus the receipt of each step's saved work.
          taskSupport: {
            ...taskSupportWire(resumed.state),
            work: await learnerWorkResumeReceipts(db, { sessionId: row.id, tenantId, learnerId: row.learnerId, lesson: resumed.lesson, state: resumed.state }),
            ...studioDraftsWire(resumed.lesson, resumed.state),
          },
          // Generated-lesson reserve: a resumed reserve lesson is the exact
          // claimed generation, and says so (adult provenance).
          ...reserveWireOf((row as any).qualityGateResult),
          agentic: await agenticProbe,
        });
      }
      // The resume target cannot be resumed. A client that opted into
      // `resume_unavailable` is told so and nothing is prepared; any other
      // client keeps the earlier fresh lesson, which now says (resumeOutcome)
      // that the requested session was not resumed.
      const reason = await resumeMissReason(db, { sessionId: body.resumeSessionId, learnerId, tutorSku, mode });
      if (todayOccurrence) return todayRefusal();
      resumeMiss = { requestedSessionId: body.resumeSessionId, reason };
      learningRouteLog.logger.info(
        { event: "lesson_shell.resume_target_missing", learnerId, tutorSlug, resumeSessionId: body.resumeSessionId, reason },
        "requested resume session is not resumable",
      );
      if (Array.isArray(body.acceptsStatuses) && body.acceptsStatuses.includes(RESUME_UNAVAILABLE_CODE)) {
        const refusal: ResumeUnavailableRefusal = {
          error: RESUME_UNAVAILABLE_CODE,
          code: RESUME_UNAVAILABLE_CODE,
          resumeUnavailable: { requestedSessionId: body.resumeSessionId, reason, recovery: { action: "start_fresh" } },
        };
        return reply.code(409).send(refusal);
      }
    } else if (resumable && !body.startFresh && !todayOccurrence && !reserveFillRequest && !overviewPrewarmRequest && !reserveReview) {
      const s = shellOf(resumable)!;
      return state("resume", {
        resume: {
          sessionId: resumable.id,
          stepIndex: s.state.stepIndex,
          lessonTitle: s.lesson.title,
          savedAt: s.state.pausedAt ?? s.state.clockAt,
          assignmentVersion: s.entry?.assignmentVersion ?? null,
        },
      });
    }
    // Keep the saved session resumable until the replacement commits.
    const supersededSessionId =
      body.startFresh && !body.resumeSessionId && !todayOccurrence && !reserveFillRequest && !overviewPrewarmRequest
        ? resumable?.id ?? null
        : null;

    if (freshStartPaused) {
      // Honest, typed and retryable: its own code, distinct from the
      // "preparing" 503 a generation failure answers. Nothing has been
      // planned, generated, charged or scored, and no session row exists. A
      // saved session was offered or resumed above. The pointer below lets
      // the client offer it again after a paused fresh start.
      const saved = resumable ? shellOf(resumable) : null;
      const refusal = { code: LESSON_GENERATION_PAUSED_CODE, reason: LESSON_GENERATION_PAUSED_REASON };
      recordLessonServingRefusal({ ...refusal, tutorSlug });
      learningRouteLog.logger.warn(
        {
          event: "lesson_serving_refused",
          learnerId,
          tutorSlug,
          mode,
          receipt: buildLessonServingDecisionReceipt({
            decision: lessonServing,
            tenantId,
            start: { mode, tutorSlug },
            refusal,
          }),
        },
        "lesson generation is paused by the kill switch; returning the typed 503 paused state (no authored substitute)",
      );
      return reply.code(503).send({
        error: LESSON_GENERATION_PAUSED_CODE,
        code: LESSON_GENERATION_PAUSED_CODE,
        retryable: true,
        state: "paused",
        reason: LESSON_GENERATION_PAUSED_REASON,
        languageState,
        ...(resumable && saved
          ? {
              resume: {
                sessionId: resumable.id,
                stepIndex: saved.state.stepIndex,
                lessonTitle: saved.lesson.title,
                savedAt: saved.state.pausedAt ?? saved.state.clockAt,
                assignmentVersion: saved.entry?.assignmentVersion ?? null,
              },
            }
          : {}),
      });
    }

    // Adaptation profile (brain-svc model → deterministic fallback). The
    // fallback reads the stored support profile as brain-svc does (CC5).
    const storedSupportProfile = readStoredSupportProfile(learnerRow.supportProfile, learnerId);
    if (storedSupportProfile.state === "invalid") {
      learningRouteLog.logger.warn(
        { learnerId, reason: storedSupportProfile.reason },
        "learners.support_profile does not validate; the adaptation fallback ignores it",
      );
    }
    const shellSupportProfile = supportProfileOrNull(storedSupportProfile);
    // CC7: the closed support codes ai-svc receives beside the access plan on
    // every generation cell below. The reserve claims and fills by those
    // cells' grounding key, which binds this block's digest, so the reserve
    // is covered too. Null without a valid profile: those cells are unchanged.
    const shellSupportContext = lessonSupportContextFor({
      subject: identity.subject,
      supportProfile: shellSupportProfile,
      adultAccommodations: governed.plannerInputs.activeAccommodations,
      dateOfBirth: learnerRow.dateOfBirth,
    });
    const adaptation = await fetchAdaptationProfile({
      learnerId, tenantId, tutorSlug,
      supportProfile: shellSupportProfile,
      brainRow: normalizeRow(brainRow),
      baseline: profileRow
        ? {
            baselineAssessmentId: null,
            baselineCompletedAt: profileRow.baselineCompletedAt ? new Date(profileRow.baselineCompletedAt).toISOString() : null,
            subjectThetas: (profileRow.subjectThetas as Record<string, number> | null) ?? null,
          }
        : null,
      gradeLevel,
      log: learningRouteLog.logger,
    });
    // B3/P06: an approved REQUIRED accommodation reaches the renderer even
    // when the brain-derived render profile lacks it, before composition
    // (chunking, reduced choices … shape the composed steps).
    adaptation.renderProfile = enforceRequiredRenderFlags(adaptation.renderProfile, earlySupports, accessibilityPrefs, sensoryProfile);
    adaptation.renderProfile = renderProfileWithAppliedVariation(adaptation.renderProfile, appliedVariation);

    // CANONICAL INSTRUCTIONAL TARGET (syllabus-sync WS3): resolve the ONE
    // authoritative target — live brain-svc resolver + policy-filtered
    // Classroom Sync focus — BEFORE any lesson/skill/template selection.
    // The same decision plane the general sessions route uses; failure is a
    // typed unavailable target persisted as degraded provenance, never a
    // silent generic lesson.
    const targetBundle: ResolvedTargetBundle = await resolveInstructionalTarget({
      learnerId,
      subject: identity.subject,
      tenantId,
      supplementalRequested: body.supplemental === true,
      // CC9: a reserve fill ahead resolves the target as it stands that day.
      ...(reserveOn ? { on: reserveOn } : {}),
      // CC-14: enables the direct weekly-plan overlay (no-LMS mode).
      db,
      ctx: { learnerId, correlationId: (request as any).id },
      // BX08: an explicit holiday-item launch outranks the break target.
      holidayPlanItemId: typeof body.holidayPlanItemId === "string" && body.holidayPlanItemId ? body.holidayPlanItemId : null,
      // BX08: today's approved item is found implicitly ONLY on a plain
      // lesson launch — a concept / intake objective / open topic / LMS or
      // teacher-assigned / homework / supplemental launch is the child's (or
      // teacher's) own ask and is never re-routed onto (or credited to) it.
      implicitHolidayItem:
        mode === "lesson" &&
        body.supplemental !== true &&
        !conceptTarget &&
        !intakeObjectiveSkillId &&
        !openTopicText &&
        !assignmentEntry &&
        !(typeof body.lmsAssignmentId === "string" && body.lmsAssignmentId),
    });
    // Holiday-plan item launch (WS3 rule F): a parent-approved ACTIVE plan
    // item is the IMMEDIATE target. Verified server-side (plan is this
    // learner's and ACTIVE); an invalid launch is a typed refusal, never a
    // silently different lesson. BX08: without an explicit id, today's open
    // item (plan timezone) found by the resolver takes this same path.
    let holidayLaunch: HolidayLaunch | null = null;
    const explicitHolidayItemId =
      typeof body.holidayPlanItemId === "string" && body.holidayPlanItemId ? body.holidayPlanItemId : null;
    if (explicitHolidayItemId && !(await isTenantFlagEnabled(db, tenantId, "holidayPlans"))) {
      return reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans", code: "feature_disabled" });
    }
    const holidayLookup =
      targetBundle.holidayLaunch ??
      (explicitHolidayItemId
        ? await loadHolidayLaunch(db, { learnerId, itemId: explicitHolidayItemId, subject: identity.subject, origin: "explicit" })
        : null);
    if (holidayLookup) {
      if (!holidayLookup.ok && holidayLookup.code === "holiday_item_not_found") {
        return reply.code(404).send({ error: "Holiday plan item not found", code: "holiday_item_not_found" });
      }
      if (!holidayLookup.ok && holidayLookup.code === "holiday_item_quarantined") {
        return reply.code(409).send({
          error: "This holiday plan activity is unavailable",
          code: "holiday_item_quarantined",
        });
      }
      if (!holidayLookup.ok) {
        return reply.code(409).send({
          error: `The holiday plan is ${holidayLookup.code === "holiday_plan_not_active" ? holidayLookup.planStatus.toLowerCase() : "unavailable"}, ask your parent to resume it`,
          code: "holiday_plan_not_active",
        });
      }
      holidayLaunch = holidayLookup.launch;
      if (!reserveReview && !reserveFillRequest) {
        const { markHolidayPlanItem } = await import("@aivo/db");
        // The launch itself is the durable "started" progress mark (idempotent
        // per item — a relaunch does not duplicate).
        await markHolidayPlanItem(db, {
          itemId: holidayLaunch.itemId,
          planId: holidayLaunch.planId,
          learnerId,
          tenantId: holidayLaunch.tenantId,
          action: "start",
          movedToDate: null,
          idempotencyKey: `holiday-start|${holidayLaunch.itemId}`,
          actorKind: "learner",
        });
      }
    }
    const externalFocusEntry = holidayLaunch ? null : targetBundle.externalFocusEntry;
    const externalFocusRun = externalFocusEntry !== null && body.supplemental !== true;
    // CC11 (audit S5): the version, unit and objective this lesson teaches.
    // Under approved classwork that formed the planner's target, these are
    // the alignment's, not the resolver's active unit and objective list.
    const taughtPins = taughtCurriculumPins(targetBundle);
    // CC9 (audit S4): the class curriculum a reserve row filled here is
    // written for; the offline envelope route checks it against the live one.
    const reserveCurriculumPin = {
      curriculumVersionId: taughtPins.curriculumVersionId,
      unitId: taughtPins.curriculumUnitId,
      ...(reserveOn ? { effectiveOn: reserveOn } : {}),
    };
    // Persisted provenance blob: resolver provenance + the exact external
    // focus identity when one steers this session (mirrors sessions.ts).
    const focusProv = (externalFocusEntry?.provenance ?? {}) as Record<string, unknown>;
    // The item's own objective rides the holiday leg, so every later read of
    // the "Why this lesson" card builds the same card the prepare did.
    const holidayProv = holidayLaunch
      ? {
          holiday: {
            planId: holidayLaunch.planId,
            itemId: holidayLaunch.itemId,
            planDay: holidayLaunch.planDay,
            planLength: holidayLaunch.planLength,
            objectiveText: holidayLaunch.objectiveText,
          },
        }
      : {};
    // B08/CC-14: persist the weekly plan's EXACT identity + the objective
    // this session teaches — the per-learner progression evidence
    // (fetchCompletedWeeklyObjectiveIndexes) reads this block back, and a
    // receipt can name what was actually planned instead of objectives[0].
    const weeklyPlanProv =
      targetBundle.plannerTargetSource === "weekly_plan" && targetBundle.weeklyPlan
        ? {
            weeklyPlan: {
              id: targetBundle.weeklyPlan.id,
              revision: targetBundle.weeklyPlan.revision,
              weekStart: targetBundle.weeklyPlan.weekStart,
              weekEnd: targetBundle.weeklyPlan.weekEnd,
              objectiveIndex: targetBundle.weeklyPlan.selectedObjective?.index ?? null,
              // SG07: evidence binds to the plan objective's stable id and
              // wording digest under this revision, not to the position.
              planObjectiveId: targetBundle.weeklyPlan.selectedObjective?.planObjectiveId ?? null,
              objectiveContentHash: targetBundle.weeklyPlan.selectedObjective?.objectiveContentHash ?? null,
              objectiveId: targetBundle.weeklyPlan.selectedObjective?.id ?? null,
              objectiveText: targetBundle.weeklyPlan.selectedObjective?.text ?? null,
            },
          }
        : {};
    const curriculumProvenanceBlob: Record<string, unknown> = externalFocusRun
      ? {
          ...targetBundle.provenance.curriculumProvenance,
          ...holidayProv,
          ...weeklyPlanProv,
          externalFocus: {
            queueEntryId: externalFocusEntry!.id,
            sourceType: externalFocusEntry!.sourceType,
            selectionReason: externalFocusEntry!.priorityReason,
            itemId: externalFocusEntry!.item?.id ?? null,
            itemTitle: externalFocusEntry!.item?.title ?? null,
            itemKind: externalFocusEntry!.item?.itemKind ?? null,
            alternateUrl: externalFocusEntry!.item?.alternateUrl ?? null,
            dueAt: externalFocusEntry!.dueAt,
            provider: (focusProv.provider as string | undefined) ?? null,
            connectionId: (focusProv.connectionId as string | undefined) ?? null,
            externalCourseId: (focusProv.externalCourseId as string | undefined) ?? null,
            alignmentId: (focusProv.alignmentId as string | undefined) ?? null,
            reviewStatus: (focusProv.reviewStatus as string | undefined) ?? null,
            // R07: TRUE only when the alignment actually formed the planner's
            // immediate objective (same published version, valid objective) —
            // a provenance label must never overstate what the lesson taught.
            plannerConsumedExternalFocus:
              targetBundle.plannerTargetSource === "external_alignment",
          },
        }
      : { ...targetBundle.provenance.curriculumProvenance, ...holidayProv, ...weeklyPlanProv };

    // Selection + composition (deterministic; failure = tutor_unavailable, never a chat fallback).
    let composed: ComposedLesson;
    /** The attach context composition used, for the final answer-isolation re-check. */
    let teachingAttachCtx: TeachingAttachContext | null = null;
    /** SERVER-ONLY keyed answers of a bank item bound after composition. Never served or logged. */
    let boundItemAnswers: string[] = [];
    let selection;
    let adaptivePlan: PlannedAdaptiveLesson | null = null;
    /** Per-skill durable evidence (latest masteryAfter per graph skill) from
     * the planner's read of past sessions — the served skill's own prior
     * seeds the session's mastery start (IX02). Null when no plan ran. */
    let servedSkillEvidence: ReadonlyMap<string, { latestScore: number }> | null = null;
    /** BX03 item 7: the resolved open-topic serve (generated; there is no
     * authored content for a topic outside the graphs). */
    let openTopicServe: {
      subjectText: string;
      slug: string;
      skillCode: string;
      template: LessonTemplate;
      scriptId: string;
      model: string | null;
      promptVersion: string | null;
      modelPolicyVersion: string | null;
      contentHash: string | null;
      qualityGateResult: Record<string, unknown> | null;
      safetyGateResult: Record<string, unknown> | null;
      generatedAt: Date | null;
      groundingReceipt: unknown;
      certified: Record<string, unknown> | null;
    } | null = null;
    /** B01: the empty-authored-cell path already resolved its certified/
     * generated serve; the normal generation branch below must not run. */
    let emptyCellGenerated = false;
    const scriptMode = effectiveLessonScriptModeForTenant(tenantId);
    /**
     * A lesson-mode start under this tenant's mode gets a generated lesson or
     * a typed unavailable state, never an authored template: llm_required,
     * and llm_test_bridge unless AIVO_TEST_BRIDGE_AUTHORED_FALLBACK is on
     * (owner direction 2026-12-03, Phase A). Every "generated or typed 503"
     * branch below reads this, not the mode name.
     */
    const generatedOnly = servesGeneratedLessonsOnly(scriptMode);
    /**
     * CR-E: under llm_required a concept request with a bundle is answered
     * with a GENERATED lesson for the concept's target, grounded in the
     * bundle's reviewed content and pinned to its digest. The bundle's own
     * lesson template, its prerequisite bridge lessons and its prerequisite
     * teaching steps are not served.
     */
    const conceptLessonGenerated =
      conceptBundle !== null &&
      mode === "lesson" &&
      (scriptMode === "llm_required" || scriptMode === "llm_test_bridge");
    let effectiveSkillCode = "";
    /** BX01: the served template's declared skill-graph ids (evidence keys). */
    let servedGraphSkillIds: string[] = [];
    // teaching-runtime/v1: the realization a teaching program actually served (its picture).
    let servedTeachingReceipt: TeachingRealizationReceipt | null = null;
    /** The band a placement probe is served at (IX02): persisted on the
     * session so a GENERATED probe lesson (no registry span) can still
     * write its band at completion. */
    let probeServeLevel: string | null = null;
    /** BX01: "practice_only" templates emit no graph-skill evidence. */
    let servedEvidenceRole: "graph" | "practice_only" = "graph";
    /** sha256:<hex> over the SERVED template (generated or authored). */
    let servedContentHash: string | null = null;
    let overviewPrewarmLesson: Lesson | null = null;
    /** Certified authored-variant serve facts (authored_only gate, 0232). */
    let servedVariant: { contentVersion: string; actualReadability: number | null } | null = null;
    let provenance: ServeProvenance = {
      contentSource: "authored",
      generationMode: scriptMode,
      generatedScriptId: null,
      contentModel: null,
      promptVersion: null,
      modelPolicyVersion: null,
      qualityGateResult: null,
      safetyGateResult: null,
      fallbackReason: null,
      contentGeneratedAt: null,
      contentHash: null,
    };
    let instructionContract: LessonInstructionContract | null = null;
    let contractConformance: LessonConformanceResult | null = null;
    let servingQualification: ServingQualification | null = null;
    /** A05: the persisted frontier row this prepare read (optimistic-lock base). */
    let priorFrontier: PriorFrontierRow | null = null;
    /** Profile Visibility & Recap pack: the task's support plan (resolved after planning). */
    let taskSupports = { supports: earlySupports, subjectSlug: null as string | null };
    let prerequisiteState: PrepareLessonResponse["prerequisiteState"] = null;
    let assignmentSteeringMeta: {
      teacherAlignment: "on" | "off";
      matchedSkillIds: string[];
    } | null = null;
    try {
      const recent = await db
        .select({
          sessionData: lessonSessions.sessionData,
          masteryAfter: lessonSessions.masteryAfter,
          completedAt: lessonSessions.completedAt,
        })
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tutorSku, tutorSku),
          eq(lessonSessions.status, "COMPLETED"),
        ))
        .orderBy(desc(lessonSessions.completedAt))
        .limit(50);
      const recentTemplateIds = recent
        .slice(0, 3)
        .map((r: any) => shellOf(r)?.templateId)
        .filter((id: unknown): id is string => typeof id === "string");

      // Phase 3 (G4) → WS5 (R07): durable mastery evidence from past
      // sessions drives the skill walk through the ONE canonical per-skill
      // evidence state — recency-ordered and regression-aware. "Any session
      // ever scored >= 70" is no longer mastery; a newer weaker result
      // changes the next lesson.
      const skillEvidence = deriveSkillEvidenceState(
        recent as Array<{ masteryAfter: unknown; completedAt: Date | string | null }>,
        { now },
      );
      // Reserve lookahead (internal fill only, parsed above): plan as if the
      // learner had mastered the current objective, exactly the state their
      // own completed sessions produce. The mastered set, the prerequisite
      // walk's evidence ("met") and the gap set below all derive from this
      // one map, so the planner picks the NEXT objective in the plan.
      for (const skillId of reserveAssumeMastered) skillEvidence.set(skillId, assumedMasteredEvidence(skillId, now));
      const masteredSkillIds = masteredSkillIdsFrom(skillEvidence);
      servedSkillEvidence = skillEvidence;
      // BX01: the sequencer walks graph ids, so rotation must see the graph
      // skills recent sessions actually taught, not only the display
      // skillCode. The readiness projection rotates with the same helper.
      const recentSkillIds = recentSkillIdsOf(
        (recent as Array<{ sessionData: unknown }>).map((r) => {
          const sh = shellOf(r as never);
          return sh ? { skillCode: sh.lesson.skillCode, graphSkillIds: sh.graphSkillIds } : null;
        }),
      );

      // Phase 4 / AIVO-P1-11 → A07: the governed profile revision is an
      // INPUT to planning, not a post-hoc stamp. It was read ONCE above
      // (typed lookup, both modes) and is pinned on the persisted plan.

      // ADAPTIVE PLANNER (Correction Initiative §8): the single assembly
      // point — curriculum target × access plan × mastery evidence ×
      // prerequisite bridge. No lesson-mode path may bypass it (the
      // no-bypass CI gate pins this call). The planner is deterministic
      // policy; generation below only writes words inside the plan.
      const brainNorm = normalizeRow(brainRow) as any;
      let homeworkInterestTheme: string | null = null;
      if (mode === "lesson") {
        // abc-design §C: the district's foundation-planning policy from
        // the existing per-tenant settings store (platform default when
        // absent), plus the learner's observed median mastery gain.
        const [districtRow] = await db
          .select({ featureOverrides: districtSettings.featureOverrides })
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, tenantId))
          .limit(1);
        const foundationPolicy = resolveFoundationPolicy(districtRow?.featureOverrides ?? null);
        // A05: concept-specific evidence for the prerequisite walk — the
        // canonical session evidence, plus (for a concept request) the
        // learner's latest provisional entry check for that concept. A
        // recorded gap overturns a band assumption; stale/supported stay
        // distinct from met.
        const prerequisiteEvidence = new Map<string, PrerequisiteEvidenceStatus>();
        for (const [id, st] of skillEvidence) prerequisiteEvidence.set(id, prerequisiteEvidenceFromSkillState(st.status));
        if (conceptTarget) {
          try {
            const fromEntryCheckMeta = await loadEntryCheckPrerequisiteEvidenceWithMeta(db, {
              tenantId,
              learnerId,
              domain: canonicalSubjectKey(identity.subject) ?? identity.subject,
              conceptId: conceptTarget.conceptId,
              now,
            });
            for (const [id, st] of fromEntryCheckMeta.evidence) {
              const sessionEv = skillEvidence.get(id);
              const sessionLatestMs = sessionEv?.latestAt ? Date.parse(sessionEv.latestAt) : NaN;
              const entryCompletedMs = fromEntryCheckMeta.completedAt?.getTime() ?? NaN;
              if (
                !skillEvidence.has(id) ||
                (!Number.isNaN(entryCompletedMs) && !Number.isNaN(sessionLatestMs) && sessionLatestMs < entryCompletedMs)
              ) {
                prerequisiteEvidence.set(id, st);
              }
            }
          } catch (err) {
            learningRouteLog.logger.warn({ event: "lesson_shell.entry_check_evidence_read_failed", err }, "entry-check evidence unreadable; those prerequisites stay unknown (never assumed met)");
          }
        }
        // BD-3 item 4: per-graph-skill BASELINE evidence fills in where the
        // completed sessions say nothing — right after discovery the session
        // evidence is empty and the first objective used to walk down blindly
        // from the subject band. Lowest precedence (sessions, then the entry
        // check, then the baseline), and with no baseline rows this is a
        // no-op: behaviour stays exactly today's.
        try {
          const fromBaseline = await loadBaselinePrerequisiteEvidence(db, {
            learnerId,
            subject: canonicalSubjectKey(identity.subject) ?? identity.subject,
          });
          for (const [id, st] of fromBaseline) {
            if (!prerequisiteEvidence.has(id) || prerequisiteEvidence.get(id) === "unknown") {
              prerequisiteEvidence.set(id, st);
            }
          }
        } catch (err) {
          learningRouteLog.logger.warn(
            { event: "lesson_shell.baseline_skill_evidence_read_failed", err },
            "baseline skill evidence unreadable; those skills stay unknown (never assumed met)",
          );
        }
        const gapSkillIds = new Set([...prerequisiteEvidence].filter(([, st]) => st === "gap").map(([id]) => id));
        // An explicitly assigned, reviewed graph objective takes priority on its own launch.
        // The teacher-alignment policy and the learner’s delivery level still govern the lesson.
        let assignmentCanonicalTarget: Parameters<typeof planAdaptiveLesson>[0]["canonicalCurriculumTarget"] = null;
        if (assignmentEntry?.entrySource === "teacher_assigned" && !holidayLaunch && !conceptTarget &&
          !intakeObjectiveSkillId && !openTopicText) {
          const teacherPolicy = await readTeacherAlignmentPolicy(db, { tenantId, learnerId });
          const bound = assignmentPlannerTarget({
            subject: identity.subject, snapshot: assignmentEntry.objective ?? {}, assignmentId: assignmentEntry.assignmentId,
            grade: learnerRow.gradeLevel ?? null, teacherAlignment: teacherPolicy.teacherAlignment,
            hasPublishedTarget: Boolean(targetBundle.canonicalForPlanner),
          });
          if (bound) {
            assignmentSteeringMeta = { teacherAlignment: teacherPolicy.teacherAlignment, matchedSkillIds: bound.matchedSkillIds };
            assignmentCanonicalTarget = bound.target;
          }
        }
        const planInput: Parameters<typeof planAdaptiveLesson>[0] = {
          learnerId,
          tenantId,
          tutorSlug,
          scriptMode,
          subject: identity.subject,
          alignment,
          // WS3: the live resolver's published objective is preserved by the
          // planner — internal graphs map/enrich it, never replace it. A
          // holiday-plan item launch pins the ITEM's objective (rule F). It
          // borrows the class objective's standard codes, except from a
          // teacher objective stamped `teacher_objective_unbound` (BX06: it
          // never steers, not even through its codes). The binding computed
          // here is against the ITEM's objective, so child copy names the
          // class goal from it only when the item's objective is one of the
          // class's own (holiday-target.ts `holidayClassGoalWithheld`).
          canonicalCurriculumTarget: holidayLaunch
            ? {
                curriculumVersionId: holidayLaunch.versionId,
                unitId: holidayLaunch.unitId,
                unitTitle: targetBundle.canonicalForPlanner?.unitTitle ?? null,
                objectiveId: holidayLaunch.objectiveIds[0] ?? null,
                objectiveText: holidayLaunch.objectiveText,
                standardCodes: targetBundle.canonicalForPlanner?.unboundReason
                  ? []
                  : (targetBundle.canonicalForPlanner?.standardCodes ?? []),
                framework: targetBundle.canonicalForPlanner?.framework ?? null,
                gradeTarget: targetBundle.canonicalForPlanner?.gradeTarget ?? learnerRow.gradeLevel ?? null,
                sourceType: targetBundle.canonicalForPlanner?.sourceType ?? "teacher_uploaded_plan",
                skillRefs: [],
              }
            : (assignmentCanonicalTarget ?? targetBundle.canonicalForPlanner),
          // BX08: a break-mode target walks its preview band (one step ahead
          // of the child's own level); BX10: the state's order sets the focus
          // when the ZIP tier won and nothing published shaped the target.
          previewWindow: holidayLaunch ? null : targetBundle.previewWindow,
          stateOrder: holidayLaunch ? null : targetBundle.stateOrder,
          scopeSkillStrand: appliedVariation?.kind === "narrower_scope" ? appliedVariation.skillStrand : null,
          schoolingMode:
            (targetBundle.provenance.schoolingMode as
              | "in_school"
              | "homeschool"
              | "hybrid"
              | "not_in_school"
              | null) ?? undefined,
          learnerGradeLevel: learnerRow.gradeLevel ?? null,
          functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? "STANDARD",
          supportProfile: shellSupportProfile,
          scaffoldLevels: (brainRow.scaffoldLevels ?? null) as ScaffoldLevels | null,
          // activeAccommodations (brain + required), accessProfile,
          // cognitiveProfile, profileRevision — shared with the preview (D-C).
          ...governed.plannerInputs,
          baseline: profileRow
            ? {
                modalityOrder: Array.isArray(profileRow.modalityFit)
                  ? (profileRow.modalityFit as Array<{ modality?: string }>)
                      .map((m) => m?.modality)
                      .filter((m): m is string => typeof m === "string")
                  : undefined,
                frustrationTolerance:
                  (profileRow.frustrationTolerance as "low" | "moderate" | "high" | null) ?? undefined,
              }
            : null,
          masteredSkillIds,
          recentSkillIds,
          prerequisiteEvidence,
          gapSkillIds,
          conceptTarget,
          intakeObjectiveSkillId,
          foundation: {
            evidenceBySkill: skillEvidence,
            medianGainPerSession: medianSessionGain(
              recent as Array<{ masteryAfter: unknown; completedAt: unknown }>,
            ),
            policy: foundationPolicy,
            masteryThreshold: PROGRESSION_POLICY.masteryScoreThreshold,
          },
        };
        adaptivePlan = planAdaptiveLesson(planInput);
        // A05: continue this target's persisted walk — spent probe/session
        // budgets carry across sessions (restart-safe). Planning is pure and
        // deterministic, so the re-plan keeps the same target.
        if (adaptivePlan?.skill) {
          try {
            const prior = await loadPriorWalk(db, {
              tenantId,
              learnerId,
              subjectKey: canonicalSubjectKey(identity.subject) ?? identity.subject,
              targetSkillId: adaptivePlan.skill.skillId,
            });
            priorFrontier = prior.row;
            if (prior.prior) adaptivePlan = planAdaptiveLesson({ ...planInput, priorWalk: prior.prior }) ?? adaptivePlan;
          } catch (err) {
            learningRouteLog.logger.warn({ event: "lesson_shell.prior_frontier_read_failed", err }, "persisted prerequisite frontier unreadable; this walk cannot see spent budgets (the write will report a conflict, never overwrite)");
          }
        }
        // CR-E: a lesson-mode start for which the planner returned NO plan.
        // That happens in exactly one case: `resolveGradeTargets` could not
        // resolve a grade target for this subject (the stored alignment's
        // grade_band is not a grade, and neither is learners.grade_level; a
        // missing grade altogether returned `grade_unresolvable` above). A
        // missing profile, an open topic or an empty walk do not remove the
        // plan. Without a grade target there is no objective to generate
        // for, and none is invented. Under llm_required the start is
        // refused with its own typed reason; it used to fall through to a
        // band-selected authored template. An authored_only deployment
        // (pending certification) is unchanged, as is llm_preferred, the
        // development mode whose authored fallback is its definition.
        if (!adaptivePlan && generatedOnly) {
          const refusal = { code: LESSON_PLAN_UNAVAILABLE_REASON, reason: LESSON_PLAN_MISSING_GRADE_TARGET };
          recordLessonServingRefusal({ ...refusal, tutorSlug });
          learningRouteLog.logger.warn(
            {
              event: "lesson_serving_refused",
              learnerId,
              tutorSlug,
              mode,
              // What an operator needs to fix it: which inputs were present. Presence only, never a value.
              missing: ["grade_target"],
              alignmentGradeBandPresent: typeof alignment.grade_band === "string" && alignment.grade_band.length > 0,
              learnerGradeLevelPresent: Boolean(learnerRow.gradeLevel),
              receipt: buildLessonServingDecisionReceipt({ decision: lessonServing, tenantId, start: { mode, tutorSlug }, refusal }),
            },
            "llm_required: no lesson plan could be built (grade target unresolvable); refusing instead of serving an authored template",
          );
          return state("empty_curriculum", {
            stateContext: {
              reason: LESSON_PLAN_UNAVAILABLE_REASON,
              reasonCode: LESSON_PLAN_MISSING_GRADE_TARGET,
              missing: "grade_target",
              subject: identity.subject,
            },
          });
        }
      } else {
        // A04 + T06: homework traverses the same governed profile → access plan →
        // contract → conformance → plan-row path, and resolves a bounded
        // prerequisite warm-up bridge when the homework question maps to a
        // graph skill with unmastered prior-grade foundations (still claiming
        // NO curriculum target or standard credit).
        const hwObjectiveText =
          assignmentEntry?.homeworkItem?.taskText ??
          homeworkObjectiveTextOf(assignmentEntry?.objective ?? null);
        const resolvedHwTopic = hwObjectiveText
          ? resolveTopicToSkill(identity.subject, hwObjectiveText, learnerRow.gradeLevel ?? null)
          : null;
        const hwPrereqEvidence = new Map<string, PrerequisiteEvidenceStatus>();
        for (const [id, st] of skillEvidence) {
          hwPrereqEvidence.set(id, prerequisiteEvidenceFromSkillState(st.status));
        }
        try {
          const fromBaseline = await loadBaselinePrerequisiteEvidence(db, {
            learnerId,
            subject: canonicalSubjectKey(identity.subject) ?? identity.subject,
          });
          for (const [id, st] of fromBaseline) {
            if (!hwPrereqEvidence.has(id) || hwPrereqEvidence.get(id) === "unknown") {
              hwPrereqEvidence.set(id, st);
            }
          }
        } catch {
          // Non-fatal: baseline evidence stays unknown.
        }
        const hwGapSkillIds = new Set(
          [...hwPrereqEvidence].filter(([, st]) => st === "gap").map(([id]) => id),
        );
        homeworkInterestTheme = await resolveHomeworkInterestTheme({
          approvedTheme,
          tenantId,
          learnerId,
          tutorSlug,
          enrolledGrade: learnerRow.gradeLevel ?? null,
        });
        adaptivePlan = planHomeworkSupport({
          learnerId,
          tenantId,
          tutorSlug,
          subject: identity.subject,
          alignment,
          learnerGradeLevel: learnerRow.gradeLevel ?? null,
          functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? "STANDARD",
          supportProfile: shellSupportProfile,
          scaffoldLevels: (brainRow.scaffoldLevels ?? null) as ScaffoldLevels | null,
          scaffoldSkillCode: HOMEWORK_TEMPLATE.skillCode,
          difficultyBand: adaptation.difficultyBand,
          // Same governed inputs as the lesson planner and the preview (D-C).
          ...governed.plannerInputs,
          baseline: profileRow
            ? {
                modalityOrder: Array.isArray(profileRow.modalityFit)
                  ? (profileRow.modalityFit as Array<{ modality?: string }>)
                      .map((m) => m?.modality)
                      .filter((m): m is string => typeof m === "string")
                  : undefined,
                frustrationTolerance:
                  (profileRow.frustrationTolerance as "low" | "moderate" | "high" | null) ?? undefined,
              }
            : null,
          homeworkObjectiveText: hwObjectiveText,
          homeworkTopicSkillId: resolvedHwTopic?.graphSkillId ?? null,
          masteredSkillIds,
          prerequisiteEvidence: hwPrereqEvidence,
          gapSkillIds: hwGapSkillIds,
        });
      }

      // P06: required supports floor the access plan — an independent rung may
      // shed instructional prompts, never the approved access in force.
      if (adaptivePlan) adaptivePlan = { ...adaptivePlan, accessPlan: applyRequiredSupportFloor(adaptivePlan.accessPlan, earlySupports) };
      // C9: what a generated lesson is told about THIS learner
      // (generation-learner-context/3): the governed profile outcome, the
      // floored access plan, the active accommodations, the interest
      // constraint engine's theme, the learner's IEP goal links and (CR-E)
      // the de-identified statement of the few goals relevant to the
      // lesson. Built only from sources this prepare already governs: a
      // withdrawn consent returned before this line. Sent to ai-svc only,
      // never logged; the cache key carries its digest. The learner's name
      // is passed for one use: removing it from goal statements.
      const baseLearnerContextResolver = adaptivePlan
        ? createLearnerContextResolver(db, {
            tenantId,
            learnerId,
            subject: identity.subject,
            lookup: governedLookup,
            accessPlan: adaptivePlan.accessPlan,
            activeAccommodations: governed.plannerInputs.activeAccommodations,
            resolveInterestTheme: () => resolveHomeworkInterestTheme({ approvedTheme, tenantId, learnerId, tutorSlug, enrolledGrade: adaptation.gradeLevel ?? null }),
            learnerNames: [learnerRow.name],
          })
        : null;
      // WS4.2: Fail closed when the learner's IEP cannot be read — never pass
      // `iep.state === "unavailable"` into live generation.
      const generationLearnerContextFor = baseLearnerContextResolver
        ? async (args: Parameters<typeof baseLearnerContextResolver>[0]) => {
            const ctx = await baseLearnerContextResolver(args);
            if (ctx.iep.state === "unavailable") {
              const err = new Error("iep_temporarily_unavailable");
              (err as Error & { code?: string }).code = "lesson_generation_unavailable";
              throw err;
            }
            return ctx;
          }
        : null;
      // BX06: the planner's verdict on the class objective (bound / bridge /
      // unbound) is persisted with the provenance, so the "Why this lesson"
      // card and adult surfaces never claim an objective the walk left.
      if (adaptivePlan?.objectiveBinding) curriculumProvenanceBlob.objectiveBinding = adaptivePlan.objectiveBinding;
      // BX08 / BX10: the break preview the walk ran, and the state standard
      // that set its focus (adult provenance).
      if (adaptivePlan?.breakPreview) curriculumProvenanceBlob.breakPreview = adaptivePlan.breakPreview;
      if (adaptivePlan?.stateStandard) curriculumProvenanceBlob.stateStandard = adaptivePlan.stateStandard;
      // IX04: the LMS assignment this launch came from, so the completion's
      // LMS event can name it (a hint; the intake re-validates everything).
      if (typeof body.lmsAssignmentId === "string") curriculumProvenanceBlob.lmsAssignmentId = body.lmsAssignmentId;
      // The support plan for THIS task, judged against the served subject's
      // constructs (canonical subject access policy).
      taskSupports = resolveSessionSupports({
        lookup: governedLookup,
        tutorSlug,
        skillCode: adaptivePlan?.skill?.skillId ?? null,
        activeAccommodations: brainAccommodations,
        accessPlan: adaptivePlan?.accessPlan ?? null,
        prefs: accessibilityPrefs,
      });

      // LESSON INSTRUCTION CONTRACT (Devin WS1): built from the plan BEFORE
      // any content is selected. Binds scope, the approved revision, the
      // exact curriculum pins and the resolver's truthful target status,
      // target vs bridge skills, the knowledge estimate with its
      // uncertainty, reading demand, language of instruction, required
      // accommodations, scoring/retention policy and source requirements —
      // and signs it. Every serving branch below is checked against it.
      // A04: homework builds the SAME contract (no target skill, the
      // learner's confirmed homework as the objective text).
      if (adaptivePlan) {
        const subjectContext = resolveSubjectInstructionalContext({
          requestedSubject: identity.subject,
          learnerGradeLevel: learnerRow.gradeLevel ?? null,
          curriculumAlignment: alignment,
          governingRevision: approvedRevision
            ? {
                id: approvedRevision.id,
                profileVersion: approvedRevision.profileVersion,
                enrolledGrade: approvedRevision.enrolledGrade,
                targetCurriculumGrade: approvedRevision.targetCurriculumGrade,
                curriculumFramework: approvedRevision.curriculumFramework,
                academicPlacements: (approvedRevision.academicPlacements ?? null) as never,
                accessProfile: (approvedRevision.accessProfile ?? null) as never,
                cognitiveProfile: (approvedRevision.cognitiveProfile ?? null) as never,
                synthesisProfile: (approvedRevision.synthesisProfile ?? null) as never,
              }
            : null,
          activeAccommodations: (brainNorm.active_accommodations as string[]) ?? [],
          functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? null,
          scaffoldRung: adaptivePlan.scaffoldRung,
        });
        // Required accommodations come from the typed governing-profile
        // lookup above (A07) — never silently dropped by a read failure.
        const boundSkill = adaptivePlan.skill;
        // A02: the serving coverage cell for this scope, read verbatim from
        // the committed matrix (an unknown curriculum never inherits a cell).
        const coverageCell = servingCellFor({
          subject: identity.subject,
          targetGrade: adaptivePlan.targets.gradeTarget,
          servedLocale,
          curriculumFramework: approvedRevision?.curriculumFramework ?? null,
          // BX10: the ZIP tier's served framework (state pack / CCSS proxy).
          servedCurriculum: servedCurriculumFromContext(targetBundle.context),
        });
        // A concept request or homework is not the published classroom
        // objective: no curriculum ids are pinned for either.
        const unpinnedObjective =
          body.supplemental === true ||
          conceptTarget !== null ||
          mode === "homework" ||
          // BX06: teacherAlignment off — the teacher's objective is visible,
          // not steering, so its ids are not pinned to this lesson.
          targetBundle.teacherTarget?.reason === "teacher_alignment_off";
        const skillEv = boundSkill ? skillEvidence.get(boundSkill.skillId) ?? null : null;
        const authoritySourceType = targetBundle.canonicalForPlanner?.sourceType ?? null;
        const tenantScopedSource =
          authoritySourceType === "teacher_uploaded_plan" ||
          authoritySourceType === "school_curriculum" ||
          authoritySourceType === "district_curriculum" ||
          targetBundle.plannerTargetSource === "external_alignment" ||
          targetBundle.plannerTargetSource === "weekly_plan";
        instructionContract = buildLessonInstructionContract({
          builtAt: now.toISOString(),
          scope: {
            tenantId,
            learnerId,
            tutorSlug,
            subject: identity.subject,
            subjectKey: canonicalSubjectKey(identity.subject),
            mode,
            profileRevisionId: approvedRevision?.id ?? null,
            profileVersion: approvedRevision?.profileVersion ?? null,
            profileReviewStatus: approvedRevision ? "approved" : null,
            brainStateId: (brainRow as any)?.id ?? null,
            brainVersion: (brainRow as any)?.version ?? null,
            brainApprovalStatus: (brainRow as any)?.approvalStatus ?? null,
            // Consent is enforced by the brain teach-gate above (approved /
            // amended); it is not re-evaluated here, so it is not claimed.
            consentEffective: null,
          },
          curriculum: {
            target: adaptivePlan.curriculumTarget,
            enrolledGrade: learnerRow.gradeLevel ?? adaptivePlan.targets.gradeTarget,
            targetGrade: adaptivePlan.targets.gradeTarget,
            deliveryLevel: adaptivePlan.targets.deliveryLevel,
            gradeTargetSource: adaptivePlan.targets.source,
            curriculumVersionId:
              (unpinnedObjective ? null : taughtPins.curriculumVersionId) ??
              curriculumVersionPin?.curriculumVersionId ??
              null,
            curriculumDigest: curriculumVersionPin?.digest ?? null,
            unitId: unpinnedObjective ? null : taughtPins.curriculumUnitId,
            objectiveId:
              unpinnedObjective ? null : (taughtPins.curriculumObjectiveIds[0] ?? null),
            sourceType: mode === "homework" ? "homework_intake" : conceptTarget ? "learner_concept_request" : authoritySourceType,
            plannerTargetSource:
              mode === "homework" ? "homework_intake" : conceptTarget ? "learner_concept_request" : targetBundle.plannerTargetSource,
            objectiveText: mode === "homework" ? homeworkObjectiveTextOf(assignmentEntry?.objective ?? null) : null,
          },
          skills: {
            targetSkill: boundSkill
              ? {
                  id: boundSkill.skillId,
                  title: boundSkill.title,
                  gradeBand: boundSkill.gradeBand,
                  standardCode: boundSkill.frameworkRefs[0]?.code ?? null,
                }
              : null,
            bridgeSkills: adaptivePlan.prerequisiteBridge.map((b) => ({
              id: b.skillId,
              title: b.title,
              gradeBand: b.gradeBand ?? "",
              standardCode: b.standardCode ?? null,
              reason: b.reason,
            })),
          },
          knowledge: {
            state: subjectContext.academic.state,
            independentBand: subjectContext.academic.independentBand,
            supportedBand: subjectContext.academic.supportedBand,
            instructionalBand: subjectContext.academic.instructionalBand,
            sufficiency: subjectContext.academic.sufficiency,
            assessedAt: subjectContext.academic.assessedAt,
            skillMasteryEstimate: skillEv ? skillEv.latestScore / 100 : null,
            skillMasteryObservations: skillEv?.observations ?? 0,
          },
          access: {
            plan: adaptivePlan.accessPlan,
            requiredAccommodations,
            activeAccommodations: (brainNorm.active_accommodations as string[]) ?? [],
            scaffoldRung: adaptivePlan.scaffoldRung,
          },
          language: {
            instructionLanguage: servedLocale,
            requestedInstructionLanguage: languageContext.requestedInstructionLanguage,
            fallbackApplied: languageContext.fallbackApplied,
            fallbackReason: languageContext.fallbackReason,
            // The language being TAUGHT is not a recorded learner fact yet
            // (Lingua's authored Spanish is template content, not a profile
            // field); honestly null rather than inferred from the tutor.
            targetLanguage: null,
          },
          sequence: { scoringMode: getTutorShell(tutorSlug)?.scoringMode ?? "graded" },
          sources: conceptBundle
            ? {
                // A02/B6: a concept bundle IS authoritative authored
                // material: its digests are pinned and REQUIRED, so the
                // served artifact must cite them (a generated or other
                // template cannot silently stand in for it). CR-E: under
                // llm_required the served artifact is a lesson GENERATED
                // from that material; it cites the digests through its
                // grounding receipt, and one that does not stays
                // `required_sources: unresolved`.
                required: true,
                pinned: conceptBundle.sources.map((src) => ({ sourceId: src.sourceId, contentHash: src.contentHash })),
                authorizationScope: "global",
                qualification: { cellState: coverageCell.cellState, cellRef: coverageCell.cellRef },
              }
            : {
                // No chunk-level curriculum retrieval is bound to prepare
                // for graph lessons (GAP_LEDGER row 6): nothing is pinned
                // and nothing is REQUIRED, and the contract says so. When a
                // cell declares sources required with none pinned, the
                // generator refuses (R03).
                required: false,
                pinned: [],
                authorizationScope: tenantScopedSource ? "tenant" : "global",
                // A02: the coverage matrix (ml/evals/coverage/supported-
                // matrix.json via @aivo/serving-coverage) is now READ; an
                // uncovered scope is "unsupported", never assumed.
                qualification: { cellState: coverageCell.cellState, cellRef: coverageCell.cellRef },
              },
          provenance: {
            plannerVersion: adaptivePlan.plannerVersion,
            sequencerVersion: adaptivePlan.skillDecision.sequencerVersion,
            selectionReasonCodes: adaptivePlan.skillDecision.selectionReasonCodes,
            scriptMode,
          },
          supports: taskSupports.supports,
        });
      }

      const lessonHistoryFor = (skillId: string | undefined, enrolledBand: string) =>
        readLessonLearnerHistory(db, {
          tenantId,
          learnerId,
          subject: identity.subject,
          enrolledBand,
          fallbackMastery: reserveAssumeMastered.length === 0
            ? generationCurrentMastery({ adaptation, skillEvidence: servedSkillEvidence, skillId })
            : undefined,
        });

      // ---- BX03 item 7: open-topic serve --------------------------------
      // Any subject the learner presents gets a lesson: generated on demand
      // through the SAME generator and per-request gates, served as
      // `servedRole: "open_topic"` practice that claims no standard. The
      // evidence key is `open:<slug>` (the lesson's own skillCode), which is
      // not a graph id — so delivery levels, progress-to-grade and the
      // raise-level rule (all graph-id consumers) never see it.
      if (openTopicText && adaptivePlan) {
        // Per-learner daily cap: open-topic is a supplement, never the
        // learner's whole day.
        const cap = openTopicDailyCap();
        const midnightUtc = new Date();
        midnightUtc.setUTCHours(0, 0, 0, 0);
        const [capRow] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(lessonSessions)
          .where(
            and(
              eq(lessonSessions.learnerId, learnerId),
              gte(lessonSessions.startedAt, midnightUtc),
              sql`${lessonSessions.sessionData} -> 'lessonShell' -> 'openTopic' IS NOT NULL`,
            ),
          );
        if ((capRow?.count ?? 0) >= cap) {
          return reply.code(429).send({
            error: "open_topic_daily_cap",
            code: "open_topic_daily_cap",
            retryable: true,
            cap,
          });
        }
        const slug = openTopicSlug(openTopicText);
        const openHistory = await lessonHistoryFor(undefined, adaptivePlan.targets.gradeTarget);
        const openCell = {
          tutorSlug,
          subject: identity.subject,
          skillCode: openTopicSkillCode(openTopicText),
          topic: openTopicText,
          gradeTarget: adaptivePlan.targets.gradeTarget,
          deliveryLevel: adaptivePlan.targets.deliveryLevel,
          functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? "STANDARD",
          difficultyBand: adaptation.difficultyBand,
          locale: servedLocale,
          accessPlanClass: classifyAccessPlan(adaptivePlan.accessPlan),
          curriculumVersionRef: null,
          curriculumVersionId: null,
          // No contract on purpose: an open-topic lesson pins no curriculum
          // and claims no standard; curriculum_adherence is recorded
          // not_applicable below, never silently skipped.
          instructionContract: null,
          pinnedSources: [],
          readingDemand: adaptivePlan.accessPlan.readingDemand,
          learnerHistory: openHistory,
          masteryTrend: openHistory?.masteryTrend,
          brainContext: {
            learner_id: learnerId,
            tenant_id: tenantId,
            access_plan: adaptivePlan.accessPlan,
          },
          learnerContext: await generationLearnerContextFor!({ skillCode: openTopicSkillCode(openTopicText), standardCodes: [] }),
          ...(shellSupportContext ? { supportContext: supportContextForCell(shellSupportContext, adaptivePlan.accessPlan.choiceCount) } : {}),
        };
        const certifiedOpen = gateRecovery ? null : await resolveCertifiedTemplate(db, openCell, learningRouteLog.logger);
        const generatedOpen = certifiedOpen || (gateRecovery && prepareDeadlineCtrl.signal.aborted)
          ? null
          : await generateFreshShellLesson(openCell);
        if (!certifiedOpen && (!generatedOpen || generatedOpen.outcome !== "generated")) {
          if (gateRecovery) return refuseGateRecovery();
          // No authored fallback exists for a topic outside the graphs — the
          // honest answer is a typed, retryable unavailability.
          const reason =
            generatedOpen && generatedOpen.outcome === "failed" ? generatedOpen.reason : "flag_off";
          learningRouteLog.logger.warn(
            // Never the slug: it is the learner's typed topic, lowercased.
            { event: "open_topic_unavailable", learnerId, tutorSlug, reason },
            "open-topic lesson could not be generated",
          );
          return reply.code(503).send({
            error: "open_topic_unavailable",
            code: "open_topic_unavailable",
            retryable: true,
            reason,
          });
        }
        const src = certifiedOpen ?? (generatedOpen as Extract<typeof generatedOpen, { outcome: "generated" }>);
        openTopicServe = {
          subjectText: openTopicText,
          slug,
          skillCode: openCell.skillCode,
          template: src.template,
          scriptId: src.scriptId,
          model: src.model,
          promptVersion: src.promptVersion,
          modelPolicyVersion: src.modelPolicyVersion,
          contentHash: src.contentHash,
          qualityGateResult: mergeServeExtras(src.qualityGateResult, {
            groundingReceipt: src.groundingReceipt,
            // The adherence gate cannot apply to a lesson that pins no
            // curriculum — recorded, never silently skipped.
            curriculum_adherence: "not_applicable: open_topic",
            ...(certifiedOpen ? { certified: certifiedOpen.certified } : {}),
          }),
          safetyGateResult: src.safetyGateResult,
          generatedAt: src.generatedAt,
          groundingReceipt: src.groundingReceipt,
          certified: certifiedOpen ? { ...certifiedOpen.certified } : null,
        };
      }

      /** The authored selection's input, kept so it can be asked again without practice lessons. */
      let authoredSelectInput: Parameters<typeof selectLesson>[0] | null = null;
      let scoredLessonsOn = false;
      // studio-practice/v1 (per tenant, default ON), and only where no
      // lesson can be generated: under an llm mode an unauthored skill gets
      // a generated, scored lesson, and an unscored practice lesson must not
      // take its place.
      const studioPracticeOn =
        scriptMode === "authored_only" && (await studioPracticeLessonsEnabledForTenant(db, tenantId));

      // Authored selection — objective-first when a contract exists (WS3):
      // a template teaching the bound target wins, then one teaching a
      // bridge, and a band-only pick is labelled "unbound", never aligned.
      // B8: a concept bundle's lesson is selected ONLY through its resolved
      // concept request — it is never registered for band selection, so it
      // cannot reach a learner who did not ask for that concept.
      const activeConceptBridgeEntry =
        // CR-E: a generated concept lesson does not select the bundle's
        // authored bridge lesson; the bridge skills ride the instruction
        // contract to the generator instead.
        !conceptLessonGenerated &&
        conceptBundle?.prerequisiteTemplates &&
        adaptivePlan?.prerequisiteWalk &&
        adaptivePlan.prerequisiteWalk.status !== "clear"
          ? (adaptivePlan.prerequisiteWalk.frontier
              .map((f) =>
                conceptBundle!.prerequisiteTemplates?.[f.skillId]
                  ? ([f.skillId, conceptBundle!.prerequisiteTemplates[f.skillId]!] as const)
                  : null,
              )
              .find((x): x is readonly [string, LessonTemplate] => x !== null) ?? null)
          : null;
      selection = conceptBundle
        ? activeConceptBridgeEntry
          ? {
              template: activeConceptBridgeEntry[1],
              context: {
                tutorSlug,
                subject: adaptation.subject,
                skillCode: activeConceptBridgeEntry[1].skillCode,
                templateId: activeConceptBridgeEntry[1].id,
                lessonVersion: activeConceptBridgeEntry[1].version,
                difficultyBand: adaptation.difficultyBand,
                objectiveBinding: "bridge" as const,
                boundSkillId: activeConceptBridgeEntry[0],
                rationale: `concept bundle ${conceptBundle.bundleId}@${conceptBundle.version} (${conceptBundle.reviewStatus}) prerequisite bridge ${activeConceptBridgeEntry[0]} toward ${conceptBundle.targetSkillId}`,
                learnerRationale: `Let's warm up with one key idea before ${conceptTarget!.label.toLowerCase()}.`,
              },
            }
          : {
              template: conceptBundle.template,
              context: {
                tutorSlug,
                subject: adaptation.subject,
                skillCode: conceptBundle.template.skillCode,
                templateId: conceptBundle.template.id,
                lessonVersion: conceptBundle.template.version,
                difficultyBand: adaptation.difficultyBand,
                objectiveBinding: "target" as const,
                boundSkillId: conceptBundle.targetSkillId,
                // CR-E: under llm_required this entry only carries the
                // concept's binding into the generation branch below; its
                // template is replaced by the generated lesson or the start
                // is refused (never served).
                rationale: conceptLessonGenerated
                  ? `generated for concept ${conceptBundle.conceptId}, grounded in concept bundle ${conceptBundle.bundleId}@${conceptBundle.version} (${conceptBundle.reviewStatus})`
                  : `concept bundle ${conceptBundle.bundleId}@${conceptBundle.version} (${conceptBundle.reviewStatus}) for concept ${conceptBundle.conceptId}`,
                learnerRationale: `Let's explore ${conceptTarget!.label.toLowerCase()}.`,
              },
            }
        : openTopicServe
        ? {
            // BX03 item 7: the generated open-topic lesson IS the selection —
            // there is no authored content for a topic outside the graphs,
            // so band selection never runs and can never substitute an
            // unrelated lesson for the learner's own ask.
            template: openTopicServe.template,
            context: {
              tutorSlug,
              subject: adaptation.subject,
              skillCode: openTopicServe.skillCode,
              templateId: openTopicServe.template.id,
              lessonVersion: openTopicServe.template.version,
              difficultyBand: adaptation.difficultyBand,
              objectiveBinding: "no_contract" as const,
              rationale: `open-topic request "${openTopicServe.subjectText}" (AIVO_OPEN_TOPIC_LESSONS)`,
              learnerRationale: `Let's learn about ${openTopicServe.subjectText}.`,
            },
          }
        : selectLesson((authoredSelectInput = {
        // teaching-program/v1 rollout gate (per tenant, default OFF).
        teachingPrograms: await teachingProgramsEnabledForTenant(db, tenantId),
        // scored-lesson/v1 rollout gate (per tenant, default OFF).
        scoredLessons: (scoredLessonsOn = await scoredLessonsEnabledForTenant(db, tenantId)),
        // constructed-response/v1 (C22, C23, C8, C24): a scored lesson version
        // assessed with evidence forms is selected only for a client that
        // declared it renders them; any other client is selected the earlier
        // version.
        evidenceForms: clientRendersEvidenceForm(body.clientCapabilities),
        // C8/C24: a course-scoped scored lesson (any version) is offered only
        // to a learner enrolled in one of its courses. Read only when scored
        // lessons can be selected.
        enrolledCourses:
          scoredLessonsOn && mode === "lesson" ? await learnerEnrolledCourses(db, { tenantId, learnerId, target: targetBundle.target }) : null,
        studioPractice: studioPracticeOn,
        tutorSlug,
        adaptation,
        mode,
        recentTemplateIds,
        homeworkTask:
          mode === "homework"
            ? (() => {
                const hwItem = assignmentEntry?.homeworkItem ?? null;
                const taskText =
                  hwItem?.taskText ?? homeworkObjectiveTextOf(assignmentEntry?.objective ?? null);
                if (!taskText) return null;
                return {
                  taskText,
                  title: hwItem?.title ?? null,
                  domainKey:
                    hwItem?.domainKey ??
                    ((assignmentEntry?.objective?.domainKey as import("@aivo/lesson-shell").HomeworkDomainKey | undefined) ?? null),
                  choices: hwItem?.choices ?? null,
                  verifiedCorrectChoiceIndex: hwItem?.verifiedCorrectChoiceIndex ?? null,
                  visualSupports: hwItem?.visualSupports ?? null,
                  accommodationNotes: hwItem?.accommodationNotes ?? null,
                  prerequisiteBridge: adaptivePlan?.prerequisiteBridge ?? [],
                  interestTheme: homeworkInterestTheme,
                  hasPriorTutorEvidence: recent.length > 0,
                  gradeBand: adaptivePlan?.targets.gradeTarget ?? adaptation.gradeLevel ?? "K-12",
                };
              })()
            : null,
        objective: instructionContract
          ? {
              targetSkill: instructionContract.skills.targetSkill,
              bridgeSkills: instructionContract.skills.bridgeSkills,
              targetStatus: instructionContract.curriculum.targetStatus,
            }
          : null,
        // B23/C2 grade guard: band selection may only serve content from the
        // learner's band group (delivery level widens it downward). The
        // planner's resolved targets are the truth; the adaptation grade is
        // the fallback for plans without targets. A placement probe (BX02
        // item 5) widens the floor to the tutor's nearest entry-lesson band —
        // the probe must reach SOME lesson instead of an empty state.
        gradeContext: {
          targetGrade:
            adaptivePlan?.targets.gradeTarget ?? adaptation.targetGradeLevel ?? adaptation.gradeLevel,
          deliveryLevel: placementProbe
            ? (probeServeLevel =
                probeDeliveryLevel(
                  getTemplatesForTutor(tutorSlug).map((t) => t.gradeBand),
                  adaptivePlan?.targets.gradeTarget ?? adaptation.targetGradeLevel ?? adaptation.gradeLevel,
                ) ?? adaptivePlan?.targets.deliveryLevel ?? null)
            : (adaptivePlan?.targets.deliveryLevel ?? null),
        },
      }));
      // C8/C24: a scored lesson written for this objective whose newest
      // version the serving gate withheld (no enrollment in its course, or a
      // client that does not render its evidence form). Selection went on
      // with an earlier version the gate lets through, or without the
      // lesson; the reason is logged by code.
      if (selection?.scoredLessonWithheld?.length) {
        learningRouteLog.logger.info(
          { event: "lesson_shell.scored_lesson_withheld", learnerId, tutorSlug, servedTemplateId: selection.template.id, withheld: selection.scoredLessonWithheld },
          "scored lesson not offered: course enrollment or evidence-form rendering not established",
        );
      }
      // C3 (homework-release/1): the typed homework stage is a deliverable
      // like any other. Its compiled worked example is judged against the
      // learner's own task before it is served; one that reuses the task's
      // numbers, situation or outcome is replaced by a reviewed neutral
      // question (the learner goes on to their own question either way).
      // Reason codes and versions only are logged — never the task or a key.
      if (mode === "homework" && selection && authoredSelectInput?.homeworkTask && isCompiledHomeworkProgram(selection.template)) {
        const typedRelease = releaseHomeworkProgram(selection.template, authoredSelectInput.homeworkTask);
        if (typedRelease.template !== selection.template) {
          learningRouteLog.logger.warn(
            {
              event: "lesson_shell.homework_program_release_withheld",
              learnerId,
              tutorSlug,
              templateId: selection.template.id,
              release: RELEASE_VERSION,
              modelWithheld: typedRelease.modelWithheld,
              unclearedStepIds: typedRelease.unclearedStepIds,
              codes: typedRelease.codes,
            },
            "typed homework stage: content not released as compiled",
          );
          selection = { ...selection, template: typedRelease.template };
        }
      }
      // studio-practice/v1 and task-support@v1 together: a practice lesson
      // takes the place of an authored lesson that does not teach the
      // objective. If that authored lesson would carry an approved bank item
      // for this learner, it stays: a scored, reviewed task is worth more to
      // the learner than an unscored practice, and a practice lesson cannot
      // carry one (items align to an authored lesson's skill code).
      if (selection?.template.studioPractice && authoredSelectInput && mode === "lesson" && (await taskSupportBindingEnabledForTenant(db, tenantId))) {
        const authoredPick = selectLesson({ ...authoredSelectInput, studioPractice: false });
        if (authoredPick) {
          const wouldBind = await bindTaskSupportStep(db, {
            lesson: authoredPick.template.lesson,
            subjects: TUTOR_SUBJECTS[tutorSlug as keyof typeof TUTOR_SUBJECTS] ?? [],
            gradeLevel: adaptation.targetGradeLevel ?? adaptation.gradeLevel,
            tenantId,
            learnerId,
            enabled: true,
            preferredResponseMethod: preferredTaskResponseMethod,
          }).catch(() => null);
          if (wouldBind?.bound) {
            learningRouteLog.logger.info(
              { event: "lesson_shell.studio_practice_yielded_to_task_support", learnerId, tutorSlug, practiceTemplateId: selection.template.id, templateId: authoredPick.template.id, itemKey: wouldBind.bound.itemKey },
              "studio practice not served: the authored lesson carries an approved task-support item",
            );
            selection = authoredPick;
          }
        }
      }
      if (
        mode === "lesson" &&
        !conceptBundle &&
        !openTopicServe &&
        (!selection ||
          Boolean(selection.template.studioPractice) ||
          selection.context.objectiveBinding === "unbound")
      ) {
        const candidateSkills: Array<{ skillId: string; role: "target" | "bridge" }> = [];
        const primaryTargetSkill =
          instructionContract?.skills.targetSkill?.id ??
          intakeObjectiveSkillId ??
          adaptivePlan?.skill?.skillId ??
          null;
        if (primaryTargetSkill) candidateSkills.push({ skillId: primaryTargetSkill, role: "target" });
        for (const bridge of instructionContract?.skills.bridgeSkills ?? []) {
          if (!candidateSkills.some((c) => c.skillId === bridge.id)) {
            candidateSkills.push({ skillId: bridge.id, role: "bridge" });
          }
        }
        for (const candidate of candidateSkills) {
          const pack = findObjectiveTeachingPackBySkill(candidate.skillId);
          if (!pack || pack.tutorSlug !== tutorSlug) continue;
          const packStatus = await effectiveReviewStatus(db, "objective_teaching_pack", pack.packId);
          if (packStatus !== "reviewed") continue;
          selection = {
            template: pack.template,
            context: {
              tutorSlug,
              subject: adaptation.subject,
              skillCode: pack.template.skillCode,
              templateId: pack.template.id,
              lessonVersion: pack.template.version,
              difficultyBand: adaptation.difficultyBand,
              objectiveBinding: candidate.role,
              boundSkillId: pack.skillId,
              rationale: `digest-reviewed objective teaching pack ${pack.packId}@${pack.version} (${pack.digest.slice(0, 19)}) for ${pack.skillId}`,
              learnerRationale:
                candidate.role === "bridge"
                  ? `Let's warm up with ${pack.template.lesson.title.toLowerCase()}.`
                  : `Let's work on ${pack.template.lesson.title.toLowerCase()}.`,
            },
          };
          break;
        }
      }
      if (!selection) {
        // B3: a refused concept request keeps ITS typed refusal — the grade
        // guard below must never relabel "no content teaches this concept".
        if (conceptTarget) {
          learningRouteLog.logger.warn(
            { event: "lesson_shell.concept_content_unavailable", learnerId, tutorSlug, conceptId: conceptTarget.conceptId },
            "no content teaches the requested concept; refusing instead of serving an unrelated lesson",
          );
          return state("empty_curriculum", {
            stateContext: { reason: "concept_content_unavailable", subject: identity.subject, conceptId: conceptTarget.conceptId },
          });
        }
        // B01 (F02 defect 3): an empty authored cell in a qualified
        // certified/generated configuration goes through the certified →
        // generated resolution BEFORE any empty_curriculum verdict — the
        // SAME decideLessonReadiness verdict the /tutors projection
        // publishes, so the hub's "generated_eligible" and this route can
        // never disagree about the cell. The resolution keeps every
        // conformance / scorecard / source-pin / coverage gate inside
        // resolveCertifiedTemplate/resolveLeveledTemplate, and generates at
        // the learner's OWN targets — never an off-grade authored template
        // standing in as a dummy.
        if (mode === "lesson" && adaptivePlan?.skill && !conceptBundle) {
          const cellDecision = decideLessonReadiness({
            tutorSlug,
            subject: identity.subject,
            learner: { gradeLevel: learnerRow.gradeLevel ?? null, curriculumAlignment: alignment },
            masteredSkillIds,
            recentSkillIds,
            hasEvidence: recent.length > 0,
            evidenceFingerprint: null,
            scriptMode,
            generatedOnly,
            servingDecision: null,
            entitlement: "entitled",
            baselineCompleted: true,
            consentReady: true,
            certifiedAvailable: null,
            preparation: null,
            now,
          });
          if (
            // CR-E: under llm_required the planner's own target (checked
            // above: adaptivePlan.skill) is what there is to generate for.
            // The projection's walk is not asked a second time, so a
            // difference between the two walks can never turn a plannable
            // lesson into an empty state.
            scriptMode === "llm_required" ||
            cellDecision.readinessV2.inventory === "generated_eligible" ||
            cellDecision.readinessV2.inventory === "certified"
          ) {
            const nextSkill = adaptivePlan.skill;
            const learnerHistory = await lessonHistoryFor(nextSkill.skillId, adaptivePlan.targets.gradeTarget);
            const emptyCell = {
              tutorSlug,
              subject: identity.subject,
              skillCode: nextSkill.skillId,
              topic: nextSkill.title,
              gradeTarget: adaptivePlan.targets.gradeTarget,
              deliveryLevel: adaptivePlan.targets.deliveryLevel,
              functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? "STANDARD",
              difficultyBand: adaptation.difficultyBand,
              locale: servedLocale,
              accessPlanClass: classifyAccessPlan(adaptivePlan.accessPlan),
              curriculumVersionRef: adaptivePlan.curriculumTarget?.standardCode ?? null,
              curriculumVersionId: curriculumVersionPin?.curriculumVersionId ?? null,
              instructionContract,
              pinnedSources: instructionContract?.sources.pinned ?? [],
              readingDemand: adaptivePlan.accessPlan.readingDemand,
              brainContext: {
                learner_id: learnerId,
                tenant_id: tenantId,
                access_plan: adaptivePlan.accessPlan,
              },
              learnerHistory,
              masteryTrend: learnerHistory?.masteryTrend,
              learnerContext: await generationLearnerContextFor!({ skillCode: nextSkill.skillId, standardCodes: instructionContract?.curriculum.standardCodes ?? [] }),
              ...(shellSupportContext ? { supportContext: supportContextForCell(shellSupportContext, adaptivePlan.accessPlan.choiceCount) } : {}),
            } as const;
            const certifiedEmpty = reserveReview || gateRecovery ? null : await resolveCertifiedTemplate(db, emptyCell, learningRouteLog.logger);
            // Owner direction 2026-12-03: every enrolled subject keeps its
            // reserve of generated lessons, including a subject with no
            // authored lesson at this learner's grade. The same fill, fresh
            // deadline and claim as the path with an authored selection below.
            const emptyReserveCtx = { tenantId, learnerId, tutorSlug, subject: identity.subject, profileRevision: reserveProfileRev, cell: reserveCellFor(emptyCell), curriculumPin: reserveCurriculumPin };
            const emptyUsesReserve = !overviewPrewarmRequest && (scriptMode === "llm_required" || scriptMode === "llm_test_bridge");
            if (reserveFillRequest && !reserveReview) {
              // The filler stops here, before any fresh generation: fill, answer, create nothing else.
              return reply.send(await reserveFillAnswer(emptyReserveCtx, { planned: true, certified: Boolean(certifiedEmpty) }));
            }
            let generatedEmpty: Awaited<ReturnType<typeof resolveLeveledTemplate>> | null = null;
            if (reserveReview) {
              if (!reserveReviewMatches(emptyReserveCtx)) return;
              generatedEmpty = reserveReview.candidate;
            } else if (!certifiedEmpty) {
              const result = await resolveShellCandidate(emptyReserveCtx, emptyUsesReserve && !gateFallback);
              if (result.replayed) return result.replayed;
              reserveClaim = result.claim;
              generatedEmpty = result.generated;
            }
            // After a generated serve or a claim, top the reserve back up (background).
            if (!reserveReview && !certifiedEmpty && emptyUsesReserve && !gateFallback) {
              reserveRefill = {
                ...emptyReserveCtx,
                trigger: reserveClaim ? "claim" : "fresh_serve",
                targetLessons: RESERVE_CURRENT_OBJECTIVE_LESSONS,
                reviewCandidate: reviewReserveCandidate(emptyReserveCtx),
              };
            }
            const resolved =
              certifiedEmpty ??
              (generatedEmpty && generatedEmpty.outcome === "generated" ? generatedEmpty : null);
            if (!resolved && reserveClaim) {
              // A lesson generated ahead for this learner, plan and profile:
              // an ordinary generated lesson with its own provenance.
              emptyCellGenerated = true;
              selection = {
                template: reserveClaim.template,
                context: {
                  tutorSlug,
                  subject: adaptation.subject,
                  skillCode: reserveClaim.template.skillCode,
                  templateId: reserveClaim.template.id,
                  lessonVersion: reserveClaim.template.version,
                  difficultyBand: adaptation.difficultyBand,
                  objectiveBinding: "target" as const,
                  rationale: `empty authored cell served from the learner's reserve (target ${nextSkill.skillId})`,
                  learnerRationale: "This is the next step in what your class is learning.",
                },
              };
              provenance = {
                contentSource: "generated",
                generationMode: scriptMode,
                generatedScriptId: reserveClaim.item.generationId,
                contentModel: reserveClaim.item.model,
                promptVersion: reserveClaim.item.promptVersion,
                modelPolicyVersion: reserveClaim.item.modelPolicyVersion,
                qualityGateResult: mergeServeExtras(reserveClaim.item.qualityGateResult, {
                  groundingReceipt: reserveClaim.item.groundingReceipt,
                  servingReceipt: reserveClaim.servingReceipt,
                  activityPlan: reserveClaim.item.activityPlan,
                  reserve: {
                    itemId: reserveClaim.item.id,
                    planDay: reserveClaim.item.planDay,
                    cause: reserveCause(),
                    freshReason: freshDeadlineMissed ? "fresh_deadline_exceeded" : generatedEmpty?.outcome === "failed" ? generatedEmpty.reason : null,
                  },
                }),
                safetyGateResult: reserveClaim.item.safetyGateResult,
                fallbackReason: null,
                contentGeneratedAt: reserveClaim.item.createdAt,
                contentHash: reserveClaim.item.contentHash,
              };
              learningRouteLog.logger.info(
                { event: "lesson_shell.empty_cell_reserve_serve", learnerId, tutorSlug, skillCode: nextSkill.skillId, reserveItemId: reserveClaim.item.id },
                "empty authored cell: served a reserve lesson generated ahead",
              );
            } else if (resolved) {
              emptyCellGenerated = true;
              selection = {
                template: resolved.template,
                context: {
                  tutorSlug,
                  subject: adaptation.subject,
                  skillCode: resolved.template.skillCode,
                  templateId: resolved.template.id,
                  lessonVersion: resolved.template.version,
                  difficultyBand: adaptation.difficultyBand,
                  objectiveBinding: "target" as const,
                  rationale: `empty authored cell resolved through the ${certifiedEmpty ? "certified" : "generated"} path (target ${nextSkill.skillId})`,
                  learnerRationale: "This is the next step in what your class is learning.",
                },
              };
              provenance = {
                contentSource: "generated",
                generationMode: scriptMode,
                generatedScriptId: resolved.scriptId,
                contentModel: resolved.model,
                promptVersion: resolved.promptVersion,
                modelPolicyVersion: resolved.modelPolicyVersion,
                qualityGateResult: mergeServeExtras(resolved.qualityGateResult, {
                  groundingReceipt: resolved.groundingReceipt,
                  ...(certifiedEmpty ? { certified: certifiedEmpty.certified } : {}),
                }),
                safetyGateResult: resolved.safetyGateResult,
                fallbackReason: null,
                contentGeneratedAt: resolved.generatedAt,
                contentHash: resolved.contentHash,
              };
              learningRouteLog.logger.info(
                {
                  event: "lesson_shell.empty_cell_generated_serve",
                  learnerId,
                  tutorSlug,
                  skillCode: nextSkill.skillId,
                  scriptId: resolved.scriptId,
                  path: certifiedEmpty ? "certified" : "generated",
                },
                "empty authored cell served through the certified/generated path (B01)",
              );
            } else {
              if (gateRecovery) return refuseGateRecovery();
              // That path also refused: a DISTINCT typed reason, never
              // relabelled as no_lesson_for_grade (the cell is not missing
              // from the curriculum — its generation refused).
              const reasonCode =
                generatedEmpty && generatedEmpty.outcome === "failed"
                  ? generatedEmpty.reason
                  : "generation_unavailable";
              learningRouteLog.logger.warn(
                { event: "lesson_shell.empty_cell_generation_refused", learnerId, tutorSlug, skillCode: adaptivePlan.skill.skillId, reasonCode },
                "empty authored cell: certified/generated resolution refused (typed generation_refused)",
              );
              return state("empty_curriculum", {
                stateContext: {
                  reason: "generation_refused",
                  reasonCode,
                  subject: identity.subject,
                },
              });
            }
          }
        }
      }
      if (!selection && mode === "lesson" && studioPracticeOn && !conceptTarget && !conceptBundle) {
        // studio-practice/v1, the empty grade: no authored lesson sits in
        // this learner's grade range and nothing can be generated. If the
        // tutor has studio practice lessons for the range, serve one (the
        // objective's own first, else the rotation) instead of refusing.
        // The tutor list reads the same rule (decideLessonReadiness), so it
        // shows this grade as practice only and the two agree.
        selection = selectStudioPracticeForEmptyGrade({
          tutorSlug,
          adaptation,
          recentTemplateIds,
          objective: instructionContract
            ? {
                targetSkill: instructionContract.skills.targetSkill,
                bridgeSkills: instructionContract.skills.bridgeSkills,
                targetStatus: instructionContract.curriculum.targetStatus,
              }
            : null,
          gradeContext: {
            targetGrade:
              adaptivePlan?.targets.gradeTarget ?? adaptation.targetGradeLevel ?? adaptation.gradeLevel,
            deliveryLevel: placementProbe ? probeServeLevel : (adaptivePlan?.targets.deliveryLevel ?? null),
          },
        });
        if (selection) {
          learningRouteLog.logger.info(
            { event: "lesson_shell.studio_practice_empty_grade_serve", learnerId, tutorSlug, templateId: selection.template.id, objectiveBinding: selection.context.objectiveBinding },
            "no authored lesson in the learner's grade range; served a studio practice lesson (unscored)",
          );
        }
      }
      if (!selection) {
        // B23/C2: templates exist for this tutor but none within the
        // learner's band group — the honest typed refusal, never a grade-3
        // lesson under a grade-12 goal. A tutor with no templates at all
        // keeps the legacy reason.
        const hasAnyTemplates = getTemplatesForTutor(tutorSlug).length > 0;
        return state("empty_curriculum", {
          stateContext: {
            reason: hasAnyTemplates ? "no_lesson_for_grade" : "no_lesson_available",
            subject: identity.subject,
          },
        });
      }

      // Content source (ADR 0014 Decision 6): the deterministic planner has
      // resolved the plan; AIVO_LESSON_SCRIPT_MODE decides who writes the
      // words inside it for EVERY normal lesson plan — not only the
      // grade/delivery mismatch cells:
      //   llm_required  — generated or an explicit typed 503 ("preparing");
      //                   an authored template is NEVER silently substituted.
      //   llm_preferred — generated when possible; on failure the authored
      //                   template serves as contentSource=authored_fallback
      //                   WITH its typed reason (persisted + evented).
      //   authored_only — authored, honestly labelled as such; when the
      //                   plan's reading demand sits below the target grade,
      //                   the certified-variant gate below decides between a
      //                   certified variant, the measured-in-tolerance
      //                   default, or a typed content_variant_unavailable.
      // D1/D2 fix: when the walk produced a nextSkill the generated cell
      // targets nextSkill.skillId consistently (topic, cell key, mastery
      // lookup, provenance); when it did not, the authored selection's
      // skill is the cell.
      let template = selection.template;
      effectiveSkillCode = selection.context.skillCode;
      if (openTopicServe) {
        // BX03 item 7: the open-topic serve already resolved its generated
        // template (certified row first, then the gated live path); stamp
        // its provenance here — the normal generation and variant branches
        // below never run for it.
        provenance = {
          contentSource: "generated",
          generationMode: scriptMode,
          generatedScriptId: openTopicServe.scriptId,
          contentModel: openTopicServe.model,
          promptVersion: openTopicServe.promptVersion,
          modelPolicyVersion: openTopicServe.modelPolicyVersion,
          qualityGateResult: openTopicServe.qualityGateResult,
          safetyGateResult: openTopicServe.safetyGateResult,
          fallbackReason: null,
          contentGeneratedAt: openTopicServe.generatedAt,
          contentHash: openTopicServe.contentHash,
        };
      }
      // A concept bundle (B6): under authored_only (pending certification)
      // and under llm_preferred its reviewed, source-pinned authored lesson
      // serves as authored content. Under llm_required (CR-E) the lesson is
      // GENERATED like every other lesson: the bundle's reviewed content is
      // forwarded as source material and its digests stay pinned and
      // required, so the generated lesson is grounded in exactly that
      // review. A failed generation is the typed 503 below, never the
      // bundle's template.
      if (!openTopicServe && !emptyCellGenerated && adaptivePlan && mode === "lesson" && scriptMode !== "authored_only" && (!conceptBundle || conceptLessonGenerated)) {
        const targets = adaptivePlan.targets;
        const nextSkill = adaptivePlan.skill;
        const skillCode = nextSkill?.skillId ?? selection.context.skillCode;
        // BX03 item 4 — selection order under llm_preferred: a BOUND authored
        // template (the selection already teaches the planner's target or a
        // bridge) wins; generated content never replaces a lesson that
        // already teaches the objective. llm_required keeps its own promise
        // (authored is never silently substituted), so it skips this short
        // circuit and still answers generated-or-503.
        const authoredBound =
          selection.context.objectiveBinding === "target" ||
          selection.context.objectiveBinding === "bridge";
        // CC6: the teacher's material for the unit objective this lesson
        // teaches (off unless LEARNING_TEACHER_MATERIAL=on; [] on any failure).
        const [teacherMaterial, learnerHistory] = await Promise.all([
          fetchTeacherMaterial({ tenantId, contract: instructionContract }),
          lessonHistoryFor(skillCode, targets.gradeTarget),
        ]);
        const generationCell = {
            tutorSlug,
            subject: identity.subject,
            skillCode,
            topic: nextSkill?.title ?? selection.template.lesson.title,
            gradeTarget: targets.gradeTarget,
            deliveryLevel: targets.deliveryLevel,
            functioningLevel: (brainNorm.functioning_level_profile?.level as string) ?? "STANDARD",
            difficultyBand: adaptation.difficultyBand,
            // The SERVED locale, not the requested one: the cache key's locale
            // describes the language the stored words are actually in. When a
            // localized generation pipeline lands, servedLocale stops being
            // clamped to English and these cells localize with it.
            locale: servedLocale,
            accessPlanClass: classifyAccessPlan(adaptivePlan.accessPlan),
            curriculumVersionRef: adaptivePlan.curriculumTarget?.standardCode ?? null,
            // Workstream 8: the real curriculum-svc version+digest pin, when
            // reachable — binds the GroundingReceipt to an actual snapshot
            // rather than nothing.
            curriculumVersionId: curriculumVersionPin?.curriculumVersionId ?? null,
            // R03: the contract is the source of the canonical objective,
            // standards, bridge, access constraints AND the pinned chunks
            // forwarded to ai-svc; the cache key binds to it (R04). Pinned
            // sources come from the contract (none bound today — and when
            // the contract requires them, the generator refuses).
            instructionContract,
            pinnedSources: instructionContract?.sources.pinned ?? [],
            readingDemand: adaptivePlan.accessPlan.readingDemand,
            brainContext: {
              learner_id: learnerId,
              tenant_id: tenantId,
              access_plan: adaptivePlan.accessPlan,
            },
            learnerHistory,
            masteryTrend: learnerHistory?.masteryTrend,
            learnerContext: await generationLearnerContextFor!({ skillCode, standardCodes: instructionContract?.curriculum.standardCodes ?? [] }),
            ...(shellSupportContext ? { supportContext: supportContextForCell(shellSupportContext, adaptivePlan.accessPlan.choiceCount) } : {}),
            // CR-E: the concept bundle's reviewed distinctions, corrections
            // and glossary, as quoted source material under its pinned id.
            ...(conceptLessonGenerated ? { sourceMaterials: conceptBundleGroundingMaterials(conceptBundle!) } : {}),
            ...(teacherMaterial.length > 0 ? { teacherMaterial } : {}),
        } as const;
        // BX03 selection order: (1) bound authored (llm_preferred), (2) the
        // certified script promoted for THIS image, (3) the live/cached
        // generation path (itself bootable only with a sealed scorecard in
        // the llm modes), (4) the authored fallback, (5) empty state.
        const certified =
          (scriptMode === "llm_preferred" && authoredBound) || gateFallback || reserveReview || gateRecovery
            ? null
            : await resolveCertifiedTemplate(db, generationCell, learningRouteLog.logger);
        const reserveCtx = { tenantId, learnerId, tutorSlug, subject: identity.subject, profileRevision: reserveProfileRev, cell: reserveCellFor(generationCell), curriculumPin: reserveCurriculumPin };
        if (reserveFillRequest && !reserveReview) {
          // The reserve filler stops here: fill, answer, create nothing else.
          return reply.send(await reserveFillAnswer(reserveCtx, { planned: Boolean(nextSkill), certified: Boolean(certified) }));
        }
        let generated: Awaited<ReturnType<typeof resolveLeveledTemplate>> | null = null;
        const usesDeadlineAndReserve = !overviewPrewarmRequest && (scriptMode === "llm_required" || scriptMode === "llm_test_bridge");
        if (reserveReview) {
          if (!reserveReviewMatches(reserveCtx)) return;
          generated = reserveReview.candidate;
        } else if (gateRecovery || !((scriptMode === "llm_preferred" && authoredBound) || certified)) {
          if (gateFallback) {
            // The existing authored-fallback pass does not produce or claim a script.
            generated = { outcome: "failed", reason: "served_gate_rejected", detail: gateFallback.detail };
          } else {
            const result = await resolveShellCandidate(reserveCtx, usesDeadlineAndReserve);
            if (result.replayed) return result.replayed;
            reserveClaim = result.claim;
            generated = result.generated;
          }
        }
        if (usesDeadlineAndReserve && !reserveReview && !reserveFillRequest && !certified) {
          reserveRefill = {
            ...reserveCtx,
            trigger: reserveClaim ? "claim" : "fresh_serve",
            targetLessons: RESERVE_CURRENT_OBJECTIVE_LESSONS,
            reviewCandidate: reviewReserveCandidate(reserveCtx),
          };
        }
        if (gateRecovery && !reserveClaim && generated?.outcome !== "generated") return refuseGateRecovery();
        if (scriptMode === "llm_preferred" && authoredBound) {
          learningRouteLog.logger.info(
            {
              event: "lesson_gen.skipped_bound_authored",
              learnerId,
              tutorSlug,
              skillCode,
              templateId: selection.context.templateId,
              objectiveBinding: selection.context.objectiveBinding,
            },
            "authored template already teaches the objective; generation not consulted (BX03 selection order)",
          );
        } else if (certified) {
          gateFallbackEligible = !generatedOnly;
          template = certified.template;
          effectiveSkillCode = certified.template.skillCode;
          provenance = {
            contentSource: "generated",
            generationMode: scriptMode,
            generatedScriptId: certified.scriptId,
            contentModel: certified.model,
            promptVersion: certified.promptVersion,
            modelPolicyVersion: certified.modelPolicyVersion,
            qualityGateResult: mergeServeExtras(certified.qualityGateResult, {
              groundingReceipt: certified.groundingReceipt,
              // The promotion record rides with the serve so an audit can
              // walk serve → certified row → sealed scorecard → image.
              certified: certified.certified,
              // C9: the templates (and their versions) this serve realizes.
              activityPlan: certified.activityPlan,
              // A certified script is a stored artifact: this serve ran no
              // inference, and is recorded as a cache serve whatever model
              // produced the artifact.
              servingReceipt: {
                origin: "cached_artifact",
                freshOwnedInference: false,
                generation: storedGenerationServing(certified.qualityGateResult),
              } satisfies LessonServingReceipt,
            }),
            safetyGateResult: certified.safetyGateResult,
            fallbackReason: null,
            contentGeneratedAt: certified.generatedAt,
            contentHash: certified.contentHash,
          };
        } else if (generated && generated.outcome === "generated") {
          gateFallbackEligible = !generatedOnly;
          template = generated.template;
          effectiveSkillCode = generated.template.skillCode;
          provenance = {
            contentSource: "generated",
            generationMode: scriptMode,
            generatedScriptId: generated.scriptId,
            contentModel: generated.model,
            promptVersion: generated.promptVersion,
            modelPolicyVersion: generated.modelPolicyVersion,
            // Workstream 8: the deterministic grounding receipt rides
            // inside the same jsonb bucket already persisted on every
            // serve (see mergeServeExtras above; languageContext is merged
            // once, for every content source, further below).
            qualityGateResult: mergeServeExtras(generated.qualityGateResult, {
              groundingReceipt: generated.groundingReceipt,
              // Fresh inference vs cached artifact, and what generated it.
              servingReceipt: generated.servingReceipt,
              // C9: the templates (and their versions) this serve realizes.
              activityPlan: generated.activityPlan,
            }),
            safetyGateResult: generated.safetyGateResult,
            fallbackReason: null,
            contentGeneratedAt: generated.generatedAt,
            contentHash: generated.contentHash,
          };
        } else if (reserveClaim) {
          // Generated-lesson reserve: an ordinary generated lesson, generated
          // ahead for this learner, plan and profile. Its own generation id,
          // hash and generation time are the provenance; same checks, evidence,
          // mastery and XP rules as any generated lesson.
          gateFallbackEligible = !generatedOnly;
          template = reserveClaim.template;
          effectiveSkillCode = reserveClaim.template.skillCode;
          provenance = {
            contentSource: "generated",
            generationMode: scriptMode,
            generatedScriptId: reserveClaim.item.generationId,
            contentModel: reserveClaim.item.model,
            promptVersion: reserveClaim.item.promptVersion,
            modelPolicyVersion: reserveClaim.item.modelPolicyVersion,
            qualityGateResult: mergeServeExtras(reserveClaim.item.qualityGateResult, {
              groundingReceipt: reserveClaim.item.groundingReceipt,
              servingReceipt: reserveClaim.servingReceipt,
              activityPlan: reserveClaim.item.activityPlan,
              reserve: { itemId: reserveClaim.item.id, planDay: reserveClaim.item.planDay, cause: reserveCause(), freshReason: freshDeadlineMissed ? "fresh_deadline_exceeded" : generated?.outcome === "failed" ? generated.reason : null },
            }),
            safetyGateResult: reserveClaim.item.safetyGateResult,
            fallbackReason: null,
            contentGeneratedAt: reserveClaim.item.createdAt,
            contentHash: reserveClaim.item.contentHash,
          };
        } else if (generated && generatedOnly) {
          // llm_required (and the bridge without its authored fallback) is a
          // promise: no generated script, no lesson — an honest, retryable
          // "preparing" state instead of a silent authored substitution. No
          // session row is created.
          recordLessonServingRefusal({ code: "lesson_generation_unavailable", reason: generated.reason, tutorSlug });
          learningRouteLog.logger.warn(
            {
              event: "lesson_generation_unavailable",
              learnerId,
              tutorSlug,
              skillCode,
              reason: generated.reason,
              detail: generated.detail ?? null,
              receipt: buildLessonServingDecisionReceipt({
                decision: lessonServing,
                tenantId,
                start: { mode, tutorSlug },
                refusal: { code: "lesson_generation_unavailable", reason: generated.reason },
              }),
            },
            `${scriptMode} lesson generation failed and no reserve lesson was ready; returning explicit 503 preparing state`,
          );
          recordReserveEmpty({ tutorSlug, format: "lesson_shell" });
          learningRouteLog.logger.info({ event: "lesson_reserve_empty", tutorSlug, freshReason: generated.reason }, "no matching reserve lesson was ready");
          // Fill the store this start was refused for, keyed exactly as its
          // claim matches, so the retry has something to claim. The refill
          // after a serve (below) is never reached from here, and the hub
          // fills only a learner with no stored rows at all: a learner whose
          // stored rows no longer match, or with none, and whose fresh
          // generation outruns the deadline was refused on every start
          // (staging deploy 48066157810). One fill per learner and tutor runs
          // at a time, and it stops at this objective's share.
          if (reserveRefill) scheduleShellRefill(db, { ...reserveRefill, trigger: "refusal" });
          return reply.code(503).send({
            error: "lesson_generation_unavailable",
            code: "lesson_generation_unavailable",
            retryable: true,
            state: "preparing",
            reason: generated.reason,
            // Where the generation failed (parse stage and path, or the failed
            // grounding gates): codes only, so a CI journey can name it.
            ...(generated.diagnostic ? { generationFailure: generated.diagnostic } : {}),
            // C9: nothing was served; never read as fresh, cached or authored.
            serveState: lessonServeState({ contentSource: null }),
            // Generated-lesson reserve: subjects the learner can start now (max 3).
            ...(await readyTutorsWire()),
          });
        } else if (generated) {
          // llm_preferred: the authored curriculum-aligned template serves
          // instead (never a degraded chat) — labelled authored_fallback
          // with the typed reason, persisted and evented, never silent.
          provenance = {
            ...provenance,
            contentSource: "authored_fallback",
            fallbackReason: generated.reason,
          };
          recordAuthoredFallback(generated.reason);
          learningRouteLog.logger.info(
            {
              event: "fallback_lesson_used",
              learnerId,
              tutorSlug,
              skillCode,
              templateId: template.id,
              fallbackReason: generated.reason,
            },
            "AI leveled-script unavailable; serving authored template as authored_fallback",
          );
        }
      } else if (!openTopicServe && !emptyCellGenerated && adaptivePlan && mode === "lesson") {
        // CERTIFIED-VARIANT GATE (authored_only, migration 0232): when the
        // plan's reading demand sits BELOW the enrolled-grade target, the
        // authored path may only serve (1) a certified variant from the
        // matrix, or (2) the default template when its MEASURED readability
        // stays within tolerance of the demand band; a measured breach with
        // no certified variant is a typed refusal + one queued request row.
        // The curriculum target is NEVER lowered here. Gate errors serve the
        // authored default with null readability — the gate itself can never
        // block a learner; only a measured breach refuses.
        const readingDemand = adaptivePlan.accessPlan.readingDemand;
        const targetGrade = adaptivePlan.targets.gradeTarget;
        const demandGrade = gradeNumberOf(readingDemand);
        const targetGradeNum = gradeNumberOf(targetGrade);
        if (demandGrade != null && targetGradeNum != null && demandGrade < targetGradeNum) {
          const variantKey = {
            tutorSlug,
            skillCode: selection.context.skillCode,
            targetGrade,
            readingDemand,
            // Same rule as the generation cache key above: the SERVED locale,
            // so a certified variant is only ever matched against words that
            // are genuinely in that language.
            locale: servedLocale,
            responseMode: adaptivePlan.accessPlan.responseMode ?? "any",
          };
          try {
            const certified = await selectCertifiedVariant(db, variantKey);
            if (certified) {
              template = certified.template;
              effectiveSkillCode = certified.template.skillCode;
              servedVariant = {
                contentVersion: certified.row.contentVersion,
                actualReadability: certified.row.actualReadability ?? null,
              };
              provenance = { ...provenance, contentSource: "authored_variant" };
              learningRouteLog.logger.info(
                {
                  event: "authored_variant_served",
                  learnerId,
                  tutorSlug,
                  skillCode: variantKey.skillCode,
                  templateId: certified.template.id,
                  readingDemand,
                  targetGrade,
                  certificationId: certified.row.id,
                },
                "certified authored variant selected for below-target reading demand",
              );
            } else {
              let measured: number | null = null;
              try {
                measured = fleschKincaidGrade(extractProseFromLesson(template.lesson));
              } catch (err) {
                learningRouteLog.logger.warn(
                  { event: "lesson_shell.readability_failed", err },
                  "default-template readability unmeasurable; serving with null readability",
                );
              }
              const decision = authoredServeDecision({
                readingDemand,
                targetGrade,
                measuredReadability: measured,
              });
              if (decision === "refuse") {
                if (overviewPrewarmRequest) {
                  return reply.send({ status: "overview_prewarm", renderStatus: "unavailable" });
                }
                // Refusal, honestly typed. No session row is created (same
                // contract as the llm_required 503 above); the queue row is
                // idempotent per open matrix key so retries never duplicate.
                let requestId: string | null = null;
                try {
                  requestId = (
                    await queueContentVariantRequest(db, {
                      tenantId,
                      learnerId,
                      key: variantKey,
                      reason: "missing_certified_variant",
                    })
                  ).id;
                } catch (err) {
                  learningRouteLog.logger.warn(
                    { event: "lesson_shell.variant_request_queue_failed", err },
                    "content-variant request enqueue failed (refusal still returned)",
                  );
                }
                const reference = `AIVO-CV-${(
                  requestId ??
                  createHash("sha256").update(JSON.stringify(variantKey)).digest("hex")
                ).slice(0, 8)}`;
                recordContentVariantRefusal(tutorSlug);
                learningRouteLog.logger.warn(
                  {
                    event: "content_variant_unavailable",
                    learnerId,
                    tutorSlug,
                    skillCode: variantKey.skillCode,
                    targetGrade,
                    readingDemand,
                    measuredReadability: measured,
                    reference,
                  },
                  "no certified variant and measured readability breaches the reading demand; refusing the passage (target unchanged)",
                );
                return state("content_variant_unavailable", {
                  state: "content_variant_preparing",
                  subject: identity.subject,
                  tutorSlug,
                  skillCode: variantKey.skillCode,
                  targetGrade,
                  readingDemand,
                  measuredReadability: measured,
                  reference,
                });
              }
            }
          } catch (err) {
            learningRouteLog.logger.warn(
              { event: "lesson_shell.variant_gate_failed", err },
              "certified-variant gate errored; serving authored default (gate failures never block)",
            );
          }
        }
      }

      // CR-E, the last line of "no authored lesson under llm_required": a
      // lesson-mode start that reaches this point without a generated lesson
      // is refused. Every branch above already generates or returns a typed
      // state; this holds the rule in one place so a branch added later
      // cannot serve an authored template by omission. Homework mode is the
      // dedicated Socratic stage, not a lesson, and is not checked here.
      if (reserveFillRequest && !reserveReview) {
        // This start does not reach the generated-lesson path (no plan, a
        // concept, an empty cell, authored-only): nothing to reserve.
        return reply.send({ status: "reserve_fill", filled: 0, refused: 0, depth: 0, skipped: "no_generated_path" });
      }
      if (mode === "lesson" && generatedOnly && provenance.contentSource !== "generated") {
        const refusal = { code: "lesson_generation_unavailable", reason: NO_GENERATED_LESSON_REASON };
        recordLessonServingRefusal({ ...refusal, tutorSlug });
        learningRouteLog.logger.warn(
          {
            event: "lesson_generation_unavailable",
            learnerId,
            tutorSlug,
            reason: refusal.reason,
            wouldHaveServed: provenance.contentSource,
            receipt: buildLessonServingDecisionReceipt({ decision: lessonServing, tenantId, start: { mode, tutorSlug }, refusal }),
          },
          `${scriptMode} (generated lessons only): content selection ended without a generated lesson; refusing instead of serving an authored template`,
        );
        return reply.code(503).send({
          error: "lesson_generation_unavailable",
          code: "lesson_generation_unavailable",
          retryable: true,
          state: "preparing",
          reason: refusal.reason,
          serveState: lessonServeState({ contentSource: null }),
          ...(await readyTutorsWire()),
        });
      }

      // The persisted scaffold rung for THIS skill drives how much support
      // the composition serves — and withdraws it as independence is earned.
      const scaffoldLevel =
        adaptivePlan?.scaffoldRung ??
        scaffoldLevelFor(
          (brainRow.scaffoldLevels ?? null) as ScaffoldLevels | null,
          effectiveSkillCode,
          adaptation.difficultyBand,
        );

      // teaching-program/v1 (B7/I7): a teaching-program template is
      // recompiled for THIS learner's qualified context — the theme decision
      // comes from tutor-svc's interest constraint engine (never the request
      // body), and the objective, items and keys never change with it. A
      // failed decision serves the qualified neutral realization, honestly
      // recorded; the receipt carries safe identities only.
      if (template.teaching) {
        const realized = await realizeTeachingForLearner({
          template,
          tenantId,
          learnerId,
          tutorSlug,
          enrolledGrade: learnerRow.gradeLevel ?? null,
          dateOfBirth: learnerRow.dateOfBirth,
          log: learningRouteLog.logger,
        });
        if (realized) {
          template = realized.template;
          servedTeachingReceipt = realized.receipt;
          provenance = {
            ...provenance,
            qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { teachingRealization: realized.receipt }),
          };
        }
      }

      // BX01: capture the SERVED template's graph-skill annotation for
      // conformance below and for the completion fold (persisted with the
      // session). A generated template's skillCode is already a graph id.
      servedGraphSkillIds = template.graphSkillIds ?? [];
      servedEvidenceRole = template.evidenceRole ?? "graph";

      // scored-lesson/v1: whether this serve is SCORED is the human review
      // record's decision, read now for the lesson's CURRENT digest. Unless
      // every required reviewer group has approved exactly this content the
      // lesson is served as practice only: the same words and items, no
      // graph-skill evidence and no level movement. The receipt (key,
      // version, digest, status, the groups still missing) is stored with
      // the serve, so a session stays attributable to the content version
      // and the review state it was served under.
      if (template.scoredLesson) {
        const scoredServe = await scoredLessonServeFor(db, template);
        if (scoredServe) {
          servedEvidenceRole = scoredServe.evidenceRole;
          provenance = {
            ...provenance,
            qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { scoredLesson: scoredServe.receipt }),
          };
        }
      }

      // The studio is resolved for the skill this serve is bound to (the
      // contract target, or the bridge that selected the template), never
      // for whichever of a multi-skill template's ids matches first.
      const boundObjective =
        selection.context.boundSkillId &&
        (selection.context.objectiveBinding === "target" || selection.context.objectiveBinding === "bridge")
          ? { skillId: selection.context.boundSkillId, role: selection.context.objectiveBinding }
          : null;
      teachingAttachCtx = teachingAttachContextFor(template, boundObjective);
      composed = composeLesson({
        template,
        adaptation,
        mode,
        learnerRationale: selection.context.learnerRationale,
        scaffold: { level: scaffoldLevel },
        objective: boundObjective,
      });
      if (overviewPrewarmRequest) overviewPrewarmLesson = template.lesson;
      // teaching-attachment/v1: what attached and why, by safe identifiers
      // only (no keys, no learner text). Logged for the delivery evidence
      // and persisted with the serve so coverage is read from what was
      // actually composed, not inferred from registry sizes.
      learningRouteLog.logger.info(
        {
          event: "lesson_shell.teaching_attachment",
          learnerId,
          lessonVersion: composed.lessonVersion,
          lessonScriptMode: scriptMode,
          objectiveBinding: selection.context.objectiveBinding,
          ...composed.teachingAttachment,
        },
        "teaching studio attachment outcome",
      );
      provenance = {
        ...provenance,
        qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { teachingAttachment: composed.teachingAttachment }),
      };
      // D-5: when the prerequisite frontier identifies a known gap (`action === "teach"`),
      // enact it by injecting reviewed prerequisite teaching + check steps into the
      // lesson when the bundle carries them, or truthfully record `gap_known_unserved`.
      const teachFrontier = (adaptivePlan?.prerequisiteWalk?.frontier ?? []).filter((f) => f.action === "teach");
      if (teachFrontier.length > 0) {
        // CR-E: a generated concept lesson is not spliced with the bundle's
        // authored prerequisite steps. A known gap the generated lesson
        // does not teach is recorded `gap_known_unserved`, truthfully.
        const prereqTeachingMap = new Map((conceptLessonGenerated ? [] : conceptBundle?.prerequisiteTeaching ?? []).map((p) => [p.skillId, p]));
        const injectedSteps: Step[] = [];
        const servedSkillIds: string[] = [];
        const unservedSkillIds: string[] = [];
        const alreadyCheckedSkills = new Set(
          composed.lesson.steps.map((s) => s.constructId).filter((id): id is string => typeof id === "string"),
        );
        for (const f of teachFrontier) {
          const p = prereqTeachingMap.get(f.skillId);
          if (!p) {
            if (servedGraphSkillIds.includes(f.skillId)) {
              servedSkillIds.push(f.skillId);
            } else {
              unservedSkillIds.push(f.skillId);
            }
            continue;
          }
          if (alreadyCheckedSkills.has(p.skillId)) {
            servedSkillIds.push(p.skillId);
            continue;
          }
          const checkStep: Step = {
            ...p.check,
            id: `${p.check.id}~prereq-check`,
            objectiveRole: "bridge",
            constructId: p.skillId,
            isCheck: true,
            purpose: "independent_check",
          };
          if (teachingShowsAnswer(composed.lesson, scoredAnswersOfSteps(composed.lesson, [checkStep]))) {
            unservedSkillIds.push(f.skillId);
            continue;
          }
          const teachStep: Step = {
            id: `${p.check.id}~prereq-teach`,
            stage: "learn",
            kind: "teach",
            title: "Let's build one idea that will help with this",
            prompt: p.title,
            chunks: p.chunks,
            hints: [],
            objectiveRole: "bridge",
            brainWhy: "This idea is a building block for the question you were on.",
          };
          injectedSteps.push(teachStep, checkStep);
          servedSkillIds.push(p.skillId);
        }
        if (injectedSteps.length > 0) {
          const insertIdx = composed.lesson.steps.findIndex((s) => s.stage !== "ready");
          const at = insertIdx >= 0 ? insertIdx : Math.max(0, composed.lesson.steps.length - 1);
          composed = {
            ...composed,
            lesson: {
              ...composed.lesson,
              steps: [
                ...composed.lesson.steps.slice(0, at),
                ...injectedSteps,
                ...composed.lesson.steps.slice(at),
              ],
            },
          };
        }
        prerequisiteState = {
          status: servedSkillIds.length > 0 ? "served_bridge" : "gap_known_unserved",
          unservedSkillIds,
          servedSkillIds,
        };
      }
      // Generated serves reuse the cache row's hash; authored serves hash
      // the authored template — provenance is never blank.
      servedContentHash = provenance.contentHash ?? lessonContentHash(template);
      // Workstream 9: the resolved LanguageContext rides on EVERY serve
      // (authored, authored_variant, authored_fallback, generated) — cheap,
      // and it is the record of the explicit fallback decision above, not
      // only of a successful generation.
      provenance = { ...provenance, qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { languageContext }) };
      // C9: fresh, cached or authored, stamped once for every content source
      // and persisted with the serve. A generated serve with no recorded
      // origin is a stored artifact, never reported as a fresh inference.
      provenance = {
        ...provenance,
        qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
          serveState: lessonServeState({
            contentSource: provenance.contentSource,
            origin: ((provenance.qualityGateResult as { servingReceipt?: { origin?: "fresh_generation" | "cached_artifact" | "reserve_generation" } } | null)?.servingReceipt?.origin) ?? null,
          }),
        }),
      };
    } catch (err) {
      learningRouteLog.logger.error({ event: "lesson_shell.compose_failed", learnerId, tutorSlug, err }, "lesson composition failed");
      return state("tutor_unavailable", { stateContext: { reason: "composition_failed" } });
    }

    // K-T0: the language state describes the lesson actually composed. An
    // authored template is the English source (no localized template
    // variant exists until K-T1), so a gate that allowed the learner's
    // language still reports English, and why, when that is what served.
    // A no-op today: the gate allows only English.
    languageState = reconcileServedContentLocale(
      languageState,
      contentLocaleOfSource(provenance.contentSource, servedLocale),
    );
    /** The locale the composed lesson's words are actually in. */
    const servedContentLocale = languageState.servedLocale;

    // Measured readability of the SERVED script (migration 0232): computed
    // over the composed lesson's learner-facing prose. Best effort — a
    // failed measurement persists null (honestly unknown), never a guess
    // and never a blocked serve. Certified-variant serves prefer the
    // certification row's measured value.
    let servedReadability: number | null = null;
    try {
      servedReadability = fleschKincaidGrade(extractProseFromLesson(composed.lesson));
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "lesson_shell.readability_failed", err },
        "served-lesson readability measurement failed (persisting null)",
      );
    }
    let persistedReadability = servedVariant?.actualReadability ?? servedReadability;

    // REQUIRED-SUPPORT READINESS (Profile Visibility & Recap pack, B3/P07):
    // can the chosen task, on this client, deliver every required support?
    // A known undeliverable requirement with no approved equivalent is a
    // recoverable refusal (no session row) — never the inaccessible default
    // labelled personalized. An unmapped token / undeclared capability is
    // recorded (ready_unverified) and surfaced for adult review.
    const explainerPlanned = await lessonExplainersEnabledForTenant(db, tenantId);
    const describedVariant =
      Boolean((accessibilityPrefs as { audioFirst?: unknown } | null)?.audioFirst) ||
      requiredKeysOf(taskSupports).includes("audio_description");
    let supportReadiness = reevaluateReadiness({
      supports: taskSupports.supports,
      renderProfile: adaptation.renderProfile,
      explainerServed: explainerPlanned,
      describedVariant,
      clientCapabilities,
      adultAttestations,
    });
    let supportLedger = newSupportLedger({
      supports: taskSupports.supports,
      readiness: supportReadiness,
      subjectSlug: taskSupports.subjectSlug,
      profileRevisionId: approvedRevision?.id ?? null,
      clientCapabilities,
      adultAttestations,
    });
    if (supportReadiness.status === "blocked_recoverable") {
      learningRouteLog.logger.warn(
        { event: "lesson_shell.required_support_unavailable", learnerId, tutorSlug, reasonCodes: supportReadiness.reasonCodes, blocked: supportReadiness.supports.filter((x) => x.level === "required" && x.state === "unavailable").map((x) => x.key) },
        "a required support cannot be delivered by this task/client; recoverable refusal (no session created)",
      );
      if (!overviewPrewarmRequest && !reserveReview) {
        await recordSupportDecision(db, { tenantId, learnerId, lessonSessionId: null, tutorSlug, boundary: "prepare", ledger: supportLedger, log: learningRouteLog.logger });
      }
      return state("support_unavailable", {
        supports: projectSupportsForClient(supportLedger),
        profileStatus: governedLookup.status,
        stateContext: { reason: "required_support_unavailable", subject: identity.subject },
      });
    }

    // CONTRACT CONFORMANCE (Devin WS1): every content source — generated,
    // authored, certified variant, authored_fallback — is checked against
    // the SAME contract. Verdicts are persisted on the session and the plan
    // row and evented; a hard failure is a typed refusal under
    // AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT=enforce and a recorded,
    // visible unverified serve under the default `record`.
    if (instructionContract && !openTopicServe) {
      // BX03 item 7: an open-topic serve pins NO curriculum and claims no
      // standard — checking it against the plan's contract would refuse (or
      // record) a mismatch the serve never asserted. Its own labelling is
      // servedRole "open_topic" + curriculum_adherence not_applicable.
      // A02/B6: the bundle's authored lesson cites the bundle digest it was
      // pinned with; anything else served under a bundle contract cites
      // nothing, and required_sources stays unresolved (never relabelled).
      const servedBundleTemplate =
        conceptBundle !== null &&
        (composed.templateId === conceptBundle.template.id ||
          Object.values(conceptBundle.prerequisiteTemplates ?? {}).some((t) => t.id === composed.templateId));
      // CR-E: a lesson GENERATED from the bundle cites the bundle sources
      // its grounding receipt names: the digests the generation request
      // pinned (and, on a cache read, the ones the stored script was
      // generated from). A generated lesson whose receipt names none cites
      // none, and required_sources stays unresolved.
      const groundedSourceIds = new Set<string>(
        conceptLessonGenerated && provenance.contentSource === "generated"
          ? (((provenance.qualityGateResult as { groundingReceipt?: { sourceChunkIds?: unknown } } | null)?.groundingReceipt?.sourceChunkIds ?? []) as unknown[]).filter((id): id is string => typeof id === "string")
          : [],
      );
      const boundContract = instructionContract;
      const conformanceOf = (measuredReadabilityGrade: number | null) =>
        checkLessonConformance(boundContract, {
          skillCode: effectiveSkillCode,
          // BX01: an authored template annotated with the planner's target
          // graph skill binds as target/bridge instead of unbound.
          graphSkillIds: servedGraphSkillIds,
          locale: servedContentLocale,
          contentSource: provenance.contentSource,
          measuredReadabilityGrade,
          citedSourceIds: servedBundleTemplate
            ? conceptBundle!.sources.filter((src) => src.kind === "authored_bundle").map((src) => src.sourceId)
            : conceptBundle
              ? conceptBundle.sources.filter((src) => src.kind === "authored_bundle" && groundedSourceIds.has(src.sourceId)).map((src) => src.sourceId)
              : [],
          requiredSupport: supportReadiness.check,
        });
      // A01/R6: the per-serve enforcement decision — a qualified cell always
      // enforces, an invalid setting fails closed, and an unverified serve
      // is labelled unqualified practice, never a qualified target lesson.
      const qualificationOf = (conformance: LessonConformanceResult) =>
        decideServingQualification(
          boundContract,
          conformance,
          instructionContractEnforcementConfig(process.env, (msg) => learningRouteLog.logger.warn({ event: "lesson_shell.enforcement_config_invalid" }, msg)),
        );
      contractConformance = conformanceOf(persistedReadability);
      servingQualification = qualificationOf(contractConformance);

      // BEFORE REFUSING A LESSON FOR ITS READING DEMAND, DROP THE STUDIO THAT
      // CAUSED IT. The reading_demand check measures the whole composed
      // lesson, studio included, against the grade this learner can read at.
      // A studio's words are written once per kind, not per reader, and some
      // read well above the lesson they join: Chrono's timeline model takes
      // "Life long ago and today" from grade 3.3 to 5.8. Where the contract
      // is enforced that refused a lesson the learner was served, without a
      // studio, before the studio existed (coverage matrix: enforce chrono×3,
      // chrono×4, cadence×2). So when this serve is about to be refused, the
      // reading demand failed, and the automatically attached studio is the
      // difference between a lesson inside the tolerance and one outside it,
      // the lesson is served without the studio and the outcome says why.
      // Where the contract is only recorded nothing changes: the studio
      // stays and the failed check is recorded as before. An authored model
      // is part of the reviewed lesson and is never removed; a certified
      // variant carries its own measured readability; a studio practice
      // lesson IS its studio; a lesson over the line either way is refused
      // as it was.
      //
      // BEFORE THE STUDIO IS DROPPED, ITS PLAINER WORDS ARE TRIED. Dropping
      // it costs the learner the interactive model, the part of the lesson
      // that does not depend on reading. Where the studio has a
      // lower-reading-load copy variant, the variant is laid over the
      // generated model (same diagram, controls, evidence and ids; only the
      // captions, cues and feedback are reworded), checked against the
      // generator's words, and the whole composed lesson is measured again
      // on the same line. If it fits, the studio stays with that copy and
      // the outcome names the variant; if there is none, or it changes the
      // content, or the lesson is still over, the studio is dropped as above
      // and the stored record says which. The tolerance is the contract
      // check's own, and a read-aloud control is not counted: hearing the
      // words is not reading them.
      if (
        servingQualification.refuse &&
        contractConformance.checks.some((c) => c.check === "reading_demand" && c.verdict === "fail") &&
        composed.teachingAttachment.status === "attached" &&
        !servedVariant &&
        !selection.template.studioPractice
      ) {
        try {
          const decision = resolveStudioReadingDemand({
            lesson: composed.lesson,
            attachment: composed.teachingAttachment,
            demandGrade: gradeNumberOf(adaptivePlan?.accessPlan.readingDemand ?? null),
            toleranceGrades: READING_DEMAND_TOLERANCE_GRADES,
            measure: (lesson) => fleschKincaidGrade(extractProseFromLesson(lesson)),
            // What a copy variant also has to pass: the same grade formula
            // over the lesson's prose plus the studio feedback the prose
            // walk does not read.
            measureWithCopy: (lesson, extraCopy) => fleschKincaidGrade([extractProseFromLesson(lesson), ...extraCopy].join(" ")),
          });
          if (decision.resolution === "alternate_copy") {
            // Identifiers and measurements only: never the copy itself.
            learningRouteLog.logger.info(
              {
                event: "lesson_shell.teaching_reading_demand_alternate_copy",
                learnerId,
                tutorSlug,
                templateId: composed.teachingAttachment.templateId,
                kind: composed.teachingAttachment.kind,
                readingDemand: adaptivePlan?.accessPlan.readingDemand ?? null,
                variantId: decision.alternateCopy.variantId,
                variantVersion: decision.alternateCopy.version,
                measuredWithStudio: decision.measuredWithStudio,
                measuredWithoutStudio: decision.measuredWithoutStudio,
                measuredWithVariant: decision.alternateCopy.measuredWithVariant,
                measuredWithVariantFullCopy: decision.alternateCopy.measuredWithVariantFullCopy,
              },
              "the attached studio reads above this learner's reading demand with its own words and inside it with its lower-reading-load copy; the studio is kept with that copy",
            );
            composed = { ...composed, lesson: decision.lesson, teachingAttachment: decision.outcome };
            persistedReadability = decision.alternateCopy.measuredWithVariant;
            provenance = {
              ...provenance,
              qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
                teachingAttachment: decision.outcome,
                teachingReadingDemand: {
                  withheld: false,
                  resolution: decision.resolution,
                  measuredWithStudio: decision.measuredWithStudio,
                  measuredWithoutStudio: decision.measuredWithoutStudio,
                  alternateCopy: decision.alternateCopy,
                },
              }),
            };
            contractConformance = conformanceOf(persistedReadability);
            servingQualification = qualificationOf(contractConformance);
          } else if (decision.withheld) {
            learningRouteLog.logger.info(
              {
                event: "lesson_shell.teaching_reading_demand_withheld",
                learnerId,
                tutorSlug,
                templateId: composed.teachingAttachment.templateId,
                kind: composed.teachingAttachment.kind,
                readingDemand: adaptivePlan?.accessPlan.readingDemand ?? null,
                measuredWithStudio: decision.measuredWithStudio,
                measuredWithoutStudio: decision.measuredWithoutStudio,
                alternateCopy: decision.alternateCopy.status,
                alternateCopyReason: decision.alternateCopy.reason,
                alternateCopyCheck: decision.alternateCopy.check,
                variantId: decision.alternateCopy.variantId,
                measuredWithVariant: decision.alternateCopy.measuredWithVariant,
                measuredWithVariantFullCopy: decision.alternateCopy.measuredWithVariantFullCopy,
              },
              "the attached studio reads above this learner's reading demand; the lesson is served without it instead of being refused",
            );
            composed = { ...composed, lesson: decision.lesson, teachingAttachment: decision.outcome };
            persistedReadability = decision.measuredWithoutStudio;
            provenance = {
              ...provenance,
              qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
                teachingAttachment: decision.outcome,
                teachingReadingDemand: {
                  withheld: true,
                  resolution: decision.resolution,
                  measuredWithStudio: decision.measuredWithStudio,
                  measuredWithoutStudio: decision.measuredWithoutStudio,
                  // Why the plainer copy was not used (none exists, or the code of the guard that refused it).
                  alternateCopy: decision.alternateCopy,
                },
              }),
            };
            contractConformance = conformanceOf(persistedReadability);
            servingQualification = qualificationOf(contractConformance);
          }
        } catch (err) {
          // The guard can only ever help: on any failure the refusal stands.
          learningRouteLog.logger.warn({ event: "lesson_shell.teaching_reading_demand_failed", learnerId, tutorSlug, err }, "studio reading-demand guard failed; the refusal stands");
        }
      }
      provenance = {
        ...provenance,
        qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
          instructionContract: {
            version: instructionContract.contractVersion,
            digest: instructionContract.digest,
            targetStatus: instructionContract.curriculum.targetStatus,
            targetGrade: instructionContract.curriculum.targetGrade,
            objectiveGradeBand: instructionContract.curriculum.objectiveGradeBand,
            servedRole: contractConformance.servedRole,
          },
          contractConformance,
          servingQualification,
        }),
      };
      const failed = contractConformance.checks.filter((c) => c.verdict === "fail").map((c) => c.check);
      const unresolved = contractConformance.checks.filter((c) => c.verdict === "unresolved").map((c) => c.check);
      learningRouteLog.logger.info(
        {
          event: "lesson_shell.contract_conformance",
          learnerId,
          tutorSlug,
          contractDigest: instructionContract.digest,
          targetStatus: instructionContract.curriculum.targetStatus,
          servedRole: contractConformance.servedRole,
          contentSource: provenance.contentSource,
          hardFailure: contractConformance.hardFailure,
          fullyVerified: contractConformance.fullyVerified,
          failed,
          unresolved,
          servingQualification: servingQualification.status,
          cellState: servingQualification.cellState,
          enforcement: servingQualification.enforcement,
          enforcementReason: servingQualification.enforcementReason,
        },
        "served content checked against the lesson instruction contract",
      );
      if (servingQualification.refuse) {
        learningRouteLog.logger.warn(
          { event: "lesson_shell.contract_conformance_refused", learnerId, tutorSlug, contractDigest: instructionContract.digest, failed, blockingChecks: servingQualification.blockingChecks, enforcementReason: servingQualification.enforcementReason },
          "served content fails the instruction contract under an enforcing policy; refusing (no session created)",
        );
        return state("empty_curriculum", {
          stateContext: {
            reason: "objective_unverified",
            subject: identity.subject,
            contractDigest: instructionContract.digest,
            targetStatus: instructionContract.curriculum.targetStatus,
            servedRole: contractConformance.servedRole,
            failedChecks: failed.join(","),
            blockingChecks: servingQualification.blockingChecks.join(","),
            remediation: instructionContract.curriculum.remediation,
          },
        });
      }
      // B3: a concept request is answered with that concept's content or an
      // honest unavailable state — never silently with a different lesson.
      if (conceptTarget) {
        const conceptRef = { id: conceptTarget.skill.id, title: conceptTarget.skill.title, gradeBand: conceptTarget.skill.gradeBand, standardCode: conceptTarget.skill.standardCode };
        const matchesConceptTarget = skillCodeMatchesSkill(effectiveSkillCode, conceptRef);
        const matchesConceptBridge =
          conceptBundle !== null &&
          Object.entries(conceptBundle.prerequisiteTemplates ?? {}).some(
            ([prereqSkillId, tpl]) =>
              tpl.id === composed.templateId &&
              (adaptivePlan?.prerequisiteBridge.some((b) => b.skillId === prereqSkillId) ?? false),
          );
        if (!matchesConceptTarget && !matchesConceptBridge) {
          learningRouteLog.logger.warn(
            { event: "lesson_shell.concept_content_unavailable", learnerId, tutorSlug, conceptId: conceptTarget.conceptId, servedSkillCode: effectiveSkillCode, contentSource: provenance.contentSource },
            "no content teaches the requested concept; refusing instead of serving an unrelated lesson",
          );
          return state("empty_curriculum", {
            stateContext: { reason: "concept_content_unavailable", subject: identity.subject, conceptId: conceptTarget.conceptId },
          });
        }
      }
    }

    // D-7: record whether a teacher-assigned objective steered this session, was
    // left unbound, or was disabled by the learner/tenant alignment policy.
    if (assignmentEntry?.entrySource === "teacher_assigned" && assignmentSteeringMeta) {
      const { teacherAlignment, matchedSkillIds } = assignmentSteeringMeta;
      if (teacherAlignment === "off") {
        assignmentEntry.objectiveBinding = {
          state: "disabled_by_policy",
          reason: "teacher_alignment_off",
          teacherAlignment,
          matchedSkillIds,
          classClaimAllowed: false,
        };
      } else if (matchedSkillIds.length === 0 || contractConformance?.servedRole === "unbound") {
        assignmentEntry.objectiveBinding = {
          state: "unbound",
          reason: matchedSkillIds.length === 0 ? "no_graph_skill_match" : "no_lesson_for_objective",
          teacherAlignment,
          matchedSkillIds,
          classClaimAllowed: false,
        };
      } else {
        const bindingState =
          adaptivePlan?.objectiveBinding?.state ??
          (contractConformance?.servedRole === "bridge"
            ? "bridge"
            : contractConformance?.servedRole === "target"
              ? "bound"
              : "unbound");
        assignmentEntry.objectiveBinding = {
          state: bindingState,
          reason: null,
          teacherAlignment,
          matchedSkillIds,
          classClaimAllowed: bindingState !== "unbound" && Boolean(adaptivePlan?.objectiveBinding?.classClaimAllowed),
        };
      }
    }

    // WS8 E — the learner-safe goal card: the objective in learner words and
    // the ONE learner-visible trace of a bridge ("quick warm-up first").
    // Never a grade label, never "below level". Absent when no plan exists.
    let lessonGoal: PrepareLessonResponse["lessonGoal"] = null;
    if (adaptivePlan && instructionContract) {
      const ct = adaptivePlan.curriculumTarget;
      const boundId = adaptivePlan.skill?.skillId ?? null;
      const warmUps = adaptivePlan.prerequisiteBridge
        .filter((b) => b.skillId !== boundId)
        .map((b) => b.title);
      const supports: NonNullable<PrepareLessonResponse["lessonGoal"]>["supports"] = [];
      if (adaptivePlan.accessPlan.audioSupport) supports.push("read_aloud");
      if (adaptivePlan.accessPlan.visualSupport !== "none") supports.push("visuals");
      if (adaptivePlan.accessPlan.stepSize !== "standard") supports.push("small_steps");
      // D08 + abc-design §C: "foundation" now comes from the REAL planner
      // field — the persisted `foundation-plan@v1` estimate — not a skill
      // count. plannedSessions carries the {low,high} range summed over
      // active prerequisites; "modified_curriculum" is still never emitted
      // (no field marks an approved modified curriculum, Closure Pack D08).
      const bridgeDesc = warmUps.length > 0 ? foundationBridgeDescriptor(adaptivePlan.foundationPlan) : null;
      // B23/C1: the goal card may claim the planner objective ONLY when the
      // served lesson actually teaches it (servedRole target/bridge). An
      // unbound serve shows the SERVED lesson's own objective, labelled
      // practice — never "Find and verify inverse functions" above a
      // comparing-fractions lesson. Adult surfaces keep the full contract
      // (it rides quality_gate_result).
      // D-13: an unbound serve must also suppress bridge/warmUp fields so
      // practice lessons never leak the unserved target's bridge metadata.
      const servedRole = contractConformance?.servedRole ?? null;
      const boundServe = servedRole === "target" || servedRole === "bridge";
      lessonGoal = {
        goal: boundServe
          ? (ct?.lessonObjective ?? composed.lesson.title)
          : (composed.lesson.objective || composed.lesson.title),
        // BX02 item 5: a placement probe is labelled as exactly that — never
        // a grade objective, never plain practice ("Let's find your level").
        kind: placementProbe ? "probe" : boundServe ? "objective" : "practice",
        // A BRIDGE serve shows the planner objective as the goal BY DESIGN —
        // but only ever WITH its learner-visible warm-up trace. When the
        // walked skill is itself the bridge, the bridge entry equals boundId
        // and the filter above empties warmUps — the served lesson's own
        // title is then the trace, so the card never claims an objective the
        // lesson doesn't teach without saying a warm-up comes first
        // (launch red-team review, confirmed P2).
        warmUp: boundServe
          ? (warmUps.length
              ? warmUps.join(" · ")
              : servedRole === "bridge"
                ? composed.lesson.title
                : null)
          : null,
        role: servedRole,
        supports,
        bridgeKind: boundServe ? (bridgeDesc?.kind ?? null) : null,
        plannedSessions: boundServe ? (bridgeDesc?.plannedSessions ?? null) : null,
      };
    }
    if (openTopicServe && adaptivePlan) {
      // BX03 item 7: the open-topic card claims no standard and no grade —
      // "A lesson on {topic}", labelled practice with its own role.
      const supports: NonNullable<PrepareLessonResponse["lessonGoal"]>["supports"] = [];
      if (adaptivePlan.accessPlan.audioSupport) supports.push("read_aloud");
      if (adaptivePlan.accessPlan.visualSupport !== "none") supports.push("visuals");
      if (adaptivePlan.accessPlan.stepSize !== "standard") supports.push("small_steps");
      lessonGoal = {
        goal: `A lesson on ${openTopicServe.subjectText}`,
        kind: "practice",
        warmUp: null,
        role: "open_topic",
        supports,
        bridgeKind: null,
        plannedSessions: null,
      };
    }

    // task-support@v1: bind ONE approved item aligned with THIS lesson's own
    // skill code (flag-gated; in_review items never bind). Best effort: a
    // binding failure serves the lesson exactly as composed.
    //
    // Red-team HW-02: item-bank binding stays LESSON-only — in homework mode
    // the learner's confirmed task is the objective, and binding an unrelated
    // approved practice item would present a random exercise as their
    // teacher-assigned question. Safe source-task binding for homework needs
    // the persisted task record (HW-01) plus fidelity checks, tracked in the
    // red-team handoff.
    if (mode !== "homework") {
      try {
        const binding = await bindTaskSupportStep(db, {
          lesson: composed.lesson,
          subjects: TUTOR_SUBJECTS[tutorSlug as keyof typeof TUTOR_SUBJECTS] ?? [],
          gradeLevel: adaptation.targetGradeLevel ?? adaptation.gradeLevel,
          tenantId,
          learnerId,
          // A studio practice lesson is unscored (practice_only): a bank
          // item bound into it would have its evidence dropped. Selection
          // already kept the authored lesson where one would carry an item.
          enabled: (await taskSupportBindingEnabledForTenant(db, tenantId)) && !selection.template.studioPractice,
          preferredResponseMethod: preferredTaskResponseMethod,
        });
        // Fixed teaching (an authored step model, a lesson-level program)
        // cannot be re-generated around a bank item. If it shows the item's
        // server-held answer, the item is not bound: binding is optional,
        // the reviewed teaching is not. The auto-attached studio is left
        // out here; the final re-check below rebuilds it instead.
        const autoStudioStepId =
          composed.teachingAttachment.path === "segment" && composed.teachingAttachment.modelSource !== "authored"
            ? composed.teachingAttachment.stepId
            : null;
        const heldAnswers = binding.bound ? binding.serverHeldAnswers ?? [] : [];
        // Against FIXED teaching a bare number is compared with the values
        // the teaching treats as ITS OWN answers (its task answers and its
        // final worked value), not with every number in it. An authored
        // model for the same objective necessarily shows that objective's
        // numbers (a "make 5" model shows 5): an item whose answer is 5 is
        // given away by it and is not bound, while an item whose answer is
        // 7 is not given away by a 7 that is only a part or a label.
        // Accepted equations, the answer with its unit and accepted
        // sentences are compared anywhere in the teaching. The auto-attached
        // studio keeps the full comparison in its tutor's own guard, where a
        // collision can be answered with a parallel example.
        const bareNumber = (answer: string) => /^-?\d+(?:\.\d+)?$/.test(answer);
        const fixedOptions = { excludeSegmentStepId: autoStudioStepId };
        const fixedTeachingShowsKey =
          binding.bound !== null &&
          (teachingShowsAnswer(binding.lesson, heldAnswers.filter((answer) => !bareNumber(answer)), fixedOptions) ||
            teachingShowsAnswer(binding.lesson, heldAnswers.filter(bareNumber), { ...fixedOptions, numbers: "answer_values" }));
        if (binding.bound && !fixedTeachingShowsKey) {
          composed = { ...composed, lesson: binding.lesson };
          boundItemAnswers = heldAnswers;
        }
        if (fixedTeachingShowsKey) {
          learningRouteLog.logger.info(
            { event: "task_support.binding_withheld", learnerId, tutorSlug, reason: "authored_teaching_shows_item_answer", itemKey: binding.bound?.itemKey ?? null },
            "task-support item not bound: the lesson's authored teaching shows its answer",
          );
          provenance = {
            ...provenance,
            qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
              taskSupportBindingWithheld: { reason: "authored_teaching_shows_item_answer", itemKey: binding.bound?.itemKey ?? null },
            }),
          };
        }
        learningRouteLog.logger.info(
          { event: "task_support.binding", learnerId, tutorSlug, skillCode: composed.lesson.skillCode, reason: fixedTeachingShowsKey ? "withheld_answer_collision" : binding.reason, itemKey: fixedTeachingShowsKey ? null : binding.bound?.itemKey ?? null },
          "task-support binding decision",
        );
      } catch (err) {
        learningRouteLog.logger.warn({ event: "task_support.binding_failed", learnerId, tutorSlug, err }, "task-support binding failed; lesson served as composed");
      }
    }
    // task-support@v1 cross-subject task understanding: anchor the relation
    // language in each step's own prompt for this subject (never a rewrite).
    // HW-02: applies in homework mode too — it annotates the learner's OWN
    // steps with this subject's relation language, adding nothing foreign to
    // the confirmed task (unlike item binding above).
    {
      const tutorSubjects = TUTOR_SUBJECTS[tutorSlug as keyof typeof TUTOR_SUBJECTS] ?? [];
      const servedSubject = (tutorSubjects as readonly string[]).find((s) => s === canonicalSubjectKey(identity.subject)) ?? tutorSubjects[0];
      if (servedSubject) {
        composed = { ...composed, lesson: annotateLessonTaskUnderstanding(composed.lesson, { subject: servedSubject, language: languageContext.instructionLanguage }) };
      }
    }

    // Cross-domain learning support (per-tenant gate, default OFF). The
    // target above is final: this may only ADD construct-safe presentation
    // flags and reviewed bridge steps from this learner's own evidence in
    // other subjects. It never credits, blocks or changes the target, and a
    // failure serves the lesson unchanged.
    let servedRenderProfile = adaptation.renderProfile;
    if (mode === "lesson" && (await crossDomainSupportEnabledForTenant(db, tenantId))) {
      try {
        const xd = await planCrossDomainForPrepare(db, {
          tenantId,
          learnerId,
          tutorSlug,
          skillCode: composed.lesson.skillCode,
          graphSkillIds: servedGraphSkillIds,
          now,
        });
        if (xd) {
          const applied = applyCrossDomainPlan(composed.lesson, servedRenderProfile, xd.plan);
          // Bridge steps are added after the teaching was composed. If the
          // lesson's fixed teaching shows the answer to a scored step this
          // plan adds, the plan is not applied (it is optional support; the
          // target lesson is served unchanged, as on any plan failure).
          const autoStudioStepId =
            composed.teachingAttachment.path === "segment" && composed.teachingAttachment.modelSource !== "authored"
              ? composed.teachingAttachment.stepId
              : null;
          const addedAnswers = lateScoredAnswers(composed.lesson, applied.lesson);
          if (teachingShowsAnswer(applied.lesson, addedAnswers, { excludeSegmentStepId: autoStudioStepId })) {
            learningRouteLog.logger.info(
              { event: "lesson_shell.cross_domain_plan_withheld", learnerId, tutorSlug, reason: "authored_teaching_shows_added_answer" },
              "cross-domain plan not applied: the lesson's authored teaching shows an added step's answer",
            );
          } else {
            composed = { ...composed, lesson: applied.lesson };
            servedRenderProfile = applied.renderProfile;
            provenance = { ...provenance, qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { crossDomainPlan: xd.receipt }) };
          }
        }
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_shell.cross_domain_plan_failed", err }, "cross-domain plan failed; serving the target lesson unchanged");
      }
    }

    // FINAL ANSWER ISOLATION. Composition attached the teaching studio
    // against the template's own scored steps. Since then an approved bank
    // item may have been bound (its key stays in the item bank) and bridge
    // steps may have been added, so the scored work this learner will meet
    // is only settled HERE. Re-run the same attach, through the same tutor
    // guard, against the final lesson and the server-held key before the
    // lesson is stored or projected. An unchanged scored set reproduces the
    // composed studio exactly; a collision serves the generator's next safe
    // variant, or the lesson without the studio. A failure of the check
    // itself withholds the studio: an unverified model is never served.
    if (teachingAttachCtx && composed.teachingAttachment.status === "attached") {
      const composedAttachment = composed.teachingAttachment;
      try {
        const recheck = revalidateTeachingAttachment({
          lesson: composed.lesson,
          ctx: teachingAttachCtx,
          prior: composedAttachment,
          serverHeldAnswers: boundItemAnswers,
        });
        if (recheck.changed) {
          composed = { ...composed, lesson: recheck.lesson, teachingAttachment: recheck.outcome };
          learningRouteLog.logger.info(
            {
              event: "lesson_shell.teaching_isolation_recheck",
              learnerId,
              lessonScriptMode: scriptMode,
              composedKind: composedAttachment.kind,
              composedReason: composedAttachment.reason,
              boundItem: boundItemAnswers.length > 0,
              ...recheck.outcome,
            },
            "final answer-isolation re-check changed the teaching studio",
          );
          provenance = {
            ...provenance,
            qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
              teachingAttachment: recheck.outcome,
              teachingIsolationRecheck: { changed: true, composedKind: composedAttachment.kind, boundItem: boundItemAnswers.length > 0 },
            }),
          };
        }
      } catch (err) {
        const withheld = {
          ...composedAttachment,
          status: "not_attached" as const,
          reason: "generator_refused" as const,
          path: null, stepId: null, domain: null, kind: null, modelSkillId: null, modelSource: null,
        };
        composed = {
          ...composed,
          lesson: composedAttachment.path === "segment" && composedAttachment.modelSource !== "authored"
            ? { ...composed.lesson, steps: composed.lesson.steps.map((step) => (step.id === composedAttachment.stepId ? (({ teaching: _unverified, ...rest }) => rest)(step) : step)) }
            : composed.lesson,
          teachingAttachment: composedAttachment.path === "segment" && composedAttachment.modelSource !== "authored" ? withheld : composedAttachment,
        };
        learningRouteLog.logger.warn(
          { event: "lesson_shell.teaching_isolation_recheck_failed", learnerId, tutorSlug, err },
          "final answer-isolation re-check failed; the automatically attached studio is withheld",
        );
        provenance = { ...provenance, qualityGateResult: mergeServeExtras(provenance.qualityGateResult, { teachingAttachment: composed.teachingAttachment }) };
      }
    }
    boundItemAnswers = [];

    // The session's starting estimate: the SERVED skill's own durable evidence
    // first (its latest masteryAfter — the same per-skill state the sequencer
    // and the upward rule read), then the brain's subject aggregate, then the
    // neutral prior. masteryBySkill carries only the subject-level number, so
    // starting every session from it erased a skill's own progress: the
    // learning-loop lane showed 13 all-correct Sage completions whose
    // masteryAfter plateaued at the subject mean + the 15-point session cap,
    // never crossing the upward rule's 65 floor (IX02, confirmed).
    // Evidence is keyed by the served template's PRIMARY graph id
    // (graph-evidence.ts masteryAfterKeys); a practice_only or legacy
    // template keys its own skillCode, hence the second lookup.
    const servedPriorKey =
      mode !== "lesson"
        ? null
        : servedSkillEvidence?.get(servedGraphSkillIds[0] ?? "") !== undefined
          ? (servedGraphSkillIds[0] ?? null)
          : servedSkillEvidence?.get(effectiveSkillCode) !== undefined
            ? effectiveSkillCode
            : null;
    const servedSkillPrior =
      servedPriorKey !== null ? servedSkillEvidence?.get(servedPriorKey)?.latestScore ?? null : null;
    const subjectAggregate = subjectAggregateMastery(adaptation);
    const masteryStart = servedSkillPrior ?? subjectAggregate ?? 50;
    // IX04: which of the three the start is, persisted beside the state so
    // the LMS passback posts a fold only from the skill's own evidence —
    // never from the neutral 50 or a subject aggregate (for a new learner,
    // the brain clone template's 0.0 seed).
    const masteryStartBasis: MasteryStartBasis =
      servedSkillPrior !== null ? "skill_evidence" : subjectAggregate !== null ? "subject_aggregate" : "neutral_prior";
    // teaching-runtime/v1 (request 1): the picture the teaching segment
    // starts in, decided by the constraint engine, saved on the session so a
    // resume (or another device) shows the same one.
    const initialTeachingPicture = await initialTeachingVariantFor({
      tenantId,
      learnerId,
      tutorSlug,
      enrolledGrade: adaptation.gradeLevel ?? null,
      realization: servedTeachingReceipt,
    }).catch(() => null);
    const shellState = {
      ...initShellState({ now, mode, masteryStart }),
      ...(initialTeachingPicture ? { teaching: { variant: initialTeachingPicture, cursor: null, assistance: {} } } : {}),
    };

    // choice-shuffle/v1: keyed choices go out in a per-serve seeded order. The
    // stored lesson is the shuffled one, so grading, reveals and the
    // reduced-choice subset read the same indexes the client submits.
    // S4: the session id is minted here, so the order is a pure function of
    // (learnerId, sessionId, stepId) and a re-render of the session matches it.
    const preparedSessionId = randomUUID();
    const choiceShuffle = choiceShuffleEnabled()
      ? shuffleLessonChoices(composed.lesson, { learnerId, attempt: preparedSessionId })
      : null;
    if (choiceShuffle) composed = { ...composed, lesson: choiceShuffle.lesson };

    // served-content-pin/v1: what this session is actually served, by
    // identifier and digest (the generated or authored studio, a program's
    // qualified realization, bound bank items). Stored with the session and
    // with the serve's provenance.
    const contentPin = servedContentPin({
      lesson: composed.lesson,
      templateId: composed.templateId,
      lessonVersion: composed.lessonVersion,
      teachingAttachment: composed.teachingAttachment,
    });
    let todayBinding: TodayLessonBinding | undefined;
    if (todayOccurrence && body.todayCommandId) {
      const servedIds = new Set([...servedGraphSkillIds, effectiveSkillCode, composed.templateId]);
      if ((todayOccurrence.objectiveId && !servedIds.has(todayOccurrence.objectiveId)) ||
          (todayOccurrence.graphSkillId && !servedIds.has(todayOccurrence.graphSkillId)) ||
          (body.todayLessonId && body.todayLessonId !== composed.templateId)) return todayRefusal();
      todayBinding = {
        taskOccurrenceId: todayOccurrence.id,
        objectiveId: todayOccurrence.objectiveId,
        graphSkillId: todayOccurrence.graphSkillId,
        lessonId: composed.templateId,
        commandId: body.todayCommandId,
      };
    }
    provenance = { ...provenance, qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
      servedContentPin: contentPin,
      ...(choiceShuffle ? { choiceShuffle: choiceShuffle.receipt } : {}),
    }) };

    // D7-B2 / D7-B4: Pin the actual served experienceVersion into session_data.
    // A V2 session must never be served a V1 plan while pinned "v2": if a V1
    // activityPlan was served, downgrade the pin to "v1".
    const servedPlanContract = (provenance.qualityGateResult as { activityPlan?: { contractVersion?: string } } | null)?.activityPlan?.contractVersion;
    const pinnedExperience: ExperienceVersion =
      servedExperienceVersion === "v2" && servedPlanContract !== "generated-activity/v1"
        ? "v2"
        : "v1";
    const pinnedContractVersion: "generated-activity/v1" | "generated-activity/v2" =
      pinnedExperience === "v2" ? "generated-activity/v2" : "generated-activity/v1";

    const sessionData: ShellSessionData = {
      lessonShell: {
        lesson: composed.lesson,
        state: shellState,
        renderProfile: servedRenderProfile,
        adaptation,
        tutorSlug,
        experienceVersion: pinnedExperience,
        activityContractVersion: pinnedContractVersion,
        mode,
        templateId: composed.templateId,
        lessonVersion: composed.lessonVersion,
        contentLocale: servedContentLocale,
        composer: composed.composer,
        selectionRationale: selection.context.rationale,
        instructionContractDigest: instructionContract?.digest ?? null,
        objectiveBinding: selection.context.objectiveBinding ?? null,
        servedRole: openTopicServe ? ("open_topic" as const) : (contractConformance?.servedRole ?? null),
        graphSkillIds: servedGraphSkillIds,
        evidenceRole: servedEvidenceRole,
        rapidGuessExempt: rapidGuessExemptAtServe({
          accessClass: adaptivePlan ? classifyAccessPlan(adaptivePlan.accessPlan) : null,
          functioningLevel: brainRow ? ((normalizeRow(brainRow) as any).functioning_level_profile?.level ?? null) : null,
          renderProfile: servedRenderProfile,
        }),
        appliedVariation,
        masteryStartBasis,
        masteryStartSkill: masteryStartBasis === "skill_evidence" ? servedPriorKey : null,
        placementProbe: placementProbe ? { ...placementProbe, deliveryLevel: probeServeLevel } : null,
        openTopic: openTopicServe
          ? { subjectText: openTopicServe.subjectText, slug: openTopicServe.slug }
          : null,
        taskOccurrenceId,
        ...(todayBinding ? { todayBinding } : {}),
        entry: assignmentEntry
          ? { ...assignmentEntry, ...(taskOccurrenceId ? { taskOccurrenceId } : {}) }
          : null,
        // CR-E: `bundleId` binds the session to the bundle's authored
        // step-level material (representations, fresh checks, misconception
        // map), which belongs to the bundle's own lesson. A generated
        // concept lesson is not that lesson, so it carries no bundle
        // binding; the bundle it was grounded in is recorded beside it.
        concept: conceptTarget
          ? conceptLessonGenerated
            ? { conceptId: conceptTarget.conceptId, bundleId: null, bundleVersion: null, groundedInBundle: { bundleId: conceptBundle!.bundleId, version: conceptBundle!.version } }
            : { conceptId: conceptTarget.conceptId, bundleId: conceptBundle?.bundleId ?? null, bundleVersion: conceptBundle?.version ?? null }
          : null,
        governingProfileRevisionId: approvedRevision?.id ?? null,
        supportLedger,
        servedContentPin: contentPin,
        choiceShuffle: choiceShuffle ? { version: choiceShuffle.receipt.version, attempt: choiceShuffle.receipt.attempt } : null,
        teachingSegmentText: teachingSegmentTextOf(composed.lesson),
      },
    };

    if (prerequisiteState) curriculumProvenanceBlob.prerequisiteState = prerequisiteState;
    if (assignmentEntry?.objectiveBinding) curriculumProvenanceBlob.assignmentObjectiveBinding = assignmentEntry.objectiveBinding;

    // F1 (lesson-shell): quarantine refusal runs BEFORE session publication so
    // quarantined content never commits a deliverable session or ready mapping.
    const preCommitComposeMs = Date.now() - prepareStartedAt;
    const shellServingQuarantine = (await activeQuarantinesFor(db, {
      contentVersion: servedContentVersion(composed.lesson.steps as unknown[]),
    }))[0] ?? null;
    if (shellServingQuarantine) {
      if (reserveClaim && !reserveClaim.joined) {
        await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
      }
      learningRouteLog.logger.warn(
        {
          event: "lesson_shell.content_quarantined_refused",
          requestId: prepareRequestId,
          incidentId: shellServingQuarantine.incidentId,
          contentSource: provenance.contentSource,
          elapsedMs: Date.now() - prepareStartedAt,
        },
        "composed lesson content version is under active quarantine; refusing to serve",
      );
      return reply.code(409).send({
        error: "content_quarantined",
        code: "content_quarantined",
        reasonCode: "CONTENT_QUARANTINED",
        incidentId: shellServingQuarantine.incidentId,
        replacementRef: shellServingQuarantine.replacementRef,
        detail: "this content version is under correction and cannot be served",
        requestId: prepareRequestId,
      });
    }

    // Defect #11 / Staging #1260: behind AIVO_UNIFIED_ENVELOPE_GATES the served
    // lesson runs the unified gate BEFORE session publication so a rejected or
    // unavailable review NEVER commits a deliverable session, NEVER marks
    // preparations ready, and NEVER publishes a ready Idempotency-Key mapping.
    let servedEnvelope: LessonEnvelope | null = null;
    let gateTelemetry: ServedLessonGateTelemetry | null = null;
    const gateStartedAt = Date.now();
    const shellGateInput = (): Parameters<typeof gateServedShellLesson>[1] => {
      const gradeTarget = adaptivePlan?.targets.gradeTarget ?? learnerRow.gradeLevel ?? "K";
      return {
        tenantId,
        learnerId,
        lesson: composed.lesson,
        envelopeId: `lesson-shell:${preparedSessionId}`,
        targetGrade: String(gradeTarget),
        deliveryLevel: String(adaptivePlan?.accessPlan.readingDemand ?? gradeTarget),
        locale: wholeLearnerSessionLocale(composed.lesson, provenance.qualityGateResult) ?? "en",
        learnerContextDigest: createHash("sha256")
          .update(stableStringify({ learnerId, revision: approvedRevision?.id ?? null, requiredAccommodations }))
          .digest("hex"),
        requiredAccommodations,
        renderProfile: envelopeRenderProfileOf(servedRenderProfile),
        accessClass: adaptivePlan ? classifyAccessPlan(adaptivePlan.accessPlan) : null,
        functioningLevel: brainRow ? ((normalizeRow(brainRow) as any).functioning_level_profile?.level ?? null) : null,
        switchAccess: (servedRenderProfile as { switchScan?: boolean } | null | undefined)?.switchScan === true,
        certificationId: (provenance.qualityGateResult as { certificationId?: string } | null)?.certificationId ?? null,
        contentModel: provenance.contentModel,
        contentSource: provenance.contentSource,
        // Audit V1/V2: judge the lesson against the contract objective of the
        // served skill, with its role and the teacher's method lines. An
        // open-topic serve pins no curriculum and claims none.
        objectiveContext: openTopicServe
          ? null
          : servedObjectiveContextOf(instructionContract, { skillCode: effectiveSkillCode || composed.lesson.skillCode, graphSkillIds: servedGraphSkillIds }),
        ...(reserveReview ? {} : { signal: prepareDeadlineCtrl.signal }),
        requestId: prepareRequestId,
      };
    };
    if (reserveReview) {
      if (provenance.generatedScriptId !== reserveReview.candidate.scriptId) return;
      reserveReview.onVerdict(await gateServedShellLesson(db, shellGateInput()));
      return;
    }
    if (!unifiedEnvelopeGatesEnabled() && lessonShellEnvelopeGateMeasured()) {
      // Audit V3: measure-only. The same gate runs in the background on what
      // is being served; a failure is logged, never refused, and the serve is
      // not slowed. The verdict is cached per content digest.
      scheduleMeasuredShellGate(db, shellGateInput());
    }
    if (unifiedEnvelopeGatesEnabled()) {
      if (gateRecovery && prepareDeadlineCtrl.signal.aborted) {
        recordPrepareGateAttempt({ tutorSlug, candidate: reserveClaim ? "reserve" : "generated", outcome: "unavailable" });
        if (reserveClaim && !reserveClaim.joined) {
          await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
        }
        return reply.code(503).send(gateRecovery.refusal);
      }
      const gate = await gateServedShellLesson(db, shellGateInput());
      gateTelemetry = gate.telemetry ?? null;
      if (gate.ok && gate.participationAdvisory) {
        learningRouteLog.logger.warn(
          { event: "lesson_participation_advisory_authored_legacy", requestId: prepareRequestId, learnerId, tutorSlug, contentSource: provenance.contentSource, note: gate.participationAdvisory },
          "legacy authored lesson below the participation ratio served on the advisory rule",
        );
        recordParticipationAdvisory(tutorSlug, provenance.contentSource);
      }
      const gateFailure = !gate.ok
        ? classifyServedGateFailure({ failedGates: gate.failedGates, telemetry: gateTelemetry })
        : null;
      if (provenance.contentSource === "generated" && !overviewPrewarmRequest) {
        generatedGateAttempts += 1;
        recordPrepareGateAttempt({
          tutorSlug,
          candidate: reserveClaim ? "reserve" : "generated",
          outcome: gate.ok ? "passed" : gateFailure?.contentRejected ? "content_rejected" : "refused",
        });
      }
      if (gateRecovery && prepareDeadlineCtrl.signal.aborted) {
        if (reserveClaim && !reserveClaim.joined) {
          await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
        }
        return reply.code(503).send(gateRecovery.refusal);
      }
      if (!gate.ok && gateFailure) {
        // Content the gate found wanting is withdrawn, not put back to be
        // served and refused again by the next request. A review that did not
        // finish, an unsure review and a learner-specific failure withdraw
        // nothing: none of them is a finding about the content.
        let scriptRetired = gateFallback?.scriptRetired ?? gateRecovery?.refusal.scriptRetired ?? false;
        let retiredThisAttempt = false;
        if (reserveClaim) {
          const withdrawn = gateFailure.contentRejected
            ? await invalidateRejectedReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => false)
            : false;
          if (withdrawn) scriptRetired = true;
          else if (!reserveClaim.joined) await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
        } else if (!overviewPrewarmRequest && !reserveClaim && gateFailure.contentRejected && provenance.contentSource === "generated" && provenance.generatedScriptId) {
          const retired = await retireRejectedGeneratedScript(db, {
            scriptId: provenance.generatedScriptId,
            reason: `${gateTelemetry?.verdictId ?? "no_verdict"}:${[...gate.failedGates, ...gateFailure.reviewFailureReasons].join(",")}`,
          }).catch(() => false);
          if (retired) scriptRetired = retiredThisAttempt = true;
        }
        // A configured authored fallback already runs through the same gate.
        const tryingAnotherCandidate =
          provenance.contentSource === "generated" &&
          !overviewPrewarmRequest &&
          gateFailure.contentRejected &&
          !gateRecovery &&
          !gateFallback &&
          !gateFallbackEligible &&
          generatedGateAttempts < MAX_GENERATED_GATE_ATTEMPTS &&
          !prepareDeadlineCtrl.signal.aborted;
        const fallingBackToAuthored =
          !tryingAnotherCandidate && gateFallbackEligible && !gateFallback && !prepareDeadlineCtrl.signal.aborted;
        const failedChecks = (gate.envelope?.gateReceipts?.checks ?? [])
          .filter((c) => c.status === "failed")
          .map((c) => ({ gateId: c.gateId, ...(c.note ? { note: c.note } : {}) }));
        learningRouteLog.logger.warn(
          {
            event: "lesson_envelope_gate_failed",
            requestId: prepareRequestId,
            learnerId,
            tutorSlug,
            contentSource: provenance.contentSource,
            failedGates: gate.failedGates,
            failedChecks,
            gateTelemetry,
            reviewFailureReasons: gateFailure.reviewFailureReasons,
            contentRejected: gateFailure.contentRejected,
            scriptRetired,
            // Named without "auth": the shared logger redacts keys that look like credentials.
            templateFallbackNext: fallingBackToAuthored,
            tryingAnotherCandidate,
            fallbacksTried: gateFallback ? ["authored"] : [],
          },
          tryingAnotherCandidate
            ? "content rejected by the unified envelope gate; trying another candidate"
            : fallingBackToAuthored
            ? "generated lesson failed the unified envelope gate; trying the authored lesson through the same gate"
            : "served lesson failed the unified envelope gate; refusing to serve",
        );
        learningRouteLog.logger.info(
          {
            event: "lesson_shell.prepare_trace",
            requestId: prepareRequestId,
            tutorSlug,
            contentSource: provenance.contentSource,
            reserveHit: Boolean(reserveClaim),
            composeMs: preCommitComposeMs,
            gateMs: Date.now() - gateStartedAt,
            persistMs: 0,
            elapsedMs: Date.now() - prepareStartedAt,
            verdictSource: gateTelemetry?.verdictSource ?? "not_invoked",
            verdictOutcome: gateTelemetry?.verdictOutcome ?? null,
            verdictId: gateTelemetry?.verdictId ?? null,
            reviewErrorCode: gateTelemetry?.reviewErrorCode ?? null,
            lessonDigestPrefix: gateTelemetry?.lessonDigest?.slice(0, 12) ?? null,
            stageTimingsMs: gateTelemetry?.stageTimingsMs ?? null,
            safeReasonCodes: gate.failedGates,
            reviewFailureReasons: gateFailure.reviewFailureReasons,
            objectiveDriftFamilies: gateTelemetry?.objectiveDriftFamilies ?? null,
            scriptRetired,
            committed: false,
            operationState: tryingAnotherCandidate ? "gate_recovery" : fallingBackToAuthored ? "gate_fallback" : "refused",
          },
          tryingAnotherCandidate
            ? "lesson-shell prepare trace (generated lesson refused; another candidate follows)"
            : fallingBackToAuthored
            ? "lesson-shell prepare trace (generated lesson refused; authored fallback follows)"
            : "lesson-shell prepare trace (refused before publication)",
        );
        if (tryingAnotherCandidate) {
          gateRecovery = {
            rejectedScriptId: provenance.generatedScriptId,
            rejectedReserveItemId: reserveClaim?.item.id ?? null,
            forceFresh: Boolean(reserveClaim || retiredThisAttempt || provenance.qualityGateResult?.certified),
            refusal: buildLessonGateRefusal({
              failedGates: gate.failedGates,
              telemetry: gateTelemetry,
              requestId: prepareRequestId,
              contentSource: provenance.contentSource,
              scriptRetired,
              fallbacksTried: [],
              includeFixtureDiagnostics:
                fixtureDiagnosticsAllowed(access.relationship, request.headers),
              fixtureFailureDetails: gate.fixtureFailureDetails,
            }),
          };
          return GATE_RECOVERY_RERUN;
        }
        if (fallingBackToAuthored) {
          gateFallback = {
            detail: `gates=${gate.failedGates.join(",")} verdict=${gateTelemetry?.verdictId ?? "none"}`.slice(0, GATE_FALLBACK_DETAIL_MAX),
            scriptRetired,
          };
          return GATE_FALLBACK_RERUN;
        }
        return reply.code(503).send(
          buildLessonGateRefusal({
            failedGates: gate.failedGates,
            telemetry: gateTelemetry,
            requestId: prepareRequestId,
            contentSource: provenance.contentSource,
            scriptRetired,
            fallbacksTried: gateFallback ? ["authored"] : [],
            includeFixtureDiagnostics:
              fixtureDiagnosticsAllowed(access.relationship, request.headers),
            fixtureFailureDetails: gate.fixtureFailureDetails,
            ...(await readyTutorsWire().catch(() => ({}))),
          }),
        );
      }
      servedEnvelope = gate.envelope;
    }
    const gateMs = Date.now() - gateStartedAt;

    // The completion lookahead uses the ordinary next-lesson planner and its
    // content gates. This internal request stops before creating a session,
    // marking exposure, spending lesson minutes or publishing serve events.
    if (overviewPrewarmRequest) {
      const scope = instructionContract?.sources.authorizationScope;
      const warm = servedContentHash && overviewPrewarmLesson
        ? await prewarmNeutralOverview(db, {
            tenantId,
            contentScope: scope === "tenant" ? "tenant:" + tenantId : "global",
            lesson: overviewPrewarmLesson,
            lessonTemplateId: composed.templateId,
            lessonVersion: composed.lessonVersion,
            lessonContentHash: servedContentHash,
            overviewLevel: await resolveServedShellOverviewLevel(db, provenance),
            locale: servedContentLocale,
            tutorSlug,
          })
        : null;
      return reply.send({ status: "overview_prewarm", renderStatus: warm?.status ?? "unavailable" });
    }

    // Session insert + the mandatory lesson.source_served outbox event +
    // Idempotency-Key `"ready"` publication share ONE transaction (ADR 0011 §6),
    // running ONLY AFTER quarantine + unified envelope gates have passed.
    const contentHash = servedContentHash;
    const RESERVE_JOINED = Symbol("reserve_joined");
    const persistStartedAt = Date.now();
    let session: any;
    try {
    session = await db.transaction(async (tx: any) => {
      if (todayBinding) {
        const [lockedOccurrence] = await tx.select().from(learnerPlanTaskOccurrences)
          .where(eq(learnerPlanTaskOccurrences.id, todayBinding.taskOccurrenceId)).for("update");
        if (!lockedOccurrence || !["ready", "in-progress"].includes(lockedOccurrence.state) || lockedOccurrence.launchedSessionId) return null;
      }
      const [row] = await tx
        .insert(lessonSessions)
        .values({
          id: preparedSessionId,
          tenantId,
          learnerId,
          tutorSku,
          subject: identity.subject,
          status: "IN_PROGRESS",
          contentType: mode === "homework" ? "HOMEWORK" : "LESSON",
          functioningLevel: (normalizeRow(brainRow) as any).functioning_level_profile?.level ?? null,
          // AIVO-P1-11: typed revision provenance — brainRow already passed the
          // approved/amended gate above, so this records the exact revision
          // that shaped the lesson.
          brainStateId: (brainRow as any).id ?? null,
          brainVersion: (brainRow as any).version ?? null,
          brainApprovalStatus: (brainRow as any).approvalStatus ?? null,
          profileRevisionId: (brainRow as any).learningProfileRevisionId ?? null,
          brainContextSnapshot: { adaptationProvenance: adaptation.provenance, difficultyBand: adaptation.difficultyBand },
          // ---- Curriculum provenance (syllabus-sync WS3, migration 0132/0182):
          // the SAME canonical pins the general sessions route persists — a
          // shell lesson is never silently un-attributed again. Supplemental
          // launches claim no published provenance; a run whose planner target
          // came from approved classwork pins the alignment's unit and the one
          // objective it taught (CC11, taughtCurriculumPins).
          schoolingMode: targetBundle.provenance.schoolingMode,
          deliveryMode: targetBundle.provenance.deliveryMode,
          curriculumSource: targetBundle.provenance.curriculumSource,
          curriculumProvenance: curriculumProvenanceBlob,
          pacingPlanId: targetBundle.provenance.pacingPlanId,
          pacingWeekId: targetBundle.provenance.pacingWeekId,
          effectiveDate: targetBundle.provenance.effectiveDate,
          curriculumVersionId:
            body.supplemental === true ? null : taughtPins.curriculumVersionId,
          curriculumUnitId:
            body.supplemental === true ? null : taughtPins.curriculumUnitId,
          // BX06: with teacherAlignment off the class objective is visible but
          // did not steer, so this lesson is never counted toward it.
          curriculumObjectiveIds:
            body.supplemental === true || targetBundle.teacherTarget?.reason === "teacher_alignment_off"
              ? []
              : taughtPins.curriculumObjectiveIds,
          sessionData,
          masteryBefore: { [effectiveSkillCode]: shellState.masteryStart },
          // ---- Lesson source provenance (ADR 0014, migration 0188) ----
          contentSource: provenance.contentSource,
          generationMode: provenance.generationMode,
          generatedScriptId: provenance.generatedScriptId,
          contentModel: provenance.contentModel,
          promptVersion: provenance.promptVersion,
          modelPolicyVersion: provenance.modelPolicyVersion,
          skillId: effectiveSkillCode,
          accessPlanVersion: adaptivePlan ? accessPlanVersionOf(adaptivePlan.accessPlan) : null,
          // C10: the serving-decision receipt rides with the provenance, so
          // the session stays attributable to the configuration, precedence
          // and versions it was served under (identifiers and versions only).
          qualityGateResult: mergeServeExtras(provenance.qualityGateResult, {
            ...(servedEnvelope
              ? {
                  unifiedEnvelopeGate: {
                    passed: true,
                    envelopeId: servedEnvelope.envelopeId,
                    verdictId: servedEnvelope.gateReceipts?.reviewVerdict?.verdictId ?? null,
                  },
                }
              : {}),
            lessonServingDecision: buildLessonServingDecisionReceipt({
              decision: lessonServing,
              tenantId,
              start: { mode, tutorSlug },
              served: {
                contentSource: provenance.contentSource,
                fallbackReason: provenance.fallbackReason,
                promptVersion: provenance.promptVersion,
                modelPolicyVersion: provenance.modelPolicyVersion,
                generatedScriptId: provenance.generatedScriptId,
                template: { id: composed.templateId, version: composed.lessonVersion },
              },
            }),
          }),
          safetyGateResult: provenance.safetyGateResult,
          fallbackReason: provenance.fallbackReason,
          contentGeneratedAt: provenance.contentGeneratedAt,
          contentHash,
        })
        .returning();
      // Generated-lesson reserve: the claimed row names THIS session, in the
      // same transaction. A same-key retry that bound first wins; this one
      // rolls back and replays that session (one claim, one session).
      if (reserveClaim && !(await bindReserveSession(tx, reserveClaim.item.id, row.id, tenantId))) throw RESERVE_JOINED;
      if (taskOccurrenceId) {
        const occIsUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskOccurrenceId);
        await tx
          .update(learnerPlanTaskOccurrences)
          .set({
            launchedSessionId: row.id,
            state: "in-progress",
            startedAt: sql`coalesce(${learnerPlanTaskOccurrences.startedAt}, now())`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(learnerPlanTaskOccurrences.tenantId, tenantId),
              eq(learnerPlanTaskOccurrences.learnerId, learnerId),
              occIsUuid
                ? eq(learnerPlanTaskOccurrences.id, taskOccurrenceId)
                : eq(learnerPlanTaskOccurrences.slotKey, taskOccurrenceId),
              inArray(learnerPlanTaskOccurrences.state, ["ready", "in-progress"]),
            ),
          );
      }
      const sourcePayload: ContentSourceServedPayload = {
        learnerId,
        sessionId: row.id,
        sourceMode: provenance.contentSource,
        fallbackReason: provenance.fallbackReason,
        model: provenance.contentModel,
        promptVersion: provenance.promptVersion,
        contentHash,
      };
      await enqueueAdaptiveEvent(tx, {
        tenantId,
        learnerId,
        eventType: EVENTS.LESSON_SOURCE_SERVED,
        aggregateType: "lesson_session",
        aggregateId: row.id,
        payload: sourcePayload as unknown as Record<string, unknown>,
        sourceService: "learning-svc",
        // Bus-only observability event: no HTTP audience/targetPath — the
        // drain worker publishes jetstream:<subject> rows to the realtime bus.
        audience: "jetstream:lesson.source_served",
        idempotencyKey: `lesson-source-served:${row.id}`,
      });
      // B01 / Staging #1260: publish `"ready"` ONLY in this gate-approved
      // commit transaction so a key can never name an uncommitted or refused row.
      if (activeReservation && prepareIdempotencyKey && prepareIntentHash) {
        await publishPrepareReady(tx, {
          tenantId,
          route: prepareIdemRoute,
          idempotencyKey: prepareIdempotencyKey,
          intentHash: prepareIntentHash,
          requestId: prepareRequestId,
          startedAt: activeReservation.startedAt,
          leaseExpiresAt: activeReservation.leaseExpiresAt,
          sessionId: row.id,
          servedStatus,
          envelopeGatePassed: Boolean(servedEnvelope),
        });
      }
      // B01/B04: a committed serve for this (learner, tutor) fulfils the open
      // preparation records behind any "preparing" readiness state, and each
      // fulfilled cell produces ONE lesson.readiness_available outbox event in
      // the SAME transaction — the event exists iff the transition committed.
      // comms-svc's internal consumer matches it against the scoped
      // "tell me when it's ready" subscriptions (F06).
      const fulfilledPreparations = await markPreparationsReady(tx, { learnerId, tutorSlug });
      for (const prep of fulfilledPreparations) {
        const readinessEtag = createHash("sha256")
          .update(stableStringify({ learnerId, tutorSlug, prepId: prep.id, status: "ready" }))
          .digest("hex")
          .slice(0, 16);
        await enqueueAdaptiveEvent(tx, {
          tenantId,
          learnerId,
          eventType: EVENTS.LESSON_READINESS_AVAILABLE,
          aggregateType: "lesson_preparation_request",
          aggregateId: prep.id,
          payload: {
            learnerId,
            tutorSlug,
            objectiveId: prep.objectiveId || null,
            grade: gradeLevel ?? null,
            locale: servedContentLocale,
            readinessEtag,
          },
          sourceService: "learning-svc",
          audience: "comms-svc",
          targetPath: "/api/comms/internal/lesson-readiness-event",
          idempotencyKey: `lesson-readiness:${prep.id}:ready`,
        });
      }
      const [superseded] = supersededSessionId
        ? await tx.update(lessonSessions)
          .set({ status: "ABANDONED" })
          .where(and(
            eq(lessonSessions.id, supersededSessionId),
            eq(lessonSessions.tenantId, tenantId),
            eq(lessonSessions.learnerId, learnerId),
            inArray(lessonSessions.status, ["CONTENT_READY", "IN_PROGRESS"]),
          ))
          .returning({ id: lessonSessions.id })
        : [];
      return { ...row, fulfilledPreparations, abandonedSessionId: superseded?.id ?? null };
    });
    if (session && activeReservation) publishedOperationTerminal = true;
    } catch (err) {
      if (err === RESERVE_JOINED && reserveClaim) {
        const bound = await boundReserveSession(db, reserveClaim.item.id, tenantId);
        const replayed = bound ? await replayStoredSession(bound) : null;
        if (replayed) return replayed;
      }
      if (reserveClaim && !reserveClaim.joined) await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
      throw err;
    }
    const persistMs = Date.now() - persistStartedAt;
    if (!session) {
      if (reserveClaim && !reserveClaim.joined) await releaseReserveClaim(db, reserveClaim.item.id, tenantId).catch(() => undefined);
      return todayRefusal();
    }
    if (session.abandonedSessionId) {
      await logShellEvent(db, {
        sessionId: session.abandonedSessionId, tenantId, learnerId, tutorSlug,
        eventType: "lesson_abandoned", payload: { reason: "start_fresh" },
      });
    }
    if (reserveClaim) {
      // lesson_reserve_claimed: the event, the metric and the learner's charge (audited).
      const cause = reserveCause();
      recordReserveClaimed({ tutorSlug, format: "lesson_shell", cause });
      learningRouteLog.logger.info(
        { event: "lesson_reserve_claimed", tutorSlug, reserveItemId: reserveClaim.item.id, generationId: reserveClaim.item.generationId, cause },
        "a reserve lesson was served because a fresh lesson could not be produced in time",
      );
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_RESERVE_CLAIMED",
        tenantId,
        learnerId,
        sessionId: session.id,
        resourceType: "lesson_reserve_item",
        resourceId: reserveClaim.item.id,
        details: { tutorSlug, generationId: reserveClaim.item.generationId, planDay: reserveClaim.item.planDay, cause, metering: "learner_at_claim" },
      });
    }
    // Refill this subject's reserve in the background (never blocks the start).
    if (reserveRefill && provenance.contentSource === "generated") scheduleShellRefill(db, reserveRefill);

    // Serve committed (session row + mandatory source event): count the mix
    // by the honest source mode that was just persisted. Observation only —
    // never a serving decision.
    recordLessonServe({
      contentSource: provenance.contentSource,
      contentModel: provenance.contentModel,
      tutorSlug,
    });

    await logShellEvent(db, {
      sessionId: session.id, tenantId, learnerId, tutorSlug,
      eventType: "lesson_started",
      payload: {
        mode, templateId: composed.templateId, skillCode: effectiveSkillCode,
        difficultyBand: adaptation.difficultyBand, composer: composed.composer,
        contentSource: provenance.contentSource,
        ...(provenance.fallbackReason ? { fallbackReason: provenance.fallbackReason } : {}),
        ...(instructionContract
          ? {
              contractDigest: instructionContract.digest,
              targetStatus: instructionContract.curriculum.targetStatus,
              objectiveBinding: selection.context.objectiveBinding,
              servedRole: contractConformance?.servedRole ?? null,
            }
          : {}),
      },
    });
    // Design §4: the stage stream opens with the first stage; later
    // boundaries are emitted from the answer path.
    await logShellEvent(db, {
      sessionId: session.id, tenantId, learnerId, tutorSlug,
      eventType: "stage_started", stepId: composed.lesson.steps[0]?.id,
      payload: { stage: composed.lesson.steps[0]?.stage ?? "ready" },
    });

    // Adaptation is data: persist the plan + its explanations so every
    // decision in this lesson is answerable later (spec §16/§17). Best
    // effort — the learner is never blocked by ledger writes.
    if (adaptivePlan) {
      try {
        // Phase 4: the plan row records the EXACT governed profile revision
        // that shaped this lesson. The revision was read BEFORE planning and
        // travelled through the planner as input (adaptivePlan.profileRevision)
        // — the pin here is the revision that actually shaped the plan, not a
        // post-commit re-read that could race a newer approval.
        await persistAdaptiveLessonPlan(db, {
          plan: adaptivePlan,
          lessonSessionId: session.id,
          learnerId,
          tenantId,
          tutorSlug,
          subject: identity.subject,
          // AIVO-P1-11: the UUID revision id is the authoritative provenance
          // key — NULL when no approved revision exists (visibly unknown),
          // never fabricated. The integer version follows it: NULL with no
          // approved revision (D10 / migration 0380), never a fake 1.
          profileRevisionId: adaptivePlan.profileRevision?.id ?? null,
          profileVersion: adaptivePlan.profileRevision?.profileVersion ?? null,
          // Content provenance (0232): the served source, its version/locale
          // and the MEASURED readability of the composed script.
          contentSource: provenance.contentSource,
          contentVersion: servedVariant?.contentVersion ?? String(composed.lessonVersion),
          // The language the served script is actually written in.
          contentLocale: servedContentLocale,
          actualReadability: persistedReadability,
          readabilityBand: persistedReadability != null ? readabilityBandFor(persistedReadability) : null,
          // Devin WS1 (0306): the contract the plan was bound to and the
          // served content's conformance verdicts.
          instructionContract,
          contractConformance,
          supportRequirements: taskSupports.supports,
          supportReadiness,
          // A7 decision pins: the same teach-gated revision identity the
          // session row records, plus the access-plan version in force.
          brainStateId: (brainRow as any)?.id ?? null,
          brainVersion: (brainRow as any)?.version ?? null,
          // D10: `version` is the reviewed revision and does not move when
          // brain-svc's inbox applies a command; state_seq does (0252), so
          // the plan shows which applied commands it was planned against.
          brainStateSeq: brainStateSeqOf(brainRow),
          brainApprovalStatus: (brainRow as any)?.approvalStatus ?? null,
          accessPlanVersion: accessPlanVersionOf(adaptivePlan.accessPlan),
          adaptationsApplied: [
            provenance.contentSource === "authored_variant"
              ? "authored_variant"
              : composed.templateId.startsWith("gen-") ? "generated_leveled_script" : "authored_template",
            `scaffold_rung_${adaptivePlan.scaffoldRung}`,
            ...(adaptivePlan.accessPlan.audioSupport ? ["read_aloud"] : []),
            ...(adaptivePlan.accessPlan.visualSupport !== "none" ? [`visual_support_${adaptivePlan.accessPlan.visualSupport}`] : []),
            ...(adaptivePlan.prerequisiteBridge.length > 0 ? ["prerequisite_bridge"] : []),
          ],
        });
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_shell.plan_persist_failed", err }, "adaptive plan persistence failed (non-fatal)");
      }
      // A05/B3: persist the walk's frontier + spent budgets for the next
      // session (optimistic lock on the version read before planning; a
      // concurrent writer's newer frontier stands and is reported).
      if (adaptivePlan.prerequisiteWalk) {
        try {
          const frontierWrite = await persistPrerequisiteFrontier(db, {
            tenantId,
            learnerId,
            subjectKey: canonicalSubjectKey(identity.subject) ?? identity.subject,
            walk: adaptivePlan.prerequisiteWalk,
            objectiveId: instructionContract?.curriculum.objectiveId ?? null,
            lessonSessionId: session.id,
            prior: priorFrontier,
          });
          if (frontierWrite.conflict) {
            learningRouteLog.logger.info(
              { event: "lesson_shell.frontier_write_conflict", learnerId, targetSkillId: adaptivePlan.prerequisiteWalk.targetSkillId },
              "prerequisite frontier changed concurrently; the newer frontier stands (not overwritten)",
            );
          }
        } catch (err) {
          learningRouteLog.logger.warn({ event: "lesson_shell.frontier_persist_failed", err }, "prerequisite frontier persistence failed (non-fatal; next session re-walks)");
        }
      }
    }
    publishShellCoview(learnerId, "created", {
      id: session.id, status: session.status, subject: session.subject, tutorSku, startedAt: session.startedAt,
      lessonTitle: composed.lesson.title,
    });

    // Metered (Free) plans: open the weekly-pool reservation now.
    let usage: PrepareLessonResponse["usage"] = null;
    if (sessionAccess?.allowed && sessionAccess.usageLimited) {
      try {
        const subjectId = getSubjectsForTutor(tutorSlug)[0]!;
        const reservation = await reserveUsage(db, {
          learnerId, tenantId,
          planId: sessionAccess.planId,
          planVersion: sessionAccess.planVersion,
          subjectId: subjectId as any,
          tutorKey: tutorSlug,
          week: usageWeekKey(new Date()),
          requestedSeconds: 15 * 60,
          sourcePlatform: "learner_app",
          lessonSessionId: session.id,
        });
        usage = {
          usageLimited: true,
          remainingSeconds: sessionAccess.remainingSeconds ?? null,
          weeklyLimitSeconds: sessionAccess.weeklyLimitSeconds ?? null,
          resetsAt: sessionAccess.resetsAt ?? null,
        };
        void reservation;
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_shell.reserve_failed", err }, "usage reservation failed (session continues unmetered this once)");
      }
    }

    // Compose against the exact served lesson. An unavailable explainer never
    // changes whether the learner may start the lesson.
    let preparedExplainer: PreparedExplainerOffer = {};
    if (await lessonExplainersEnabledForTenant(db, tenantId)) {
      try {
        if (!contentHash) {
          learningRouteLog.logger.warn(
            { event: "lesson_explainer.no_content_hash", templateId: composed.templateId },
            "lesson served without a content hash; explainer skipped (exact binding required)",
          );
        } else {
          preparedExplainer = await prepareSessionExplainerOffer(db, {
            tenantId,
            learnerId,
            lessonSessionId: session.id,
            lesson: composed.lesson,
            lessonTemplateId: composed.templateId,
            lessonVersion: composed.lessonVersion,
            lessonContentHash: contentHash,
            overviewLevel: await resolveServedShellOverviewLevel(db, provenance),
            generatedLesson: provenance.contentSource === "generated",
            contentScope: instructionContract?.sources.authorizationScope === "tenant" ? `tenant:${tenantId}` : "global",
            renderProfile: servedRenderProfile,
            pacing: adaptation.pacing,
            locale: servedContentLocale,
            tutor: { slug: identity.slug as never, name: identity.name, emoji: identity.emoji },
            accessibility: { audioDescriptionPreferred: describedVariant },
            pacingSupport: adaptation.pacing === "slow" || Boolean(servedRenderProfile.chunking),
            preference: await readExplainerPresentationPreference(db, {
              lessonSessionId: session.id, tenantId, learnerId,
            }).catch(() => undefined),
            log: learningRouteLog.logger,
          });
        }
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_explainer.ensure_failed", err }, "lesson served without an explainer");
      }
    }

    // The readiness verdict was taken with the explainer PLANNED; when the
    // descriptor did not attach (compose failure, retired cell) the media
    // supports are re-judged on what was actually served.
    if (Boolean(preparedExplainer.explainer) !== explainerPlanned) {
      supportReadiness = reevaluateReadiness({
        supports: taskSupports.supports,
        renderProfile: servedRenderProfile,
        explainerServed: Boolean(preparedExplainer.explainer),
        describedVariant,
        clientCapabilities,
        adultAttestations,
      });
      supportLedger = { ...supportLedger, readiness: supportReadiness };
      sessionData.lessonShell.supportLedger = supportLedger;
      await saveShell(db, session.id, { sessionData: session.sessionData }, sessionData.lessonShell).catch((err: unknown) =>
        learningRouteLog.logger.warn({ event: "lesson_shell.support_ledger_update_failed", err }, "support ledger re-evaluation not persisted"),
      );
    }
    await recordSupportDecision(db, { tenantId, learnerId, lessonSessionId: session.id, tutorSlug, boundary: "prepare", ledger: supportLedger, log: learningRouteLog.logger });
    await logShellEvent(db, {
      sessionId: session.id, tenantId, learnerId, tutorSlug,
      eventType: "support_readiness_evaluated",
      payload: {
        boundary: "prepare",
        revision: supportLedger.revision,
        status: supportReadiness.status,
        reasonCodes: supportReadiness.reasonCodes,
        requiredKeys: requiredKeysOf(supportLedger),
        fingerprint: supportLedger.supports.fingerprint,
      },
    });

    // Server-assembled "Same goal, different path" descriptor from the
    // PERSISTED provenance just committed (clients render verbatim). Copy
    // rule: the card names a class goal only when the planner's binding
    // binds/bridges the class objective with classClaimAllowed — never on a
    // break day; on a holiday-plan launch, one of the class's own objectives
    // (decided inside the assembler, the same rule every read applies).
    const whyLesson = assembleWhyLessonDescriptor({
      row: {
        curriculumSource: targetBundle.provenance.curriculumSource,
        curriculumProvenance: curriculumProvenanceBlob,
        schoolingMode: targetBundle.provenance.schoolingMode,
        deliveryMode: targetBundle.provenance.deliveryMode,
        curriculumVersionId:
          body.supplemental === true ? null : targetBundle.provenance.curriculumVersionId,
        startedAt: session.startedAt ?? new Date(),
      },
      accessPlan: adaptivePlan?.accessPlan ?? null,
      objectiveText: holidayLaunch ? holidayLaunch.objectiveText : (targetBundle.canonicalForPlanner?.objectiveText ?? null),
      holidayContext:
        holidayLaunch && holidayLaunch.planDay !== null
          ? {
              planDay: holidayLaunch.planDay,
              planLength: holidayLaunch.planLength,
              breakName: "School break",
              approvedByParent: true,
            }
          : null,
      whyLessonPanelEnabled: await isTenantFlagEnabled(db, tenantId, "whyLessonPanel"),
    });

    learningRouteLog.logger.info(
      {
        event: "lesson_shell.prepare_trace",
        requestId: prepareRequestId,
        tutorSlug,
        contentSource: provenance.contentSource,
        reserveHit: Boolean(reserveClaim),
        composeMs: preCommitComposeMs,
        gateMs,
        persistMs,
        elapsedMs: Date.now() - prepareStartedAt,
        verdictSource: gateTelemetry?.verdictSource ?? "not_invoked",
        verdictOutcome: gateTelemetry?.verdictOutcome ?? null,
        stageTimingsMs: gateTelemetry?.stageTimingsMs ?? null,
        safeReasonCodes: [],
        committed: true,
        operationState: "ready",
      },
      "lesson-shell prepare trace (committed and gate-approved)",
    );

    // Onboarding decision 5: the same served lesson, labelled honestly — the
    // bank cannot measure the enrolled grade yet, so nothing here is a
    // placement and the baseline is asked for again once it can.
    return state(servedStatus, {
      ...(todayBinding ? { todayBinding } : {}),
      ...(placementDeferral ? { placementDeferral: placementDeferralWire(placementDeferral) } : {}),
      ...(resumeMiss ? { resumeOutcome: { requestedSessionId: resumeMiss.requestedSessionId, status: "not_resumed" as const, reason: resumeMiss.reason } } : {}),
      ...teachingWireForLesson(shellState, composed.lesson),
      sessionId: session.id,
      ...(servedEnvelope ? { envelope: servedEnvelope } : {}),
      // The stored lesson (sessionData.lessonShell.lesson) keeps every answer
      // key because the answer route grades from it; the learner client only
      // ever receives the projection (A06). Same rule on resume and GET.
      // The render profile decides per learner whether the reducedChoices
      // subsets travel (C03): they are an accommodation, not a hint.
      lesson: learnerProjectors(isSessionExperienceV2(sessionData.lessonShell)).lesson(
        await withholdWholeLearnerStepsResolved(
          db,
          await hydrate(composed.lesson),
          await servePolicyFor(),
          { locale: wholeLearnerSessionLocale(composed.lesson, (session as any)?.qualityGateResult) },
        ),
        servedRenderProfile,
      ),
      stepIndex: 0,
      renderProfile: servedRenderProfile,
      shellState: pickShellState(shellState),
      usage,
      whyLesson,
      // BX06: learner-safe binding verdict for the "from your class" chip —
      // state + whether a class claim is allowed, nothing else (path
      // distance and skill ids stay on adult surfaces). The claim follows
      // the copy rule the card applies: a class-plan source, never on a
      // break day (IX03: a teacher-syllabus preview included — next term's
      // unit is not what the class is working on now), and no holiday-plan
      // launch withholding it (a holiday item's binding is against the
      // ITEM's objective).
      objectiveBinding: adaptivePlan?.objectiveBinding
        ? {
            state: adaptivePlan.objectiveBinding.state,
            classClaimAllowed:
              adaptivePlan.objectiveBinding.classClaimAllowed &&
              AUTHORITATIVE_CURRICULUM_SOURCES.has(targetBundle.provenance.curriculumSource ?? "") &&
              learnerMayNameClassGoal(curriculumProvenanceBlob, { holidayLaunch: holidayLaunch !== null }),
          }
        : null,
      // D05: entry provenance + progress rows (warm-up / assignment n of m;
      // target-role steps only — bridge work never increments it).
      entry: homeworkEntryForClient(assignmentEntry),
      prerequisiteState,
      progress: progressFor(sessionData.lessonShell),
      // WS8 E: learner-safe goal + warm-up chip (null when no plan was built).
      lessonGoal,
      // BX02 item 5: typed probe context — the frontend labels the session
      // "Let's find your level in {tutor}" (IX01 contract; stateContext
      // carries the tutor on refusal states, this carries it on ready).
      ...(placementProbe
        ? { placementProbe: { subjectKey: placementProbe.subjectKey, reason: placementProbe.reason, tutorSlug } }
        : {}),
      curriculum: {
        schoolingMode: targetBundle.provenance.schoolingMode,
        deliveryMode: targetBundle.provenance.deliveryMode,
        curriculumSource: targetBundle.provenance.curriculumSource,
        resolutionState: targetBundle.target.resolutionState,
        degradation: targetBundle.target.degradation,
      },
      // Honest serve provenance (ADR 0014): the client renders truthful
      // source labels from these — never from template-id heuristics. No
      // model names reach learner UI (contentModel deliberately omitted).
      contentSource: provenance.contentSource,
      generationMode: provenance.generationMode,
      // C9: fresh | cached | authored | reserve (a withheld lesson is the 503 above).
      serveState: ((provenance.qualityGateResult as { serveState?: LessonServeState } | null)?.serveState) ?? lessonServeState({ contentSource: provenance.contentSource }),
      // Generated-lesson reserve: the claimed row and the item's own generation.
      ...(reserveClaim ? { servingReceipt: reserveWireOf(provenance.qualityGateResult).servingReceipt } : {}),
      // CR-E: a lesson, or the homework Socratic stage. The homework stage
      // keeps `contentSource: "authored"` (a closed union); this says it is
      // not an authored lesson.
      servedStage: servedStageKind(mode),
      ...(provenance.fallbackReason ? { fallbackReason: provenance.fallbackReason } : {}),
      ...preparedExplainer,
      // Child-Profile Adaptive Teaching pack: qualification label (adult /
      // operator data), the governing-profile outcome, the concept request
      // with its code-renderable diagrams, and the adaptive plan version.
      servingQualification: servingQualification
        ? { status: servingQualification.status, cellState: servingQualification.cellState, blockingChecks: servingQualification.blockingChecks }
        : null,
      profileStatus: profileLookup.status,
      supports: projectSupportsForClient(supportLedger),
      concept: conceptTarget
        ? {
            conceptId: conceptTarget.conceptId,
            label: conceptTarget.label,
            // CR-E: a generated concept lesson is not the bundle's reviewed
            // lesson, so it does not present the bundle's id, review status
            // or diagrams as its own.
            bundleId: conceptLessonGenerated ? null : (conceptBundle?.bundleId ?? null),
            reviewStatus: conceptLessonGenerated ? null : (conceptBundle?.reviewStatus ?? null),
            diagrams: conceptLessonGenerated ? [] : (conceptBundle?.diagrams ?? []),
          }
        : null,
      planVersion: 0,
      agentic: await agenticProbe,
      ...(prepareIdempotencyKey ? { operationState: "ready" as const, operationKey: prepareIdempotencyKey } : {}),
    });
    }; // end runPrepareBody

    const executeAndFinalize = async (): Promise<{ statusCode: number; payload: unknown }> => {
      const sink = createReplySink();
      try {
        let raw = await runPrepareBody(sink);
        if (raw === GATE_RECOVERY_RERUN) raw = await runPrepareBody(createReplySink());
        // Preserve the existing authored fallback for modes that allow it.
        if (raw === GATE_FALLBACK_RERUN) raw = await runPrepareBody(createReplySink());
        if (raw === GATE_RECOVERY_RERUN || raw === GATE_FALLBACK_RERUN) {
          throw new Error("prepare_gate_recovery_did_not_settle");
        }
        const result = isCapturedReply(raw)
          ? { statusCode: raw.statusCode, payload: raw.payload }
          : { statusCode: 200, payload: raw };
        if (activeReservation && prepareIdempotencyKey && prepareIntentHash && !publishedOperationTerminal) {
          if (result.statusCode >= 500 || result.statusCode === 409) {
            const payloadObj =
              result.payload && typeof result.payload === "object"
                ? (result.payload as Record<string, unknown>)
                : { error: "prepare_refused", code: "prepare_refused" };
            await publishPrepareRefused(db, {
              tenantId,
              route: prepareIdemRoute,
              idempotencyKey: prepareIdempotencyKey,
              intentHash: prepareIntentHash,
              requestId: prepareRequestId,
              startedAt: activeReservation.startedAt,
              leaseExpiresAt: activeReservation.leaseExpiresAt,
              statusCode: result.statusCode,
              body: payloadObj,
            }).catch(() => undefined);
            publishedOperationTerminal = true;
            return {
              statusCode: result.statusCode,
              payload: { ...payloadObj, operationState: "refused", operationKey: prepareIdempotencyKey },
            };
          }
          const served = result.payload as { status?: unknown; sessionId?: unknown } | null;
          const servedStatus =
            result.statusCode === 200 && served && (served.status === "ready" || served.status === "placement_deferred")
              ? served.status
              : null;
          const servedSessionId =
            servedStatus && typeof served?.sessionId === "string" && served.sessionId ? served.sessionId : null;
          if (servedStatus && servedSessionId) {
            // A session delivered outside the create transaction (a reserve
            // join replayed through replayStoredSession) is still this
            // operation's outcome: publish it so a GET after a 202 finds
            // `ready`, never `not_found`.
            await publishPrepareReady(db, {
              tenantId,
              route: prepareIdemRoute,
              idempotencyKey: prepareIdempotencyKey,
              intentHash: prepareIntentHash,
              requestId: prepareRequestId,
              startedAt: activeReservation.startedAt,
              leaseExpiresAt: activeReservation.leaseExpiresAt,
              sessionId: servedSessionId,
              servedStatus,
              // Not asserted here; replayStoredSession already refused any
              // row whose envelope gate recorded a failure.
              envelopeGatePassed: false,
            });
            publishedOperationTerminal = true;
          } else {
            await releasePendingPrepareOperation(db, {
              intentHash: prepareIntentHash,
              requestId: prepareRequestId,
              startedAt: activeReservation.startedAt,
              leaseExpiresAt: activeReservation.leaseExpiresAt,
              tenantId,
              route: prepareIdemRoute,
              idempotencyKey: prepareIdempotencyKey,
            }).catch(() => undefined);
          }
        }
        return result;
      } catch (err) {
        if (err instanceof PrepareLeaseLostError) {
          return {
            statusCode: 409,
            payload: {
              code: "prepare_operation_expired", error: "prepare_operation_expired",
              operationState: "expired", operationKey: prepareIdempotencyKey,
              retryable: true, requestId: prepareRequestId,
            },
          };
        }
        if (activeReservation && prepareIdempotencyKey && prepareIntentHash && !publishedOperationTerminal) {
          await publishPrepareRefused(db, {
            tenantId,
            route: prepareIdemRoute,
            idempotencyKey: prepareIdempotencyKey,
            intentHash: prepareIntentHash,
            requestId: prepareRequestId,
            startedAt: activeReservation.startedAt,
            leaseExpiresAt: activeReservation.leaseExpiresAt,
            statusCode: 503,
            body: {
              error: "prepare_failed",
              code: "prepare_failed",
              retryable: true,
              requestId: prepareRequestId,
            },
          }).catch(() => undefined);
          publishedOperationTerminal = true;
        }
        throw err;
      } finally {
        clearTimeout(prepareHardTimer);
      }
    };

    const workPromise = executeAndFinalize();
    if (!acceptsPreparing || !prepareIdempotencyKey) {
      const outcome = await workPromise;
      return outerReply.code(outcome.statusCode as 200 | 202 | 400 | 403 | 404 | 409 | 422 | 429 | 503).send(outcome.payload);
    }

    const INTERACTIVE_BUDGET_ELAPSED = Symbol("prepare_interactive_budget_elapsed");
    let budgetTimer: ReturnType<typeof setTimeout> | null = null;
    const budgetRace = new Promise<typeof INTERACTIVE_BUDGET_ELAPSED>((resolve) => {
      budgetTimer = setTimeout(() => resolve(INTERACTIVE_BUDGET_ELAPSED), prepareInteractiveBudgetMs());
    });
    const winner = await Promise.race([workPromise, budgetRace]);
    if (budgetTimer) clearTimeout(budgetTimer);
    if (winner === INTERACTIVE_BUDGET_ELAPSED) {
      // Background continuation: keep running to durable publication/refusal;
      // swallow rejection here so an async failure never crashes the worker.
      workPromise.catch((err) => {
        learningRouteLog.logger.warn(
          { event: "lesson_shell.prepare_background_failed", requestId: prepareRequestId, tutorSlug, err },
          "background lesson-shell prepare failed after returning 202 preparing",
        );
      });
      return outerReply.code(202).send(buildPreparingPayload(prepareIdempotencyKey, activeReservation));
    }
    return outerReply.code(winner.statusCode as 200 | 202 | 400 | 403 | 404 | 409 | 422 | 429 | 503).send(winner.payload);
  });

  // ---- Reconcile Prepare Operation (Staging #1260) -------------------------
  // Authorized, read-only reconciliation for an opaque prepare operation
  // identity (Idempotency-Key). Works across replicas and after client
  // disconnect / timeout / cold-path 202 `preparing`. Surfaces `pending` (202),
  // `ready` (200, gate-approved non-abandoned session only), `refused`
  // (stored 503/409 refusal), `expired` (200), or `not_found` (404).
  app.get("/api/learning/lesson-shell/prepare", {
    schema: {
      tags: ["LessonShell"],
      operationId: "reconcileLessonShellPrepareOperation",
      summary: "Reconcile the durable outcome of an idempotent lesson-shell prepare operation",
      querystring: {
        type: "object",
        required: ["learnerId", "tutorSlug"],
        properties: {
          learnerId: { type: "string" },
          tutorSlug: { type: "string" },
          operationKey: { type: "string" },
        },
      },
      response: { 200: LOOSE, 202: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const query = request.query as { learnerId: string; tutorSlug: string; operationKey?: string };
    const reqIdHeader = request.headers["x-request-id"];
    const requestId =
      typeof reqIdHeader === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(reqIdHeader.trim())
        ? reqIdHeader.trim()
        : String(request.id ?? randomUUID());
    reply.header("x-request-id", requestId);

    if (!isTutorKey(query.tutorSlug)) {
      return reply.code(404).send({ error: "Unknown tutor", tutorSlug: query.tutorSlug });
    }
    const tutorSlug = query.tutorSlug;
    const learnerId = query.learnerId;
    const access = await requireLearnerAccess(request, reply, db, learnerId, "read");
    if (!access) return;
    const tenantId = access.tenantId;

    const rawKey =
      request.headers["idempotency-key"] ??
      request.headers["x-idempotency-key"] ??
      query.operationKey;
    const operationKey = typeof rawKey === "string" && rawKey.trim() ? rawKey.trim().slice(0, 200) : null;
    if (!operationKey) {
      return reply.code(400).send({ error: "idempotency_key_required", code: "idempotency_key_required" });
    }

    const release = await readDiscoveryRelease(db, tenantId, learnerId);
    if (release.managed && !release.active_revision_id) {
      return reply.code(409).send({ error: "discovery_review_required", state: "missing_brain" });
    }
    const routeKey = prepareIdempotencyRoute(learnerId, tutorSlug, release);
    const row = await readPrepareOperationRow(db, { tenantId, route: routeKey, idempotencyKey: operationKey });
    const classified = classifyPrepareOperationRow(row);

    if (classified.state === "not_found") {
      return reply.code(404).send({
        error: "prepare_operation_not_found",
        code: "prepare_operation_not_found",
        operationState: "not_found",
        operationKey,
        requestId,
      });
    }
    if (classified.state === "pending") {
      return reply.code(202).send({
        status: "preparing",
        operationState: "pending",
        operationKey,
        retryAfterMs: 2000,
        startedAt: classified.record.startedAt,
        leaseExpiresAt: classified.record.leaseExpiresAt,
        requestId,
      });
    }
    if (classified.state === "refused") {
      return reply.code(classified.statusCode as 409 | 503).send({
        ...classified.body,
        operationState: "refused",
        operationKey,
        requestId,
      });
    }
    if (classified.state === "expired" || classified.state === "intent_mismatch") {
      return reply.code(200).send({
        status: "expired",
        operationState: "expired",
        operationKey,
        error: "prepare_operation_expired",
        code: "prepare_operation_expired",
        retryable: true,
        requestId,
      });
    }

    // classified.state === "ready" — verify durable, non-abandoned, gate-approved session.
    const [existing] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, classified.sessionId));
    const existingShell = existing ? shellOf(existing) : null;
    const qgr = (existing as any)?.qualityGateResult as { unifiedEnvelopeGate?: { passed?: unknown } } | null | undefined;
    const gateBlocked =
      qgr?.unifiedEnvelopeGate?.passed === false ||
      (classified.envelopeGatePassed === true && unifiedEnvelopeGatesEnabled() && qgr?.unifiedEnvelopeGate?.passed !== true);
    if (
      !(
        existing &&
        existing.tenantId === tenantId &&
        existing.learnerId === learnerId &&
        existing.status !== "ABANDONED" &&
        existingShell &&
        sessionMatchesRelease(release, existing) &&
        !gateBlocked
      )
    ) {
      return reply.code(200).send({
        status: "expired",
        operationState: "expired",
        operationKey,
        error: "prepare_operation_expired",
        code: "prepare_operation_expired",
        retryable: true,
        requestId,
      });
    }

    const shell = getTutorShell(tutorSlug)!;
    const identity =
      existing.contentType === "HOMEWORK"
        ? { ...HOMEWORK_SHELL, name: shell.name, emoji: shell.emoji, subject: shell.subject, slug: shell.slug }
        : shell;
    const servePolicyFor = wholeLearnerServePolicyMemo(db, { tenantId, learnerId });
    const languageState = await resolveInstructionalLanguageState(db, {
      learnerId,
      tenantId,
      clientLocale: null,
      log: learningRouteLog.logger,
      subjects: lessonSubjectsFor(tutorSlug),
    });
    return reply.code(200).send({
      status: classified.servedStatus === "placement_deferred" ? "placement_deferred" : "ready",
      operationState: "ready",
      operationKey,
      replayed: true,
      requestId,
      asOf: new Date().toISOString(),
      languageState,
      tutor: {
        slug: identity.slug, name: identity.name, emoji: identity.emoji, subject: identity.subject,
        color: identity.color, tint: identity.tint, border: identity.border,
        promise: identity.promise, shell: identity.shell,
        meterLabel: identity.meterLabel, shellName: identity.shellName,
      },
      sessionId: existing.id,
      lesson: learnerProjectors(isSessionExperienceV2(existingShell)).lesson(
        await withholdWholeLearnerStepsResolved(
          db,
          await hydrate(storedLessonFor(existingShell, learningRouteLog.logger, "reuse")),
          await servePolicyFor(),
          { locale: wholeLearnerSessionLocale(existingShell.lesson, (existing as any).qualityGateResult) },
        ),
        existingShell.renderProfile,
      ),
      renderProfile: existingShell.renderProfile,
      shellState: pickShellState(existingShell.state),
      ...(existingShell.todayBinding ? { todayBinding: existingShell.todayBinding } : {}),
      ...teachingWireForStored(existingShell),
      stepIndex: existingShell.state.stepIndex ?? 0,
      ...replayServeProvenance(existing as any),
      ...reserveWireOf((existing as any).qualityGateResult),
    });
  });

  // ---- Answer ---------------------------------------------------------------
  app.post("/api/learning/lesson-shell/:sessionId/answer", {
    schema: {
      tags: ["LessonShell"],
      operationId: "answerLessonShellStep",
      summary: "Submit a step response; scored server-side with the hint ladder",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 413: LOOSE, 422: LOOSE, 500: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = answerRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_answer", issues: parsed.error.issues });
    }
    const body = parsed.data;

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }

    const shellData = shellOf(row);
    if (!shellData) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    if (!shellData.lesson.steps.some((s) => s.id === body.stepId)) {
      return reply.code(404).send({ error: "unknown_step", stepId: body.stepId });
    }
    const authLookup = await lookupGoverningProfile(db, { tenantId: access.tenantId, learnerId: row.learnerId });
    if (authLookup.status === "authority_withdrawn") {
      return reply.code(409).send({
        error: "authority_withdrawn",
        code: "authority_withdrawn",
        reason: authLookup.reason,
      });
    }
    if (authLookup.status === "temporarily_unavailable") {
      return reply.code(503).send({
        error: "profile_temporarily_unavailable",
        code: "profile_temporarily_unavailable",
        retryable: true,
      });
    }

    // C04: ONE durable commit per attempt. The session row is locked for the
    // attempt (concurrent deliveries of the same key serialize behind it),
    // the attempt key is resolved against the durable event log FIRST (a
    // replay never re-scores, and a reused key with different input is
    // refused), and a fresh attempt writes state + attempt row + verdict
    // receipt + sibling rows in the same transaction — or nothing. The
    // response carries the canonical receipt on both the original and every
    // replay, so no client ever has to guess a receipt id.
    // aivo.studio-response.v1 (C17): a studio task's response is checked
    // against the step's served task and becomes the two things this
    // transaction already takes: the learner-work/v1 envelope (`work`), and
    // the `response` the keyed scorer reads. It is mapped here, before the
    // attempt's input digest is taken, so a retry digests identically and
    // the same key with another response is refused like any changed input.
    // On a studio practice try (C16) the same mapping yields the envelope
    // that step's own reader takes; nothing there is scored.
    const studioIn = body.studio ?? null;
    if (studioIn) {
      if (body.work) {
        return reply.code(400).send({ error: "invalid_answer", issues: [{ path: ["studio"], message: "send studio or work, not both" }] });
      }
      const studioStep = shellData.lesson.steps.find((s) => s.id === body.stepId)!;
      const refused = studioRequestRefusal(studioStep, studioIn, { learner: access.relationship === "self" });
      if (refused) return reply.code(refused.status).send(refused.body);
      const itemRef = studioStep.domainTask?.itemRef;
      body.response = studioScoringInput(studioStep, studioIn.response);
      body.work = {
        binding: { ...(itemRef ? { itemKey: itemRef.itemKey, itemVersion: itemRef.version } : {}), planVersion: adaptiveLedgerOf(shellData.state).planVersion },
        baseRevision: studioIn.baseRevision,
        value: studioWorkFor(studioStep, studioIn.response, body.inputMode),
      };
      // A composed response says how it was given (typed, AAC, dictated):
      // that is the attempt's input mode, on the receipt too.
      if (studioIn.response.action === "compose" && body.work.value.responseMode) body.inputMode = body.work.value.responseMode;
    } else {
      // B16: a generated sort or model serves its Stage sources in piece-id
      // order (the stored order can carry the key). The placement a Stage
      // client sends is mapped back to the stored scene here, before the
      // input digest, so a retry digests identically.
      const plainStep = shellData.lesson.steps.find((s) => s.id === body.stepId);
      if (plainStep) body.response = groupedResponseFromWire(plainStep, body.response);
    }

    const scope = { sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: shellData.tutorSlug };
    const attemptKey = body.clientEventId;
    // B10: a speech receipt is part of the attempt's input — the stored
    // response names it, so a replay digests identically and a reuse of the
    // key with another receipt is refused like any other changed input.
    const submittedResponse: Record<string, unknown> = {
      ...body.response,
      ...(body.speech
        ? { speechReceipt: { attemptId: body.speech.attemptId, digest: body.speech.digest } }
        : {}),
      ...(body.scratchPad
        ? {
            scratchPadReceipt: {
              scratchPadSessionId: body.scratchPad.scratchPadSessionId,
              recognitionId: body.scratchPad.recognitionId,
              ...(body.scratchPad.artifactRevision !== undefined
                ? { artifactRevision: body.scratchPad.artifactRevision }
                : {}),
              receiptDigest: body.scratchPad.receiptDigest,
            },
          }
        : {}),
      // learner-work/v1: the submitted work is part of the attempt's input.
      // The stored response names its digests (never the work itself), so a
      // retry replays and the same key with different work is refused.
      ...(body.work ? { workRef: learnerWorkAttemptRef(body.work.value) } : {}),
    };
    const inputDigest = answerInputDigest(body.stepId, submittedResponse);
    if (body.work && Buffer.byteLength(JSON.stringify(body.work.value), "utf8") > LEARNER_WORK_MAX_BYTES) {
      return reply.code(413).send({ error: "work_too_large", maxBytes: LEARNER_WORK_MAX_BYTES, stepId: body.stepId });
    }

    let committed: AnswerCommit;
    try {
      committed = await withLockedShell(db, sessionId, async (tx, locked, current) => {
        if (!locked || !current) throw new AnswerReject(409, { error: "not_a_lesson_shell_session" });
        const { lesson, state: prior } = current;
        const step = lesson.steps.find((s) => s.id === body.stepId);
        if (!step) throw new AnswerReject(404, { error: "unknown_step", stepId: body.stepId });
        // K-T3: typed numbers are read in the served lesson's instruction
        // language (the language its answer keys are written in), from the
        // fields the lesson already carries. English today: unchanged grading.
        const numeralLocale = answerNumeralLocale(lesson, locked.qualityGateResult);

        // 1. Replay by the durable attempt row: this key already committed.
        const priorAttempt = await findShellEvent(tx, sessionId, attemptKey);
        if (priorAttempt) {
          // The key names a row that is NOT an attempt (an engagement event
          // posted under it): there is no committed verdict to replay and no
          // retry of this key can ever land — a client defect (409
          // attempt_key_collision), never a retryable 500.
          if (priorAttempt.eventType !== ATTEMPT_EVENT_TYPE) {
            throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, priorAttempt);
          }
          const priorDigest = (priorAttempt.payload as { inputDigest?: unknown } | null)?.inputDigest;
          // C04 fix 4: only the answer transaction writes attempt rows, and
          // every one carries the server's inputDigest. A `response_submitted`
          // row WITHOUT one that the state does not name as applied was not
          // written by a commit (a client-posted event that reached the log,
          // or a direct write): there is no verdict to replay and nothing to
          // "repair" a verdict from — a namespace collision (409
          // attempt_key_collision, retryable: false), never a verdict for a
          // step this server never scored and never a retryable 500.
          if (typeof priorDigest !== "string" && prior.applied[step.id] !== attemptKey) {
            throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, priorAttempt);
          }
          if (typeof priorDigest === "string" && priorDigest !== inputDigest) {
            throw new AnswerReject(409, { error: ANSWER_KEY_REUSED, attemptKey, stepId: step.id });
          }
          if (priorAttempt.stepId && priorAttempt.stepId !== step.id) {
            throw new AnswerReject(409, { error: ANSWER_KEY_REUSED, attemptKey, stepId: step.id });
          }
          return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);
        }
        // 2. Legacy rows (pre-C04): the state names this key as applied but the
        //    receipt rows were lost (best-effort inserts). Replay the stored
        //    verdict and write the missing rows from it — never re-score.
        if (prior.applied[step.id] === attemptKey) {
          return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);
        }
        if (prior.completedAt) {
          return legacyReplay(tx, scope, current, step);
        }
        if (lesson.steps[prior.stepIndex]?.id !== step.id) {
          // Stale client cursor: replay the stored outcome if this step was
          // already answered under another key, otherwise reject the skip.
          if (prior.applied[step.id]) return legacyReplay(tx, scope, current, step);
          throw new AnswerReject(409, { error: "step_out_of_order", expectedStepId: lesson.steps[prior.stepIndex]?.id ?? null });
        }

        // learner-work/v1: the work this attempt submits is resolved here,
        // on the current step and before anything is scored: its binding
        // (item version, plan), the saved revision it was composed from, and
        // every artifact reference against the store that owns it. A refusal
        // aborts the attempt with the stored draft untouched. What comes
        // back is committed with the verdict below, or not at all.
        // C17: the studio response was mapped against the step as it was read
        // before the lock. It is for THIS task or it is refused: a task id
        // names the task's content, so the same id is the same mapping.
        if (studioIn) {
          const stale = studioRequestRefusal(step, studioIn, { learner: access.relationship === "self" });
          if (stale) throw new AnswerReject(stale.status, { ...stale.body, attemptKey });
        }
        const workCtx = learnerWorkContext({ ...scope, step, state: prior });
        // CR-A: the explicit unscored alternative on a banked domain step
        // (any schema): the learner passes a task whose renderer cannot be
        // used. It is read here, before anything is scored, and it replaces
        // the response for this attempt: no scorer, review queue or task
        // evaluation runs, and the bank records it as `unscored_alternate`.
        const deferral = bankedStepDeferral(step, body.domainResponse ?? null, body.work?.value.disposition ?? null);
        const domainResponseIn = deferral?.domainResponse ?? body.domainResponse ?? null;
        const workResolved = await resolveWorkSubmission(tx, workCtx, {
          stored: taskLedgerOf(prior).drafts[step.id],
          submission: body.work,
          attemptKey,
          skipAvailable:
            !isGradedStep(step, getTutorShell(current.mode === "homework" ? "homework" : current.tutorSlug)!) ||
            (taskSchemaOf(step) !== null && domainResponseIn == null) ||
            deferral !== null ||
            // C9: a generated activity the server does not score (a drawing,
            // an explanation) may be passed. It stays unassessed either way.
            activityAllowsSkip(step),
          confirmedBy: access.relationship === "self" ? "learner" : "adult",
          speechClient: defaultSpeechEvalClient(),
          now: new Date(),
        });
        if (isLearnerWorkRefusal(workResolved)) {
          // C17: a studio writer refused as stale gets the newer draft back as
          // the studio response it was saved from, as the draft route does.
          const newer = studioIn && workResolved.body.error === "draft_conflict" ? studioDraftWire(step, (workResolved.body as { current?: TaskDraftRecord | null }).current ?? null) : null;
          throw new AnswerReject(workResolved.status, { ...workResolved.body, ...(newer ? { studio: newer } : {}), attemptKey });
        }
        const workCommit: WorkCommit | null = workResolved;
        // A capture the learner could not give is an access failure, not an
        // answer: recorded with its work, never scored, never a miss. The
        // learner stays on the step and can answer another way.
        if (workCommit?.attemptWork.disposition === "capture_denied") {
          return recordCaptureDeniedAttempt(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            work: workCommit,
            locked,
          });
        }

        // 3a. Profile Visibility & Recap pack (B3/§5): while a REQUIRED support is
        // reported unavailable, a graded item was not delivered as the
        // profile requires. The attempt is recorded durably as an ACCESS
        // BARRIER — never scored, never a miss, never a credit — and the
        // learner stays on the step to answer again once the support is back.
        const barrierKeys = current.supportLedger?.activeBarriers ?? [];
        if (barrierKeys.length > 0 && !UNGRADED_STEP_KINDS.has(step.kind)) {
          return recordAccessBarrierAttempt(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            barrierKeys,
            work: workCommit ? { commit: workCommit, locked } : null,
          });
        }

        // 3b. C19 (homework-step/v1): a step of a compiled typed-homework
        // program (homework-program/v2) records HOMEWORK evidence: what the
        // learner did on their own assignment. A keyless step is read here,
        // from the server's own ledger, before anything is scored: the
        // learner's work, the finish-on-paper action, a pass, or a check of
        // ONE learner-authored step named by a confirmed work reference (the
        // attempt step's saved revision and one of its part ids). A check
        // that names a stale revision or a step that is not in that work is
        // refused with nothing saved. A request to be handed the answer is
        // never work: the learner stays on the step with one bounded
        // question (reviewed copy, cleared by the release decision against
        // the task). A step with no `homework` field — every authored
        // lesson, and a program compiled under v1 — resolves to null and is
        // scored exactly as before. Codes only are logged.
        // D-22: server feedback lines follow the lesson's instruction locale (English otherwise).
        const feedbackLocale = wholeLearnerSessionLocale(lesson, locked.qualityGateResult);
        const homeworkStep = resolveHomeworkStep({
          step,
          state: prior,
          sessionId,
          intakeId: current.entry?.intakeId ?? null,
          task: homeworkStageTaskOf(current),
          response: body.response,
          work: body.work?.value ?? null,
          locale: feedbackLocale,
        });
        if (homeworkStep?.kind === "refused") throw new AnswerReject(homeworkStep.status, { ...homeworkStep.body, attemptKey });
        const homeworkRecorded = homeworkStep?.kind === "recorded" ? homeworkStep : null;
        if (homeworkRecorded) {
          learningRouteLog.logger.info(
            { event: "lesson_shell.homework_step", sessionId, stepId: step.id, templateId: current.templateId, releaseVersion: HOMEWORK_STEP_RELEASE_VERSION, ...homeworkRecorded.log },
            "typed homework step read (codes only, no learner text)",
          );
        }
        if (homeworkRecorded?.stay) {
          return recordHomeworkCoachingTurn(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            evidence: homeworkRecorded.evidence,
            reasonCode: homeworkRecorded.stamp?.reasonCode ?? "homework_step_needed",
            feedback: homeworkRecorded.feedback ?? "",
          });
        }

        // 3c. C16 (studio-practice-turn/v1): a step of a compiled studio
        // practice lesson. Its independent try can take the learner's own
        // work (the learner-work/v1 envelope resolved above), the explicit
        // done-away-from-the-screen action, a pass, or an adult's
        // observation; the steps after it are a self-rating and a closing
        // preference. It is read here, before anything is scored, from the
        // envelope and from who the request was authenticated as. An
        // observation from the learner's own token is refused. An envelope
        // that holds nothing beyond the served starter is not work: the
        // learner stays on the step. Everything else is stamped below as
        // unscored practice. A step with no `practiceTurn` resolves to null
        // and is scored exactly as before. Codes only are logged.
        const practiceTurnStep = resolveStudioPracticeTurn({
          step,
          submitted: body.work?.value ?? null,
          commit: workCommit,
          submittedBy: access.relationship === "self" ? "learner" : "adult",
        });
        if (practiceTurnStep?.kind === "refused") throw new AnswerReject(practiceTurnStep.status, { ...practiceTurnStep.body, attemptKey });
        const practiceTurn = practiceTurnStep?.kind === "recorded" ? practiceTurnStep : null;
        if (practiceTurn) {
          learningRouteLog.logger.info(
            { event: "lesson_shell.studio_practice_turn", sessionId, stepId: step.id, templateId: current.templateId, inputMode: body.inputMode, ...practiceTurn.log },
            "studio practice turn read (codes and counts only, no learner text)",
          );
        }
        if (practiceTurn?.stay) {
          return recordStudioPracticeHold(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            turn: practiceTurn,
          });
        }

        // 3d. work-evidence/v1 (C17): constructed work on a generated
        // activity, a studio task or an evidence form is read against what
        // the step was served with, before anything is scored. A response
        // that cannot be read yet (blank, an untouched starter, a part still
        // empty, something not on the served task) is a clarification
        // request: the work is saved, the step stays current, no attempt is
        // counted and nothing is marked wrong. An adapter outcome (a form
        // read by its registered definition, an observation, studio
        // practice, work kept for review, a scorer that was not available)
        // replaces the keyed scorer below. A keyed activity is scored
        // exactly as before and gains its criterion feedback. Null: this
        // step is not the adapter's, and nothing changes. A studio practice
        // step (3c) carries none of the three, so the two never read the
        // same step.
        const evidenceRead: WorkEvidenceReading | null = readWorkEvidence({
          step,
          state: prior,
          work: body.work?.value ?? null,
          studio: studioIn?.response ?? null,
          hintsUsed: body.hintsUsed,
          answerExposed: isItemExposed(prior, step.id),
          priorHolds: hasEvidenceBinding(step) ? await countClarificationHolds(tx, sessionId, step.id) : 0,
        });
        if (evidenceRead) {
          learningRouteLog.logger.info(
            {
              event: "work_evidence.read",
              sessionId,
              stepId: step.id,
              reading: evidenceRead.kind,
              reasonCode: evidenceRead.kind === "hold" ? evidenceRead.reasonCode : evidenceRead.kind === "outcome" ? evidenceRead.validity.reasonCode : null,
              ...(studioIn ? studioLogFields(step, studioIn) : {}),
            },
            "constructed work read (codes and counts only, no learner text)",
          );
        }
        if (evidenceRead?.kind === "hold") {
          return recordClarificationAttempt(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            work: workCommit ? { commit: workCommit, locked } : null,
            reasonCode: evidenceRead.reasonCode,
            line: evidenceRead.line,
            evidence: evidenceRead,
            studio: studioIn !== null,
          });
        }
        const evidenceOutcome = evidenceRead?.kind === "outcome" ? evidenceRead : null;

        // 3. A genuinely new attempt: score + apply (pure), plan the continuation.
        const shellDef = getTutorShell(current.mode === "homework" ? "homework" : current.tutorSlug)!;
        // task-support@v1: a word-problem / sentence / tense step is scored
        // per dimension against its approved item, with the server's own
        // assistance history (never the client's) deciding independence.
        const taskSchema = taskSchemaOf(step);
        const taskAttempt =
          taskSchema && domainResponseIn != null && !deferral
            ? await evaluateTaskAttempt(tx, {
                scope,
                step,
                schema: taskSchema,
                body,
                prior,
                attemptKey,
                now: new Date(),
                basePractice:
                  (await practiceEvidenceFor(tx, sessionId, lesson, step)) ??
                  (await coLearningPracticeForStep(tx, sessionId, step.id)),
                numeralLocale,
              })
            : null;
        // A plain acknowledgement of a task-support step (a client without
        // the task workspace) is "not attempted": recorded, never evidence.
        const taskSkipped = taskSchema !== null && domainResponseIn == null;
        // D02/D03: a domain response the runtime has no scorer for is
        // RECORDED, never graded — no correct/incorrect/support verdict, no
        // mastery/stars delta, no hint reveal. It advances like a non-graded
        // (accepted) step.
        const domainUnscored = domainResponseIn != null && !taskAttempt;
        // B10 (Lingua speaking capture): a speak step's response mode. A
        // speech receipt is verified against speech-eval-svc's RECORDED
        // attempt (learner / session / step / digest) BEFORE any write and
        // scored from the recorded transcript against the step's expected
        // utterance with its declared tolerance; a recorded low-confidence /
        // poor-audio attempt is inconclusive (never incorrect, never
        // correct). A speak step answered without a receipt is a
        // typed_fallback: recorded, zero mastery, never acoustic evidence.
        let speechScoring: { outcome: SpeechOutcome | null; evidence: SpeechEvidence } | null = null;
        if (body.speech) {
          if (step.kind !== "speak") {
            throw new AnswerReject(409, { error: "speech_not_accepted_for_step", stepId: step.id, kind: step.kind });
          }
          const verified = await verifySpeechReceipt(defaultSpeechEvalClient(), {
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            sessionId,
            stepId: step.id,
            speech: body.speech,
          });
          if (!verified.ok) {
            throw new AnswerReject(verified.status, { error: verified.error, detail: verified.detail, retryable: verified.retryable, stepId: step.id, attemptId: body.speech.attemptId });
          }
          speechScoring = scoreSpeechAttempt({
            step,
            attempt: verified.attempt,
            locale: feedbackLocale,
            // CC13 (SL2): a first try below tolerance is a retry; only a later attempt is scored.
            retryAttemptId: prior.speechRetries?.[step.id] ?? null,
          });
        } else if (step.kind === "speak" && !taskSchema && !domainUnscored && !evidenceOutcome) {
          speechScoring = typedFallbackOutcome({
            step,
            shell: shellDef,
            answer: (body.response ?? null) as { transcript?: unknown; text?: unknown; saidAloud?: unknown } | null,
            answerExposed: isItemExposed(prior, step.id),
            locale: feedbackLocale,
          });
        }
        const speechEvidence = speechScoring?.evidence ?? null;
        // A verified speech verdict is valid evidence; an inconclusive attempt
        // is inconclusive (never a miss); a graded shell's typed fallback is
        // unscored (never acoustic evidence). Gentle shells' typed fallback
        // keeps their own participation validity (null here).
        const speechValidity =
          speechScoring?.outcome && speechEvidence
            ? speechEvidence.status === "scored"
              ? { validity: "valid" as const, reasonCode: null, countsTowardMastery: true }
              : speechEvidence.status === "inconclusive"
                ? { validity: "inconclusive" as const, reasonCode: speechEvidence.reason, countsTowardMastery: false }
                : { validity: "unscored" as const, reasonCode: "typed_fallback", countsTowardMastery: false }
            : null;
        // G7: Verify any scratch-pad attempt receipt against the recorded
        // session, step, principal, final artifact revision, and scoring construct.
        let scratchPadVerified: Awaited<ReturnType<typeof verifyScratchPadReceiptInDb>> | null = null;
        if (body.scratchPad) {
          scratchPadVerified = await verifyScratchPadReceiptInDb(tx, {
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            lessonSessionId: sessionId,
            stepId: step.id,
            scratchPad: body.scratchPad,
          });
          if (!scratchPadVerified.ok) {
            throw new AnswerReject(scratchPadVerified.status, {
              error: scratchPadVerified.error,
              detail: scratchPadVerified.detail,
              stepId: step.id,
              scratchPadSessionId: body.scratchPad.scratchPadSessionId,
            });
          }
        }
        const scratchPadNonEquivalent = Boolean(
          scratchPadVerified?.ok && scratchPadVerified.nonEquivalentFallback,
        );
        const effectiveResponseForScoring: Record<string, unknown> = (() => {
          if (!scratchPadVerified?.ok || scratchPadVerified.nonEquivalentFallback) {
            return body.response;
          }
          const resolved = scratchPadVerified.resolvedAnswer;
          if (!resolved) return body.response;
          if (
            Array.isArray(step.choices) &&
            step.choices.length > 0 &&
            typeof body.response.choiceIndex !== "number"
          ) {
            const normTarget = resolved.replace(/\s+/g, " ").trim().toLowerCase();
            const matchedIdx = step.choices.findIndex(
              (c) => c.t.replace(/\s+/g, " ").trim().toLowerCase() === normTarget,
            );
            if (matchedIdx >= 0) {
              return { ...body.response, choiceIndex: matchedIdx };
            }
          }
          return {
            ...body.response,
            ...(body.response.text === undefined ? { text: resolved } : {}),
            ...(body.response.value === undefined ? { value: resolved } : {}),
          };
        })();
        // BH-09 (P8 district approval + release flag, answer time): the same
        // trusted policy that decides what the wire serves decides what an
        // answer may score. A step the policy withholds NOW — the release
        // flag OFF, or the district's approval of a sensitive task revoked
        // mid-task — is recorded neutrally: the learner's work is kept on the
        // attempt row, nothing is scored or shared, the step is applied so
        // it is never re-served. Safety screening (below) still runs on any
        // text that reached the server.
        const servePolicy = await wholeLearnerServePolicy(tx, { tenantId: scope.tenantId, learnerId: scope.learnerId });
        const withheld = await wholeLearnerBankedStepGate(tx, step, servePolicy, {
          locale: wholeLearnerSessionLocale(lesson, locked.qualityGateResult),
          representation: body.inputMode ?? null,
        });
        if (withheld) {
          learningRouteLog.logger.info(
            { event: "whole_learner.task_withheld", sessionId, stepId: step.id, schema: step.domainTask?.schema ?? null, reason: withheld.reason, policySource: servePolicy.source },
            "whole-learner task withheld at answer time: recorded neutrally, never scored",
          );
          await emitLessonAudit({
            db: tx,
            request,
            eventType: "WHOLE_LEARNER_TASK_WITHHELD",
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            sessionId,
            details: { stepId: step.id, attemptKey, schema: step.domainTask?.schema ?? null, reason: withheld.reason, policySource: servePolicy.source, policyVersion: servePolicy.version },
          });
        }
        // abc-design §A: a domain response carrying an approved banked
        // itemRef goes through the scorer registry; only correct/incorrect
        // feed mastery (via the same evidence path graded steps use —
        // nothing here writes mastery directly). Anything else keeps the
        // D02/D03 recorded/unscored outcome.
        // BH-03 (P8 SEL / whole-learner free text): the learner's own words
        // inside a whole-learner domainResponse are screened with the
        // platform's ONE learner safety route BEFORE anything is persisted.
        // A match withholds the flagged fields on every row this attempt
        // writes — the scorer, the attempt row and the response row only
        // ever see the redacted envelope, so there is no unredacted copy for
        // any learner/adult read to return — and escalates exactly once per
        // attempt key through the durable outbox, in this transaction (a
        // replay, a partner-entered retry or a duplicate receipt never
        // enqueues a second row). Mandatory safeguarding never depends on the
        // learner's optional shareWithAdult; only paths and the policy
        // version are logged, never the text.
        const wholeLearnerScreen = screenWholeLearnerAttempt(step, domainResponseIn);
        const submittedDomainResponse = wholeLearnerScreen?.domainResponse ?? domainResponseIn;
        const safetyRouted = wholeLearnerScreen?.screen.route === "safety_route" ? wholeLearnerScreen : null;
        if (safetyRouted) {
          await enqueueAdaptiveEvent(tx, {
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            eventType: WHOLE_LEARNER_SAFETY_EVENT_TYPE,
            aggregateType: "lesson_session",
            aggregateId: sessionId,
            payload: wholeLearnerSafetyEventPayload({
              tenantId: scope.tenantId,
              learnerId: scope.learnerId,
              sessionId,
              stepId: step.id,
              attemptKey,
              inputMode: body.inputMode,
              screened: safetyRouted,
            }),
            sourceService: "learning-svc",
            audience: WHOLE_LEARNER_SAFETY_AUDIENCE,
            idempotencyKey: wholeLearnerSafetyIdempotencyKey(sessionId, step.id, attemptKey),
          });
          await answerFaultPoint("after_safety_escalation");
          learningRouteLog.logger.warn(
            {
              event: "whole_learner.safety_route",
              sessionId,
              stepId: step.id,
              schema: safetyRouted.schema,
              flaggedPaths: safetyRouted.screen.flaggedPaths,
              policy: safetyRouted.screen.version,
              inputMode: body.inputMode,
            },
            "whole-learner free text routed to safety: fields withheld, escalation enqueued (paths only, never the text)",
          );
          await emitLessonAudit({
            db: tx,
            request,
            eventType: "WHOLE_LEARNER_SAFETY_ROUTE",
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            sessionId,
            details: {
              stepId: step.id,
              attemptKey,
              schema: safetyRouted.schema,
              flaggedPaths: safetyRouted.screen.flaggedPaths,
              policyVersion: safetyRouted.screen.version,
              inputMode: body.inputMode,
            },
          });
        }
        let bankedScore: DomainScoreOutcome | null = null;
        if (!withheld && domainUnscored && step.domainTask?.itemRef && submittedDomainResponse) {
          // The scorer reads the bare value; the envelope's declared schema
          // (and the step's) must match the item's before anything is
          // scored. The full envelope is what the response row keeps.
          bankedScore = await scoreBankedDomainResponse(tx, {
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            sessionId,
            stepId: step.id,
            itemKey: step.domainTask.itemRef.itemKey,
            itemVersion: step.domainTask.itemRef.version,
            response: submittedDomainResponse.value,
            responseSchema: submittedDomainResponse.schema,
            stepSchema: step.domainTask.schema,
            persistedResponse: submittedDomainResponse,
            idempotencyKey: attemptKey,
            numeralLocale,
            // B10: PIXEL-CODE items run their server-side declared tests
            // through tutor-svc's sandboxed runner and score from the
            // verified receipt (fail-closed → inconclusive, never a verdict).
            codeRunner: defaultCodeRunnerClient(),
          });
        }
        // BH-02 (P8 whole-learner): `not_yet` keeps the learner's work and
        // the served task exactly as they are — no state change (no attempt
        // counted, no "wrong" phase, no draft cleared), zero mastery/stars,
        // the next rung of the step's OWN hint ladder, and attempt + verdict
        // rows so a replay is verbatim. The response row already says
        // `not_yet` (never incorrect) and no calibration stat moved.
        if (bankedScore?.result === "not_yet") {
          const notYetCount = await countNotYetResponses(tx, { tenantId: scope.tenantId, sessionId, stepId: step.id });
          return recordNotYetAttempt(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            domainResponse: submittedDomainResponse,
            safetyRoute: safetyRouted ? { flaggedPaths: safetyRouted.screen.flaggedPaths, policyVersion: safetyRouted.screen.version } : null,
            priorNotYet: Math.max(0, notYetCount - 1),
            work: workCommit ? { commit: workCommit, locked } : null,
          });
        }
        // C6: how the bank read a CAD-NOTE / CAD-BEAT / SAGE-COMP /
        // ECHO-COMM / HAR-ID response before scoring. A response it could
        // not read as an answer to this item (incomplete, unknown,
        // conflicting, ambiguous) never advances silently: like `not_yet`,
        // the step and the shell state stay exactly as they are, nothing is
        // scored, and the verdict says what to repair. Every other
        // non-credit reading (no rhythm calibration, an expressive turn, an
        // optional disclosure, a private check-in, the unscored alternative)
        // advances as `recorded` below and carries its own reason.
        const bankedReceipt = bankedScore?.interpretation ? bankedResponseReceiptFor(bankedScore.interpretation, body.inputMode) : null;
        if (bankedReceipt?.disposition === "repair") {
          return recordBankedRepairAttempt(tx, scope, current, step, attemptKey, inputDigest, {
            inputMode: body.inputMode,
            hintsUsed: body.hintsUsed,
            clientMs: body.clientMs ?? null,
            pins: body.pins ?? null,
            domainResponse: submittedDomainResponse,
            safetyRoute: safetyRouted ? { flaggedPaths: safetyRouted.screen.flaggedPaths, policyVersion: safetyRouted.screen.version } : null,
            receipt: bankedReceipt,
            work: workCommit ? { commit: workCommit, locked } : null,
          });
        }
        // CR-A: the bank read this attempt as the unscored alternative: the
        // step is passed, not answered. It advances as `recorded` below with
        // zero mastery and zero stars; the outcome is marked skipped (no
        // attempt counted, summaries count it under `skipped`) and the
        // receipt says `skipped` with the reason the pass was given.
        const passReason = bankedPassReason(bankedReceipt);
        const outcome = withheld
          // BH-09: neutral — no verdict, no deltas, no hint; applied so the
          // withheld task is never re-served.
          ? { result: "recorded" as const, masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: true, feedback: "" }
          // C17: the evidence adapter's own verdict (see 3d).
          : evidenceOutcome
          ? evidenceOutcome.outcome
          : taskAttempt
          ? taskAttempt.outcome
          : domainUnscored
          ? bankedScore?.feedsMastery
            ? {
                result: bankedScore.correct ? ("correct" as const) : ("incorrect" as const),
                masteryDelta: bankedScore.correct ? (step.masteryDelta ?? 8) : 0,
                starsDelta: bankedScore.correct ? 1 : 0,
                revealHint: bankedScore.correct ? null : (step.hints?.[0] ?? null),
                revealAnotherWay: null,
                advance: true,
                feedback: "",
                // Evidence metadata for the mastery observation — item id,
                // item version and scorer version ride the graded outcome.
                ...(bankedScore.itemId && bankedScore.scorerVersion
                  ? { banked: { itemId: bankedScore.itemId, itemVersion: bankedScore.itemVersion, scorerVersion: bankedScore.scorerVersion } }
                  : {}),
              }
            : { result: "recorded" as const, masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: true, feedback: "" }
          // B10: a verified speech receipt (scored / inconclusive) or a graded
          // shell's typed fallback (recorded). Gentle shells fall through.
          : speechScoring?.outcome
          ? speechScoring.outcome
          // G7: where a handwriting construct legitimately requires strokes, a
          // non-equivalent typed/switch fallback permits completion as
          // participation without a mastery claim.
          : scratchPadNonEquivalent
          ? {
              result: "recorded" as const,
              masteryDelta: 0,
              starsDelta: 0,
              revealHint: null,
              revealAnotherWay: null,
              advance: true,
              feedback: "",
            }
          : scoreAnswer({
              step,
              shell: shellDef,
              answer: effectiveResponseForScoring as never,
              priorAttempts: prior.attempts,
              hintsUsed: Math.max(prior.hintLevel, body.hintsUsed),
              // BX07: an item whose answer the server already modelled (the
              // stuck ladder's show-me, an adaptive worked example /
              // try-with-me, a task-support reveal, an expanded explanation
              // whose worked example narrates this item) is credited at the
              // ¼ "shown" tier even with no hints — never as independent
              // work. Every writer of the durable exposure ledger counts, on
              // purpose; read from that ledger, never the client.
              answerExposed: isItemExposed(prior, step.id),
              numeralLocale,
            });
        // C7 (PE participation): `scoreAnswer` returns a movement counter as
        // participation — zero mastery, zero stars, always advancing, for a
        // full count, a partial count or no count, in every shell and for
        // every stored lesson shape. The verdict says so in the words every
        // other uncounted response uses (unscored, a stable reason, never
        // toward mastery) and names its provenance: the learner's own
        // report. Only the plain counter path is labelled here. A step
        // answered through a banked item keeps the classification the item
        // bank gave it, so an adult-reviewed observation stays a separate,
        // adult-made record and is never implied by a tap count.
        const movementParticipation =
          isMovementParticipationStep(step) && !withheld && !taskAttempt && !domainUnscored
            ? {
                validity: "unscored" as const,
                reasonCode: MOVEMENT_PARTICIPATION_REASON,
                countsTowardMastery: false,
                evidenceClassification: "learner_self_report" as const,
                wholeLearnerEvidence: {
                  evidenceClassification: "learner_self_report" as const,
                  practiceOnly: true,
                  countsTowardMastery: false,
                  approvalDigest: null,
                },
              }
            : null;
        // C03: the server's own practice classification of this attempt —
        // stamped on the durable outcome AND (D01 §1) carried on the verdict
        // + its receipt snapshot, so no client derives mastery credit alone.
        // A06/J9: an item whose answer an adaptive action modelled (worked
        // example, try-with-me) is guided practice from then on — across
        // representations and resumes — never a fresh independent check.
        // E1 co-learning: an attempt while an adult is actively coaching, or on
        // an item an adult assisted / exposed / could not confirm, is guided
        // practice — the child shows independence on a FRESH item after the
        // adult hands back (services/co-learning/practice.ts).
        const practice = taskAttempt
          ? taskAttempt.practice
          : (await practiceEvidenceFor(tx, sessionId, lesson, step)) ??
          (isItemExposed(prior, step.id) ? { mode: "guided" as const, reason: "answer_exposed_by_support" as const } : null) ??
          // scored-lesson/v1: audio read this item's stimulus or choices on a
          // directions-only step, so the reading was done for the learner.
          // The answer was not shown: credit follows the attempt, the
          // evidence is guided practice.
          (isItemAudioExposed(prior, step.id) ? { mode: "guided" as const, reason: "target_read_aloud" as const } : null) ??
          (await coLearningPracticeForStep(tx, sessionId, step.id)) ??
          // teaching-program/v1: a guided-phase task is guided practice by design.
          teachingPracticeFor(step) ??
          // scored-lesson/v1: the guided item and a reteach follow-up of a
          // scored lesson are worked with the tutor.
          scoredLessonPracticeFor(current.templateId, step.id);
        const appliedRaw = applyAnswer({
          state: prior,
          lesson,
          step,
          clientEventId: attemptKey,
          now: new Date(),
          outcome,
          response: submittedResponse,
          hintsUsedThisStep: Math.max(prior.hintLevel, body.hintsUsed),
          // Bridge credit stays separate from target credit (B7): a
          // bridge-role step that names the prerequisite it evidences is
          // recorded against THAT skill, never the lesson's target skill.
          skillCode: step.objectiveRole === "bridge" && step.constructId ? step.constructId : lesson.skillCode,
          practice,
          skipped: passReason ? { reason: passReason } : null,
        });
        if (appliedRaw.duplicate) return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);
        // task-support@v1: the verdict's own targeted feedback (miss #1) and a
        // solve-together reveal (miss #2) are assistance the NEXT attempt's
        // evidence must account for — recorded in the durable ledger now.
        const appliedWithTask = taskAttempt
          ? { ...appliedRaw, state: taskAttempt.ledgerRecords.reduce((s, r) => withAssistanceRecord(s, step.id, r), appliedRaw.state) }
          : appliedRaw;
        // CC13 (SL2): remember which attempt got the first-try retry, so a
        // later, different attempt on this step is the one scored.
        const applied =
          body.speech && speechEvidence?.reason === "retry_offered"
            ? {
                ...appliedWithTask,
                state: {
                  ...appliedWithTask.state,
                  speechRetries: { ...(appliedWithTask.state.speechRetries ?? {}), [step.id]: body.speech.attemptId },
                },
              }
            : appliedWithTask;

        // Adaptive continuation after the answer lands: a failed check branches
        // to the deterministic ADAPT/RETEACH sequence (reteach through another
        // modality, then reassess the same objective); repeated struggle trims
        // challenge steps. One decision, shared with the web runtime.
        // D-6: a solve-together reveal exposes this item's answer key, so any
        // verbatim re-check (when no fresh unexposed item is available) stays
        // marked exposed / guided rather than masquerading as independent.
        const stateWithExposure =
          outcome.result === "support" && revealFor(step) !== null
            ? markItemExposed(applied.state, step.id)
            : applied.state;
        const stepConstructSkill = step.constructId ?? lesson.skillCode;
        const bundleForRecheck = current.concept?.bundleId ? conceptBundleById(current.concept.bundleId) : null;
        const packForRecheck = findObjectiveTeachingPackByTemplateId(current.templateId);
        const scoredFreshChecks = scoredLessonFreshChecks(current.templateId);
        const freshRecheckCandidates = [
          ...(bundleForRecheck?.prerequisiteFreshChecks?.[stepConstructSkill] ?? []),
          ...(bundleForRecheck && (!bundleForRecheck.prerequisiteTemplates || current.templateId === bundleForRecheck.template.id)
            ? bundleForRecheck.freshChecks
            : []),
          ...scoredFreshChecks,
          ...(packForRecheck?.freshChecks ?? []),
        ];
        const freshRecheck =
          freshRecheckCandidates.find(
            (c) =>
              !lesson.steps.some((s) => rootItemId(s.id) === rootItemId(c.id)) &&
              !isItemExposed(stateWithExposure, c.id),
          ) ?? null;
        let replacementSteps: Step[] | null = null;
        let nextLesson = lesson;
        let finalState = stateWithExposure;
        let contPlan: ReturnType<typeof planContinuation> = null;
        if (!applied.completedLesson && outcome.advance) {
          contPlan = planContinuation({
            lesson, state: stateWithExposure, step, result: outcome.result, freshRecheck,
            // A scored lesson's reserve form passed the completeness gate's
            // own freshness rule against the whole lesson.
            freshRecheckVetted: freshRecheck !== null && scoredFreshChecks.some((c) => c.id === freshRecheck.id),
            now: new Date(),
          });
          const shuffleSeed = insertedStepShuffleSeed(current, scope.learnerId, sessionId);
          if (contPlan && shuffleSeed) contPlan = { ...contPlan, steps: shuffleInsertedSteps(contPlan.steps, shuffleSeed, lesson) };
          if (contPlan) {
            replacementSteps = contPlan.steps;
            finalState = contPlan.state;
            nextLesson = { ...lesson, steps: [...lesson.steps.slice(0, applied.state.stepIndex), ...contPlan.steps] };
            // stepIndex points at the first replacement step.
          }
        }

        // 4. Durable writes — every one required, every one in this transaction.
        // learner-work/v1: the submitted work is the step's latest saved
        // revision from here on, linked to this attempt.
        const updatedShell = { ...current, lesson: nextLesson, state: workCommit ? withDraft(finalState, step.id, workCommit.record) : finalState };
        await saveShell(tx, sessionId, locked, updatedShell, { status: "IN_PROGRESS" });
        await answerFaultPoint("after_state_write");

        await recordShellEventStrict(tx, {
          ...scope,
          eventType: "response_submitted", stepId: step.id, clientEventId: attemptKey,
          // D02/D03: a domain surface's structured response is persisted on
          // the attempt verbatim (never graded here).
          payload: {
            result: outcome.result, inputMode: body.inputMode, hintsUsed: body.hintsUsed, clientMs: body.clientMs ?? null, inputDigest, domainResponse: submittedDomainResponse,
            // B10: how a speak step was answered — speech (verified receipt)
            // or typed_fallback — recorded on the attempt itself.
            ...(speechEvidence ? { responseMode: speechEvidence.responseMode, speechAttemptId: speechEvidence.attemptId, acousticEvidence: speechEvidence.acousticEvidence } : {}),
            // BH-03: the attempt row names the withheld paths and the policy
            // version — the text at those paths is already gone above.
            ...(safetyRouted ? { safetyRoute: { flaggedPaths: safetyRouted.screen.flaggedPaths, policyVersion: safetyRouted.screen.version } } : {}),
            // BH-09: the work is kept here, with why it was never scored.
            ...(withheld ? { wholeLearner: { withheld: withheld.reason, policySource: servePolicy.source, policyVersion: servePolicy.version } } : {}),
            // learner-work/v1: the work as it was submitted, its revision and
            // the earlier submission it revises, kept on the attempt.
            ...(workCommit ? { work: workCommit.attemptWork } : {}),
            // P12/P13: the revisions this attempt was rendered under — an old
            // offline attempt stays attributable to them and never rewrites
            // the newer plan.
            ...attemptPinsPayload(current, body.pins ?? null),
          },
        });
        await answerFaultPoint("after_attempt_event");

        // D02/D03 + §A: label the domain-response validity honestly BEFORE
        // snapshotting the verdict so duplicate replays return the exact same
        // validity and Whole-Learner evidence classification.
        const domainValidity = withheld
          ? { validity: "unscored" as const, reasonCode: withheld.reason, countsTowardMastery: false }
          : taskAttempt
          ? taskAttempt.validity
          : domainUnscored && bankedScore
            ? bankedScore.feedsMastery
              ? { validity: "valid" as const, reasonCode: null, countsTowardMastery: true }
              : bankedScore.result === "recorded" || bankedScore.result === "pending_review"
                ? { validity: "unscored" as const, reasonCode: bankedScore.result === "pending_review" ? "adult_review_pending" : "scorer_pending", countsTowardMastery: false }
                // C6: the specific reason the bank read (calibration_missing,
                // expressive_communication, …) rather than the result class.
                : { validity: "unscored" as const, reasonCode: bankedReceipt?.reasonCode ?? bankedScore.result, countsTowardMastery: false }
            : domainUnscored
              ? { validity: "unscored" as const, reasonCode: "scorer_pending", countsTowardMastery: false }
              // B10: the speak step's own validity (computed with the verdict).
              : speechValidity;

        const wlEvidenceClassification =
          bankedScore?.evidenceClassification ??
          classifyWholeLearnerEvidence({
            schema: step.domainTask?.schema ?? submittedDomainResponse?.schema ?? null,
            scoringMode: null,
          });
        const wlCountsTowardMastery = Boolean(
          !withheld &&
            wlEvidenceClassification &&
            wlEvidenceClassification !== "learner_self_report" &&
            bankedScore?.feedsMastery,
        );
        const wlApprovalDigest =
          bankedScore?.evidence &&
          typeof bankedScore.evidence === "object" &&
          !Array.isArray(bankedScore.evidence) &&
          typeof (bankedScore.evidence as Record<string, unknown>).approvalDigest === "string"
            ? ((bankedScore.evidence as Record<string, unknown>).approvalDigest as string)
            : null;
        const wlWholeLearnerEvidence = wlEvidenceClassification
          ? {
              evidenceClassification: wlEvidenceClassification,
              practiceOnly: !wlCountsTowardMastery,
              countsTowardMastery: wlCountsTowardMastery,
              approvalDigest: wlApprovalDigest,
            }
          : null;

        // The verdict receipt: the row the tutor agent's decision record and
        // every replay resolve. Its payload snapshots the verdict so a lost
        // response is replayed verbatim, never re-derived.
        // LS4: a second sub-2s wrong answer in a row gets a non-punitive
        // slow-down cue; a wrong attempt revised into a correct one earns
        // effort recognition. Neither changes the score.
        const [previousAttempt] = await tx
          .select({ payload: lessonShellEvents.payload })
          .from(lessonShellEvents)
          .where(and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.eventType, "response_submitted")))
          .orderBy(desc(lessonShellEvents.createdAt))
          .limit(1);
        const rapidGuess = rapidGuessSlowdown({
          exemptAtServe: current.rapidGuessExempt === true,
          renderProfile: current.renderProfile,
          inputMode: body.inputMode,
          result: outcome.result,
          clientMs: body.clientMs,
          previous: (previousAttempt?.payload as Record<string, unknown> | undefined) ?? null,
        });
        const effortReward = effortRewardFor({ result: outcome.result, priorAttempts: prior.attempts });
        const subjectCheck = "subjectCheck" in outcome ? outcome.subjectCheck : undefined;

        const verdictSnapshot: VerdictSnapshot = {
          result: outcome.result,
          scoringVersion: "scoringVersion" in outcome ? outcome.scoringVersion : undefined,
          responseInterpretation: "responseInterpretation" in outcome ? outcome.responseInterpretation : undefined,
          feedback: outcome.feedback,
          revealHint: outcome.revealHint,
          revealAnotherWay: outcome.revealAnotherWay,
          masteryDelta: outcome.masteryDelta,
          starsDelta: outcome.starsDelta,
          masteryEst: applied.state.masteryEst,
          stars: applied.state.stars,
          advance: outcome.advance,
          nextStepIndex: applied.nextStepIndex,
          completed: applied.completedLesson,
          ...(subjectCheck ? { subjectCheck } : {}),
          ...(rapidGuess ? { rapidGuessSlowdown: true as const } : {}),
          ...(effortReward ? { effortReward } : {}),
          // D01 §1 / C03: a guided pass (the item the explainer narrated) is
          // counted, never credited — the client reads it from here, never
          // from `result`/`masteryDelta`; the snapshot makes a replay verbatim.
          practice: practice?.mode ?? null,
          ...(domainValidity ?? {}),
          // C6: what the banked response was read as, snapshotted so a
          // replay names the same construct, contract and input mode.
          ...(bankedReceipt ? { bankedResponse: bankedReceipt } : {}),
          ...(wlEvidenceClassification && wlWholeLearnerEvidence
            ? {
                evidenceClassification: wlEvidenceClassification,
                wholeLearnerEvidence: wlWholeLearnerEvidence,
              }
            : {}),
          // task-support@v1: the per-dimension receipt + its validity,
          // snapshotted so a replay is verbatim (never re-scored).
          ...(taskAttempt ? { taskEvidence: taskAttempt.receipt, ...taskAttempt.validity } : {}),
          ...(taskSkipped ? { validity: "unscored" as const, reasonCode: "task_not_attempted", countsTowardMastery: false } : {}),
          // B10: the speak step's response-mode record and validity ride the
          // verdict so a replay says exactly how the response was given.
          ...(speechEvidence ? { speechEvidence, ...(speechValidity ?? {}) } : {}),
          // C19: a keyless step of a compiled typed-homework program is
          // homework evidence: unscored, with the stable reason for what was
          // recorded (work kept, finished on paper, one step checked, …),
          // never toward mastery. A keyed choice, speech and movement keep
          // the validity their own paths gave (no stamp).
          ...(homeworkRecorded?.stamp && !withheld && !taskAttempt && !domainUnscored ? homeworkRecorded.stamp : {}),
          ...(homeworkRecorded ? { homeworkEvidence: homeworkRecorded.evidence } : {}),
          // C7: a movement counter's participation label, snapshotted so a
          // replay reports the same unscored, self-reported record.
          ...(movementParticipation ?? {}),
          // C16: a studio practice step is unscored practice with a stable
          // practice reason, never toward mastery; the independent try's
          // `feedback` is its one cue. The block names the kept work by
          // revision and digest (the attempt row holds the work itself).
          ...(practiceTurn ? practiceTurn.verdict : {}),
          // C17: the adapter's validity and stable reason (kept for review,
          // studio practice, an observation record, a criterion not met).
          ...(evidenceOutcome && !withheld ? evidenceOutcome.validity : {}),
          ...(scratchPadVerified?.ok
            ? {
                scratchPadEvidence: {
                  scratchPadSessionId: body.scratchPad!.scratchPadSessionId,
                  recognitionId: body.scratchPad!.recognitionId,
                  artifactRevision: scratchPadVerified.artifactRevision,
                  scoringConstruct: scratchPadVerified.scoringConstruct,
                  resolutionMode: scratchPadVerified.resolutionMode,
                  countsTowardMastery: !scratchPadVerified.nonEquivalentFallback,
                },
                ...(scratchPadVerified.nonEquivalentFallback
                  ? {
                      validity: "unscored" as const,
                      reasonCode: "non_equivalent_handwriting_fallback",
                      countsTowardMastery: false,
                    }
                  : {}),
              }
            : {}),
          ...gentleAttemptValidity("responseInterpretation" in outcome ? outcome.responseInterpretation : undefined),
        };
        // learner-work/v1: what this submission is, from the verdict the
        // server just reached and its own ledgers (hints, earlier attempts,
        // exposure). Snapshotted with the verdict so a replay is verbatim.
        // CR-A: every verdict carries one, with or without saved work, and
        // it names the help the server recorded for this step (never
        // `independent` beside instructional help) and the input mode.
        verdictSnapshot.workReceipt = submittedWorkReceipt(
          workCtx,
          workCommit,
          attemptKey,
          {
            result: outcome.result,
            masteryDelta: outcome.masteryDelta,
            // C17: a generated activity worked with the tutor by design (the
            // modelled example) is supported practice on the receipt.
            practice: practice?.mode ?? (activityGuidedByDesign(step) ? "guided" : null),
            validity: verdictSnapshot.validity ?? null,
            reasonCode: verdictSnapshot.reasonCode ?? null,
            countsTowardMastery: verdictSnapshot.countsTowardMastery,
            hintsUsed: Math.max(prior.hintLevel, body.hintsUsed),
            priorAttempts: prior.attempts,
            answerExposed: isItemExposed(prior, step.id),
            practiceOnly: current.evidenceRole === "practice_only",
            skipReason: passReason,
            assistance: stepAssistance(prior, step, {
              hintsUsed: body.hintsUsed,
              practiceReason: practice?.reason ?? null,
              solveTogether: outcome.result === "support",
              adultObservation: wlEvidenceClassification === "adult_observation" || practiceTurn?.reading.status === "observed" || evidenceOutcome?.observation === true,
              inputMode: body.inputMode,
            }),
            inputMode: body.inputMode,
            // C17: the scorer that read a constructed response, when one did.
            ...(evidenceOutcome ? { evidenceScorer: evidenceOutcome.scorer } : step.evidenceForm ? { evidenceScorer: evidenceFormScorer(step) } : {}),
            // C16: a studio practice step's own facts. They only narrow:
            // unassessed, a pass, or an adult's observation with no credit.
            ...(practiceTurn ? practiceTurn.receiptFacts : {}),
          },
          new Date(),
        );
        // C17: how the submission read against the step's criteria and the
        // one thing to revisit, snapshotted with the verdict. Its outcome and
        // the studio disposition are read off the receipt just built.
        const evidenceCore = withheld
          ? null
          : evidenceOutcome ?? (evidenceRead?.kind === "score" ? scoredWorkEvidence(step, effectiveResponseForScoring, outcome, { studio: studioIn !== null }) : null);
        if (evidenceCore) verdictSnapshot.workEvidence = workEvidenceBlock(step, verdictSnapshot.workReceipt, evidenceCore, studioIn !== null);
        if (workCommit) {
          learningRouteLog.logger.info(
            { event: "learner_work.submitted", ...learnerWorkLogFields(workCtx, workCommit.record, verdictSnapshot.workReceipt.status) },
            "learner work submitted (ids, revision and shape only, no learner text)",
          );
        }
        const verdictRow = await recordShellEventStrict(tx, {
          ...scope,
          eventType: verdictEventTypeFor(outcome.result),
          stepId: step.id, clientEventId: verdictClientEventId(attemptKey),
          payload: { masteryDelta: outcome.masteryDelta, starsDelta: outcome.starsDelta, inputDigest, verdict: verdictSnapshot },
        });
        await answerFaultPoint("after_verdict_event");

        const observedMisconception = subjectCheck?.misconceptionCode ??
          ("misconceptionId" in outcome ? outcome.misconceptionId : null);
        if (outcome.result === "incorrect" && observedMisconception && !practice &&
            access.relationship === "self" && !rapidGuess && !isItemExposed(prior, step.id) &&
            prior.attempts === 0 && Math.max(prior.hintLevel, body.hintsUsed) === 0) {
          await enqueueLessonMisconception(tx, {
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            subject: row.subject,
            sessionId,
            skillId: stepConstructSkill,
            code: observedMisconception,
            evidenceId: verdictRow.id,
            observedAt: isoOf(verdictRow.createdAt),
            detectorVersion: subjectCheck ? "subject-checker/1" : "lesson-shell-answer/1",
          });
        }

        // Miss #1: the ladder auto-reveals hint 1 — that IS a scaffold (design §3
        // support ladder: `scaffold_applied · auto hint`), logged distinctly from
        // the solve-together scaffold above.
        if (outcome.result === "incorrect" && outcome.revealHint) {
          // scored-lesson/v1: when the wrong answer named a misconception the
          // reply was written for it; the id is recorded with the scaffold so
          // adult surfaces and the next plan can read what the answer showed.
          const misconceptionId = (outcome as { misconceptionId?: string }).misconceptionId;
          await recordShellEventStrict(tx, {
            ...scope,
            eventType: "scaffold_applied", stepId: step.id, clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.scaffold}`,
            payload: misconceptionId ? { kind: "misconception_reply", misconceptionId } : { kind: "auto_hint" },
          });
        }
        // Stage boundary: emit stage_started when the advance crosses into a new
        // stage (design §4: all surfaces emit identically — so the server owns it).
        if (outcome.advance && !applied.completedLesson) {
          const nextStep = nextLesson.steps[finalState.stepIndex];
          if (nextStep && nextStep.stage !== step.stage) {
            await recordShellEventStrict(tx, {
              ...scope,
              eventType: "stage_started", stepId: nextStep.id, clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.stage}`,
              payload: { stage: nextStep.stage },
            });
          }
        }
        if (contPlan) {
          await recordShellEventStrict(tx, {
            ...scope,
            eventType: "difficulty_adjusted", stepId: step.id, clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}`,
            payload: contPlan.kind === "reteach"
              ? { reteach: true, diagnosis: contPlan.diagnosis?.type ?? null, evidence: contPlan.diagnosis?.evidence ?? null }
              : { droppedChallengeSteps: true },
          });
        }
        // BH-04: the learner's optional "share with an adult" is recorded as
        // ONE durable request keyed by the attempt (deduplicated on replay)
        // plus the outbox row that delivers it, in this transaction. Intent,
        // not delivery: the response reports state `pending`; only the drain
        // worker — after confirming each adult's read authority — moves it
        // to delivered. The summary is the persisted (safety-redacted) copy.
        const wholeLearnerShare =
          !withheld && wholeLearnerScreen?.screen.shareWithAdult && submittedDomainResponse
            ? await requestWholeLearnerShare(tx, {
                tenantId: scope.tenantId,
                learnerId: scope.learnerId,
                sessionId,
                stepId: step.id,
                attemptKey,
                schema: wholeLearnerScreen.schema,
                responseId: bankedScore?.responseId ?? null,
                summary: { schema: wholeLearnerScreen.schema, value: submittedDomainResponse.value ?? null },
                redactedPaths: safetyRouted?.screen.flaggedPaths ?? [],
              })
            : null;
        if (wholeLearnerShare?.created) {
          await emitLessonAudit({
            db: tx,
            request,
            eventType: "WHOLE_LEARNER_SHARE_REQUESTED",
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            sessionId,
            details: { requestId: wholeLearnerShare.requestId, stepId: step.id, attemptKey, schema: wholeLearnerScreen!.schema, state: wholeLearnerShare.state },
          });
        }
        await answerFaultPoint("before_commit");

        if (taskAttempt) {
          learningRouteLog.logger.info(
            {
              event: "task_support.attempt",
              sessionId,
              stepId: step.id,
              schema: taskSchema,
              itemKey: taskAttempt.receipt.itemKey,
              result: taskAttempt.receipt.result,
              ladder: outcome.result,
              evidencedDemand: taskAttempt.receipt.evidencedDemand,
              sufficiency: taskAttempt.receipt.sufficiency,
              qualified: taskAttempt.receipt.scorer.qualified,
            },
            "task-support attempt scored (codes only, no learner text)",
          );
        }
        return {
          fresh: true,
          state: applied.state,
          response: {
            ...verdictSnapshot,
            ...(domainValidity ?? {}),
            // The only way a renderer learns the right answer: a solve-together
            // verdict the server reached from the stored (keyed) step.
            reveal: outcome.result === "support" ? revealFor(step) : null,
            replacementSteps: replacementSteps
              ? learnerProjectors(isSessionExperienceV2(current)).steps(
                  await withholdWholeLearnerStepListResolved(tx, replacementSteps, servePolicy, {
                    locale: wholeLearnerSessionLocale(nextLesson, locked.qualityGateResult),
                  }),
                  current.renderProfile,
                )
              : null,
            usage: null,
            receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
            replayed: false,
            // BH-04: intent recorded, delivery pending — never a "shared" claim.
            wholeLearnerShare: wholeLearnerShare ? { requestId: wholeLearnerShare.requestId, state: wholeLearnerShare.state } : null,
            // C16: the same block as the snapshot, with the kept work handed back.
            ...(practiceTurn ? { practiceTurn: practiceTurn.returned } : {}),
          },
        } satisfies AnswerCommit;
      });
    } catch (err) {
      if (err instanceof AnswerReject) return reply.code(err.status).send(err.body);
      if (err instanceof ShellEventCollision) {
        // The attempt-key namespace was pre-empted (a `<key>:verdict|…` slot
        // already holds a different event): nothing was saved, and no retry
        // of THIS key can ever land — a client defect, never a retryable 500.
        learningRouteLog.logger.warn(
          { event: "lesson_shell.attempt_key_collision", sessionId, stepId: body.stepId, attemptKey, slot: err.requested.clientEventId },
          "lesson-shell attempt key collides with an existing event row; client must mint a fresh key",
        );
        return reply.code(409).send({ error: ANSWER_KEY_COLLISION, retryable: false, attemptKey, stepId: body.stepId, slot: err.requested.clientEventId });
      }
      // The commit failed: nothing was saved (state, attempt, receipt all
      // rolled back). Say so, and name the attempt key the client must
      // resend — never a verdict for work that was not recorded.
      learningRouteLog.logger.error(
        { event: "lesson_shell.answer_not_saved", sessionId, stepId: body.stepId, attemptKey, err },
        "lesson-shell answer commit failed; client retries with the same attempt key",
      );
      return reply.code(500).send({ error: ANSWER_NOT_SAVED, retryable: true, attemptKey, stepId: body.stepId });
    }

    // Weekly-pool heartbeat for metered sessions (no-op on unlimited plans).
    // Only a FRESH commit is learner time; a replay of an already-committed
    // attempt never touches metering (parity with the web-local runtime,
    // whose usage snapshot is likewise gated on `committed.fresh`).
    let usageSnapshot: { remainingSeconds: number | null; exhausted: boolean } | null = null;
    if (committed.fresh) {
      try {
        const hb = await heartbeatUsageForLessonSession(db, { lessonSessionId: sessionId, expectedLearnerId: row.learnerId });
        if (hb) usageSnapshot = { remainingSeconds: (hb as any).remainingSeconds ?? null, exhausted: Boolean((hb as any).exhausted) };
      } catch {
        /* metering must never block the learner */
      }
    }

    if (committed.fresh && committed.state) {
      publishShellCoview(row.learnerId, "updated", {
        id: sessionId, status: "IN_PROGRESS", subject: row.subject, tutorSku: row.tutorSku,
        stepIndex: committed.state.stepIndex, stars: committed.state.stars, masteryEst: committed.state.masteryEst,
      });
    }

    const freshShell = shellOf((await db.select({ sessionData: lessonSessions.sessionData }).from(lessonSessions).where(eq(lessonSessions.id, sessionId)).limit(1))[0] ?? { sessionData: null });
    // C17: a studio review names the durable verdict row it was recorded as
    // (the same id as `receipt.receiptId`), on the original and on a replay.
    const answered = committed.response;
    const workEvidence =
      answered.workEvidence?.studio && answered.receipt
        ? { ...answered.workEvidence, studio: { ...answered.workEvidence.studio, receiptId: answered.receipt.receiptId } }
        : answered.workEvidence;
    return { ...answered, ...(workEvidence ? { workEvidence } : {}), progress: freshShell ? progressFor(freshShell) : null, usage: committed.fresh ? usageSnapshot : answered.usage };
  });

  // ---- Support events -------------------------------------------------------
  app.post("/api/learning/lesson-shell/:sessionId/event", {
    schema: {
      tags: ["LessonShell"],
      operationId: "recordLessonShellEvent",
      summary: "Record a support-tool event (hint, break, read-aloud, chat, voice fallback)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = shellEventRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_event", issues: parsed.error.issues });
    const body = parsed.data;
    // teaching-runtime/v1: teaching events carry a typed payload; a wrong one
    // is refused before anything is read, and only the sanitized payload is
    // ever stored.
    let teachingPayload: Record<string, unknown> | null = null;
    if (isTeachingShellEventType(body.eventType)) {
      const checked = validateTeachingEvent(body.eventType, body.stepId ?? null, body.payload);
      if (!checked.ok) return reply.code(400).send({ error: "invalid_event", code: "invalid_teaching_payload", issues: checked.issues });
      teachingPayload = checked.payload;
    }

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    // C04: the transition is computed from the row RE-READ UNDER THE LOCK and
    // written in the same transaction, so an event the client's outbox
    // flushes while an answer commits can never carry a pre-answer copy of
    // the state over that committed attempt. The engagement row itself stays
    // best-effort, after the commit.
    const applied = await withLockedShell(db, sessionId, async (tx, locked, shellData) => {
      if (!locked || !shellData) return null;
      const now = new Date();
      let state = shellData.state;
      let supportText: string | null = null;
      let supportKind: string | null = null;

      // teaching-runtime/v1: the event row is written IN this transaction and
      // the ledger moves only when that row is new, so an outbox replay of the
      // same clientEventId never double-counts help or rewinds the cursor.
      if (teachingPayload && isTeachingShellEventType(body.eventType)) {
        const stepId = body.stepId ?? null;
        const step = stepId ? shellData.lesson.steps.find((s) => s.id === stepId) : null;
        if (stepId && !step) return { refused: "unknown_step" as const };
        if (body.eventType === "speak_model_revealed" && step?.kind !== "speak") return { refused: "not_a_speak_step" as const };
        const inserted = await tx
          .insert(lessonShellEvents)
          .values({
            lessonSessionId: sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: shellData.tutorSlug,
            eventType: body.eventType, stepId, payload: teachingPayload, clientEventId: body.clientEventId,
          })
          .onConflictDoNothing()
          .returning({ id: lessonShellEvents.id });
        if (inserted.length === 0) return { replayed: true as const, state, tutorSlug: shellData.tutorSlug };
        // A cursor is saved against the segment it was taken in. A client
        // that does not send the segment id gets the served step's own, so
        // the cursor can later be matched to its studio and dropped if the
        // studio on that step changes.
        const ledgerPayload =
          body.eventType === "teaching_cursor" && !teachingPayload.segmentId && step?.teaching?.segmentId
            ? { ...teachingPayload, segmentId: step.teaching.segmentId }
            : teachingPayload;
        state = { ...state, teaching: applyTeachingEvent(teachingLedgerOf(state), body.eventType, stepId, ledgerPayload, now.toISOString()) };
        if (body.eventType === "speak_model_revealed" && step) {
          // Request 4: the example was shown, so an answer to this speak step
          // is modelled practice from now on (¼ "shown" credit, guided,
          // `answer_exposed_by_support`), across resumes, never independent.
          state = markItemExposed(state, step.id);
        }
        state = tickClock(state, now);
        await saveShell(tx, sessionId, locked, { ...shellData, state });
        return { state, supportText: null, supportKind: null, tutorSlug: shellData.tutorSlug, teachingLogged: true as const };
      }

      switch (body.eventType) {
        case "break_started":
          state = startBreak(state, now);
          break;
        case "break_ended":
          state = endBreak(state, now);
          break;
        case "hint_requested": {
          const step = shellData.lesson.steps[state.stepIndex];
          if (step) {
            const support = nextStuckSupport(step, state.hintLevel);
            supportText = support.text;
            supportKind = support.kind;
            if (support.nextHintLevel > state.hintLevel) state = recordHint(state, now, support.nextHintLevel);
            else state = tickClock(state, now);
            // BX07: show-me models THIS item's answer. Record the exposure in
            // the durable adaptive ledger (same write as a task-support
            // reveal) so the next correct tap is classified guided
            // (`answer_exposed_by_support`) and credited as supported, never
            // as independent work — across resumes and representations.
            if (support.kind === "show_me") {
              state = markItemExposed(state, step.id);
            }
          }
          break;
        }
        case "another_way_requested":
        case "explain_again_requested": {
          // C03 fix-3: the FIRST another-way on an item is served here from
          // the stored step (the wire step carries `hasAnotherWay` only) and
          // charged as one support rung — the same rule the stuck ladder
          // applies when it reaches the another-way rung — so the credit the
          // answer route computes rests on server-recorded hint levels.
          //
          // A06 (Child-Profile Adaptive Teaching pack): asking AGAIN, or
          // "explain again", used to repeat the same line / only tick the
          // clock. Both now run through the deterministic action policy and
          // return a DIFFERENT representation, recorded in the adaptive
          // ledger. This legacy route delivers it IN PLACE (a client that
          // cannot apply replacementSteps never has its step list changed
          // underneath it); the structural version is POST /adapt.
          const step = shellData.lesson.steps[state.stepIndex];
          if (!step) {
            state = tickClock(state, now);
            break;
          }
          const firstAnotherWay =
            body.eventType === "another_way_requested" && itemHistoryFor(state, step.id).representationsTried.length === 0;
          const { ctx } = adaptiveContextFor({ ...shellData, state }, step);
          const decision = decideAdaptiveAction({
            signal: body.eventType === "another_way_requested" ? "explain_another_way" : "explain_again",
            step: stepAffordancesFor(ctx),
            history: itemHistoryFor(state, step.id),
            prerequisiteAvailable: Boolean(ctx.prerequisite),
          });
          // Legacy first rung: the stored alternate or nothing at all.
          const usable = !firstAnotherWay || decision.action === "alternate_explanation";
          const composed = usable
            ? composeAdaptation(ctx, decision, { nextPlanVersion: adaptiveLedgerOf(state).planVersion + 1 })
            : null;
          const text = composed ? inPlaceTextOf(composed) : null;
          if (composed && text) {
            supportText = text;
            supportKind = decision.action === "alternate_explanation" ? "another_way" : decision.action;
            // Record the representation (history rotates; no steps change).
            state = applyAdaptation({
              lesson: shellData.lesson,
              state,
              step,
              decision,
              composed: { insertedSteps: [], supportText: text, returnStepId: step.id },
              requestId: body.clientEventId,
              at: now.toISOString(),
            }).state;
            state = decision.chargesHint ? recordHint(state, now, state.hintLevel + 1) : tickClock(state, now);
          } else {
            state = tickClock(state, now);
          }
          break;
        }
        case "read_aloud_requested": {
          // scored-lesson/v1: on a step whose read-aloud is directions only,
          // audio of the stimulus or of the choices reads the target for the
          // learner. The client says what it spoke (`payload.scope`); the
          // exposure is recorded in its own ledger and the answer is guided
          // practice (`target_read_aloud`). Spoken directions, and a client
          // that sends no scope (it speaks the step's read-aloud script,
          // which on such a step is the directions), change nothing.
          const step = body.stepId
            ? shellData.lesson.steps.find((s) => s.id === body.stepId)
            : shellData.lesson.steps[state.stepIndex];
          const scope = (body.payload as { scope?: unknown }).scope;
          if (step?.readAloudScope === "directions_only" && (scope === "stimulus" || scope === "choices")) {
            state = markItemAudioExposed(state, step.id);
          }
          state = tickClock(state, now);
          break;
        }
        case "voice_fallback_used":
        case "chat_message":
          state = tickClock(state, now);
          break;
        default:
          state = tickClock(state, now);
      }

      await saveShell(tx, sessionId, locked, { ...shellData, state });
      return { state, supportText, supportKind, tutorSlug: shellData.tutorSlug };
    });
    if (!applied) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    if ("refused" in applied) {
      return reply.code(409).send(
        applied.refused === "unknown_step"
          ? { error: "unknown_step", code: "unknown_step", message: "stepId is not a step of this lesson" }
          : { error: "not_a_speak_step", code: "not_a_speak_step", message: "speak_model_revealed is only valid on a speak step" },
      );
    }
    if ("replayed" in applied) {
      return { accepted: true, replayed: true, support: null, shellState: pickShellState(applied.state), ...teachingWireForClient(applied.state) };
    }
    const { state, supportText, supportKind } = applied;
    if (!("teachingLogged" in applied)) {
      await logShellEvent(db, {
        sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: applied.tutorSlug,
        eventType: body.eventType, stepId: body.stepId ?? null, clientEventId: body.clientEventId,
        payload: body.payload,
      });
    }

    return {
      accepted: true,
      support: supportText ? { kind: supportKind, text: supportText } : null,
      shellState: pickShellState(state),
      ...(teachingPayload ? teachingWireForClient(state) : {}),
    };
  });

  // ---- Adaptive actions (Child-Profile Adaptive Teaching pack A06/R4) ------
  // POST /api/learning/lesson-shell/:sessionId/adapt
  //   {signal, stepId, requestId, basePlanVersion, term?}
  // A learner signal (help control, input failure, timeout, "I'm ready")
  // resolves to ONE typed action through the deterministic policy; a
  // structural action changes the served lesson through the same
  // replacementSteps protocol the answer route uses, under a new plan
  // version. Versioned (stale base → 409 with the current version + cursor,
  // re-read, never overwrite), idempotent (a retried requestId replays the
  // stored revision), and every decision — including a refusal — is a
  // durable lesson_shell_plan_revisions row with its adult explanation.
  app.post("/api/learning/lesson-shell/:sessionId/adapt", {
    schema: {
      tags: ["LessonShell"],
      operationId: "adaptLessonShellStep",
      summary: "Apply the deterministic adaptive action for a learner signal (help control, input failure, timeout)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 500: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const raw = (request.body ?? {}) as {
      signal?: unknown; stepId?: unknown; requestId?: unknown; basePlanVersion?: unknown; term?: unknown; learnerStage?: { capabilities?: unknown };
    };
    const stageCapabilities = raw.learnerStage === undefined ? undefined : LearnerStageCapabilitiesSchema.safeParse(raw.learnerStage?.capabilities);
    if (stageCapabilities && !stageCapabilities.success) return reply.code(400).send({ error: "invalid_learner_stage_capabilities", code: "invalid_request" });
    const capabilities = stageCapabilities?.success ? stageCapabilities.data : undefined;
    if (!isClientAdaptSignal(raw.signal)) {
      return reply.code(400).send({ error: "invalid_signal", code: "invalid_signal", allowed: CLIENT_ADAPT_SIGNALS });
    }
    if (typeof raw.stepId !== "string" || !raw.stepId) {
      return reply.code(400).send({ error: "stepId is required", code: "invalid_request" });
    }
    if (!isValidAttemptKey(raw.requestId)) {
      return reply.code(400).send({ error: "invalid_request_id", code: "invalid_request_id", message: ATTEMPT_KEY_INVALID_MESSAGE });
    }
    if (typeof raw.basePlanVersion !== "number" || !Number.isInteger(raw.basePlanVersion) || raw.basePlanVersion < 0) {
      return reply.code(400).send({ error: "basePlanVersion must be a non-negative integer", code: "invalid_request" });
    }
    const signal = raw.signal;
    const stepId = raw.stepId;
    const requestId = raw.requestId as string;
    const basePlanVersion = raw.basePlanVersion;
    const term = typeof raw.term === "string" ? raw.term.slice(0, 80) : null;

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    type AdaptOutcome =
      | { kind: "reply"; status: 200 | 409; body: Record<string, unknown> }
      | { kind: "applied"; body: Record<string, unknown>; event: Record<string, unknown>; tutorSlug: string };
    let outcome: AdaptOutcome;
    try {
      outcome = await withLockedShell(db, sessionId, async (tx, locked, shellData): Promise<AdaptOutcome> => {
        if (!locked || !shellData) return { kind: "reply", status: 409, body: { error: "not_a_lesson_shell_session" } };
        const now = new Date();
        const ledger = adaptiveLedgerOf(shellData.state);

        // 1. Idempotent replay: this request already produced a decision.
        const [prior] = await tx
          .select()
          .from(lessonShellPlanRevisions)
          .where(and(eq(lessonShellPlanRevisions.sessionId, sessionId), eq(lessonShellPlanRevisions.requestId, requestId)))
          .limit(1);
        if (prior) {
          const inserted = new Set<string>(prior.insertedStepIds ?? []);
          const startIdx = shellData.lesson.steps.findIndex((s) => inserted.has(s.id));
          const decision = prior.decision as AdaptiveActionDecision & { supportText?: string | null; learnerStagePatch?: LearnerStageScaffoldResult };
          const target = shellData.lesson.steps.find((s) => s.id === prior.targetStepId);
          const learnerStagePatch = decision.learnerStagePatch ?? (target ? projectLearnerStageScaffold({
            sessionId, lesson: shellData.lesson, step: target, stepIndex: shellData.lesson.steps.indexOf(target),
            basePlanVersion: prior.basePlanVersion, planVersion: prior.newPlanVersion,
            locale: answerNumeralLocale(shellData.lesson, locked.qualityGateResult).answerLocale ?? "en",
            requestId: prior.requestId, revisionId: prior.id, action: prior.action, disposition: prior.disposition,
            supportText: decision.supportText, insertedSteps: shellData.lesson.steps.filter((s) => inserted.has(s.id)),
            accommodationRevision: shellData.governingProfileRevisionId, policyId: prior.policyVersion.replace("/", ":"),
            exposesAnswer: prior.exposesAnswer, parentConcept: shellData.concept?.conceptId, capabilities,
            requiredSupportUnmet: shellData.supportLedger?.readiness.status === "blocked_recoverable" || !!shellData.supportLedger?.activeBarriers.length,
          }) : { kind: "support-unavailable", reason: "stale", practiceOnly: false });
          return {
            kind: "reply",
            status: 200,
            body: {
              accepted: prior.disposition !== "refused",
              replayed: true,
              revision: revisionBody(prior),
              learnerStagePatch,
              support: decision.supportText ? { kind: prior.action, text: decision.supportText } : null,
              replacementSteps:
                prior.disposition === "inserted" && startIdx >= 0
                  ? learnerProjectors(isSessionExperienceV2(shellData)).steps(
                      await withholdWholeLearnerStepListResolved(
                        tx,
                        shellData.lesson.steps.slice(startIdx),
                        await wholeLearnerServePolicy(tx, { tenantId: access.tenantId, learnerId: row.learnerId }),
                        { locale: wholeLearnerSessionLocale(shellData.lesson, locked.qualityGateResult) },
                      ),
                      shellData.renderProfile,
                    )
                  : null,
              learnerMessage: decision.learnerMessage,
              planVersion: ledger.planVersion,
              shellState: pickShellState(shellData.state),
            },
          };
        }

        // 2. Cursor + version validation: re-read rather than overwrite.
        const step = shellData.lesson.steps[shellData.state.stepIndex];
        if (shellData.state.completedAt || !step) {
          return { kind: "reply", status: 409, body: { error: "lesson_completed", code: "lesson_completed", planVersion: ledger.planVersion } };
        }
        if (basePlanVersion !== ledger.planVersion) {
          return {
            kind: "reply",
            status: 409,
            body: { error: "plan_version_conflict", code: "plan_version_conflict", retryable: true, currentPlanVersion: ledger.planVersion, cursorStepId: step.id },
          };
        }
        if (step.id !== stepId) {
          return {
            kind: "reply",
            status: 409,
            body: { error: "stale_cursor", code: "stale_cursor", retryable: true, cursorStepId: step.id, currentPlanVersion: ledger.planVersion },
          };
        }

        // 3. Decide (pure policy) and compose (authored/reviewed material only).
        const { ctx } = adaptiveContextFor(shellData, step);
        const decision = decideAdaptiveAction({
          signal,
          term,
          step: stepAffordancesFor(ctx),
          history: itemHistoryFor(shellData.state, step.id),
          prerequisiteAvailable: Boolean(ctx.prerequisite),
        });
        const composedRaw = composeAdaptation(ctx, decision, { nextPlanVersion: ledger.planVersion + 1, term });
        const adaptShuffleSeed = insertedStepShuffleSeed(shellData, row.learnerId, sessionId);
        const composed = composedRaw && adaptShuffleSeed
          ? { ...composedRaw, insertedSteps: shuffleInsertedSteps(composedRaw.insertedSteps, adaptShuffleSeed, shellData.lesson) }
          : composedRaw;

        let lesson = shellData.lesson;
        let state = shellData.state;
        let remaining: Step[] | null = null;
        let disposition: "inserted" | "in_place" | "refused" = "refused";
        let supportText: string | null = null;
        let newPlanVersion = ledger.planVersion;
        if (composed) {
          const applied = applyAdaptation({ lesson, state, step, decision, composed, requestId, at: now.toISOString() });
          lesson = applied.lesson;
          state = applied.state;
          remaining = applied.remaining;
          newPlanVersion = applied.planVersion;
          disposition = applied.structural ? "inserted" : "in_place";
          supportText = composed.supportText;
        }
        // Clock + support accounting: instructional support charges one rung
        // of the hint ladder (the credit the answer route computes rests on
        // it); access never does; a break opens the break timer.
        if (disposition !== "refused" && decision.chargesHint) state = recordHint(state, now, state.hintLevel + 1);
        else if (decision.action === "pause") state = startBreak(state, now);
        else state = tickClock(state, now);

        await saveShell(tx, sessionId, locked, { ...shellData, lesson, state });
        const insertedStepIds = composed?.insertedSteps.map((s) => s.id) ?? [];
        const reason = revisionReasonFor(decision);
        const revisionId = randomUUID();
        const learnerStagePatch = projectLearnerStageScaffold({
          sessionId, lesson: shellData.lesson, step, stepIndex: shellData.state.stepIndex,
          basePlanVersion, planVersion: newPlanVersion,
          locale: answerNumeralLocale(shellData.lesson, locked.qualityGateResult).answerLocale ?? "en",
          requestId, revisionId, action: decision.action, disposition, supportText,
          insertedSteps: composed?.insertedSteps, accommodationRevision: shellData.governingProfileRevisionId,
          policyId: decision.policyVersion.replace("/", ":"), exposesAnswer: decision.exposesAnswer,
          parentConcept: shellData.concept?.conceptId, capabilities,
          requiredSupportUnmet: shellData.supportLedger?.readiness.status === "blocked_recoverable" || !!shellData.supportLedger?.activeBarriers.length,
        });
        const [revisionRow] = await tx
          .insert(lessonShellPlanRevisions)
          .values({
            id: revisionId,
            tenantId: access.tenantId,
            learnerId: row.learnerId,
            sessionId,
            requestId,
            basePlanVersion,
            newPlanVersion,
            disposition,
            signal,
            action: decision.action,
            reason,
            supportClass: decision.supportClass,
            evidenceEffect: decision.evidenceEffect,
            exposesAnswer: decision.exposesAnswer,
            targetStepId: step.id,
            insertedStepIds,
            cursorStepId: insertedStepIds[0] ?? step.id,
            returnStepId: composed?.returnStepId ?? step.id,
            policyVersion: decision.policyVersion,
            decision: { ...decision, supportText, learnerStagePatch, refusalReason: composed ? null : "material_unavailable" },
            contractDigest: shellData.instructionContractDigest ?? null,
          })
          .returning();
        const body = {
          accepted: disposition !== "refused",
          replayed: false,
          revision: revisionBody(revisionRow),
          learnerStagePatch,
          support: supportText ? { kind: decision.action, text: supportText } : null,
          replacementSteps: remaining
            ? learnerProjectors(isSessionExperienceV2(shellData)).steps(
                await withholdWholeLearnerStepListResolved(
                  tx,
                  remaining,
                  await wholeLearnerServePolicy(tx, { tenantId: access.tenantId, learnerId: row.learnerId }),
                  { locale: wholeLearnerSessionLocale(shellData.lesson, locked.qualityGateResult) },
                ),
                shellData.renderProfile,
              )
            : null,
          learnerMessage: disposition === "refused" ? "Let's keep going — I'll find another way in a moment." : decision.learnerMessage,
          // What the client may offer next (honest, from the decision).
          nextActions:
            decision.action === "response_mode_change"
              ? { responseMethods: stepAffordancesFor(ctx).alternateResponseMethods }
              : decision.action === "adult_help"
                ? { options: ["pause", "ask_adult"] }
                : null,
          planVersion: newPlanVersion,
          shellState: pickShellState(state),
        };
        return {
          kind: "applied",
          body,
          tutorSlug: shellData.tutorSlug,
          event: {
            signal,
            action: decision.action,
            disposition,
            supportClass: decision.supportClass,
            evidenceEffect: decision.evidenceEffect,
            exposesAnswer: decision.exposesAnswer,
            basePlanVersion,
            newPlanVersion,
            reasonCodes: decision.reasonCodes,
            policyVersion: decision.policyVersion,
          },
        };
      });
    } catch (err) {
      if (isUniqueViolationError(err)) {
        // A concurrent request took this request id or plan version first.
        return reply.code(409).send({ error: "plan_version_conflict", code: "plan_version_conflict", retryable: true });
      }
      learningRouteLog.logger.error({ event: "lesson_shell.adapt_failed", sessionId, err }, "adaptive action commit failed; nothing was saved");
      return reply.code(500).send({ error: "adapt_not_saved", retryable: true, requestId });
    }
    if (outcome.kind === "reply") return reply.code(outcome.status as 200 | 409).send(outcome.body);
    await logShellEvent(db, {
      sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: outcome.tutorSlug,
      eventType: "adaptive_action_applied", stepId, clientEventId: requestId, payload: outcome.event,
    });
    return outcome.body;
  });

  // ---- task-support@v1: classified supports -------------------------------
  // POST /api/learning/lesson-shell/:sessionId/task-support
  //   {stepId, supportId, requestId, binding:{itemKey,itemVersion,planVersion}}
  // Serves ONE authored support for the current task-support step. The
  // server classifies it from the item's server-held definition
  // (accommodation | strategy_prompt | linguistic_cue | partial_model |
  // complete_model | answer_reveal), records it in the durable ledger the
  // answer route derives per-dimension independence from, and charges one
  // hint rung for instructional help (access never). Idempotent on
  // requestId: a retry returns the same content without a second charge.
  app.post("/api/learning/lesson-shell/:sessionId/task-support", {
    schema: {
      tags: ["LessonShell"],
      operationId: "serveLessonShellTaskSupport",
      summary: "Serve a classified task-understanding / expression support (task-support@v1)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 500: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = taskSupportRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_task_support_request", issues: parsed.error.issues });
    const body = parsed.data;
    if (!isValidAttemptKey(body.requestId)) return reply.code(400).send({ error: "invalid_request_id", message: ATTEMPT_KEY_INVALID_MESSAGE });
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    type Out = { status: 200 | 404 | 409; body: Record<string, unknown> };
    let out: Out;
    try {
      out = await withLockedShell(db, sessionId, async (tx, locked, shellData): Promise<Out> => {
        if (!locked || !shellData) return { status: 409, body: { error: "not_a_lesson_shell_session" } };
        const now = new Date();
        const state = shellData.state;
        const step = shellData.lesson.steps[state.stepIndex];
        const planVersion = adaptiveLedgerOf(state).planVersion;
        if (state.completedAt || !step) return { status: 409, body: { error: "lesson_completed" } };
        if (step.id !== body.stepId) return { status: 409, body: { error: "stale_cursor", retryable: true, cursorStepId: step.id, currentPlanVersion: planVersion } };
        const schema = taskSchemaOf(step);
        if (!schema) return { status: 409, body: { error: "not_a_task_support_step", stepId: step.id } };
        const ref = step.domainTask!.itemRef!;
        if (body.binding.itemKey !== ref.itemKey || body.binding.itemVersion !== ref.version || body.binding.planVersion !== planVersion) {
          return { status: 409, body: { error: "stale_task_binding", retryable: false, current: { itemKey: ref.itemKey, itemVersion: ref.version, planVersion } } };
        }
        const item = await loadDomainItem(tx, ref.itemKey, ref.version);
        const key = TASK_SUPPORT_KEY_SCHEMAS[schema].safeParse(item?.answerKey);
        const payload = TASK_SUPPORT_PAYLOAD_SCHEMAS[schema].safeParse(item?.payload);
        if (!key.success || !payload.success) return { status: 409, body: { error: "content_unavailable", retryable: true } };
        const support = key.data.supports.find((s) => s.id === body.supportId);
        if (!support) return { status: 404, body: { error: "support_unknown", supportId: body.supportId } };
        if (support.category === "read_aloud" && payload.data.readAloud === "not_permitted") {
          return { status: 409, body: { error: "support_not_permitted", supportId: support.id } };
        }
        const effect = ASSISTANCE_EFFECTS[support.assistanceKind];
        const presentation =
          support.presentationId && payload.data.family === "word_problem"
            ? (payload.data as { presentations: Array<{ id: string; kind: string; text: string }> }).presentations.find((p) => p.id === support.presentationId) ?? null
            : null;
        const wire = {
          support: { id: support.id, category: support.category, content: support.content, presentation },
          assistance: { kind: support.assistanceKind, supportClass: effect.supportClass, evidenceEffect: effect.evidenceEffect, affects: support.affects, exposesAnswer: effect.exposesAnswer },
          planVersion,
        };
        const already = (taskLedgerOf(state).assistance[step.id] ?? []).find((r) => r.requestId === body.requestId);
        if (already) {
          if (already.supportId !== support.id) return { status: 409, body: { error: ANSWER_KEY_REUSED, requestId: body.requestId } };
          return { status: 200, body: { accepted: true, replayed: true, ...wire, shellState: pickShellState(state) } };
        }
        const record: AssistanceRecord = {
          requestId: body.requestId,
          supportId: support.id,
          category: support.category,
          kind: support.assistanceKind,
          affects: support.affects,
          planVersion,
          at: now.toISOString(),
          source: "task_support",
        };
        let next = withAssistanceRecord(state, step.id, record);
        // Instructional help charges one rung (credit-rule parity with /adapt);
        // access never does. A complete model or reveal exposes the item in
        // the adaptive ledger too, so no later policy treats it as fresh.
        next = support.assistanceKind === "accommodation" ? tickClock(next, now) : recordHint(next, now, next.hintLevel + 1);
        if (effect.exposesAnswer) {
          next = markItemExposed(next, step.id);
        }
        await saveShell(tx, sessionId, locked, { ...shellData, state: next });
        await recordShellEventStrict(tx, {
          sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: shellData.tutorSlug,
          eventType: "task_support_served", stepId: step.id, clientEventId: body.requestId,
          payload: { supportId: support.id, category: support.category, kind: support.assistanceKind, affects: support.affects, planVersion, exposesAnswer: effect.exposesAnswer },
        });
        return { status: 200, body: { accepted: true, replayed: false, ...wire, shellState: pickShellState(next) } };
      });
    } catch (err) {
      if (err instanceof ShellEventCollision) {
        return reply.code(409).send({ error: ANSWER_KEY_COLLISION, retryable: false, requestId: body.requestId });
      }
      learningRouteLog.logger.error({ event: "task_support.serve_failed", sessionId, err }, "task-support serve failed; nothing was recorded");
      return reply.code(500).send({ error: "task_support_not_saved", retryable: true, requestId: body.requestId });
    }
    return reply.code(out.status).send(out.body);
  });

  // ---- task-support@v1 + learner-work/v1: drafts (partial work) -------------
  // PUT /api/learning/lesson-shell/:sessionId/task-draft
  //   {stepId, binding, baseRevision, stage, draft, work?}
  // Saves partial workspace state (a learner's stage work, an unsent
  // sentence) in the session row. Drafts are NEVER scored. Optimistic
  // concurrency on `baseRevision`: a stale writer gets 409 draft_conflict
  // with the stored draft and never overwrites it; a retried save of the
  // same content is a replay. A draft for another step, item version or
  // plan revision is refused (409), so late work can't land on current work.
  //
  // learner-work/v1: `work` carries the learner's typed steps, edits,
  // structured placements, ink / voice / photo-derived work by artifact
  // reference, and the confirmed source stimulus in its own field. With it,
  // any current step can hold a draft (a step without a task-support
  // workspace takes `work` and an empty `draft`). Every artifact reference
  // is authorized against the store that owns it before the record is
  // written; one refused reference refuses the whole save. The response
  // carries a `draft` (or `conflict`) receipt.
  app.put("/api/learning/lesson-shell/:sessionId/task-draft", {
    schema: {
      tags: ["LessonShell"],
      operationId: "saveLessonShellTaskDraft",
      summary: "Save partial work on the current step (never scored)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 413: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = taskDraftRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_task_draft", issues: parsed.error.issues });
    const body = parsed.data;
    if (Buffer.byteLength(JSON.stringify(body.draft), "utf8") > TASK_DRAFT_MAX_BYTES) {
      return reply.code(413).send({ error: "draft_too_large", maxBytes: TASK_DRAFT_MAX_BYTES });
    }
    if (body.work && Buffer.byteLength(JSON.stringify(body.work), "utf8") > LEARNER_WORK_MAX_BYTES) {
      return reply.code(413).send({ error: "work_too_large", maxBytes: LEARNER_WORK_MAX_BYTES });
    }
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    const out = await withLockedShell(db, sessionId, async (tx, locked, shellData): Promise<{ status: 200 | 400 | 403 | 409 | 413 | 503; body: Record<string, unknown> }> => {
      if (!locked || !shellData) return { status: 409, body: { error: "not_a_lesson_shell_session" } };
      const state = shellData.state;
      const step = shellData.lesson.steps[state.stepIndex];
      if (state.completedAt || !step) return { status: 409, body: { error: "lesson_completed" } };
      if (step.id !== body.stepId) return { status: 409, body: { error: "stale_cursor", retryable: false, cursorStepId: step.id } };
      // aivo.studio-response.v1 (C17): a studio draft is checked against the
      // step's served task and saved as the learner-work/v1 envelope it maps
      // to. Same store, same revisions, same receipt as any other draft.
      if (body.studio) {
        if (body.work) return { status: 400, body: { error: "invalid_task_draft", issues: [{ path: ["studio"], message: "send studio or work, not both" }] } };
        const refused = studioRequestRefusal(step, body.studio, { learner: access.relationship === "self" });
        if (refused) return { status: refused.status, body: refused.body };
        body.work = studioWorkFor(step, body.studio.response, body.studio.inputMode);
        if (Buffer.byteLength(JSON.stringify(body.work), "utf8") > LEARNER_WORK_MAX_BYTES) {
          return { status: 413, body: { error: "work_too_large", maxBytes: LEARNER_WORK_MAX_BYTES } };
        }
      }
      const schema = taskSchemaOf(step);
      // CR-A: what this step's draft may hold. A task-support step keeps its
      // workspace state; any other banked domain step (ATL-MAP, SAGE-COMP,
      // SAGE-WRI, PIXEL-CODE, …) holds the learner's partial response as a
      // plain `draft`; a step with no banked item holds a draft only as
      // `work`; a whole-learner step holds none.
      const surface = learnerDraftSurfaceOf(step);
      const gate = learnerWorkStepGate(step);
      if (gate && (surface === "none" || body.work)) return { status: 409, body: gate.body };
      if (surface === "work_only" && !body.work) return { status: 409, body: { error: "not_a_task_support_step", stepId: step.id } };
      // C16: an observation on a studio practice try is an adult's record. A learner's own token cannot save one.
      const observationGate = studioPracticeDraftGate(step, body.work, access.relationship === "self" ? "learner" : "adult");
      if (observationGate) return { status: observationGate.status as 403, body: observationGate.body };
      const workCtx = learnerWorkContext({ sessionId, tenantId: access.tenantId, learnerId: row.learnerId, step, state });
      const staleBinding = checkLearnerWorkBinding(workCtx, body.binding);
      if (staleBinding) return { status: 409, body: staleBinding.body };
      if (schema) {
        const shape = (TASK_SUPPORT_RESPONSE_SCHEMAS[schema] as unknown as { partial: () => { safeParse: (v: unknown) => { success: boolean; error?: { issues: unknown[] } } } }).partial().safeParse(body.draft);
        if (!shape.success) return { status: 400, body: { error: "invalid_task_response", issues: shape.error?.issues ?? [] } };
      } else if (surface === "banked_domain") {
        // The learner's own partial response, never the task's served starter.
        const refused = await checkBankedDomainDraft(tx, step, body.draft, body.work);
        if (refused) return { status: 409, body: refused.body };
      } else if (Object.keys(body.draft).length > 0) {
        return { status: 400, body: { error: "invalid_task_draft", issues: [{ path: ["draft"], message: "draft holds task-support workspace state; this step takes work" }] } };
      }
      const now = new Date();
      const saved = await saveLearnerWorkDraft(tx, workCtx, {
        stored: taskLedgerOf(state).drafts[step.id],
        baseRevision: body.baseRevision,
        stage: body.stage,
        draft: body.draft,
        work: body.work,
        confirmedBy: access.relationship === "self" ? "learner" : "adult",
        speechClient: defaultSpeechEvalClient(),
        now,
      });
      if (saved.record) {
        await saveShell(tx, sessionId, locked, { ...shellData, state: withDraft(tickClock(state, now), step.id, saved.record) });
        if (saved.record.work) {
          learningRouteLog.logger.info(
            { event: "learner_work.saved", ...learnerWorkLogFields(workCtx, saved.record, "draft"), ...(body.studio ? studioLogFields(step, body.studio) : {}) },
            "learner work saved as a draft (ids, revision and shape only, no learner text)",
          );
        }
      }
      // C17: a studio writer refused as stale gets the newer draft back as
      // the studio response it was saved from, beside the stored record.
      if (body.studio && saved.status === 409) {
        const newer = studioDraftWire(step, (saved.body as { current?: TaskDraftRecord | null }).current ?? null);
        if (newer) return { status: saved.status, body: { ...saved.body, studio: newer } };
      }
      return { status: saved.status, body: saved.body };
    });
    return reply.code(out.status).send(out.body);
  });

  // ---- learner-work/v1: one step's work, original and revised ---------------
  // GET /api/learning/lesson-shell/:sessionId/task-work?stepId=
  // The saved record, its receipt, and every submission of the step with the
  // work that was submitted, oldest first. Same readers as the session read,
  // which already returns the saved draft.
  app.get("/api/learning/lesson-shell/:sessionId/task-work", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getLessonShellTaskWork",
      summary: "Read one step's saved and submitted work with its receipts",
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const stepId = (request.query as { stepId?: unknown } | null)?.stepId;
    if (typeof stepId !== "string" || stepId.length === 0 || stepId.length > 200) {
      return reply.code(400).send({ error: "invalid_step", code: "invalid_step" });
    }
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "read");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    const shellData = shellOf(row);
    if (!shellData) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    if (!shellData.lesson.steps.some((s) => s.id === stepId)) return reply.code(404).send({ error: "unknown_step", stepId });
    return learnerWorkHistory(db, {
      sessionId,
      tenantId: access.tenantId,
      learnerId: row.learnerId,
      lesson: shellData.lesson,
      state: shellData.state,
      stepId,
    });
  });

  // ---- Response method (D1) -------------------------------------------------
  // How the learner answers is THEIR choice, for this session: adding or
  // switching a method is always allowed and nothing about the lesson, the
  // objective or the scoring changes with it. The value is durable shell
  // state so a resumed session comes back the way they left it, and the
  // change is logged like every other support event.
  app.post("/api/learning/lesson-shell/:sessionId/response-method", {
    schema: setLessonShellResponseMethodSchema,
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const rawBody = (request.body ?? {}) as { method?: unknown; clientEventId?: unknown };
    const method = rawBody.method;
    if (typeof method !== "string" || !(RESPONSE_METHODS as readonly string[]).includes(method)) {
      return reply.code(400).send({
        error: "invalid_response_method",
        code: "invalid_response_method",
        allowed: RESPONSE_METHODS,
      });
    }
    // C04: this client key lands in the SAME (session, client_event_id)
    // namespace as every answer receipt row, so the attempt-key rule the
    // answer and event routes enforce applies here too — `:` is reserved
    // for the runtime's `<attemptKey>:verdict|scaffold|stage|adjust` rows.
    // The route schema refuses it at the wire; this keeps the rule even if
    // the schema is ever loosened. Nothing is read or written past here.
    if (rawBody.clientEventId != null && !isValidAttemptKey(rawBody.clientEventId)) {
      return reply.code(400).send({ error: "invalid_event", code: "invalid_event", message: ATTEMPT_KEY_INVALID_MESSAGE });
    }

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    const next = method as ResponseMethod;
    // C04: computed from the locked row, written in the same transaction
    // (see withLockedShell) — never a stale copy over a concurrent answer.
    const changed = await withLockedShell(db, sessionId, async (tx, locked, shellData) => {
      if (!locked || !shellData) return null;
      const now = new Date();
      const from = shellData.state.responseMethod ?? null;
      const nextState: LessonShellState = { ...tickClock(shellData.state, now), responseMethod: next };
      await saveShell(tx, sessionId, locked, { ...shellData, state: nextState });
      return { from, tutorSlug: shellData.tutorSlug };
    });
    if (!changed) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    await logShellEvent(db, {
      sessionId,
      tenantId: access.tenantId,
      learnerId: row.learnerId,
      tutorSlug: changed.tutorSlug,
      eventType: "response_method_changed",
      clientEventId: typeof rawBody.clientEventId === "string" ? rawBody.clientEventId : null,
      payload: { from: changed.from, to: next },
    });
    return { accepted: true, method: next };
  });

  // ---- Pause / resume / abandon ---------------------------------------------
  app.post("/api/learning/lesson-shell/:sessionId/pause", { schema: { tags: ["LessonShell"], operationId: "pauseLessonShellSession", summary: "Save a resumable partial session (7-day window)", response: { 200: LOOSE, 404: LOOSE, 409: LOOSE } } }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!shellOf(row)) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    // C04: paused from the locked row, in one transaction — an answer that
    // commits meanwhile is exactly what the saved (resumable) session keeps.
    const paused = await withLockedShell(db, sessionId, async (tx, locked, shellData) => {
      if (!locked || !shellData) return null;
      const state = pauseForExit(shellData.state, new Date());
      await saveShell(tx, sessionId, locked, { ...shellData, state });
      return { state, tutorSlug: shellData.tutorSlug };
    });
    if (!paused) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    const { state } = paused;
    await logShellEvent(db, {
      sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: paused.tutorSlug,
      eventType: "lesson_paused", payload: { stepIndex: state.stepIndex },
    });
    return { accepted: true, resumableUntil: new Date(Date.parse(state.startedAt) + 7 * 24 * 60 * 60 * 1000).toISOString() };
  });

  app.post("/api/learning/lesson-shell/:sessionId/abandon", { schema: { tags: ["LessonShell"], operationId: "abandonLessonShellSession", summary: "Archive a partial session", response: { 200: LOOSE, 404: LOOSE, 409: LOOSE } } }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    await db.update(lessonSessions).set({ status: "ABANDONED" }).where(eq(lessonSessions.id, sessionId));
    const shellData = shellOf(row);
    await logShellEvent(db, {
      sessionId, tenantId: access.tenantId, learnerId: row.learnerId,
      tutorSlug: shellData?.tutorSlug ?? "unknown",
      eventType: "lesson_abandoned", payload: {},
    });
    return { accepted: true };
  });

  // ---- Personalized Lesson Explainer (ADR 0017) -----------------------------
  // Engagement-only surfaces: nothing here can reach the step machine,
  // scoring ladder, mastery, stars or confidence — the explainer is not a
  // Step and these routes only read/write the explainer's own tables.
  app.get("/api/learning/lesson-shell/:sessionId/explainer", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getLessonShellExplainer",
      summary: "Fetch the session's pre-lesson explainer descriptor (absent = feature off)",
      response: { 200: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId);
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    if (!(await lessonExplainersEnabledForTenant(db, access.tenantId))) return { explainer: null };
    const shellData = shellOf(row);
    try {
      if (shellData && (row.contentSource === "generated" || row.contentSource === "generated_reviewed")) {
        const locale = shellData.contentLocale ?? (await resolveServedShellOverviewCell(db, row))?.locale;
        if (generatedExplainerLanguageUnsupported(locale)) {
          return { explainer: null, explainerUnavailableReason: "language_unsupported" };
        }
      }
      const explainer = await readWelcomeExplainer(db, {
        lessonSessionId: sessionId,
        tenantId: access.tenantId,
        learnerId: row.learnerId,
        visualsFirst: Boolean(shellData?.renderProfile?.visualsFirst),
        pacingSupport: shellData?.adaptation.pacing === "slow" || Boolean(shellData?.renderProfile?.chunking),
      });
      return { explainer };
    } catch (err) {
      learningRouteLog.logger.warn({ event: "lesson_explainer.fetch_failed", err }, "explainer fetch failed (non-fatal)");
      return { explainer: null };
    }
  });

  app.post("/api/learning/lesson-shell/:sessionId/explainer/events", {
    schema: {
      tags: ["LessonShell"],
      operationId: "recordLessonShellExplainerEvent",
      summary: "Append one idempotent explainer engagement event (never learning evidence)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = explainerEventRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_explainer_event", issues: parsed.error.issues });
    }
    const body = parsed.data;
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }

    const payload = body.payload as Record<string, unknown>;
    const positionBucket = typeof payload.positionBucket === "number" ? payload.positionBucket : null;
    const eventArgs = {
      lessonSessionId: sessionId,
      tenantId: access.tenantId,
      learnerId: row.learnerId,
      explainerId: body.explainerId,
      eventType: body.eventType,
      payload,
      clientEventId: body.clientEventId,
      positionMs: positionBucket != null ? positionBucket * 1000 : null,
      surface: typeof payload.surface === "string" ? payload.surface : null,
    };
    // The quick preview's own assignment first; then an expanded / recap /
    // reteach explanation bound to this session (its own ledger).
    const result =
      (await recordExplainerEvent(db, { ...eventArgs, log: learningRouteLog.logger })) ??
      (await recordExpandedExplanationEvent(db, eventArgs));
    if (!result) {
      // No assignment, or the event references an asset not assigned to
      // this session — reject rather than silently re-point.
      return reply.code(409).send({ error: "explainer_not_assigned" });
    }
    return {
      accepted: result.accepted,
      duplicate: result.duplicate,
      ledgerAdvanced: result.ledgerAdvanced,
      playback: result.playback,
    };
  });

  // ---- Complete ---------------------------------------------------------------
  app.post("/api/learning/lesson-shell/:sessionId/complete", {
    schema: {
      tags: ["LessonShell"],
      operationId: "completeLessonShellSession",
      summary: "Close the lesson: reconcile usage, roll mastery into brain/gradebook/BKT, persist the session summary",
      body: LOOSE,
      response: {
        200: {
          ...LOOSE,
          required: ["learnerRecognition"],
          properties: {
            learnerRecognition: learnerRecognitionResponseSchema,
            learnerRecognitionV2: learnerRecognitionV2ResponseSchema,
          },
        },
        400: LOOSE,
        404: LOOSE,
        409: LOOSE,
        500: LOOSE,
        503: LOOSE,
      },
    },
    // P04: ANY exception the handler throws outside the claim's own catch
    // (a read, the summary build, a post-claim step) answers the same typed,
    // leak-free body as an aborted claim — with the stage it happened in —
    // instead of Fastify's default body carrying the raw error message.
    errorHandler: (error, request, reply) => {
      const status = (error as { statusCode?: number }).statusCode;
      if (typeof status === "number" && status >= 400 && status < 500) {
        // A malformed request (body parse / validation) stays a 400-class
        // refusal, never a "completion not saved".
        return reply.code(400).send({ error: (error as { code?: string }).code ?? "bad_request" });
      }
      const { sessionId } = (request.params ?? {}) as { sessionId?: string };
      const correlationId = String((request as { requestId?: string }).requestId ?? request.id);
      const diagnostic = sanitizeDbFailure(error);
      const stage = completionStage((request as { p04CompletionStage?: unknown }).p04CompletionStage);
      recordCompletionFailure({ sessionId: String(sessionId ?? ""), correlationId, diagnostic, stage });
      return reply
        .code(500)
        .send(completionNotSavedBody({ sessionId: String(sessionId ?? ""), correlationId, diagnostic, stage }));
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    // P04: which effect is running — reported by any failure (closed
    // vocabulary of operation names, never values).
    const stageHolder = request as unknown as { p04CompletionStage?: CompletionStage };
    const at = (stage: CompletionStage) => {
      stageHolder.p04CompletionStage = stage;
    };
    at("load_session");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    const shellData = shellOf(row);
    if (!shellData) return reply.code(409).send({ error: "not_a_lesson_shell_session" });

    const authLookup = await lookupGoverningProfile(db, { tenantId: access.tenantId, learnerId: row.learnerId });
    if (authLookup.status === "authority_withdrawn") {
      return reply.code(409).send({
        error: "authority_withdrawn",
        code: "authority_withdrawn",
        reason: authLookup.reason,
      });
    }
    if (authLookup.status === "temporarily_unavailable") {
      return reply.code(503).send({
        error: "profile_temporarily_unavailable",
        code: "profile_temporarily_unavailable",
        retryable: true,
      });
    }

    at("build_summary");
    const alreadyCompleted = row.status === "COMPLETED";
    let holidayCompletion: { itemId: string; itemStatus: string | null; committed: boolean } | null = null;
    /** BX04: the engagement award echoed on the response (null = pending delivery). */
    let lessonRewards: Record<string, unknown> | null = null;
    let echoRecognitionGrant: unknown;
    const now = new Date();
    const state = tickClock(shellData.state.completedAt ? shellData.state : { ...shellData.state, completedAt: now.toISOString() }, now);

    const [learnerRow] = await db
      .select({
        name: learners.name,
        gradeLevel: learners.gradeLevel,
        curriculumAlignment: learners.curriculumAlignment,
      })
      .from(learners)
      .where(eq(learners.id, row.learnerId));

    const shellDef = getTutorShell(shellData.mode === "homework" ? "homework" : shellData.tutorSlug)!;
    const identityShell = shellData.mode === "homework"
      ? { ...shellDef, name: getTutorShell(shellData.tutorSlug)!.name, slug: shellData.tutorSlug }
      : shellDef;
    const summary = buildSessionSummary({
      learnerId: row.learnerId,
      learnerName: learnerRow?.name ?? "Learner",
      shell: identityShell as never,
      lesson: shellData.lesson,
      state,
      renderProfile: shellData.renderProfile,
      now,
      completed: true,
      // Spec 4 provenance: the exact template this session was composed from.
      templateId: shellData.templateId,
    });

    // Spec 4: agent provenance fold — ONLY when this lesson run really had a
    // tutor-agent session (tutor-svc writes decision traces to the shared DB
    // in this topology; the agent session records the lesson run it served).
    // Best effort and strictly derived: no traces → the fields stay absent
    // and the adult UI renders nothing. Never a placeholder.
    try {
      const { tutorSessions, tutorDecisionTraces } = await import("@aivo/db");
      const [agentSession] = await db
        .select({ id: tutorSessions.id })
        .from(tutorSessions)
        .where(and(
          eq(tutorSessions.sessionType, "agent_lesson"),
          eq(tutorSessions.learnerId, row.learnerId),
          sql`${tutorSessions.agentState}->>'lessonRunId' = ${sessionId}`,
        ))
        .orderBy(desc(tutorSessions.startedAt))
        .limit(1);
      if (agentSession) {
        const traces = (await db
          .select({
            rung: tutorDecisionTraces.rung,
            servingMode: tutorDecisionTraces.servingMode,
            profileVersion: tutorDecisionTraces.profileVersion,
          })
          .from(tutorDecisionTraces)
          .where(eq(tutorDecisionTraces.sessionId, agentSession.id))) as Array<{
          rung: string | null;
          servingMode: string | null;
          profileVersion: string | null;
        }>;
        if (traces.length > 0) {
          summary.agentActionCount = traces.length;
          summary.servedTier = mostDegradedAgentTier(traces);
          const profileVersion = traces.find((t) => t.profileVersion)?.profileVersion;
          if (profileVersion) summary.profileVersion = profileVersion;
        }
      }
    } catch (err) {
      learningRouteLog.logger.warn({ event: "lesson_shell.agent_provenance_fold_failed", err }, "agent provenance fold failed (non-fatal; fields stay absent)");
    }

    // Explainer context for adults (ADR 0017, design §23): attached iff the
    // session ever had an assignment — honest history, never a score, never
    // a blocker (best effort; the completion write proceeds regardless).
    try {
      const explainerRollup = await explainerAdultRollupForSession(db, sessionId);
      if (explainerRollup) {
        summary.explainerOffered = explainerRollup.explainerOffered;
        if (explainerRollup.explainerOutcome) summary.explainerOutcome = explainerRollup.explainerOutcome;
        summary.explainerSupports = explainerRollup.explainerSupports;
      }
    } catch (err) {
      learningRouteLog.logger.warn({ event: "lesson_explainer.rollup_failed", err }, "explainer summary rollup failed (non-fatal)");
    }

    const durationSeconds = Math.max(60, Math.round(state.activeMs / 1000));

    // F1 (lesson-shell): a session served under a content version that is
    // NOW quarantined completes as SAVED WORK — its graded/banked outcomes
    // are not forwarded as scoring evidence until the client revalidates
    // against the corrected version.
    const completionQuarantine =
      !alreadyCompleted
        ? (await activeQuarantinesFor(db, { contentVersion: servedContentVersion(shellData.lesson.steps as unknown[]) }))[0] ?? null
        : null;
    if (completionQuarantine) {
      learningRouteLog.logger.warn(
        { event: "lesson_shell.completion_content_quarantined", sessionId, incidentId: completionQuarantine.incidentId },
        "completion carries evidence against quarantined content; saved as work, not scored",
      );
    }

    if (!alreadyCompleted) {
      // 1. usage ledger reconcile (Free weekly pool). Stays OUTSIDE the
      // completion transaction: it has its own sweeper (sweepExpiredUsage)
      // and its own locking, so best-effort here is safe.
      at("usage_reconcile");
      try {
        await completeUsageForLessonSession(db, {
          lessonSessionId: sessionId,
          finalActiveSeconds: durationSeconds,
          expectedLearnerId: row.learnerId,
        });
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_shell.usage_complete_failed", err }, "usage reconcile failed (sweeper will catch up)");
      }

      // ---- Pure derivations + read-only queries, kept OUTSIDE the
      // transaction so the claim's row lock never spans them (F05).
      at("read_context");
      // C03 (A06 slice 2): progress evidence is INDEPENDENT evidence. A guided
      // pass — the item whose key the served explainer narrated — is excluded
      // from the fold on both sides, exactly as the web-local runtime does
      // (`foldShellMasteryIntoBrain`) and as the summary's solo/supported
      // split does; the guided count travels beside the support count.
      const evidence = splitIndependentEvidence(state.outcomes);
      const { graded, independent, correct } = evidence;
      const familyKey = familySubjectKey(row.subject);
      const subjectKey = canonicalSubjectKey(row.subject) ?? undefined;

      const {
        adaptiveNextActionDecisions,
        adaptivePolicyOutcomes,
        adaptiveExplainabilityEvents,
        adaptiveLessonPlans: adaptiveLessonPlansTable,
        learnerObservedStateCheckpoints,
      } = await import("@aivo/db");

      const [decision] = await db
        .select({
          id: adaptiveNextActionDecisions.id,
          sequencerVersion: adaptiveNextActionDecisions.sequencerVersion,
        })
        .from(adaptiveNextActionDecisions)
        .where(eq(adaptiveNextActionDecisions.lessonSessionId, sessionId))
        .orderBy(desc(adaptiveNextActionDecisions.decidedAt))
        .limit(1);

      // Recommendation signals (Phase 3, G1): one movement per DISTINCT
      // skill the learner actually worked (the upward rule needs >= 3
      // distinct skills), snapshot peers for the subject's other
      // known-strong skills, and the REAL placement profile — an empty
      // currentProfile made every upward/stretch trigger unreachable.
      const savedMastery = (shellData.adaptation?.masteryBySkill ?? {}) as Record<string, number>;
      // BX01: evidence is keyed on SKILL-GRAPH ids (a bridge step's own
      // constructId, else the served template's declared graphSkillIds), so
      // the sequencer walk, progress-to-grade-level and the upward
      // delivery-level rule can finally see what the learner did. A
      // practice_only template (homework frames) folds session mastery but
      // emits no graph-skill evidence and no level movement.
      const evidenceKeying = resolveGraphEvidenceKeying(shellData);
      const perSkill = new Map<string, { correct: number; n: number; guided: number }>();
      for (const o of graded) {
        const key = evidenceKeying.keyOf(o);
        const cur = perSkill.get(key) ?? { correct: 0, n: 0, guided: 0 };
        if (o.practice === "guided") {
          cur.guided += 1; // scaffolded work: counted, never credited
        } else {
          cur.n += 1;
          if (o.result === "correct") cur.correct += 1;
        }
        perSkill.set(key, cur);
      }
      // A skill whose only work this session was guided moves nothing.
      const signalMovements: MasteryMovement[] = [...perSkill.entries()].filter(([, s]) => s.n > 0).map(([skill, s]) => {
        // foldSubjectMastery works in PERCENT; MasteryMovement is 0-1 on
        // both sides. Mixing them (a 0-1 "before" folded as a percent)
        // started every fold from ~0% and emitted a percent as the signal
        // value — a movement that "qualified" only by scale accident (IX02).
        const beforePct = savedMastery[skill] ?? state.masteryStart;
        return {
          skillId: skill,
          subjectId: row.subject,
          subjectKey,
          before: beforePct / 100,
          after: foldSubjectMastery(beforePct, s.correct / s.n) / 100,
        };
      });
      const sessionSkills = new Set(perSkill.keys());
      // IX04 (honest passback): the LMS score per graph skill. Only a skill
      // whose fold started from its OWN durable evidence (skill_evidence,
      // keyed to this skill) passes its fold above. Every other start is
      // not this child's work on this skill: the neutral 50, a start
      // borrowed from another skill's evidence, and the brain's subject
      // aggregate (a new learner's is the clone template's seed, e.g. 0.0,
      // and the fold from it posted a perfect first lesson as 0.25). Those
      // skills pass their own server-scored solo accuracy instead: correct
      // on the first try with no hint (the summary's `solo`; a wrong try
      // auto-reveals a hint), over every independent item answered. So an
      // all-correct first lesson posts 1, an all-wrong one 0, and right
      // only after a miss earns nothing. A session prepared before the
      // basis was recorded passes accuracy too. Zero independent items →
      // nothing for that skill.
      const startBasis = shellData.masteryStartBasis ?? null;
      const hasOwnPrior = (skill: string): boolean =>
        startBasis === "skill_evidence" &&
        shellData.masteryStartSkill === skill &&
        // The fold reads savedMastery first: a subject number there is not
        // the skill's own evidence.
        savedMastery[skill] === undefined;
      const soloBySkill = new Map<string, number>();
      for (const o of graded) {
        if (o.practice === "guided" || o.result !== "correct" || o.hintsUsed !== 0 || (o.attempts ?? 1) > 1) continue;
        const key = evidenceKeying.keyOf(o);
        soloBySkill.set(key, (soloBySkill.get(key) ?? 0) + 1);
      }
      const lmsSessionSkillMastery: Record<string, number> = Object.fromEntries(
        signalMovements.map((m) => {
          const s = perSkill.get(m.skillId)!;
          return [m.skillId, hasOwnPrior(m.skillId) ? m.after : (soloBySkill.get(m.skillId) ?? 0) / s.n];
        }),
      );
      const scaffoldEvidence: SessionSkillEvidence[] = [...perSkill.entries()].map(
        ([skillCode, s]) => ({
          skillCode,
          attempted: s.n,
          correct: s.correct,
          supports: independent.filter(
            (o) =>
              evidenceKeying.keyOf(o) === skillCode &&
              (o.result === "support" || Boolean(taskObservationFields(o).supported)),
          ).length,
          guided: s.guided,
        }),
      );
      // Snapshot peers, the governed ramp profile and the grade/delivery
      // band annotations (WS5 R07, WS1.4, WS1.5): one derivation shared with
      // the Studio completion and the reconciler (lesson-completion-effects).
      const {
        pastEvidence,
        snapshots,
        currentProfile: rampCurrentProfile,
      } = await deriveRecommendationSignalContext(db, {
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSku: row.tutorSku,
        tutorSlug: shellData.tutorSlug,
        subjectKey,
        sessionSkills,
        signalMovements,
        learner: learnerRow,
        now,
      });

      // Mastery-evidence inputs (spec §12/§16) — read-only lookups for both
      // governed completion projection (G3) and transactional writes below.
      const [planRow] = await db
        .select({
          targetStandard: adaptiveLessonPlansTable.targetStandard,
          accessPlan: adaptiveLessonPlansTable.accessPlan,
          prerequisiteBridge: adaptiveLessonPlansTable.prerequisiteBridge,
          scaffoldStart: adaptiveLessonPlansTable.scaffoldStart,
          profileVersion: adaptiveLessonPlansTable.profileVersion,
          profileRevisionId: adaptiveLessonPlansTable.profileRevisionId,
          plannerVersion: adaptiveLessonPlansTable.plannerVersion,
        })
        .from(adaptiveLessonPlansTable)
        .where(eq(adaptiveLessonPlansTable.lessonSessionId, sessionId))
        .orderBy(desc(adaptiveLessonPlansTable.createdAt))
        .limit(1);
      const [checkpointRow] = await db
        .select({ version: learnerObservedStateCheckpoints.version })
        .from(learnerObservedStateCheckpoints)
        .where(eq(learnerObservedStateCheckpoints.learnerId, row.learnerId))
        .orderBy(desc(learnerObservedStateCheckpoints.version))
        .limit(1);
      const accessibilityFallbackEvents = planRow
        ? (
            await db
              .select({ id: lessonShellEvents.id })
              .from(lessonShellEvents)
              .where(and(
                eq(lessonShellEvents.lessonSessionId, sessionId),
                eq(lessonShellEvents.eventType, "voice_fallback_used"),
              ))
          ).length
        : 0;
      const attemptRows = planRow
        ? await db
            .select({
              eventType: lessonShellEvents.eventType,
              stepId: lessonShellEvents.stepId,
              clientEventId: lessonShellEvents.clientEventId,
              payload: lessonShellEvents.payload,
            })
            .from(lessonShellEvents)
            .where(and(
              eq(lessonShellEvents.lessonSessionId, sessionId),
              eq(lessonShellEvents.eventType, ATTEMPT_EVENT_TYPE),
            ))
            .orderBy(lessonShellEvents.createdAt, lessonShellEvents.id)
        : [];
      const skillByStep = new Map<string, string>();
      for (const o of graded) skillByStep.set(o.stepId, evidenceKeying.keyOf(o));
      const telemetryBySkill = aggregateAttemptTelemetry(attemptRows, (stepId) => skillByStep.get(stepId));

      // G3: Governed objective-level completion context.
      const planTarget = (planRow?.targetStandard ?? {}) as {
        standardCode?: string;
        targetGrade?: string;
        targetStatus?: string;
        creditsTargetGrade?: boolean;
      };
      const servedRoleAtCompletion = shellData.servedRole ?? null;
      const targetStandardTaught =
        servedRoleAtCompletion !== "unbound" &&
        servedRoleAtCompletion !== "open_topic" &&
        !(planTarget.targetStatus === "bridge_only" && planTarget.creditsTargetGrade === false);
      const completionBridgeSkillIds = new Set(
        ((planRow?.prerequisiteBridge ?? []) as Array<{ skillId?: string }>)
          .map((b) => b.skillId)
          .filter((x): x is string => typeof x === "string"),
      );
      for (const st of shellData.lesson.steps) {
        if (st.objectiveRole === "bridge" && st.constructId) {
          completionBridgeSkillIds.add(st.constructId);
        }
      }
      const targetSkillIds = evidenceKeying.practiceOnly
        ? []
        : evidenceKeying.graphSkillIds.filter((id) => !completionBridgeSkillIds.has(id));
      const primaryTargetKey =
        targetSkillIds.find((id) => perSkill.has(id)) ??
        evidenceKeying.primaryGraphSkillId ??
        shellData.lesson.skillCode;
      const guidedStepIds = new Set(graded.filter((o) => o.practice === "guided").map((o) => o.stepId));
      const isGradableTargetStep = (st: Step): boolean => {
        if ((st.objectiveRole ?? "target") !== "target") return false;
        if (guidedStepIds.has(st.id)) return false;
        const ext = st as {
          domainTask?: unknown;
          speechTask?: { expectedUtterance?: string | null } | null;
          taskSupport?: unknown;
        };
        if (st.kind === "speak") {
          return Boolean(ext.speechTask?.expectedUtterance || ext.domainTask || ext.taskSupport);
        }
        return isScoredKind(st.kind) || Boolean(ext.domainTask || ext.speechTask || ext.taskSupport);
      };
      const targetScoredSteps = shellData.lesson.steps.filter(isGradableTargetStep);
      const independentTargetOutcomes = independent.filter((o) => {
        const st = shellData.lesson.steps.find((s) => s.id === o.stepId);
        return (st?.objectiveRole ?? "target") === "target";
      });
      const answeredTargetStepIds = new Set(independentTargetOutcomes.map((o) => o.stepId));
      const targetIndependentAttempted = targetScoredSteps.filter((st) => answeredTargetStepIds.has(st.id)).length;
      const qualifyingCheckSteps = targetScoredSteps.filter((st) => Boolean(st.isCheck) || st.kind === "exit");
      const hasQualifyingCheck =
        qualifyingCheckSteps.length > 0
          ? qualifyingCheckSteps.every((st) => {
              const out = independentTargetOutcomes.find((o) => o.stepId === st.id);
              return Boolean(
                out &&
                  out.result === "correct" &&
                  (out.hintsUsed ?? 0) === 0 &&
                  !taskObservationFields(out).supported,
              );
            })
          : targetScoredSteps.length >= 2;
      const targetSkillStats = perSkill.get(primaryTargetKey);
      const targetSupportsCount = graded.filter(
        (o) =>
          evidenceKeying.keyOf(o) === primaryTargetKey &&
          (o.result === "support" || Boolean(taskObservationFields(o).supported)),
      ).length;
      const targetHintsCount = graded
        .filter((o) => evidenceKeying.keyOf(o) === primaryTargetKey)
        .reduce((acc, o) => acc + (o.hintsUsed ?? 0), 0);
      const scaffoldRungAtStart = planRow?.scaffoldStart ?? 1;
      const targetMasteryOutcome = targetSkillStats
        ? classifyMasteryOutcome({
            correct: targetSkillStats.correct,
            attempted: targetSkillStats.n,
            supports: targetSupportsCount,
            hints: targetHintsCount,
            scaffoldRung: scaffoldRungAtStart,
            isBridgeSkill: completionBridgeSkillIds.has(primaryTargetKey),
            accessibilityFallbackEvents,
          })
        : null;
      const priorMasteredRows =
        !evidenceKeying.practiceOnly && targetSkillIds.length > 0
          ? await db
              .select({ id: adaptiveMasteryEvidence.id })
              .from(adaptiveMasteryEvidence)
              .where(
                and(
                  eq(adaptiveMasteryEvidence.tenantId, row.tenantId),
                  eq(adaptiveMasteryEvidence.learnerId, row.learnerId),
                  ne(adaptiveMasteryEvidence.lessonSessionId, sessionId),
                  inArray(adaptiveMasteryEvidence.skillId, targetSkillIds),
                  eq(adaptiveMasteryEvidence.outcome, "mastered_independent"),
                ),
              )
              .limit(1)
          : [];
      const alreadyMasteredBeforeSession =
        priorMasteredRows.length > 0 ||
        (hasOwnPrior(primaryTargetKey) && (savedMastery[primaryTargetKey] ?? 0) >= 70);
      const supportRequirements = shellData.supportLedger?.supports?.requirements ?? [];
      const hasConstructAlteringSupport =
        independentTargetOutcomes.some((o) => Boolean(taskObservationFields(o).supported)) ||
        supportRequirements.some(
          (r) => r.taskValidity === "declared_change" && shellData.supportLedger?.delivery?.[r.key]?.state === "used",
        );
      const activeAccommodationsList = Array.isArray(
        (planRow?.accessPlan as { activeAccommodations?: unknown } | null)?.activeAccommodations,
      )
        ? ((planRow?.accessPlan as { activeAccommodations: string[] }).activeAccommodations ?? [])
        : [];
      const hasConstructPreservingAccommodation =
        !hasConstructAlteringSupport &&
        (activeAccommodationsList.length > 0 ||
          supportRequirements.some((r) => r.taskValidity === "valid") ||
          Boolean(
            shellData.renderProfile &&
              (shellData.renderProfile.largeText ||
                shellData.renderProfile.highContrast ||
                shellData.renderProfile.reducedMotion ||
                shellData.renderProfile.readAloudAuto ||
                shellData.renderProfile.switchScan ||
                shellData.renderProfile.extraWaitTime ||
                shellData.renderProfile.breakReminders),
          ));
      const accommodationTreatment = hasConstructAlteringSupport
        ? ("construct_altering" as const)
        : hasConstructPreservingAccommodation
          ? ("construct_preserving" as const)
          : ("none" as const);
      const contentVersionAtCompletion = servedContentVersion(shellData.lesson.steps as unknown[]);
      const boundTaskOccurrenceId =
        shellData.todayBinding?.taskOccurrenceId ?? shellData.taskOccurrenceId ?? shellData.entry?.taskOccurrenceId ?? null;
      const objectiveIdAtCompletion =
        shellData.todayBinding?.objectiveId ?? (planTarget.standardCode && planTarget.standardCode !== "authored"
          ? planTarget.standardCode
          : primaryTargetKey || null);
      const governedCompletionBase: GovernedCompletionContext = {
        objectiveId: objectiveIdAtCompletion,
        graphSkillId: shellData.todayBinding?.graphSkillId ?? evidenceKeying.primaryGraphSkillId ?? (primaryTargetKey || null),
        targetSkillIds,
        accommodationTreatment,
        contentVersion: contentVersionAtCompletion,
        policyVersion: decision?.sequencerVersion ?? planRow?.plannerVersion ?? undefined,
        taskOccurrenceId: boundTaskOccurrenceId,
        practiceOnly: evidenceKeying.practiceOnly,
        scoringMode: (shellDef as { scoringMode?: "graded" | "gentle" | "unscored_reflective" }).scoringMode ?? null,
        servedRole: servedRoleAtCompletion,
        targetStatus: planTarget.targetStatus ?? null,
        targetStandardTaught,
        totalTargetScoredSteps: targetScoredSteps.length,
        targetIndependentAttempted,
        hasQualifyingCheck,
        targetMasteryOutcome,
        targetHints: targetHintsCount,
        targetSupports: targetSupportsCount,
        scaffoldRung: scaffoldRungAtStart,
        alreadyMasteredBeforeSession,
      };
      const derivedCompletion = deriveCompletionEvidenceOutcome(
        completionQuarantine ? { ...summary, masteryDerived: false } : summary,
        state.outcomes,
        governedCompletionBase,
      );
      const governedCompletion: GovernedCompletionContext = {
        ...governedCompletionBase,
        evidenceOutcome: derivedCompletion.evidenceOutcome,
        masteryCriterionMet: derivedCompletion.masteryCriterionMet,
        policyVersion: derivedCompletion.policyVersion,
      };

      // BX04: everything engagement-svc needs to compute the award from
      // SERVER-GRADED evidence — independent vs supported counts, the graph
      // skills, first-evidence detection against the durable per-skill
      // state, and the delivery-vs-grade bands for the on-grade bonus.
      const { deliveryBand: rewardDeliveryBand, gradeBand: rewardGradeBand } = rewardBandsFor(learnerRow, subjectKey);
      const lessonCompletedPayload: LessonCompletedEventPayload = {
        completionId: deriveCompletionId(row.tenantId, row.learnerId, sessionId),
        masteryStatus: derivedCompletion.masteryStatus,
        evidenceOutcome: derivedCompletion.evidenceOutcome,
        objectiveId: derivedCompletion.objectiveId,
        targetSkillIds: derivedCompletion.targetSkillIds,
        contentVersion: derivedCompletion.contentVersion,
        policyVersion: derivedCompletion.policyVersion,
        taskOccurrenceId: derivedCompletion.taskOccurrenceId,
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: shellData.tutorSlug ?? null,
        subjectKey: subjectKey ?? null,
        mode: shellData.mode === "homework" ? "homework" : "lesson",
        independentCorrect: correct,
        supportedSteps: Math.max(0, graded.length - independent.length),
        graphSkillIds: evidenceKeying.graphSkillIds,
        firstTimeSkill:
          !evidenceKeying.practiceOnly &&
          evidenceKeying.graphSkillIds.some((id) => !pastEvidence.has(id)),
        servedRole: shellData.servedRole ?? null,
        deliveryBand: rewardDeliveryBand,
        gradeBand: rewardGradeBand,
        stars: state.stars,
      };

      // Scaffold fold (Phase 3 G3, CC-08): the ladder is OWNED by brain-svc —
      // this service computes the proposal (kept for scaffold_end) and sends
      // the evidence as an owner command inside the transaction below. The
      // brain read + pure fold happen out here.
      const [brainNow] = await db
        .select({ id: brainStates.id, scaffoldLevels: brainStates.scaffoldLevels })
        .from(brainStates)
        .where(eq(brainStates.learnerId, row.learnerId))
        .orderBy(desc(brainStates.version))
        .limit(1);
      let proposedScaffoldLevels: ScaffoldLevels | null = null;
      let scaffoldChanges: Array<{ skillCode: string; from: number; to: number }> = [];
      if (brainNow) {
        const foldResult = applyScaffoldEvidence(
          (brainNow.scaffoldLevels ?? {}) as ScaffoldLevels,
          scaffoldEvidence,
          { difficultyBand: (shellData.adaptation?.difficultyBand as string) ?? "on_grade", now },
        );
        proposedScaffoldLevels = foldResult.next;
        scaffoldChanges = foldResult.changes;
      }

      // ---- Atomic completion (F05): the status claim and EVERY same-DB
      // learning effect share ONE transaction, using the in-file precedent
      // of the prepare route (session insert + source event) and the
      // @aivo/db outbox rule (enqueue with the SAME tx as the state change).
      // A failure anywhere aborts the claim: the session stays IN_PROGRESS,
      // the route 500s, and the client retry redoes everything under the
      // same deterministic idempotency keys. Losing the claim race means a
      // concurrent complete already committed the effects exactly once.
      // P04: an aborted claim answers a TYPED retryable body (never the raw
      // driver message, which embeds SQL + parameter values), and the two
      // best-effort shell events below run in savepoints so a failing
      // observability row can never poison the claim (lib/lesson-shell-completion.ts).
      const txOut = await db.transaction(async (tx: any) => {
        at("claim");
        // C04: the claim writes the shell RE-READ UNDER THE LOCK (stamped
        // completed), never the copy read unlocked at the top of the route,
        // so a support event that committed meanwhile survives. An answer
        // that landed meanwhile changed the outcomes this summary was built
        // from: the claim is refused as stale (409 session_changed,
        // retryable) and the client's retry rebuilds it from current state.
        const [lockedRow] = await tx.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId)).for("update");
        const lockedShell = lockedRow ? shellOf(lockedRow) : null;
        if (!lockedRow || !lockedShell) return { claimed: false as const };
        if (
          lockedShell.state.outcomes.length !== shellData.state.outcomes.length ||
          JSON.stringify(lockedShell.state.applied) !== JSON.stringify(shellData.state.applied)
        ) {
          return { claimed: false as const, stale: true as const };
        }
        const exactOccurrenceId = lockedShell.todayBinding?.taskOccurrenceId;
        const lockedOccurrenceId =
          exactOccurrenceId ?? lockedShell.taskOccurrenceId ?? lockedShell.entry?.taskOccurrenceId ?? boundTaskOccurrenceId;
        const lockedOccIsUuid =
          lockedOccurrenceId !== null &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lockedOccurrenceId);
        const [lockedOcc] = await tx
          .select()
          .from(learnerPlanTaskOccurrences)
          .where(
            and(
              eq(learnerPlanTaskOccurrences.tenantId, row.tenantId),
              eq(learnerPlanTaskOccurrences.learnerId, row.learnerId),
              exactOccurrenceId
                ? and(eq(learnerPlanTaskOccurrences.id, exactOccurrenceId), eq(learnerPlanTaskOccurrences.launchedSessionId, sessionId))
                : lockedOccurrenceId
                ? or(
                    lockedOccIsUuid
                      ? eq(learnerPlanTaskOccurrences.id, lockedOccurrenceId)
                      : eq(learnerPlanTaskOccurrences.slotKey, lockedOccurrenceId),
                    eq(learnerPlanTaskOccurrences.launchedSessionId, sessionId),
                  )
                : eq(learnerPlanTaskOccurrences.launchedSessionId, sessionId),
            ),
          )
          .for("update");
        const occurrenceSettledElsewhere = Boolean(
          lockedOcc &&
            lockedOcc.state === "completed" &&
            lockedOcc.launchedSessionId &&
            lockedOcc.launchedSessionId !== sessionId,
        );
        const suppressAcademicSettlement = Boolean(completionQuarantine) || occurrenceSettledElsewhere;
        const finalState = tickClock(
          lockedShell.state.completedAt ? lockedShell.state : { ...lockedShell.state, completedAt: now.toISOString() },
          now,
        );
        const claimedRows = await tx
          .update(lessonSessions)
          .set({
            status: "COMPLETED",
            completedAt: now,
            durationSeconds,
            // Durable progress evidence (the sequencer's snapshot peers read
            // it): the estimate replayed over INDEPENDENT outcomes only. The
            // learner-facing `state.masteryEst` (credited live by the
            // verdicts, guided pass included) stays in the shell state.
            // BX01: keyed by the GRAPH skills the lesson taught, so the
            // sequencer's mastered/recent evidence and the upward rule's
            // snapshots read the same ids the planner walks. Sessions with
            // no graph annotation keep the legacy display key.
            masteryAfter: occurrenceSettledElsewhere
              ? {}
              : {
                  ...Object.fromEntries(
                    evidenceKeying.masteryAfterKeys.map((k) => [k, independentMasteryEstimate(shellData.lesson, state)]),
                  ),
                  ...(!evidenceKeying.practiceOnly
                    ? Object.fromEntries(
                        [...perSkill.entries()]
                          .filter(([skillId, s]) => s.n > 0 && !evidenceKeying.masteryAfterKeys.includes(skillId))
                          .map(([skillId, s]) => [skillId, Math.round((s.correct / s.n) * 100)]),
                      )
                    : {}),
                },
            // A quarantined or already-settled completion is SAVED WORK: its
            // lesson-completed event is suppressed below, so no XP is ever
            // awarded for it.
            xpEarned: suppressAcademicSettlement ? 0 : state.stars * 10,
            sessionData: {
              ...(lockedRow.sessionData as Record<string, unknown>),
              lessonShell: {
                ...lockedShell,
                state: finalState,
                ...(occurrenceSettledElsewhere ? { settlementSuppressedReason: "occurrence_already_settled" } : {}),
              },
            },
          })
          .where(and(eq(lessonSessions.id, sessionId), ne(lessonSessions.status, "COMPLETED")))
          .returning({ id: lessonSessions.id });
        if (!claimedRows || claimedRows.length === 0) return { claimed: false as const };

        // Brain mastery fold — CC-08: brain-svc owns brain_states; the fold
        // is PROPOSED as an owner command (transactional outbox, same tx);
        // the local result is only this service's projection of the
        // expected movement.
        // F1: quarantined content — the work is saved but proposes NO fold.
        let subjectAfter: number | null = null;
        /** The brain's OWN subject prior the fold moved from (percent) —
         * the only honest "before" for a movement whose "after" is the
         * brain fold; the session's masteryStart is a different baseline
         * (the served skill's prior / the neutral 50). */
        let subjectBefore: number | null = null;
        // Independent evidence only, and NEVER for practice_only (homework)
        // sessions (T03 / HW-04): homework help is scaffolded practice on an
        // external assignment and must not mutate brain subject mastery, web
        // mastery stores, or mastery-gain policy rewards.
        const eligibleForSubjectMastery =
          independent.length > 0 && !suppressAcademicSettlement && !evidenceKeying.practiceOnly;
        if (eligibleForSubjectMastery) {
          at("brain_fold");
          const fold = await proposeSessionMasteryToBrainState(tx, learningRouteLog.logger, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            sessionId,
            subject: row.subject,
            topic: shellData.lesson.title,
            correctness: { correct, attempted: independent.length, ratio: correct / independent.length, source: "lesson_shell" },
            observedAt: now,
          });
          subjectAfter = fold?.subjectAfter ?? null;
          subjectBefore = fold?.subjectBefore ?? null;
          learningRouteLog.logger.info({ event: "brain_fold_proposed", learnerId: row.learnerId, subject: row.subject, sessionId, commandKey: fold?.command.idempotencyKey ?? null }, "brain mastery fold proposed to brain-svc from lesson session");
        }
        // Studio/homework practice is never mastery evidence: a practice-only
        // session records nothing here.
        // B11: with NO independent evidence the subject stays where it
        // started. The former fallback folded toward a 0.5 ratio, so a
        // reflection-only, all-guided or quarantined completion MOVED the
        // subject (down from a strong prior, up from a weak one) on no
        // evidence at all — and emitted that movement as a signal.
        const masteryUpdates: Record<string, number> = evidenceKeying.practiceOnly || occurrenceSettledElsewhere
          ? {}
          : {
              // Percent in, percent out — the same scale as the owner's subjectAfter.
              [familyKey]: subjectAfter ?? (independent.length ? foldSubjectMastery(state.masteryStart, correct / independent.length) : state.masteryStart),
            };

        // Workstream A7 closed loop (GL-A7-3): join THIS session's applied
        // decision to its measured consequence. Reward signals derive from
        // evidence only (mastery movement); the closed vocabulary in the
        // contracts package makes banned proxies unrepresentable.
        // Same baseline as the fold that produced `after`: the brain's prior
        // when the fold ran, else the session's own start (local fold). A
        // percent-minus-fraction mix clamped every reward to 1.0 before; a
        // mixed baseline then read a first session as a LOSS (IX02 pin).
        const subjectStartPct = subjectBefore ?? state.masteryStart;
        const before = subjectStartPct / 100;
        const after = (masteryUpdates[familyKey] ?? subjectStartPct) / 100;
        at("policy_outcome");
        await tx.insert(adaptivePolicyOutcomes).values({
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          lessonSessionId: sessionId,
          decisionId: decision?.id ?? null,
          outcomeKind: "completed",
          rewardSignals: eligibleForSubjectMastery ? [{ kind: "mastery-gain", value: Math.max(-1, Math.min(1, after - before)) }] : [],
          evidence: {
            graded: graded.length,
            independent: independent.length,
            guided: evidence.guided,
            correct,
            skillCode: shellData.lesson.skillCode,
            masteryBefore: before,
            masteryAfter: after,
            practiceOnly: evidenceKeying.practiceOnly,
            ...(occurrenceSettledElsewhere ? { settlementSuppressedReason: "occurrence_already_settled" } : {}),
          },
          policyVersion: decision?.sequencerVersion ?? "deterministic-scorer/unpinned",
        });

        // Gradebook + web mastery store + recommendation/BKT signals.
        const movements: MasteryMovement[] = Object.entries(masteryUpdates).map(([skill, skillAfter]) => ({
          skillId: skill,
          subjectId: row.subject,
          before: subjectStartPct / 100,
          after: (skillAfter as number) / 100,
        }));
        at("web_mastery");
        // B11: the family/teacher progress store moves on INDEPENDENT
        // evidence only — a reflection-only or all-guided completion is
        // recorded (summary, milestone, session row) but moves no mastery.
        // Studio/homework practice never moves it either.
        if (!suppressAcademicSettlement && !evidenceKeying.practiceOnly && independent.length > 0 && Object.keys(masteryUpdates).length > 0) {
          await writeMasteryToWebStore(tx, learningRouteLog.logger, { tenantId: row.tenantId, learnerId: row.learnerId, updates: masteryUpdates });
        }
        learningRouteLog.logger.info({ event: "progress_updated", learnerId: row.learnerId, sessionId, skills: Object.keys(masteryUpdates), independentEvidence: independent.length, practiceOnly: evidenceKeying.practiceOnly }, "mastery/progress persisted from lesson session");

        at("mastery_observations");
        // B11: observations need GRADED steps (guided ones ride as
        // `supported`); with none, the emitter would degrade to one
        // subject-level proxy observation marked correct — a mastery claim
        // from a reflection-only completion.
        if (!suppressAcademicSettlement && !evidenceKeying.practiceOnly && graded.length > 0) await emitMasteryObservations({
          db: tx,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          sessionId,
          movements: movements.map((m) => ({ ...m, subjectKey })),
          // Item-level correctness from the shell's server-graded steps — the
          // signal BKT is calibrated for ("support" = needed the answer shown,
          // so it counts as not-yet-known, not as correct).
          subject: subjectKey ?? row.subject,
          steps: graded.map((o) => ({
            stepId: o.stepId,
            // BX01: the graph skill the step belongs to — the id BKT and the
            // sequencer actually read.
            skillId: evidenceKeying.keyOf(o),
            correct: o.result === "correct",
            // C03: guided practice (the explainer narrated this step's
            // answer) is a supported observation, never independent mastery.
            supported: o.result === "support" || o.practice === "guided",
            // §A: a banked item carries its scoring evidence (item id,
            // version, scorer version) into the observation metadata.
            ...(o.bankedItem
              ? { itemId: o.bankedItem.itemId, itemVersion: o.bankedItem.itemVersion, scorerVersion: o.bankedItem.scorerVersion, source: "item_bank" }
              : {}),
            // task-support@v1: demand-aware support flag + the receipt summary.
            ...taskObservationFields(o),
          })),
        });

        // Scaffold evidence to the ladder's owner (same tx).
        if (brainNow && !occurrenceSettledElsewhere) {
          at("scaffold_command");
          const scaffoldCommand = await enqueueScaffoldEvidenceCommand(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            sessionId,
            difficultyBand: (shellData.adaptation?.difficultyBand as string) ?? "on_grade",
            evidence: scaffoldEvidence,
            proposedNext: proposedScaffoldLevels ?? undefined,
            observedAt: now,
          });
          learningRouteLog.logger.info(
            { event: "lesson_shell.scaffold_command_enqueued", sessionId, commandKey: scaffoldCommand.idempotencyKey, enqueued: scaffoldCommand.enqueued, proposedChanges: scaffoldChanges.length },
            "scaffold evidence proposed to brain-svc",
          );
          if (scaffoldChanges.length > 0) {
            await logShellEventInTransaction(tx, {
              sessionId, tenantId: row.tenantId, learnerId: row.learnerId, tutorSlug: shellData.tutorSlug,
              eventType: "scaffold_adjusted", payload: { changes: scaffoldChanges, proposed: true, commandKey: scaffoldCommand.idempotencyKey },
            });
            // Support fading is one of the most parent-relevant adaptations
            // — every rung change is an explainability event (spec §17).
            at("scaffold_explainability");
            await tx.insert(adaptiveExplainabilityEvents).values(
              scaffoldChanges.map((c) => ({
                  tenantId: row.tenantId,
                  learnerId: row.learnerId,
                  lessonSessionId: sessionId,
                  decision: c.to < c.from ? `support faded (rung ${c.from} → ${c.to}) on ${c.skillCode}` : `support restored (rung ${c.from} → ${c.to}) on ${c.skillCode}`,
                  reason: c.to < c.from
                    ? "two sessions in a row at 80%+ unaided accuracy — independence earned"
                    : "the learner needed solve-together help this session — support returns immediately",
                  evidenceSources: [
                    { source: "lesson", detail: `session ${sessionId}`, at: now.toISOString() },
                    { source: "brain_command", detail: scaffoldCommand.idempotencyKey, at: now.toISOString() },
                  ],
                  confidence: 0.85,
                  learnerFacingSummary: c.to < c.from ? "You did this with less help, amazing!" : "We added a bit more help for next time.",
                  // CC-08: this is the PROPOSED rung from this session's evidence.
                  // brain-svc (the ladder's owner) adjudicates the command and
                  // may recompute; the family-facing wording says so instead of
                  // presenting the proposal as an applied fact.
                  parentFacingSummary: c.to < c.from
                    ? "Your learner succeeded twice in a row without help, so AIVO proposed reducing the built-in support one step. It takes effect once the learner's profile confirms it. The goal stays the same."
                    : "Your learner needed some help this session, so AIVO proposed bringing one step of support back. It takes effect once the learner's profile confirms it. This is normal and temporary.",
                  teacherFacingSummary: `Scaffold rung ${c.from} → ${c.to} on ${c.skillCode} PROPOSED (evidence-based ${c.to < c.from ? "fade" : "restore"}; pending owner adjudication, command ${scaffoldCommand.idempotencyKey}).`,
                })),
            );
          }
        }

        // Honest mastery evidence against the TARGET standard + plan closure
        // (spec §12/§16): outcomes distinguish independent vs supported
        // mastery, bridge skills never credit the standard, and access-signal
        // failures are recorded as barriers, not low ability.
        if (planRow && !occurrenceSettledElsewhere) {
          const target = (planRow.targetStandard ?? {}) as {
            standardCode?: string;
            targetGrade?: string;
            targetStatus?: string;
            creditsTargetGrade?: boolean;
          };
          // K12-7 (trace defect D-1): the plan target's standard is credited
          // only when the SERVED lesson taught that target. An unbound serve
          // (no authored lesson teaches the plan's target, so an in-band
          // lesson was served as labelled practice) and an open-topic serve
          // taught something else; a `bridge_only` plan credits no standard
          // at all (R02: its masteryEvidencePlan carries none). The evidence
          // row is still written for the served lesson's OWN graph skill —
          // only the claim against the untaught standard is withheld.
          // Sessions prepared before `servedRole` / `targetStatus` existed
          // read undefined here and keep the previous stamping.
          const servedRoleAtCompletion = shellData.servedRole ?? null;
          const targetStandardTaught =
            servedRoleAtCompletion !== "unbound" &&
            servedRoleAtCompletion !== "open_topic" &&
            !(target.targetStatus === "bridge_only" && target.creditsTargetGrade === false);
          const bridgeSkillIds = new Set(
            ((planRow.prerequisiteBridge ?? []) as Array<{ skillId?: string }>)
              .map((b) => b.skillId)
              .filter((x): x is string => typeof x === "string"),
          );
          // Steps the lesson taught AS a bridge (authored warm-ups, inserted
          // prerequisite branches) are bridge evidence too: they never carry
          // the target standard.
          for (const st of shellData.lesson.steps) {
            if (st.objectiveRole === "bridge" && st.constructId) bridgeSkillIds.add(st.constructId);
          }
          const perSkillWithSupports = new Map(
            [...perSkill.entries()].map(([skillCode, sst]) => [
              skillCode,
              {
                ...sst,
                supports: graded.filter(
                  (o) =>
                    evidenceKeying.keyOf(o) === skillCode &&
                    (o.result === "support" || Boolean(taskObservationFields(o).supported)),
                ).length,
                // Phase 3 fix: REAL per-skill hint totals from the graded
                // step outcomes (this was hardcoded 0).
                hints: graded
                  .filter((o) => evidenceKeying.keyOf(o) === skillCode)
                  .reduce((acc, o) => acc + (o.hintsUsed ?? 0), 0),
                // D-A: this skill's own captured attempt telemetry.
                inputMode: telemetryBySkill.get(skillCode)?.inputMode ?? null,
                responseLatencyMs: telemetryBySkill.get(skillCode)?.responseLatencyMs ?? null,
              },
            ]),
          );
          at("mastery_evidence");
          // BX01: practice_only sessions write no graph-skill evidence rows —
          // display-code rows are exactly what the progress view cannot read.
          if (!evidenceKeying.practiceOnly && !completionQuarantine) await persistMasteryEvidence(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            lessonSessionId: sessionId,
            subject: row.subject,
            targetGrade: target.targetGrade ?? null,
            standardCode: targetStandardTaught ? (target.standardCode ?? null) : null,
            scaffoldRung: planRow.scaffoldStart ?? 1,
            bridgeSkillIds,
            accessibilityFallbackEvents,
            perSkill: perSkillWithSupports,
            profileVersion: planRow.profileVersion ?? null,
            // AIVO-P1-11: evidence cites the exact revision, plan-row-sourced.
            profileRevisionId: planRow.profileRevisionId ?? null,
            observedStateVersion: checkpointRow?.version ?? null,
            // Producing surface from the client's build-time marker
            // (forwarded by the BFF) — mobile evidence stays attributable.
            sourceSurface:
              request.headers["x-aivo-surface"] === "mobile"
                ? "mobile_lesson_shell"
                : "lesson_shell",
            modelVersion: planRow.plannerVersion ?? null,
          });
          // scaffold_end is THIS lesson's skill rung after the fold above —
          // keyed by the lesson's skillCode (the same key applyScaffoldEvidence
          // writes), never an arbitrary first entry of the ladder object.
          // CC-08: the fold is applied by brain-svc asynchronously, so the
          // rung recorded here is the PROPOSED ladder this session computed
          // (identical fold to the owner's); the stored ladder is only a
          // fallback when no evidence was proposed.
          const scaffoldNow = (proposedScaffoldLevels ??
            (brainNow?.scaffoldLevels ?? {})) as ScaffoldLevels;
          // BX01: the ladder is keyed the way the planner reads it back
          // (graph skill id); the display code survives as the legacy key
          // for sessions with no graph annotation.
          const scaffoldKey = evidenceKeying.primaryGraphSkillId ?? shellData.lesson.skillCode;
          const endRung =
            scaffoldNow[scaffoldKey]?.level ?? scaffoldNow[shellData.lesson.skillCode]?.level ?? planRow.scaffoldStart ?? 1;
          at("plan_closure");
          await completeAdaptiveLessonPlan(tx, { lessonSessionId: sessionId, scaffoldEnd: endRung });
        }

        // Capture the scored evidence from this completion before enqueuing
        // its recommendation signals. A rollback keeps both writes together.
        // Practice-only or wholly guided work supplies no level evidence.
        at("mastery_signals");
        if (!suppressAcademicSettlement && !evidenceKeying.practiceOnly && independent.length > 0) await emitCompletionMasterySignals({
          db: tx,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          sessionId,
          movements:
            signalMovements.length > 0
              ? signalMovements
              : movements.map((m) => ({ ...m, subjectKey })),
          snapshots,
          currentProfile: rampCurrentProfile,
        });

        // BX02 item 5: a completed placement probe writes the subject's
        // starting band (coarse, source-labelled placement_probe; see
        // services/placement-probe.ts). Same tx as the claim; the helper
        // refuses to overwrite a θ-measured or parent-approved band.
        if (shellData.placementProbe && !suppressAcademicSettlement) {
          at("placement_probe");
          const probeTemplate = getTemplateById(shellData.templateId);
          // The span the probe was served at: the authored template's own,
          // else the band the prepare resolved for the probe (a GENERATED
          // probe lesson is leveled by its cell and sits in no registry —
          // the learning-loop lane's Pixel probe wrote nothing, IX02).
          const probeBand = probeBandFromAccuracy({
            independentCorrect: correct,
            independentAttempted: independent.length,
            hasAccessBarrierOrDeclinedAid:
              accessibilityFallbackEvents > 0 ||
              shellData.supportLedger?.readiness.status === "blocked_recoverable",
            templateGradeBand:
              probeTemplate?.gradeBand ?? shellData.placementProbe.deliveryLevel ?? undefined,
            // The enrolled band is the reward grade band (raw grade_band, else grade level).
            enrolledBand: rewardGradeBand,
          });
          if (probeBand) {
            await applyPlacementProbeResult(tx, learningRouteLog.logger, {
              learnerId: row.learnerId,
              subjectKey: shellData.placementProbe.subjectKey,
              band: probeBand,
              sessionId,
            });
          }
        }

        // Engagement (streaks, milestones, badges) — committed with the
        // claim, so a retry after an abort lands them exactly once instead
        // of never. Suppressed when the Today occurrence was already settled.
        if (!occurrenceSettledElsewhere) {
          at("engagement");
          await recordLessonEngagement(tx, learningRouteLog.logger, { learnerId: row.learnerId, subject: row.subject, sessionId });
        }

        // BX04: the ONE reward event — engagement-svc computes the XP from
        // its server policy and server-graded evidence (idempotent per
        // session); the client never posts an amount. Same tx as the claim.
        // Cross-domain learning transfer: one target-side trial per served
        // bridge, scored from THIS lesson's own independent check, in the
        // same transaction (outbox; idempotent per session × relation).
        if (!suppressAcademicSettlement) {
          await emitTransferTrials(tx, {
            sessionId,
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            receipt: ((lockedRow as { qualityGateResult?: Record<string, unknown> | null }).qualityGateResult?.crossDomainPlan ?? null) as CrossDomainReceipt | null,
            shell: { ...lockedShell, state: finalState } as never,
            now: new Date(),
          });
        }
        at("lesson_completed_event");
        if (!suppressAcademicSettlement) {
          await emitLessonCompletedEvent({
            db: tx,
            payload: lessonCompletedPayload,
            // IX04: the LMS activity event rides the same transaction. The
            // assignment id is a provenance hint only — integration-svc's
            // intake re-checks tenant, enrollment and activity.
            lms: {
              occurredAt: new Date(),
              unitId: (row as { curriculumUnitId?: string | null }).curriculumUnitId ?? null,
              lmsAssignmentId:
                ((row as { curriculumProvenance?: Record<string, unknown> | null }).curriculumProvenance
                  ?.lmsAssignmentId as string | undefined) ?? null,
              // The session's own number per graph skill (0..1, independent
              // work only: the fold from the skill's own evidence, else its
              // solo accuracy — see lmsSessionSkillMastery) — the score when no
              // BKT row exists (basis session_mastery_fold; BKT wins). A
              // practice_only template earns no graph evidence, so it passes none.
              sessionSkillMastery: evidenceKeying.practiceOnly ? null : lmsSessionSkillMastery,
            },
          });
        }

        // One-payload session summary for every adult dashboard. Carries the
        // serve provenance (ADR 0014) so adult "Why this lesson?" surfaces
        // render the truthful source label without a second query.
        at("session_summary");
        await tx
          .insert(lessonSessionSummaries)
          .values({
            lessonSessionId: sessionId,
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            tutorSlug: shellData.tutorSlug,
            subject: row.subject,
            skillCode: shellData.lesson.skillCode,
            completed: true,
            summary: {
              ...summary,
              governedCompletion: occurrenceSettledElsewhere
                ? { ...governedCompletion, evidenceOutcome: "participation_only", masteryCriterionMet: false }
                : governedCompletion,
              ...(suppressAcademicSettlement ? { masteryDerived: false } : {}),
              ...(occurrenceSettledElsewhere ? { settlementSuppressedReason: "occurrence_already_settled" } : {}),
              ...(row.contentSource ? { contentSource: row.contentSource } : {}),
              ...(row.generationMode ? { generationMode: row.generationMode } : {}),
              ...(row.fallbackReason ? { fallbackReason: row.fallbackReason } : {}),
            },
          })
          .onConflictDoNothing();
        learningRouteLog.logger.info({ event: "summary_posted", learnerId: row.learnerId, sessionId, tutorSlug: shellData.tutorSlug }, "session summary persisted for adult dashboards");

        // G2 & G8: Settle bound Today task occurrence inside the same completion tx
        // only when eligible and not already settled elsewhere.
        if (lockedOcc && !occurrenceSettledElsewhere && !completionQuarantine) {
          await tx
            .update(learnerPlanTaskOccurrences)
            .set({
              state: "completed",
              launchedSessionId: sessionId,
              completionId: lessonCompletedPayload.completionId,
              completedAt: now,
              updatedAt: now,
            })
            .where(eq(learnerPlanTaskOccurrences.id, lockedOcc.id));
        }

        // D05: the durable completion ledger — one row when every TARGET-role
        // step was answered under this assignment+version. Bridge-only
        // completion never writes it; the unique key makes a replay of
        // complete return the same evidence row.
        const progress = progressFor(lockedShell);
        if (
          !suppressAcademicSettlement &&
          progress.assignment &&
          progress.assignment.answered === progress.assignment.total &&
          lockedShell.entry?.assignmentId
        ) {
          await tx
            .insert(assignmentCompletionLedger)
            .values({
              tenantId: row.tenantId,
              assignmentId: lockedShell.entry.assignmentId,
              assignmentVersion: lockedShell.entry.assignmentVersion ?? 1,
              learnerId: row.learnerId,
              sessionId,
              answered: progress.assignment.answered,
              total: progress.assignment.total,
            })
            .onConflictDoNothing();
        }

        at("completed_event");
        await logShellEventInTransaction(tx, {
          sessionId, tenantId: row.tenantId, learnerId: row.learnerId, tutorSlug: shellData.tutorSlug,
          eventType: "lesson_completed",
          payload: { stars: state.stars, hintsUsed: state.hintsUsed, breaks: state.breaks, masteryFrom: summary.masteryFrom, masteryTo: summary.masteryTo },
        });
        at("commit");
        return { claimed: true as const, occurrenceSettledElsewhere };
      }).catch((err: unknown) => ({ claimed: false as const, aborted: sanitizeDbFailure(err) }));

      if (!txOut.claimed && "aborted" in txOut) {
        // Nothing committed: the session stays IN_PROGRESS and every effect
        // is keyed deterministically, so a resend replays the whole
        // completion exactly once. Operation name + schema identity +
        // correlation id only — the driver message carries SQL parameter
        // values and never leaves. `retryable` comes from the failure's
        // class (transient vs integrity / internal), never a constant.
        // The observability plugin's request id: the same value the access
        // log (`http_request.request_id`) and the x-request-id header carry.
        const correlationId = String((request as { requestId?: string }).requestId ?? request.id);
        const stage = stageHolder.p04CompletionStage ?? null;
        recordCompletionFailure({ sessionId, correlationId, diagnostic: txOut.aborted, stage });
        return reply
          .code(500)
          .send(completionNotSavedBody({ sessionId, correlationId, diagnostic: txOut.aborted, stage }));
      }

      if (!txOut.claimed && "stale" in txOut && txOut.stale) {
        learningRouteLog.logger.warn({ event: "lesson_shell.complete_stale", sessionId }, "an answer committed while the completion was being built; client retries");
        return reply.code(409).send({ error: "session_changed", retryable: true, sessionId });
      }

      if (txOut.claimed) {
        at("post_claim");
        // BX04: best-effort synchronous award echo — the durable award is the
        // outbox row committed with the claim; this call hits the same
        // idempotent endpoint so the client can render rewards NOW. A failure
        // leaves rewards off the response (drain worker still lands the award).
        if (!completionQuarantine && !txOut.occurrenceSettledElsewhere) {
          requestCompletionOverviewPrewarm(app, db, { ...row, status: "COMPLETED" });
          try {
            const echo = await deliverLessonCompletedNow(
              lessonCompletedPayload,
              String((request as { requestId?: string }).requestId ?? request.id),
            );
            lessonRewards = (echo?.rewards as Record<string, unknown> | undefined) ?? null;
            echoRecognitionGrant = echo?.recognitionGrant;
          } catch (err) {
            learningRouteLog.logger.warn({ event: "lesson_shell.rewards_echo_failed", err }, "synchronous rewards echo failed; outbox delivery still lands the award");
          }
        }
        // Holiday-plan item completion (WS3 rule F): AFTER the committed
        // claim, never on an aborted one. Idempotent per (item, session); a
        // failure is surfaced in the response as committed:false so the
        // surface retries the explicit item route rather than faking
        // success (its own client-retry contract — deliberately outside the
        // completion transaction).
        const holidayRef = ((row as any).curriculumProvenance as Record<string, unknown> | null)?.holiday as
          | { planId?: unknown; itemId?: unknown }
          | undefined;
        if (holidayRef && typeof holidayRef.itemId === "string" && typeof holidayRef.planId === "string") {
          try {
            const { markHolidayPlanItem } = await import("@aivo/db");
            const marked = await markHolidayPlanItem(db, {
              itemId: holidayRef.itemId,
              planId: holidayRef.planId,
              learnerId: row.learnerId,
              tenantId: row.tenantId ?? null,
              action: "complete",
              movedToDate: null,
              idempotencyKey: `holiday-complete|${holidayRef.itemId}|${sessionId}`,
              actorKind: "learner",
            });
            holidayCompletion = marked.ok
              ? { itemId: holidayRef.itemId, itemStatus: marked.itemStatus, committed: true }
              : { itemId: holidayRef.itemId, itemStatus: null, committed: false };
          } catch (err) {
            learningRouteLog.logger.warn(
              { event: "lesson_shell.holiday_complete_failed", err },
              "holiday item completion write failed (client must retry the item route)",
            );
            holidayCompletion = { itemId: String(holidayRef.itemId), itemStatus: null, committed: false };
          }
        }

        publishShellCoview(row.learnerId, "completed", {
          id: sessionId, status: "COMPLETED", subject: row.subject, tutorSku: row.tutorSku,
          lessonTitle: shellData.lesson.title, completedAt: now.toISOString(),
        });
      }
    }

    const [completedRow] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    const completedSuppressedReason =
      ((completedRow?.sessionData as { lessonShell?: { settlementSuppressedReason?: string } } | null)?.lessonShell
        ?.settlementSuppressedReason) ?? null;
    const learnerRecognition = await projectLearnerCompletion(db, completedRow, echoRecognitionGrant);
    if (!learnerRecognition) return reply.code(409).send({ error: "completion_not_committed", sessionId });
    // The completed lesson is replaced in the learner's reserve for this
    // subject (background; never delays or changes the completion).
    requestCompletionReserveRefill(app, db, completedRow);
    const learnerRecognitionV2 = await projectLearnerCompletionV2(db, completedRow, echoRecognitionGrant);
    return {
      sessionId,
      status: "COMPLETED",
      learnerRecognition,
      ...(learnerRecognitionV2 ? { learnerRecognitionV2 } : {}),
      // The stored summary keeps its template id; the child's own read does not (IX03).
      summary: summaryForReader(
        completionQuarantine || completedSuppressedReason ? { ...summary, masteryDerived: false } : summary,
        access.relationship === "self",
      ),
      ...(completionQuarantine
        ? {
            quarantined: {
              incidentId: completionQuarantine.incidentId,
              savedWorkPolicy: completionQuarantine.savedWorkPolicy,
              replacementRef: completionQuarantine.replacementRef,
            },
          }
        : {}),
      ...(completedSuppressedReason
        ? { settlement: { evidenceState: "saved_not_scored", reason: completedSuppressedReason } }
        : {}),
      ...(holidayCompletion ? { holiday: holidayCompletion } : {}),
      // BX04: server-computed award (engagement-svc policy) — the client
      // renders this instead of posting its own xpAmount. Absent when the
      // synchronous echo failed; the outbox delivery still lands the award.
      ...(lessonRewards ? { rewards: lessonRewards } : {}),
      // B11: honest downstream freshness. The claim committed the outbox
      // rows; whether mastery-svc / recommendation-svc / brain-svc /
      // engagement-svc have RECEIVED them is the drain worker's business,
      // so the response says `pending` until it has (and `retrying` /
      // `dead_letter` when it has not), never "landed". Read after the
      // claim so a replayed completion reports the current state too.
      delivery: await outboxDeliveryFreshness(db, sessionId),
    };
  });

  // ---- Reads ---------------------------------------------------------------
  app.get("/api/learning/lesson-shell/:sessionId", {
    schema: { tags: ["LessonShell"], operationId: "getLessonShellSession", summary: "Fetch a lesson-shell session (script + durable state)", response: { 200: LOOSE, 404: LOOSE, 409: LOOSE } },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId);
    if (!access) return;
    if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
      return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
    }
    const shellData = shellOf(row);
    if (!shellData) return reply.code(409).send({ error: "not_a_lesson_shell_session" });
    // WhyLesson from PERSISTED provenance + the session's adaptive plan
    // (best-effort: an unreadable plan degrades to no adaptation rows).
    let accessPlan: Record<string, unknown> | null = null;
    try {
      const [planRow] = await db
        .select({ accessPlan: adaptiveLessonPlans.accessPlan })
        .from(adaptiveLessonPlans)
        .where(eq(adaptiveLessonPlans.lessonSessionId, sessionId))
        .orderBy(desc(adaptiveLessonPlans.createdAt))
        .limit(1);
      accessPlan = (planRow?.accessPlan as Record<string, unknown> | null) ?? null;
    } catch {
      /* plan unreadable → descriptor without adaptation rows */
    }
    // BX08: the assembler applies the same class-goal rule as prepare
    // (persisted provenance, holiday card rebuilt from its `holiday` leg).
    const whyLesson = assembleWhyLessonDescriptor({
      row: {
        curriculumSource: (row as any).curriculumSource ?? null,
        curriculumProvenance:
          ((row as any).curriculumProvenance as Record<string, unknown> | null) ?? null,
        schoolingMode: (row as any).schoolingMode ?? null,
        deliveryMode: (row as any).deliveryMode ?? null,
        curriculumVersionId: (row as any).curriculumVersionId ?? null,
        startedAt: row.startedAt ?? null,
      },
      accessPlan: accessPlan as never,
      whyLessonPanelEnabled: await isTenantFlagEnabled(db, access.tenantId, "whyLessonPanel"),
    });
    return {
      sessionId: row.id,
      status: row.status,
      tutorSlug: shellData.tutorSlug,
      mode: shellData.mode,
      lesson: learnerProjectors(isSessionExperienceV2(shellData)).lesson(
        await withholdWholeLearnerStepsResolved(
          db,
          await hydrate(shellData.lesson),
          await wholeLearnerServePolicy(db, { tenantId: access.tenantId, learnerId: row.learnerId }),
          { locale: wholeLearnerSessionLocale(shellData.lesson, (row as any).qualityGateResult) },
        ),
        shellData.renderProfile,
      ),
      renderProfile: shellData.renderProfile,
      stepIndex: shellData.state.stepIndex,
      shellState: pickShellState(shellData.state),
      startedAt: row.startedAt?.toISOString?.() ?? null,
      completedAt: row.completedAt?.toISOString?.() ?? null,
      // Persisted curriculum truth (server values, never client guesses).
      schoolingMode: (row as any).schoolingMode ?? null,
      deliveryMode: (row as any).deliveryMode ?? null,
      curriculumSource: (row as any).curriculumSource ?? null,
      // The learner copy (BX08): no class unit the card withheld, no level
      // fields — the legacy chip reads this when `whyLesson` is null.
      curriculumProvenance: learnerSessionProvenance(
        ((row as any).curriculumProvenance as Record<string, unknown> | null) ?? null,
      ),
      whyLesson,
      entry: homeworkEntryForClient(shellData.entry ?? null),
      progress: progressFor(shellData),
      // A06/R4 + task-support@v1: the plan version clients bind task work to,
      // and the saved partial work / served supports to restore on resume.
      planVersion: adaptiveLedgerOf(shellData.state).planVersion,
      // learner-work/v1: plus the receipt of each step's saved work (draft,
      // its last submission, or a conflict with the item served now).
      taskSupport: {
        ...taskSupportWire(shellData.state),
        work: await learnerWorkResumeReceipts(db, { sessionId: row.id, tenantId: access.tenantId, learnerId: row.learnerId, lesson: shellData.lesson, state: shellData.state }),
        ...studioDraftsWire(shellData.lesson, shellData.state),
      },
      // F1: served-content version + live quarantine status for revalidate
      // (a resumed/offline client checks this before claiming credit).
      contentVersion: servedContentVersion(shellData.lesson.steps as unknown[]),
      contentStatus: await (async () => {
        const q = (await activeQuarantinesFor(db, { contentVersion: servedContentVersion(shellData.lesson.steps as unknown[]) }))[0];
        return q
          ? { serving: false as const, quarantined: true as const, incidentId: q.incidentId, savedWorkPolicy: q.savedWorkPolicy, replacementRef: q.replacementRef }
          : { serving: true as const, quarantined: false as const };
      })(),
    };
  });

  app.get("/api/learning/lesson-shell/:sessionId/summary", {
    schema: { tags: ["LessonShell"], operationId: "getLessonShellSummary", summary: "Fetch the one-payload session summary (adult surfaces)", response: { 200: LOOSE, 404: LOOSE } },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db
      .select()
      .from(lessonSessionSummaries)
      .where(eq(lessonSessionSummaries.lessonSessionId, sessionId));
    if (!row) return reply.code(404).send({ error: "Summary not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId);
    if (!access) return;
    // Spec 4: SERVER-SIDE audience trimming from the verified identity on the
    // request (never a query param): parent/caregiver full; teacher allowlist;
    // therapist gentle roll-up; district aggregate-safe (no learner name).
    const audience = summaryAudienceForRole((request.auth as { role?: string } | undefined)?.role);
    const self = access.relationship === "self";
    const summary = summaryForReader(projectSummaryForAudience(row.summary, audience), self);
    if (!self) return { sessionId, summary, createdAt: row.createdAt, audience };

    const [session] = await db.select({ subject: lessonSessions.subject })
      .from(lessonSessions).where(and(eq(lessonSessions.id, sessionId), eq(lessonSessions.tenantId, access.tenantId),
        eq(lessonSessions.learnerId, row.learnerId), eq(lessonSessions.status, "COMPLETED"))).limit(1);
    const subject = session?.subject && canonicalSubjectKey(session.subject);
    const evidence = subject ? await db.select().from(adaptiveMasteryEvidence).where(and(
      eq(adaptiveMasteryEvidence.tenantId, access.tenantId), eq(adaptiveMasteryEvidence.learnerId, row.learnerId),
      eq(adaptiveMasteryEvidence.lessonSessionId, sessionId), eq(adaptiveMasteryEvidence.subjectKey, subject),
    )).orderBy(desc(adaptiveMasteryEvidence.createdAt), desc(adaptiveMasteryEvidence.id)) : [];
    const catalogue = getSkillCatalogue();
    const progress = new Map();
    for (const item of evidence) {
      const state = learnerSkillState(item);
      if (!state || progress.has(item.skillId)) continue;
      progress.set(item.skillId, { skillId: item.skillId, subject, label: catalogue.get(item.skillId)?.label ?? null, state });
    }
    return { sessionId, summary, createdAt: row.createdAt, audience, skillProgress: [...progress.values()] };
  });

  app.get("/api/learning/lesson-shell/summaries/:learnerId", {
    schema: {
      tags: ["LessonShell"],
      operationId: "listLessonShellSummaries",
      summary: "List recent session summaries for a learner (dashboards)",
      // D2: `month=YYYY-MM` (UTC) answers that month's summaries, bounded at
      // 500, as an object; without it, the newest 20 as a bare array.
      querystring: {
        type: "object",
        additionalProperties: true,
        properties: { month: { type: "string", description: "YYYY-MM (UTC)" } },
      },
      response: {
        200: {
          oneOf: [
            { type: "array", items: { type: "object", additionalProperties: true } },
            {
              type: "object",
              required: ["month", "summaries", "truncated"],
              additionalProperties: true,
              properties: {
                month: { type: "string" },
                summaries: { type: "array", items: { type: "object", additionalProperties: true } },
                truncated: { type: "boolean" },
              },
            },
          ],
        },
        400: LOOSE,
      },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    // D2 (owner accepted the recommended default on 2026-11-15): an optional
    // `month=YYYY-MM` (UTC, by the summary's createdAt) answers that month,
    // newest first, up to SUMMARY_MONTH_BOUND, as `{ month, summaries,
    // truncated }`; `truncated` says the month held more. Without it the
    // route answers exactly as before (newest 20, bare array) so every
    // existing caller is unaffected. A malformed month is a 400.
    const monthQuery = (request.query as { month?: unknown } | undefined)?.month;
    const month = monthQuery === undefined ? null : parseSummaryMonth(monthQuery);
    if (monthQuery !== undefined && !month) {
      return reply.code(400).send({ error: "month must be YYYY-MM", code: "invalid_month" });
    }
    const fetched = month
      ? await db
          .select()
          .from(lessonSessionSummaries)
          .where(
            and(
              eq(lessonSessionSummaries.learnerId, learnerId),
              gte(lessonSessionSummaries.createdAt, month.start),
              lt(lessonSessionSummaries.createdAt, month.end),
            ),
          )
          .orderBy(desc(lessonSessionSummaries.createdAt))
          .limit(SUMMARY_MONTH_BOUND + 1)
      : await db
          .select()
          .from(lessonSessionSummaries)
          .where(eq(lessonSessionSummaries.learnerId, learnerId))
          .orderBy(desc(lessonSessionSummaries.createdAt))
          .limit(20);
    const rows = month ? fetched.slice(0, SUMMARY_MONTH_BOUND) : fetched;
    // Spec 4: the list read applies the SAME server-side audience trim as the
    // single-summary read — one shared pure projection, both routes.
    const audience = summaryAudienceForRole((request.auth as { role?: string } | undefined)?.role);
    const self = access.relationship === "self";
    const items = rows.map((r: any) => ({ sessionId: r.lessonSessionId, tutorSlug: r.tutorSlug, subject: r.subject, summary: summaryForReader(projectSummaryForAudience(r.summary, audience), self), createdAt: r.createdAt }));
    if (!month) return items;
    return { month: month.key, summaries: items, truncated: fetched.length > SUMMARY_MONTH_BOUND };
  });

  // ---- today-resume/v1: what Today may say about saved work and rewards ------
  // GET /api/learning/lesson-shell/today-resume
  // The signed-in LEARNER's own resumable sessions (current step, saved work
  // revision, a structural summary, the served question, help used) and the
  // confirmed recognition grants of their recently completed sessions. The
  // learner comes from the verified token: there is no learner id to supply,
  // so an account that switches children can only ever read the child it is
  // signed in as. Read-only.
  app.get("/api/learning/lesson-shell/today-resume", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getLessonShellTodayResume",
      summary: "Read the signed-in learner's resumable saved work and confirmed rewards for Today",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const self = await resolveSelfLearner(db, request, reply);
    if (!self) return;
    return readTodayResumeSource(db, { tenantId: self.tenantId, learnerId: self.learnerId }, new Date());
  });

  app.get("/api/learning/lesson-shell/:sessionId/recognition", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getLessonShellRecognition",
      summary: "Read the durable learner completion and recognition grant",
      querystring: {
        type: "object",
        additionalProperties: true,
        properties: { schemaVersion: { type: "string" } },
      },
      response: {
        200: { anyOf: [learnerRecognitionResponseSchema, learnerRecognitionV2ResponseSchema] },
        403: LOOSE,
        404: LOOSE,
        409: LOOSE,
      },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    if (!(await requireLearnerAccess(request, reply, db, row.learnerId))) return;
    const requestedVersion = String((request.query as { schemaVersion?: unknown } | undefined)?.schemaVersion ?? "1");
    if (requestedVersion === "2") {
      const projectionV2 = await projectLearnerCompletionV2(db, row);
      if (!projectionV2) return reply.code(409).send({ error: "completion_not_committed", sessionId });
      return projectionV2;
    }
    const projection = await projectLearnerCompletion(db, row);
    if (!projection) return reply.code(409).send({ error: "completion_not_committed", sessionId });
    return projection;
  });

  // P04: the completion RECEIPT — a content-free, exactly-once projection of
  // what one completion left behind (counts + deterministic key presence),
  // readable by the same callers as the learner's summaries. Device
  // certification reads it (scripts/e2e/verify-lesson-completion-ledger.mjs)
  // so "durable completion → parent-visible progress, exactly once" is
  // checked against the server, not a screen.
  app.get("/api/learning/lesson-shell/:sessionId/completion-receipt", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getLessonShellCompletionReceipt",
      summary: "Exactly-once completion receipt for a lesson-shell session (counts only)",
      response: { 200: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const [row] = await db
      .select({ learnerId: lessonSessions.learnerId })
      .from(lessonSessions)
      .where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId);
    if (!access) return;
    const receipt = await completionReceipt(db, sessionId);
    if (!receipt) return reply.code(404).send({ error: "not_a_lesson_shell_session" });
    return receipt;
  });

  // ---- CR-B: scoped practice run (PIXEL-CODE, never assessed) --------------
  // POST /api/learning/lesson-shell/:sessionId/practice-run
  //   {stepId, binding, code, runToken, revision?, language?}
  // Runs the learner's program once in the assessed runner, with no test
  // case, and returns what it printed. Writes no attempt, verdict, item
  // statistic, mastery or stars. The handler is services/practice-run.ts.
  app.post("/api/learning/lesson-shell/:sessionId/practice-run", {
    schema: {
      tags: ["LessonShell"],
      operationId: "runLessonShellPracticeCode",
      summary: "Run the program on the current coding step (never assessed)",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 413: LOOSE, 429: LOOSE, 503: LOOSE },
    },
  }, (request, reply) => handlePracticeRun(db, request, reply));
}

/**
 * Spec 4 — the most degraded agent serving tier a session actually reached,
 * mapped from decision-trace rung + servingMode into the closed
 * full|checkpoint|deterministic vocabulary (never a provider/model name).
 */
function mostDegradedAgentTier(
  traces: Array<{ rung: string | null; servingMode: string | null }>,
): "full" | "checkpoint" | "deterministic" {
  const order = ["full", "checkpoint", "deterministic"] as const;
  let worst = 0;
  for (const t of traces) {
    const tier =
      t.servingMode === "deterministic_fallback" || t.servingMode === "unavailable"
        ? "deterministic"
        : t.rung === "checkpoint" || t.rung === "deterministic"
          ? t.rung
          : "full";
    worst = Math.max(worst, order.indexOf(tier));
  }
  return order[worst];
}

/**
 * C03 (remediation ledger A06 slice 2): an answer on the step whose keyed
 * answer the pre-lesson explainer narrated ("The answer: …") is GUIDED
 * practice whenever a script narrating it was assigned to this session —
 * the script travels in the prepare payload, so the key was on the device
 * whatever the client later posts. Decided from durable server state only
 * (the stored assignment + script; the server-owned playback ledger can only
 * upgrade the reason to "narrated", never turn the item independent); read
 * only for KEYED choice steps (the only kind ever narrated — or, after an
 * ADAPT/RETEACH branch, derived from the narrated item as `~recheck` /
 * `~reteach-guided`; the classification follows the ITEM, fix-3), never
 * re-scored, and never fatal to the answer route (a DB failure here aborts
 * the enclosing transaction anyway).
 */
async function practiceEvidenceFor(
  db: any,
  sessionId: string,
  lesson: Lesson,
  step: Step,
): Promise<ReturnType<typeof classifyPracticeEvidence>> {
  if (!mayBeNarratedItem(step)) return null;
  try {
    const explainer = await getExplainerForSession(db, { lessonSessionId: sessionId, visualsFirst: false });
    if (!explainer) return null;
    return classifyPracticeEvidence({ step, narrated: narratedWorkedExample(explainer, lesson), playback: explainer.playback });
  } catch {
    return null; // no ledger reachable → independent, the honest default
  }
}

/** Wire shape of a lesson_shell_plan_revisions row (A06/R4). */
function revisionBody(r: any) {
  const decision = (r?.decision ?? {}) as { reasonCodes?: string[] };
  return {
    requestId: r.requestId,
    basePlanVersion: r.basePlanVersion,
    newPlanVersion: r.newPlanVersion,
    disposition: r.disposition,
    action: r.action,
    signal: r.signal,
    reason: r.reason,
    supportClass: r.supportClass,
    evidenceEffect: r.evidenceEffect,
    exposesAnswer: r.exposesAnswer,
    targetStepId: r.targetStepId,
    insertedStepIds: r.insertedStepIds ?? [],
    cursorStepId: r.cursorStepId,
    returnStepId: r.returnStepId,
    reasonCodes: decision.reasonCodes ?? [],
    policyVersion: r.policyVersion,
  };
}

/** Postgres unique-violation (23505), however the driver wraps it. */
function isUniqueViolationError(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/**
 * The learner-confirmed homework objective as plain text, when the intake
 * carried one (confirmed objective shapes vary: {title} | {text} |
 * {objective} | a bare string). Never invents one.
 */
function homeworkObjectiveTextOf(objective: Record<string, unknown> | string | null): string | null {
  if (typeof objective === "string") return objective.trim() || null;
  if (!objective) return null;
  // HW-01: objectiveText (the learner's actual confirmed question) outranks
  // the shorter title — the confirm route writes it, and before this key was
  // read here a client-stated objectiveText never reached the stage either.
  // Red-team G02: the stage reads the SAME bound the task was persisted and
  // confirmed under — the previous 300-character slice silently dropped an
  // essential condition after character 300 of a long word problem.
  for (const k of ["objectiveText", "title", "text", "objective", "topic"]) {
    const v = objective[k];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, HOMEWORK_TASK_TEXT_MAX);
  }
  return null;
}

/**
 * R5 resume reconciliation: sessions prepared before the field existed
 * (undefined) report nothing; otherwise a different governing revision is
 * flagged with the required accommodations currently in force.
 */
function resumeReconciliation(
  stored: string | null | undefined,
  current: string | null,
  requiredAccommodations: string[],
): { profileRevisionChanged: boolean; requiredAccommodations: string[] } | null {
  if (stored === undefined) return null;
  return { profileRevisionChanged: (stored ?? null) !== current, requiredAccommodations };
}

/**
 * task-support@v1 resume payload: drafts verbatim, served supports as
 * (supportId, category, kind) only — content is re-served on request by
 * requestId replay, never re-charged.
 */
function taskSupportWire(state: LessonShellState) {
  const ledger = taskLedgerOf(state);
  return {
    drafts: ledger.drafts,
    served: Object.fromEntries(
      Object.entries(ledger.assistance).map(([stepId, recs]) => [
        stepId,
        recs.filter((r) => r.source === "task_support").map((r) => ({ requestId: r.requestId, supportId: r.supportId, category: r.category, kind: r.kind })),
      ]),
    ),
  };
}

/**
 * C17 resume payload: `taskSupport.studio[stepId]`, each saved studio draft
 * as the `aivo.studio-response.v1` value it was saved from. Absent when the
 * session holds none, so an existing client sees the payload it always saw.
 */
function studioDraftsWire(lesson: { steps: Step[] }, state: LessonShellState): { studio?: ReturnType<typeof studioResumeWire> } {
  const studio = studioResumeWire(lesson, state);
  return Object.keys(studio).length > 0 ? { studio } : {};
}

function pickShellState(state: LessonShellState) {
  return {
    stars: state.stars,
    masteryEst: state.masteryEst,
    masteryStart: state.masteryStart,
    hintsUsed: state.hintsUsed,
    breaks: state.breaks,
    mode: state.mode,
  };
}

// ---- C04: durable answer commit + receipt replay ---------------------------

/** The verdict fields snapshotted on the receipt row so a replay is verbatim. */
type VerdictSnapshot = Pick<
  AnswerResponse,
  | "result"
  | "scoringVersion"
  | "responseInterpretation"
  | "feedback"
  | "revealHint"
  | "revealAnotherWay"
  | "masteryDelta"
  | "starsDelta"
  | "masteryEst"
  | "stars"
  | "advance"
  | "nextStepIndex"
  | "completed"
  | "practice"
  | "taskEvidence"
  | "validity"
  | "reasonCode"
  | "countsTowardMastery"
  | "speechEvidence"
  | "evidenceClassification"
  | "wholeLearnerEvidence"
  | "bankedResponse"
  | "workReceipt"
  | "homeworkEvidence"
  | "practiceTurn"
  | "workEvidence"
  | "subjectCheck"
  | "rapidGuessSlowdown"
  | "effortReward"
>;

interface AnswerCommit {
  /** True when this request scored and committed a new attempt. */
  fresh: boolean;
  /** The applied state (fresh commits only — drives the co-view publish). */
  state: LessonShellState | null;
  response: AnswerResponse;
}

/** A typed non-2xx answer the transaction aborts with (rolled back, never a 500). */
class AnswerReject extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409 | 422 | 503, readonly body: Record<string, unknown>) {
    super(`answer_rejected:${status}`);
    this.name = "AnswerReject";
  }
}

interface AnswerScope { sessionId: string; tenantId: string; learnerId: string; tutorSlug: string }

const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

function answerReceiptFor(
  sessionId: string,
  stepId: string,
  attemptKey: string,
  row: { id: string; createdAt: unknown; eventType: string },
): AnswerReceipt {
  return {
    kind: "lesson_shell_step",
    receiptId: row.id,
    lessonSessionId: sessionId,
    stepId,
    attemptKey,
    clientEventId: verdictClientEventId(attemptKey),
    eventType: row.eventType,
    recordedAt: isoOf(row.createdAt),
  };
}

/**
 * Replay an attempt this session already accepted under `attemptKey`: the
 * stored verdict and its canonical receipt, never a re-score. When the
 * receipt rows are missing (a pre-C04 commit whose best-effort inserts were
 * lost) they are written from the server-owned stored outcome inside the
 * caller's transaction — the verdict was reached by this server, so the
 * receipt is a repair, not a fabrication. A reused key whose input differs
 * from the committed attempt is refused.
 */
async function replayCommittedAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string | null,
): Promise<AnswerCommit> {
  const { lesson, state } = current;
  const appliedHere = state.applied[step.id] === attemptKey;
  const storedOutcome = appliedHere ? [...state.outcomes].reverse().find((o) => o.stepId === step.id) ?? null : null;
  if (inputDigest && storedOutcome && answerInputDigest(step.id, storedOutcome.response) !== inputDigest) {
    throw new AnswerReject(409, { error: ANSWER_KEY_REUSED, attemptKey, stepId: step.id });
  }

  let attemptRow = await findShellEvent(tx, scope.sessionId, attemptKey);
  let verdictRow = await findShellEvent(tx, scope.sessionId, verdictClientEventId(attemptKey));
  // C04 fix 2: a row under the attempt key that is not an attempt, or under
  // the verdict slot that is not a verdict, is a namespace collision — never
  // something to replay or "repair" from. Refused as a client defect (409
  // attempt_key_collision), never a retryable 500 no retry can satisfy.
  if (attemptRow && attemptRow.eventType !== ATTEMPT_EVENT_TYPE) {
    throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, attemptRow);
  }
  // C04 fix 4: an attempt row is a COMMITTED attempt only when this runtime
  // wrote it — every row the answer transaction records carries the
  // server's inputDigest — or when the state names the key as applied (a
  // pre-C04 best-effort row). Any other `response_submitted` row under the
  // key (a client-posted event that reached the log, a direct write) is a
  // namespace collision: never replayed, never "repaired" into a verdict.
  const serverWrittenAttempt = attemptRow ? typeof (attemptRow.payload as { inputDigest?: unknown } | null)?.inputDigest === "string" : false;
  if (attemptRow && !serverWrittenAttempt && !appliedHere) {
    throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, attemptRow);
  }
  if (verdictRow && !isVerdictEventType(verdictRow.eventType)) {
    throw new ShellEventCollision({ eventType: "verdict", stepId: step.id, clientEventId: verdictClientEventId(attemptKey) }, verdictRow);
  }
  if (!attemptRow || !verdictRow) {
    // The repaired verdict comes from the server-owned stored outcome; an
    // attempt row's own `result` is trusted only when the server wrote it.
    const attemptResult = serverWrittenAttempt ? (attemptRow?.payload as { result?: unknown } | null)?.result : undefined;
    const result: AnswerResult =
      storedOutcome?.result ??
      (attemptResult === "correct" || attemptResult === "incorrect" || attemptResult === "support" || attemptResult === "accepted"
        ? attemptResult
        : null) ??
      (appliedHere ? "accepted" : null) ??
      (() => {
        throw new Error(`replay_without_committed_verdict:${attemptKey}`);
      })();
    const repairedDigest = inputDigest ?? (storedOutcome ? answerInputDigest(step.id, storedOutcome.response) : null);
    if (!attemptRow) {
      attemptRow = await recordShellEventStrict(tx, {
        ...scope,
        eventType: "response_submitted", stepId: step.id, clientEventId: attemptKey,
        payload: { result, inputDigest: repairedDigest, repaired: true },
      });
    }
    if (!verdictRow) {
      const snapshot: VerdictSnapshot = {
        result,
        feedback: "Already saved, nice work!",
        revealHint: null,
        revealAnotherWay: null,
        masteryDelta: storedOutcome?.masteryDelta ?? 0,
        starsDelta: storedOutcome?.starsDelta ?? 0,
        masteryEst: state.masteryEst,
        stars: state.stars,
        advance: result !== "incorrect",
        nextStepIndex: state.completedAt ? null : state.stepIndex,
        completed: Boolean(state.completedAt),
        // D01 §1 / C03: the durable outcome's own classification, never re-derived.
        practice: storedOutcome?.practice ?? null,
      };
      verdictRow = await recordShellEventStrict(tx, {
        ...scope,
        eventType: verdictEventTypeFor(result), stepId: step.id, clientEventId: verdictClientEventId(attemptKey),
        payload: { masteryDelta: snapshot.masteryDelta, starsDelta: snapshot.starsDelta, inputDigest: repairedDigest, repaired: true, verdict: snapshot },
      });
    }
  }

  const snap = ((verdictRow.payload as { verdict?: VerdictSnapshot } | null)?.verdict ?? null) as VerdictSnapshot | null;
  const result = resultForVerdictRow(verdictRow);
  const stepIndex = lesson.steps.findIndex((s) => s.id === step.id);
  // A continuation committed with this attempt: the client that lost the
  // response never saw the replacement steps, so hand it the stored ones.
  const adjustRow = await findShellEvent(tx, scope.sessionId, `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}`);
  // C04 fix 3: only the continuation row THIS attempt's commit wrote may
  // feed the replay — a foreign row under the `:adjust` slot is a namespace
  // collision (409 attempt_key_collision), exactly like the verdict slot;
  // never a continuation the original verdict did not carry.
  if (adjustRow && adjustRow.eventType !== ADJUST_EVENT_TYPE) {
    throw new ShellEventCollision(
      { eventType: ADJUST_EVENT_TYPE, stepId: step.id, clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}` },
      adjustRow,
    );
  }
  const replacementSteps =
    adjustRow && stepIndex >= 0 && result !== "incorrect"
      ? learnerProjectors(isSessionExperienceV2(current)).steps(
          await withholdWholeLearnerStepListResolved(
            tx,
            lesson.steps.slice(stepIndex + 1),
            await wholeLearnerServePolicy(tx, { tenantId: scope.tenantId, learnerId: scope.learnerId }),
            { locale: wholeLearnerSessionLocale(lesson, null) },
          ),
          current.renderProfile,
        )
      : null;
  return {
    fresh: false,
    state: null,
    response: {
      result,
      feedback: snap?.feedback ?? "Already saved, nice work!",
      revealHint: snap?.revealHint ?? null,
      revealAnotherWay: snap?.revealAnotherWay ?? null,
      // A retried solve-together answer must still be able to render its
      // reveal; a correct/incorrect replay never reveals.
      reveal: result === "support" ? revealFor(step) : null,
      masteryDelta: snap?.masteryDelta ?? (Number((verdictRow.payload as { masteryDelta?: unknown } | null)?.masteryDelta ?? 0) || 0),
      starsDelta: snap?.starsDelta ?? 0,
      masteryEst: state.masteryEst,
      stars: state.stars,
      advance: result !== "incorrect",
      nextStepIndex: state.completedAt ? null : result === "incorrect" ? Math.max(0, stepIndex) : state.stepIndex,
      replacementSteps,
      completed: Boolean(state.completedAt),
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: true,
      // D01 §1 / C03: the classification snapshotted with the verdict; for a
      // pre-D01 row the durable outcome still carries it. Never re-derived.
      practice: snap?.practice ?? storedOutcome?.practice ?? null,
      ...(snap?.validity !== undefined && !snap?.taskEvidence && !snap?.speechEvidence && snap?.reasonCode !== "not_yet"
        ? {
            validity: snap.validity,
            reasonCode: snap.reasonCode ?? null,
            countsTowardMastery: snap.countsTowardMastery ?? false,
          }
        : {}),
      ...(snap?.responseInterpretation?.version === "gentle-attempt/v1" ? {
        responseInterpretation: snap.responseInterpretation, scoringVersion: snap.scoringVersion,
        advance: snap.advance, nextStepIndex: state.completedAt ? null : snap.advance ? state.stepIndex : Math.max(0, stepIndex),
      } : {}),
      ...(snap?.evidenceClassification
        ? { evidenceClassification: snap.evidenceClassification }
        : {}),
      ...(snap?.wholeLearnerEvidence
        ? { wholeLearnerEvidence: snap.wholeLearnerEvidence }
        : {}),
      // learner-work/v1: the work receipt exactly as committed. A verdict
      // stored before the field existed has none, and none is invented.
      ...(snap?.workReceipt ? { workReceipt: snap.workReceipt } : {}),
      // task-support@v1: the receipt and validity exactly as committed; a
      // clarification verdict keeps its "stay on this step" advance.
      ...(snap?.taskEvidence
        ? {
            taskEvidence: snap.taskEvidence,
            advance: snap.advance,
            validity: snap.validity ?? null,
            reasonCode: snap.reasonCode ?? null,
            countsTowardMastery: snap.countsTowardMastery ?? false,
          }
        : {}),
      // B10: a speak step's response-mode record, verdict interpretation and
      // validity exactly as committed (a speech miss advanced; keep that).
      ...(snap?.speechEvidence
        ? {
            speechEvidence: snap.speechEvidence,
            ...(snap.responseInterpretation ? { responseInterpretation: snap.responseInterpretation } : {}),
            advance: snap.advance,
            nextStepIndex: state.completedAt ? null : state.stepIndex,
            validity: snap.validity ?? null,
            reasonCode: snap.reasonCode ?? null,
            countsTowardMastery: snap.countsTowardMastery ?? false,
          }
        : {}),
      // BH-02: a `not_yet` whole-learner attempt never advanced — its replay
      // keeps the step current, the neutral hint and the unscored validity
      // exactly as committed (never re-derived into an advance).
      ...(snap?.reasonCode === "not_yet"
        ? {
            advance: false,
            nextStepIndex: state.completedAt ? null : Math.max(0, stepIndex),
            validity: snap.validity ?? "unscored",
            reasonCode: "not_yet",
            countsTowardMastery: false,
          }
        : {}),
      // C6: how a banked response was read, exactly as committed. A repair
      // request never advanced — its replay keeps the step current too.
      ...(snap?.bankedResponse
        ? {
            bankedResponse: snap.bankedResponse,
            ...(snap.bankedResponse.disposition === "repair"
              ? { advance: false, nextStepIndex: state.completedAt ? null : Math.max(0, stepIndex) }
              : {}),
          }
        : {}),
      // learner-work/v1: a denied capture never advanced either; its replay
      // keeps the step current.
      ...(snap?.reasonCode === CAPTURE_DENIED_REASON && snap.advance === false
        ? { advance: false, nextStepIndex: state.completedAt ? null : Math.max(0, stepIndex) }
        : {}),
      // C19: a typed-homework step's evidence record exactly as committed
      // (the confirmed work reference and the coaching action included). A
      // coaching turn never advanced; its replay keeps the step current.
      ...(snap?.homeworkEvidence
        ? {
            homeworkEvidence: snap.homeworkEvidence,
            ...(snap.advance === false ? { advance: false, nextStepIndex: state.completedAt ? null : Math.max(0, stepIndex) } : {}),
          }
        : {}),
      // C16: a studio practice step's record exactly as committed, with the
      // kept work put back from the attempt that submitted it. A turn that
      // held the learner on the step never advanced; its replay keeps the
      // step current.
      ...(snap?.practiceTurn
        ? {
            practiceTurn: practiceTurnWithReturnedWork(snap.practiceTurn, { attemptPayload: attemptRow.payload, state, stepId: step.id, attemptKey }),
            ...(snap.advance === false ? { advance: false, nextStepIndex: state.completedAt ? null : Math.max(0, stepIndex) } : {}),
          }
        : {}),
      // C17: the criterion reading exactly as committed. A clarification
      // request and a first miss on a form never advanced; a second miss on
      // a form and work kept for review did. The replay keeps whichever it was.
      ...(snap?.workEvidence
        ? {
            workEvidence: snap.workEvidence,
            advance: snap.advance,
            nextStepIndex: state.completedAt ? null : snap.advance ? state.stepIndex : Math.max(0, stepIndex),
          }
        : {}),
    },
  };
}

/* ------------------------- task-support@v1 attempt ------------------------ */

type TaskLadderOutcome = {
  result: AnswerResult;
  masteryDelta: number;
  starsDelta: number;
  revealHint: string | null;
  revealAnotherWay: string | null;
  advance: boolean;
  feedback: string;
  responseInterpretation?: ResponseInterpretation;
  banked?: { itemId: string; itemVersion: number; scorerVersion: string };
  taskEvidence?: StepTaskEvidence;
};

interface TaskAttempt {
  outcome: TaskLadderOutcome;
  practice: { mode: "guided"; reason: PracticeGuidedReason } | null;
  receipt: TaskEvidenceReceipt;
  validity: { validity: "valid" | "inconclusive" | "unscored"; reasonCode: string | null; countsTowardMastery: boolean };
  /** Assistance the verdict itself delivers (targeted feedback, a reveal), for the ledger. */
  ledgerRecords: AssistanceRecord[];
}

const CLARIFY_COPY: Record<string, string> = {
  recognition_unconfirmed: "Is this what you wrote? Check it, then send it again.",
  scorer_unavailable: "Your work is saved. We can't check it right now, so try sending it again in a moment.",
  presentation_not_approved: "Your work is saved. Let's look at it with the original problem.",
};

/**
 * Score one task-support attempt inside the answer transaction. Refuses
 * (rolled back, nothing saved) a response for another schema, a missing or
 * stale task binding (item version / plan version), a malformed response
 * and a response method the item cannot evidence its construct through.
 * Otherwise the receipt is persisted on domain_item_responses and mapped
 * onto the existing answer ladder (miss #1 → targeted feedback and retry,
 * miss #2 → solve together), with independence derived per dimension from
 * the server's assistance ledger.
 */
async function evaluateTaskAttempt(
  tx: any,
  input: {
    scope: AnswerScope;
    step: Step;
    schema: TaskSupportSchema;
    body: AnswerRequest;
    prior: LessonShellState;
    attemptKey: string;
    now: Date;
    basePractice: TaskAttempt["practice"];
    /** K-T3: the answer locale and the learner's response language. */
    numeralLocale?: NumeralLocaleContext;
  },
): Promise<TaskAttempt> {
  const { step, schema, body, prior, scope } = input;
  if (body.domainResponse!.schema !== schema) {
    throw new AnswerReject(400, { error: "domain_schema_mismatch", expected: schema, stepId: step.id });
  }
  const ref = step.domainTask!.itemRef!;
  const planVersion = adaptiveLedgerOf(prior).planVersion;
  if (!body.taskBinding) throw new AnswerReject(400, { error: "task_binding_required", stepId: step.id });
  if (body.taskBinding.itemKey !== ref.itemKey || body.taskBinding.itemVersion !== ref.version || body.taskBinding.planVersion !== planVersion) {
    throw new AnswerReject(409, {
      error: "stale_task_binding",
      retryable: false,
      stepId: step.id,
      current: { itemKey: ref.itemKey, itemVersion: ref.version, planVersion },
    });
  }
  const item = await loadDomainItem(tx, ref.itemKey, ref.version);
  const assistance = assistanceForAttempt(prior, step, { practiceGuided: input.basePractice?.mode === "guided", now: input.now.toISOString() });
  const responseValue = body.domainResponse!.value;
  const parsedResponse = TASK_SUPPORT_RESPONSE_SCHEMAS[schema].safeParse(responseValue);
  if (!parsedResponse.success) {
    throw new AnswerReject(400, {
      error: "invalid_task_response",
      stepId: step.id,
      issues: parsedResponse.error.issues.slice(0, 10).map((i) => `${i.path.join(".") || "value"}: ${i.message}`),
    });
  }
  let scored: ReturnType<typeof scoreTaskSupportAttempt>;
  try {
    scored = scoreTaskSupportAttempt({
      schema,
      itemKey: ref.itemKey,
      itemVersion: ref.version,
      payload: item?.payload ?? null,
      key: item?.answerKey ?? null,
      approved: item?.status === "approved" && item?.scoringMode !== "unscored",
      response: responseValue,
      assistance,
      numeralLocale: input.numeralLocale,
    });
  } catch {
    const declared = TASK_SUPPORT_PAYLOAD_SCHEMAS[schema].safeParse(item?.payload);
    scored = {
      kind: "evaluated",
      feedback: null,
      receipt: scorerUnavailableReceipt({
        schema,
        itemKey: ref.itemKey,
        itemVersion: ref.version,
        method: parsedResponse.data.method as CompositionMethod,
        declaredDemand: declared.success ? declared.data.demand : null,
        assistance,
      }),
    };
  }
  if (scored.kind === "invalid_response") {
    throw new AnswerReject(400, { error: "invalid_task_response", stepId: step.id, issues: scored.issues.slice(0, 10) });
  }
  if (scored.kind === "method_not_permitted") {
    throw new AnswerReject(422, { error: "response_method_not_permitted", stepId: step.id, method: scored.method, permitted: scored.permitted });
  }
  const receipt = scored.receipt;
  const persisted = item
    ? await persistTaskResponse(tx, {
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        sessionId: scope.sessionId,
        stepId: step.id,
        item,
        response: body.domainResponse,
        receipt,
        idempotencyKey: input.attemptKey,
        planVersion,
      })
    : null;
  const graded = receipt.result === "correct" || receipt.result === "incorrect";
  if (persisted && !persisted.replayed && item?.status === "approved" && graded) {
    await updateCalibrationStats(tx, item, receipt.result === "correct");
  }

  const independence = targetIndependence(receipt);
  const fullDelta = step.masteryDelta ?? 8;
  const key = TASK_SUPPORT_KEY_SCHEMAS[schema].safeParse(item?.answerKey);
  const workedSolution = key.success ? key.data.workedSolution : null;
  const at = input.now.toISOString();
  const ledgerRecords: AssistanceRecord[] = [];
  let outcome: TaskLadderOutcome;
  switch (receipt.result) {
    case "correct":
      outcome = {
        result: "correct",
        masteryDelta: Math.round(fullDelta * (independence === "independent" ? 1 : 0.5)),
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: scored.feedback ?? "Nice thinking!",
      };
      break;
    case "incorrect": {
      if (prior.attempts === 0) {
        outcome = { result: "incorrect", masteryDelta: 0, starsDelta: 0, revealHint: scored.feedback, revealAnotherWay: null, advance: false, feedback: scored.feedback ?? "Let's look at that part again." };
        const failed = receipt.dimensions.filter((d) => d.status === "not_demonstrated").map((d) => d.dimension);
        ledgerRecords.push({ requestId: `${input.attemptKey}:feedback`, supportId: "verdict.targeted_feedback", category: null, kind: "strategy_prompt", affects: failed.length ? failed : "all", planVersion, at, source: "hint_ladder" });
      } else {
        outcome = { result: "support", masteryDelta: Math.round(fullDelta * 0.25), starsDelta: 0, revealHint: scored.feedback, revealAnotherWay: workedSolution, advance: true, feedback: WITH_SUPPORT };
        ledgerRecords.push({ requestId: `${input.attemptKey}:worked`, supportId: "verdict.worked_solution", category: "worked_solution", kind: "answer_reveal", affects: "all", planVersion, at, source: "hint_ladder" });
      }
      break;
    }
    case "needs_clarification":
      outcome = {
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 0,
        revealHint: null,
        revealAnotherWay: null,
        advance: false,
        feedback: CLARIFY_COPY[receipt.clarification?.reason ?? "scorer_unavailable"] ?? CLARIFY_COPY.scorer_unavailable,
        responseInterpretation: { version: "task-support-interpretation/v1", status: "needs_clarification", reason: receipt.clarification?.reason ?? "scorer_unavailable" },
      };
      break;
    case "needs_review":
      outcome = { result: "recorded", masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: true, feedback: persisted?.reviewQueued ? "Your answer is saved. A teacher will look at it." : "Your answer is saved." };
      break;
    case "not_scored":
      outcome = { result: "recorded", masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: true, feedback: "Your work is saved." };
      break;
  }
  if (item && (outcome.result === "correct" || outcome.result === "incorrect" || outcome.result === "support")) {
    outcome.banked = { itemId: item.id, itemVersion: item.version, scorerVersion: receipt.scorer.version };
  }
  outcome.taskEvidence = {
    contractVersion: "task-support@v1",
    schema,
    itemKey: receipt.itemKey,
    itemVersion: receipt.itemVersion,
    responseId: persisted?.responseId ?? null,
    declaredDemand: receipt.declaredDemand,
    evidencedDemand: receipt.evidencedDemand,
    result: receipt.result,
    qualified: receipt.scorer.qualified,
    dimensions: receipt.dimensions.map((d) => ({ dimension: d.dimension, role: d.role, status: d.status, independence: d.independence, countsTowardMastery: d.countsTowardMastery })),
  };

  const validity: TaskAttempt["validity"] = graded
    ? {
        validity: "valid",
        reasonCode: independence === "independent" ? null : "task_support_assistance",
        countsTowardMastery: independence === "independent" && receipt.dimensions.some((d) => d.countsTowardMastery),
      }
    : receipt.result === "needs_clarification"
      ? { validity: "inconclusive", reasonCode: receipt.clarification?.reason ?? "scorer_unavailable", countsTowardMastery: false }
      : receipt.result === "needs_review"
        ? {
            validity: "unscored",
            reasonCode: persisted?.reviewQueued
              ? "adult_review_pending"
              : receipt.dimensions.some((d) => d.reasonCodes.includes("recognition_may_normalize_form"))
                ? "recognition_may_normalize_form"
                : "outside_rubric",
            countsTowardMastery: false,
          }
        : { validity: "unscored", reasonCode: item?.status === "approved" ? "not_elicited" : "item_not_approved", countsTowardMastery: false };

  const practice: TaskAttempt["practice"] =
    input.basePractice ??
    (graded && independence !== "independent" ? { mode: "guided", reason: "task_support_assistance" } : null);
  return { outcome, practice, receipt, validity, ledgerRecords };
}

/**
 * A step answered under ANOTHER key (stale cursor, completed session): the
 * stored verdict with its receipt when the applied key is known, else the
 * legacy latest-outcome replay.
 */
async function legacyReplay(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
): Promise<AnswerCommit> {
  const appliedKey = current.state.applied[step.id];
  if (appliedKey) return replayCommittedAttempt(tx, scope, current, step, appliedKey, null);
  return { fresh: false, state: null, response: { ...duplicateAnswerResponse(current, step.id), receipt: null, replayed: true } };
}

function duplicateAnswerResponse(shellData: ShellSessionData["lessonShell"], stepId?: string): AnswerResponse {
  const state = shellData.state;
  // The replayed step's own verdict when it has one (an offline retry can
  // land after the cursor moved on), else the latest.
  const last =
    (stepId ? [...state.outcomes].reverse().find((o) => o.stepId === stepId) : undefined) ??
    state.outcomes[state.outcomes.length - 1];
  const step = last ? shellData.lesson.steps.find((s) => s.id === last.stepId) : undefined;
  return {
    result: last?.result ?? "accepted",
    feedback: "Already saved, nice work!",
    revealHint: null,
    revealAnotherWay: null,
    // A retried solve-together answer must still be able to render its
    // reveal; a correct/incorrect replay never reveals.
    reveal: last?.result === "support" && step ? revealFor(step) : null,
    masteryDelta: last?.masteryDelta ?? 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: true,
    nextStepIndex: state.completedAt ? null : state.stepIndex,
    replacementSteps: null,
    completed: Boolean(state.completedAt),
    usage: null,
  };
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] = v;
  }
  return out;
}

void IS_PROD;


/** Step kinds that are accepted, never graded (an access barrier cannot apply). */
const UNGRADED_STEP_KINDS: ReadonlySet<string> = new Set(["welcome", "checkin", "teach", "reflect", "intake"]);

/** Revision pins stamped on every attempt row (P12/P13). */
function attemptPinsPayload(
  current: ShellSessionData["lessonShell"],
  pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null,
): Record<string, unknown> {
  const ledgerRevision = current.supportLedger?.revision ?? null;
  return {
    pins: pins ?? null,
    servedUnder: {
      supportsRevision: ledgerRevision,
      planVersion: current.state.adaptive?.planVersion ?? 0,
      profileRevisionId: current.governingProfileRevisionId ?? null,
    },
    staleRevision:
      pins != null &&
      ((pins.supportsRevision != null && ledgerRevision != null && pins.supportsRevision < ledgerRevision) ||
        (pins.profileRevisionId !== undefined && pins.profileRevisionId !== (current.governingProfileRevisionId ?? null))),
  };
}

/**
 * Record a graded attempt made during an active required-support barrier:
 * attempt + `response_recorded` verdict rows (idempotent on the attempt key,
 * replayable verbatim) and one access_barrier_events row excluding it from
 * every evidence owner. The shell state is NOT advanced and no attempt is
 * counted, so nothing about the learner's knowledge is inferred from it.
 */
async function recordAccessBarrierAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    barrierKeys: string[];
    /** learner-work/v1: work submitted with the attempt. It is kept; the barrier still means nothing is scored. */
    work?: { commit: WorkCommit; locked: LockedSessionRow } | null;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  if (args.work) {
    await saveShell(tx, scope.sessionId, args.work.locked, { ...current, state: withDraft(state, step.id, args.work.commit.record) });
  }
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      accessBarrier: { supportKeys: args.barrierKeys },
      ...(args.work ? { work: args.work.commit.attemptWork } : {}),
      ...attemptPinsPayload(current, args.pins),
    },
  });
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: "",
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    // CR-A: every verdict carries a receipt, with or without submitted work.
    workReceipt: heldAttemptWorkReceipt(scope, current, step, attemptKey, args.work?.commit ?? null, {
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      validity: "access_barrier",
      reasonCode: "required_support_unavailable",
    }),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot, accessBarrier: { supportKeys: args.barrierKeys } },
  });
  for (const key of args.barrierKeys) {
    await recordAccessBarrier(tx, {
      tenantId: scope.tenantId,
      learnerId: scope.learnerId,
      sessionId: scope.sessionId,
      key: key as never,
      cause: (current.supportLedger?.delivery as Record<string, { cause?: SupportDeliveryCause | null } | undefined> | undefined)?.[key]?.cause ?? null,
      responseMode: args.inputMode,
      excludedEvidenceIds: [attemptKey],
      note: `answer given while the required support "${key}" was reported unavailable; recorded, never scored`,
      at: new Date(),
    });
  }
  return {
    fresh: false,
    state: null,
    response: {
      ...snapshot,
      validity: "access_barrier",
      countsTowardMastery: false,
      reasonCode: "required_support_unavailable",
      accessBarrier: { supportKeys: args.barrierKeys },
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/**
 * CR-A: the work receipt of an attempt that left the shell state as it was
 * (an access barrier, a denied capture, a whole-learner `not_yet`, a banked
 * repair request). Nothing was assessed, so it is never `independent` and
 * never counts; `disposition` is set when the verdict, not the submitted
 * work, says what the attempt was. Assistance is what the state's ledgers
 * show (these paths do not run the practice classification, so it is
 * absent rather than `none` when they show nothing).
 */
function heldAttemptWorkReceipt(
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  commit: WorkCommit | null,
  args: { inputMode: string; hintsUsed: number; validity: "unscored" | "access_barrier"; reasonCode: string | null; disposition?: "response" },
): LearnerWorkReceipt {
  const state = current.state;
  return submittedWorkReceipt(
    { sessionId: scope.sessionId, step, planVersion: adaptiveLedgerOf(state).planVersion },
    commit,
    attemptKey,
    {
      result: "recorded",
      masteryDelta: 0,
      validity: args.validity,
      reasonCode: args.reasonCode,
      countsTowardMastery: false,
      hintsUsed: state.hintLevel,
      priorAttempts: state.attempts,
      answerExposed: isItemExposed(state, step.id),
      practiceOnly: current.evidenceRole === "practice_only",
      assistance: recordedStepAssistance(state, step, { hintsUsed: args.hintsUsed, inputMode: args.inputMode }),
      inputMode: args.inputMode,
      ...(args.disposition ? { disposition: args.disposition } : {}),
    },
    new Date(),
  );
}

/**
 * C19 (homework-step/v1): record a turn on a keyless typed-homework step
 * that is not work and does not move on — a request to be handed the answer,
 * or a step check that names a step and says nothing about it. The attempt
 * and its verdict rows are written under the attempt key, so a retry replays
 * verbatim and never mints a second record. The shell state is NOT changed:
 * nothing is scored, no attempt is counted, no hint rung is charged, the
 * step's saved work is left exactly as it was (the envelope a request rode
 * in is not saved as work), and the step stays current. The verdict carries
 * one coaching action: a short acknowledgement and one bounded question.
 * Same shape as a denied-capture attempt.
 */
async function recordHomeworkCoachingTurn(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    evidence: HomeworkEvidenceReceipt;
    reasonCode: string;
    feedback: string;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      homework: { role: args.evidence.role, status: args.evidence.status },
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: args.feedback,
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: "unscored",
    reasonCode: args.reasonCode,
    countsTowardMastery: false,
    homeworkEvidence: args.evidence,
    // CR-A: every answer carries a work receipt. This turn saved no work
    // (the envelope a request rode in is not kept), so the receipt names
    // none and is never assessed.
    workReceipt: heldAttemptWorkReceipt(scope, current, step, attemptKey, null, {
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      validity: "unscored",
      reasonCode: args.reasonCode,
    }),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  return {
    fresh: false,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/**
 * C16 (studio-practice-turn/v1): record a turn on a studio practice lesson's
 * independent try that is not work and does not move on — an envelope that
 * holds nothing beyond the served starter, or an adult's record that the try
 * was not seen (or that the observation was declined). The attempt and its
 * verdict rows are written under the attempt key, so a retry replays
 * verbatim and never mints a second record. The shell state is NOT changed:
 * nothing is scored, no attempt is counted, the step's saved work is left
 * exactly as it was (an unchanged starter is not saved as work), and the
 * step stays current, so the learner can add their own work, say they did
 * it away from the screen, pass, or acknowledge the card. The verdict
 * carries the one cue. Same shape as a homework coaching turn.
 */
async function recordStudioPracticeHold(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    turn: Extract<StudioPracticeTurnResolution, { kind: "recorded" }>;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  const { verdict } = args.turn;
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      practiceTurn: { role: verdict.practiceTurn.role, status: verdict.practiceTurn.status },
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: verdict.feedback ?? "",
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: verdict.validity,
    reasonCode: verdict.reasonCode,
    countsTowardMastery: false,
    practiceTurn: verdict.practiceTurn,
    // CR-A: every answer carries a work receipt. This turn kept no work, so
    // the receipt names none and is never assessed.
    workReceipt: heldAttemptWorkReceipt(scope, current, step, attemptKey, null, {
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      validity: "unscored",
      reasonCode: verdict.reasonCode,
      disposition: "response",
    }),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  return {
    fresh: false,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/**
 * work-evidence/v1 (C17): record a clarification request. The submission
 * could not be read as a response to the served task yet (blank, an
 * untouched starter, a part still empty, something that is not on the task).
 * It is never a miss: the work that was sent is saved as the step's latest
 * revision, the attempt and its verdict rows are written so a retry replays
 * verbatim, and nothing is scored. Zero mastery, zero stars, no attempt
 * counted, no hint rung charged; the step stays current. Same shape as a
 * denied-capture attempt.
 */
async function recordClarificationAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    work: { commit: WorkCommit; locked: LockedSessionRow } | null;
    reasonCode: string;
    line: string;
    evidence: Extract<WorkEvidenceReading, { kind: "hold" }>;
    studio: boolean;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  if (args.work) {
    await saveShell(tx, scope.sessionId, args.work.locked, { ...current, state: withDraft(state, step.id, args.work.commit.record) });
    await answerFaultPoint("after_state_write");
  }
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      ...(args.work ? { work: args.work.commit.attemptWork } : {}),
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const workReceipt = heldAttemptWorkReceipt(scope, current, step, attemptKey, args.work?.commit ?? null, {
    inputMode: args.inputMode,
    hintsUsed: args.hintsUsed,
    validity: "unscored",
    reasonCode: args.reasonCode,
    // The verdict, not the envelope, says what this attempt was: a request to clarify, never a pass.
    disposition: "response",
  });
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: args.line || CLARIFICATION_LINES.blank_response!,
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: "unscored",
    reasonCode: args.reasonCode,
    countsTowardMastery: false,
    workReceipt,
    workEvidence: workEvidenceBlock(step, workReceipt, args.evidence, args.studio),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  if (args.work) {
    learningRouteLog.logger.info(
      { event: "learner_work.submitted", ...learnerWorkLogFields({ sessionId: scope.sessionId, step }, args.work.commit.record, workReceipt.status) },
      "learner work kept with a clarification request (ids, revision and shape only, no learner text)",
    );
  }
  return {
    fresh: false,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/** BH-02: the neutral line a `not_yet` attempt is answered with (never a verdict). */
const NOT_YET_FEEDBACK = "Your work is saved. Try another way, then send it again.";

/** learner-work/v1: the stable reason on a denied-capture verdict. */
const CAPTURE_DENIED_REASON = "capture_denied";
const CAPTURE_DENIED_FEEDBACK = "Your work is saved. You can answer another way.";

/**
 * learner-work/v1: record an attempt whose response needed a capture (ink,
 * voice, photo) the learner could not or chose not to give. It is an access
 * failure, never an answer: the work that was sent is saved as the step's
 * latest revision, the attempt and its verdict rows are written so a retry
 * replays, and nothing is scored. Zero mastery, zero stars, no attempt
 * counted, no hint revealed; the step stays current so the learner can
 * answer another way. Same shape as an access-barrier attempt.
 */
async function recordCaptureDeniedAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    work: WorkCommit;
    locked: LockedSessionRow;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  await saveShell(tx, scope.sessionId, args.locked, { ...current, state: withDraft(state, step.id, args.work.record) });
  await answerFaultPoint("after_state_write");
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      work: args.work.attemptWork,
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const workReceipt = heldAttemptWorkReceipt(scope, current, step, attemptKey, args.work, {
    inputMode: args.inputMode,
    hintsUsed: args.hintsUsed,
    validity: "unscored",
    reasonCode: CAPTURE_DENIED_REASON,
  });
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: CAPTURE_DENIED_FEEDBACK,
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: "unscored",
    reasonCode: CAPTURE_DENIED_REASON,
    countsTowardMastery: false,
    workReceipt,
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  learningRouteLog.logger.info(
    { event: "learner_work.submitted", ...learnerWorkLogFields({ sessionId: scope.sessionId, step }, args.work.record, workReceipt.status) },
    "learner work recorded with a denied capture (ids, revision and shape only, no learner text)",
  );
  return {
    fresh: false,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/**
 * BH-02 (P8 whole-learner `not_yet`): record an attempt the scorer judged
 * "not there yet" WITHOUT changing the shell state. The served task and the
 * learner's draft stay exactly as they are (no attempt counted, no "wrong"
 * phase, no hint rung charged), nothing advances, no mastery/stars/streak
 * moves, and the response carries the next rung of the step's OWN hint
 * ladder (in order, capped at the last hint). Attempt + verdict rows are
 * written under the attempt key so a replay is verbatim and never
 * re-scored; the response row (`domain_item_responses.result = 'not_yet'`)
 * already exists in this transaction and is never an "incorrect" anywhere.
 */
async function recordNotYetAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    domainResponse: unknown;
    /** BH-03: the withheld paths + policy version when the text was safety-routed (never the text). */
    safetyRoute: { flaggedPaths: string[]; policyVersion: string } | null;
    /** How many `not_yet` rows this step already held BEFORE this attempt. */
    priorNotYet: number;
    /** learner-work/v1: the step's saved work, linked to this attempt. The task and the draft's content stay as they are. */
    work?: { commit: WorkCommit; locked: LockedSessionRow } | null;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  const ladder = step.hints ?? [];
  const revealHint = ladder.length > 0 ? ladder[Math.min(args.priorNotYet, ladder.length - 1)] ?? null : null;
  if (args.work) {
    await saveShell(tx, scope.sessionId, args.work.locked, { ...current, state: withDraft(state, step.id, args.work.commit.record) });
  }
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      domainResponse: args.domainResponse,
      wholeLearner: { notYet: true },
      ...(args.safetyRoute ? { safetyRoute: args.safetyRoute } : {}),
      ...(args.work ? { work: args.work.commit.attemptWork } : {}),
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: NOT_YET_FEEDBACK,
    revealHint,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: "unscored",
    reasonCode: "not_yet",
    countsTowardMastery: false,
    // CR-A: a `not_yet` verdict carries a receipt too (`unassessed`).
    workReceipt: heldAttemptWorkReceipt(scope, current, step, attemptKey, args.work?.commit ?? null, {
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      validity: "unscored",
      reasonCode: "not_yet",
      disposition: "response",
    }),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot, wholeLearner: { notYet: true } },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  return {
    // Learner time was spent (metering), but the shell state is untouched.
    fresh: true,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

/**
 * C6 (banked-domain repair): record an attempt whose response the bank could
 * not read as an answer to the served item — incomplete, unknown,
 * conflicting or ambiguous — WITHOUT changing the shell state. Like a
 * `not_yet`, the served task stays current, no attempt is counted, no hint
 * rung is charged and no mastery/stars/streak moves; unlike it, nothing was
 * judged at all, so no hint is offered: the verdict carries the repair the
 * learner can make (`bankedResponse.repair`) and a neutral line. Attempt +
 * verdict rows are written under the attempt key so a replay is verbatim
 * and never re-read; the response row already holds the submitted envelope
 * and the interpretation (`domain_item_responses.evidence`).
 */
async function recordBankedRepairAttempt(
  tx: any,
  scope: AnswerScope,
  current: ShellSessionData["lessonShell"],
  step: Step,
  attemptKey: string,
  inputDigest: string,
  args: {
    inputMode: string;
    hintsUsed: number;
    clientMs: number | null;
    pins: { supportsRevision?: number; planVersion?: number; profileRevisionId?: string | null } | null;
    domainResponse: unknown;
    safetyRoute: { flaggedPaths: string[]; policyVersion: string } | null;
    receipt: BankedResponseReceipt;
    /** learner-work/v1: the step's saved work, linked to this attempt. The task and the draft's content stay as they are. */
    work?: { commit: WorkCommit; locked: LockedSessionRow } | null;
  },
): Promise<AnswerCommit> {
  const state = current.state;
  const bankedRepair = { status: args.receipt.status, reasonCode: args.receipt.reasonCode };
  if (args.work) {
    await saveShell(tx, scope.sessionId, args.work.locked, { ...current, state: withDraft(state, step.id, args.work.commit.record) });
  }
  await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_submitted",
    stepId: step.id,
    clientEventId: attemptKey,
    payload: {
      result: "recorded",
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      clientMs: args.clientMs,
      inputDigest,
      domainResponse: args.domainResponse,
      bankedRepair,
      ...(args.safetyRoute ? { safetyRoute: args.safetyRoute } : {}),
      ...(args.work ? { work: args.work.commit.attemptWork } : {}),
      ...attemptPinsPayload(current, args.pins),
    },
  });
  await answerFaultPoint("after_attempt_event");
  const snapshot: VerdictSnapshot = {
    result: "recorded",
    feedback: BANKED_REPAIR_FEEDBACK[args.receipt.repair?.action ?? "resend_response"],
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: false,
    nextStepIndex: state.stepIndex,
    completed: Boolean(state.completedAt),
    practice: null,
    validity: "unscored",
    reasonCode: args.receipt.reasonCode,
    countsTowardMastery: false,
    bankedResponse: args.receipt,
    // CR-A: a repair request carries a receipt too (`unassessed`, never a pass).
    workReceipt: heldAttemptWorkReceipt(scope, current, step, attemptKey, args.work?.commit ?? null, {
      inputMode: args.inputMode,
      hintsUsed: args.hintsUsed,
      validity: "unscored",
      reasonCode: args.receipt.reasonCode,
      disposition: "response",
    }),
  };
  const verdictRow = await recordShellEventStrict(tx, {
    ...scope,
    eventType: "response_recorded",
    stepId: step.id,
    clientEventId: verdictClientEventId(attemptKey),
    payload: { result: "recorded", masteryDelta: 0, starsDelta: 0, inputDigest, verdict: snapshot, bankedRepair },
  });
  await answerFaultPoint("after_verdict_event");
  await answerFaultPoint("before_commit");
  return {
    // Learner time was spent (metering), but the shell state is untouched.
    fresh: true,
    state: null,
    response: {
      ...snapshot,
      reveal: null,
      replacementSteps: null,
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: false,
    },
  } satisfies AnswerCommit;
}

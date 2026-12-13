export type {
  TutorKey,
  ScratchPadSubjectId,
  AgeTier,
  ScratchPadMode,
  ScratchPadTemplate,
  ScratchPadToolId,
  ScratchPadStrokeTool,
  ScratchPadPointerType,
  ScratchPadPoint,
  ScratchPadStroke,
  ScratchPadObject,
  ScratchPadObjectKind,
  ScratchPadSessionStatus,
  ScratchPadSupportLevel,
  ScratchPadRecognitionPolicy,
  ScratchPadWorkMode,
  RecognitionConfidenceBand,
  ScratchPadRecognitionType,
  ScratchPadGuideLevel,
  ScratchPadAlternative,
  ScratchPadRubric,
  ScratchPadRubricCriterion,
  ScratchPadModeDefinition,
  ScratchPadTemplateDefinition,
  ScratchPadActivityRequest,
  ScratchPadLearnerProfile,
  ScratchPadAdaptation,
  HandwritingEvidence,
  ScratchPadRecognitionResult,
  ScratchPadAutosavePayload,
  ScratchPadCanvasSnapshot,
  ScratchPadScoringConstruct,
  ScratchPadRecourseMode,
  ScratchPadAttemptReceipt,
} from "./types.js";
export { ALL_TUTOR_KEYS, SCRATCH_PAD_RECOURSE_OPTIONS } from "./types.js";

export {
  SCRATCH_PAD_MODES,
  ALL_SCRATCH_PAD_MODES,
  SUBJECT_TUTORS,
  getModeDefinition,
  modesForTutor,
  modesForSubject,
  modeAvailableForAgeTier,
  validateModeRegistry,
} from "./mode-registry.js";
export type { RegistryIssue } from "./mode-registry.js";

export {
  SCRATCH_PAD_TEMPLATES,
  ALL_SCRATCH_PAD_TEMPLATES,
  getTemplateDefinition,
  validateTemplateRegistry,
} from "./template-registry.js";
export type { TemplateRegistryIssue } from "./template-registry.js";

export {
  MAX_POINTS_PER_STROKE,
  MAX_STROKES_PER_PAGE,
  MAX_STROKE_WIDTH,
  MIN_STROKE_WIDTH,
  validateStroke,
  validateStrokes,
  simplifyPoints,
  computeStrokeStats,
  describeSnapshot,
  normalizeStrokePoint,
  normalizeStroke,
  normalizeStrokes,
  effectiveInkStrokes,
} from "./stroke-model.js";
export type { StrokeValidationIssue, StrokeStats } from "./stroke-model.js";

export {
  MAX_UNDO_DEPTH,
  initialCanvasState,
  canvasReducer,
  canUndo,
  canRedo,
} from "./canvas-reducer.js";
export type { CanvasState, CanvasAction, CanvasOp, CanvasToolState } from "./canvas-reducer.js";

export {
  resolveAdaptation,
  resolveTaskTimeLimit,
  createPenPalmArbiter,
  DEFAULT_AUTOSAVE_INTERVAL_MS,
} from "./adaptation.js";

export {
  CONFIDENCE_THRESHOLDS,
  classifyConfidence,
  decideRecognitionOutcome,
  buildRecognitionResult,
  canRecordIncorrect,
  resolveScratchPadPolicyForWorkMode,
} from "./recognition.js";
export type { RecognitionDecision, RecognitionNextStep } from "./recognition.js";

export {
  HANDWRITING_GLYPH_SETS,
  NUMBER_GLYPHS,
  glyphSetForLocale,
  nextGuideLevel,
  buildPracticeStep,
  buildHandwritingEvidence,
  deriveEducationalInsights,
  EDUCATIONAL_INSIGHT_KEYS,
} from "./handwriting.js";
export type {
  HandwritingPracticeKind,
  HandwritingScript,
  HandwritingGlyphSet,
  HandwritingPracticeStep,
  EducationalInsightKey,
} from "./handwriting.js";

export { validateActivityRequest, buildActivityRequest } from "./activity-request.js";
export type {
  ActivityRequestIssue,
  ActivityRequestValidation,
  BuildActivityRequestInput,
} from "./activity-request.js";

export {
  AUTOSAVE_SCHEMA_VERSION,
  MAX_AUTOSAVE_BYTES,
  initialAutosaveCursor,
  buildAutosavePayload,
  autosaveIdempotencyKey,
  estimatePayloadBytes,
  canonicalAutosaveDelta,
  applyAutosavePayload,
} from "./autosave.js";
export type { AutosaveCursor, BuildAutosaveResult } from "./autosave.js";

export {
  SCRATCH_PAD_ANALYTICS_EVENTS,
  sanitizeAnalyticsPayload,
  isScratchPadAnalyticsEvent,
} from "./analytics.js";
export type { ScratchPadAnalyticsEvent, ScratchPadAnalyticsPayload } from "./analytics.js";

export { renderPreviewSvg } from "./preview-svg.js";
export type { RenderPreviewOptions, PreviewBackground } from "./preview-svg.js";

export {
  recognizeSnapshotLocal,
  LOCAL_RECOGNITION_MODEL_VERSION,
} from "./local-recognition.js";
export type { LocalRecognitionInput, LocalRecognitionOutput } from "./local-recognition.js";

export {
  canOfferScratchPadTurnIn,
  convertInkStrokesToScratchPadStrokes,
  createScratchPadTurnInController,
} from "./turn-in.js";
export type {
  ScratchPadConfirmResolutionMode,
  ScratchPadTurnInClient,
  TurnInConfirmOutcome,
  TurnInUploadOutcome,
} from "./turn-in.js";

export { TUTOR_COVERAGE_MATRIX, useCasesForTutor } from "./coverage-matrix.js";
export type { TutorScratchPadUseCase } from "./coverage-matrix.js";

export { gradeBandToAgeTier } from "./grade-band.js";

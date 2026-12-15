// @aivo/learner-ui: shared learner-facing UI patterns.
// Design: AIVO Design Program Spec 3 §2, the truthful unavailable state and
// the canonical reduced-motion hook (Phase 2 foundation slice), and Spec 3
// §1, the eight domain-surface patterns (Phase 2 pattern library), each with
// full keyboard operation, a switch-scan registration seam, reduced-motion
// support, and a truthful unavailable state composing UnavailableCard.

export { UnavailableCard } from "./UnavailableCard.js";
export type {
  UnavailableCardProps,
  UnavailableEvidence,
  UnavailableEvidencePhase,
} from "./UnavailableCard.js";

export { AnnounceOnce } from "./AnnounceOnce.js";
export type { AnnounceOnceProps } from "./AnnounceOnce.js";

export { useReducedMotion } from "./useReducedMotion.js";

// Shared interaction seams (Spec 3 §1 shared internals).
export { useScanTarget } from "./scanTarget.js";
export type { RegisterScanTarget, ScanTargetMeta } from "./scanTarget.js";
export { useSelectThenPlace } from "./useSelectThenPlace.js";
export type { UseSelectThenPlaceResult } from "./useSelectThenPlace.js";

// Pattern 1: canvas + ink.
export { CanvasInk } from "./CanvasInk.js";
export type {
  CanvasInkLabels,
  CanvasInkProps,
  CanvasInkState,
  CanvasInkTool,
  CanvasInkValue,
  InkColor,
  InkPoint,
  InkStroke,
} from "./CanvasInk.js";

// Pattern 2: manipulative + drop zone.
export { ManipulativeDropZone } from "./ManipulativeDropZone.js";
export type {
  ManipulativeDropZoneLabels,
  ManipulativeDropZoneProps,
  ManipulativeItem,
  ManipulativeTarget,
} from "./ManipulativeDropZone.js";

// Pattern 3: sequence / timeline.
export { SequenceTimeline } from "./SequenceTimeline.js";
export type {
  SequenceItem,
  SequenceTimelineLabels,
  SequenceTimelineProps,
  SequenceTimelineStatus,
} from "./SequenceTimeline.js";

// Pattern 4: evidence board.
export { EvidenceBoard } from "./EvidenceBoard.js";
export type {
  EvidenceBoardLabels,
  EvidenceBoardProps,
  EvidenceCardDef,
  EvidenceComparison,
  EvidenceSlotDef,
} from "./EvidenceBoard.js";

// Pattern 5: recording + consent.
export { RecordingConsent } from "./RecordingConsent.js";
export type {
  RecordingCapture,
  RecordingConsentLabels,
  RecordingConsentProps,
  RecordingConsentState,
} from "./RecordingConsent.js";

// Pattern 6: playback + non-audio twin.
export { PlaybackNonAudioTwin } from "./PlaybackNonAudioTwin.js";
export type {
  PlaybackAudioStatus,
  PlaybackMode,
  PlaybackNonAudioTwinLabels,
  PlaybackNonAudioTwinProps,
} from "./PlaybackNonAudioTwin.js";

// Pattern 7: code / calc runner.
export { CodeCalcRunner } from "./CodeCalcRunner.js";
export type {
  CodeCalcRunnerLabels,
  CodeCalcRunnerProps,
  CodeCalcRunnerState,
  RunnerParam,
  RunnerStaticTrace,
  RunnerStepContext,
  RunnerStepResult,
} from "./CodeCalcRunner.js";

// Pattern 8: upload + privacy.
export { UploadPrivacy } from "./UploadPrivacy.js";
export type {
  UploadPreviewData,
  UploadPrivacyLabels,
  UploadPrivacyProps,
  UploadPrivacyState,
  UploadStatus,
} from "./UploadPrivacy.js";

// Aivo redesign shared primitives (handoff W1/W2 + W6 §13 component library).
export { SessionChip } from "./SessionChip.js";
export type { SessionChipProps, SessionChipState } from "./SessionChip.js";
export { StateBanner, type StateBannerProps, type StateBannerVariant } from "./StateBanner.js";
export { StageRoadmap } from "./StageRoadmap.js";
export type { StageRoadmapProps, StageRoadmapVariant, StageState } from "./StageRoadmap.js";
export { TutorAvatar } from "./TutorAvatar.js";
export type { TutorAvatarProps, TutorAvatarShape } from "./TutorAvatar.js";
export { AacQuickBar } from "./AacQuickBar.js";
export type { AacQuickBarItem, AacQuickBarProps } from "./AacQuickBar.js";
export { HintLadder } from "./HintLadder.js";
export type { HintLadderProps } from "./HintLadder.js";

// Learner presentation resolution (redesign slice D0). Re-exported so root
// consumers of "@aivo/learner-ui" get it too, but the module itself stays
// zero-dependency and React-free: React Native imports it directly through
// the "@aivo/learner-ui/presentation" subpath, which never touches this
// index and so never pulls the web-only components above into the RN bundle.
export * from "./presentation/safeUnknown.js";

// Pattern 9 (choice board) intentionally NOT re-implemented here: the app's
// ChoiceGrid already carries switch-scan support wired to the real AAC
// provider; a package-level duplicate would either re-implement lesson-phase
// semantics or pretend a thin button grid is that component.

// Shared level vocabulary (FX03): one mapping from level facts to copy keys.
export { LevelLabel } from "./LevelLabel.js";
export type { LevelLabelProps } from "./LevelLabel.js";
export {
  describeLevel,
  levelBandIndex,
  normalizeLevelBand,
  normalizePlacementStatus,
  MASTERY_LEVELS,
} from "./levelVocabulary.js";
export type {
  LevelAudience,
  LevelConfidence,
  LevelCopy,
  LevelDescription,
  LevelFacts,
  LevelPlacementStatus,
  MasteryLevel,
} from "./levelVocabulary.js";

// Shared math keypad (AG2-2 / MI-08): zero-dependency model exported via
// `@aivo/learner-ui/math-keypad` for React Native, plus the web component here.
export { MathKeypad } from "./MathKeypad.js";
export type { MathKeypadProps } from "./MathKeypad.js";
export {
  applyMathKeypadKey,
  DEFAULT_MATH_KEYPAD_LABELS,
  getMathKeypadGridKeys,
  hasUnfilledMathSlot,
  MATH_FRACTION_SLOT,
  MATH_KEYPAD_BACKSPACE_KEY,
  MATH_KEYPAD_GRID_KEYS,
  MATH_KEYPAD_KEYS,
  mathKeypadColumns,
  mathKeypadTargetPx,
  resolveMathKeypadLabel,
} from "./mathKeypadModel.js";
export type {
  ApplyMathKeypadOptions,
  MathKeypadAudience,
  MathKeypadCapabilities,
  MathKeypadKeyId,
  MathKeypadKeySpec,
  MathKeypadLabels,
  MathKeypadRegister,
} from "./mathKeypadModel.js";

// Lesson regulation supports (AG2-3 / SE-17): first-then strip and non-pressuring visual timer.
export {
  FirstThenStrip,
  LessonRegulationSupports,
  VisualTimer,
} from "./RegulationSupports.js";
export type {
  FirstThenStripProps,
  LessonRegulationSupportsProps,
  VisualTimerProps,
} from "./RegulationSupports.js";
export {
  computeVisualTimerState,
  DEFAULT_REGULATION_SUPPORT_LABELS,
  deriveFirstThenCopy,
  findNextDistinctStage,
  formatClockSeconds,
  KNOWN_LESSON_STAGES,
  normalizeLessonStage,
  resolveRegulationSupports,
} from "./regulationSupportsModel.js";
export type {
  FirstThenCopy,
  RegulationSupportLabels,
  RegulationSupportSource,
  ResolvedRegulationSupports,
  VisualTimerDisplayState,
  VisualTimerMode,
} from "./regulationSupportsModel.js";



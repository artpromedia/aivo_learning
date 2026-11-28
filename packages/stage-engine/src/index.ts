/**
 * `@aivo/stage-engine` — the Learner Stage runtime foundation from the
 * design handoff (`design_handoff_learner_stage/`):
 *
 *   - motion register (`resolveMotionFlags`) — reduced-motion, band
 *     register, and adaptation motion budget → render flags only;
 *   - sound engine (`StageAudio`) — the prototype's WebAudio synth, every
 *     cue optional;
 *   - ink contracts (`InkStroke`, `InkAssessor`, `StubInkAssessor`) —
 *     ADR-003 handwriting boundary.
 *
 * Scene rendering state (the `manipulate` engine, theme packs) builds on
 * these in Session 2; SceneSpec v1 itself lives in `@aivo/content-pack`.
 */
export {
  resolveMotionFlags,
  type MotionBudget,
  type MotionRegisterInput,
  type StageMotionFlags,
} from "./motion.js";
export {
  StageAudio,
  type MinimalAudioContext,
  type StageAudioOptions,
} from "./sound.js";
export {
  StubInkAssessor,
  isConfidentInkReading,
  type InkAssessment,
  type InkAssessor,
  type InkNotAssessedReason,
  type InkStroke,
} from "./ink.js";
export {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  fitStageScale,
  homePosition,
  nearestZone,
  zoneCenter,
  type StagePoint,
} from "./geometry.js";
export {
  STAGE_THEME_KEYS,
  STAGE_THEME_PACKS,
  getThemePack,
  themeCopy,
  type StageThemeCopy,
  type StageThemePack,
} from "./theme-packs.js";
export {
  SceneAuthorPipeline,
  acceptAuthoredScene,
  type AcceptedScene,
  type SceneAuthorFn,
  type SceneAuthorQuery,
  type SceneBoundaryOptions,
  type SceneRepairFn,
} from "./agent-boundary.js";
export {
  applyDirective,
  checkLearnerFacingText,
  type AgentDirective,
  type DirectiveOutcome,
  type TextCheck,
} from "./directives.js";
export {
  IDLE_THRESHOLD_MS,
  IdleTracker,
  LEARNER_EVENT_TYPES,
  type LearnerEvent,
  type LearnerEventType,
} from "./events.js";
export {
  applyVerdict,
  buildResponse,
  greetLine,
  helpRung,
  initScene,
  itemAriaLabel,
  markUnverified,
  nudgeLine,
  padInput,
  placeItem,
  placeableCount,
  placedCount,
  promptLine,
  releaseSoft,
  resumeWorking,
  returnHome,
  sceneAddends,
  selectItem,
  setCoach,
  setPaused,
  snapshotAnswer,
  strategyLine,
  switchTheme,
  tapZone,
  toDone,
  toInstruction,
  toWorking,
  winLine,
  type PlaceResult,
  type SceneEngineState,
  type SceneItem,
  type ScenePhase,
  type SceneZoneView,
  type ServerSceneVerdict,
  type ServerVerdictCopy,
  type ShowMePlan,
  type SnapshotOutcome,
  type VerdictOutcome,
} from "./scene-engine.js";

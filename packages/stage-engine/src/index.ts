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
  type InkAssessment,
  type InkAssessor,
  type InkStroke,
} from "./ink.js";

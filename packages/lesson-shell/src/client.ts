/**
 * `@aivo/lesson-shell/client` — the client-safe lesson-runtime surface
 * (BK-F1).
 *
 * Everything the package root exports EXCEPT the server-only modules:
 *   - the lesson template registry (`getTemplatesForTutor`,
 *     `getAllTemplates`, `getTemplateById`, `HOMEWORK_TEMPLATE`) and the
 *     template-keyed explanation extensions;
 *   - `selectLesson` and the rest of `select.ts`, which read the registry;
 *   - `answer-key.ts` (correct answers, `revealFor`, and the server-side
 *     projection of a lesson for the client), which also loads the
 *     content-pack root and with it the seeded packs.
 * Clients never select or compose a lesson: they receive the prepared
 * `ClientLesson` for one session from the lesson-shell API. Those modules
 * stay on `@aivo/lesson-shell/server` and the package root.
 *
 * Never import `./index.js`, `./answer-key.js`, `./select.js` or a template
 * module from this file, directly or through a module it imports: the
 * entry-points test walks this module's import graph and fails if it
 * reaches one.
 */
export * from "./types.js";
export * from "./learner-stage-projection.js";
export * from "./learner-stage-scaffold.js";
export * from "./teaching-segment.js";
export * from "./teaching-scene-geometry.js";
export * from "./teaching-generators.js";
export * from "./domain-tasks.js";
export * from "./banked-domain-response.js";
export * from "./whole-learner/schemas.js";
export * from "./whole-learner/rules.js";
export * from "./tutor-tiles.js";
// Explainer contract (ADR 0017): the platform-neutral pre-lesson preview
// types ride along so clients keep a single lesson-runtime import surface.
export type {
  ExplainerEventType,
  ExplainerPlaybackState,
  ExplainerStatus,
  LessonExplainerDescriptor,
} from "@aivo/lesson-media";
export { EXPLAINER_EVENT_TYPES, EXPLAINER_SCHEMA_VERSION } from "@aivo/lesson-media";
export * from "./explainer-offer.js";
export * from "./registry.js";
export * from "./agent-status.js";
export * from "./agent-structural.js";
export * from "./adaptation.js";
export * from "./compose.js";
export * from "./score.js";
export * from "./machine.js";
export * from "./reteach.js";
export * from "./adaptive-insertion.js";
export * from "./summary.js";
export * from "./scene-steps.js";
export * from "./practice-evidence.js";
export * from "./progress-evidence.js";
export * from "./answer-receipt.js";
// learner-work/v1: the saved / submitted work envelope and its receipt.
export * from "./learner-work.js";
// k-lesson/1 learner work: the kindergarten answer, draft and receipt extension.
export * from "./k-lesson-work.js";
// homework-step/v1: the typed-homework step contract and its evidence receipt.
export * from "./homework-step.js";
// studio-practice-turn/v1: what a step of the compiled practice wrapper takes
// and records (the learner's work, its ways out, a self-rating, a preference).
export * from "./studio-practice-turn.js";
// generated-activity/v1: the templates a generated lesson is built from, the
// plan, the realizer and the check both the generator and the cache read run.
export * from "./generated-activity.js";
// aivo.studio-response.v1: the studio response value and its mapping onto learner-work/v1.
export * from "./studio-response.js";
// constructed-response/v1: the evidence form a client mounts and its response (client-safe half).
export * from "./constructed-response.js";
// work-evidence/v1: the evidence binding and the answer response's criterion feedback block.
export * from "./work-evidence.js";
export * from "./task-support/index.js";
// C03: the scene client/server contract, from the client-safe content-pack
// subpaths (never the content-pack root).
export {
  DEFAULT_CODE_GRID,
  codeGridOf,
  evaluateSceneAnswer,
  isCodePlan,
  shortestCodePlan,
  simulateCodePlan,
  type CodeDirection,
  type CodeGrid,
  type SceneResponse,
  type SceneVerdict,
} from "@aivo/content-pack/scene-answer";
export {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  SCENE_SERVER_HELD_COPY_FIELDS,
  SCENE_VISIBLE_TARGETS,
  projectSceneAnswerForClient,
  projectSceneForClient,
  sceneKeyPaths,
  type ClientBandActivity,
  type ClientSceneAnswer,
  type ClientSceneAnswerKind,
  type ClientSceneSpec,
  type SceneProjectionOptions,
  type SceneServerHeldCopyField,
} from "@aivo/content-pack/scene-client";
export type { SceneAnswer, SceneSpec } from "@aivo/content-pack/scene-spec";
export * from "./homework-journey.js";
export * from "./support-wire.js";
export * from "./oversight-wire.js";
export * from "./workbench/index.js";
export * from "./teaching-runtime.js";
export * from "./bidi.js";
export * from "./science/index.js";
export * from "./teaching/domains/echo-client.js";
export * from "./teaching/domains/forge-client.js";
export * from "./teaching/domains/harmony-client.js";
export * from "./teaching/domains/pixel-client.js";
export * from "./teaching/client.js";
export * from "./teaching-source-label.js";
export {
  RENDERABLE_LESSON_CONTRACT,
  RENDERABLE_STEP_KINDS,
  STUDIO_TOOL_KINDS,
  SUBJECT_CHECKER_KINDS,
  CANONICAL_16_SUBJECTS,
  ALL_16_SUBJECT_CHECK_ROUTING,
  rubricReviewSchema,
  renderableLessonContractSchema,
  hasExplicitScoringContract,
  validateRenderableLesson,
  defaultRubricReviewForTutor,
  type CanonicalSubject,
  type RenderableLessonEnvelope,
  type RenderableLessonValidation,
  type RenderableStepKind,
  type RubricReviewSpec,
  type StudioToolKind,
  type SubjectCheckerKind,
  type SubjectRoutingEntry,
} from "./renderable-lesson-contract.js";
// LJ WS7: lesson-step workMode and work-turn-in/1 contract (client-safe).
export {
  WORK_TURN_IN_CONTRACT,
  WORK_MODES,
  TURN_IN_WORK_MODES,
  CONFIRMED_ANSWER_INPUT_MODES,
  EXPECTED_ANSWER_FORMS,
  workModeSchema,
  expectedAnswerFormSchema,
  workTurnInStrokesRefSchema,
  workTurnInConfirmedAnswerSchema,
  workTurnInRecognitionProposalSchema,
  workTurnInSchema,
  validateWorkTurnIn,
  inferDefaultWorkModeForStep,
  type ConfirmedAnswerInputMode,
  type ExpectedAnswerForm,
  type StepWorkModeDefaults,
  type TurnInWorkMode,
  type WorkMode,
  type WorkTurnIn,
  type WorkTurnInConfirmedAnswer,
  type WorkTurnInIssue,
  type WorkTurnInRecognitionProposal,
  type WorkTurnInStrokesRef,
  type WorkTurnInValidation,
} from "./work-mode.js";

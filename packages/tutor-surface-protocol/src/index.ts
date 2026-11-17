export * from "./learner-recognition-v1.js";
export type {
  TodayTarget, TodayTask, TodayTasksVM, TodayEvent,
} from "./today-v1.js";
export { TodayIdSchema, TodayMissionSourceSchema, TodayTargetSchema, TodayTaskSchema, TodayTasksVMSchema, TodayEventSchema } from "./today-v1.js";

export type {
  TutorSurfaceCommand,
  TutorSurfaceCommandType,
  LearnerSurfaceSpec,
  SurfaceAccessibilitySpec,
  SurfaceProtocolProfile,
  LearnerFunctioningLevel,
  ValidationIssue,
  ValidationResult,
} from "./types.js";

export { validateTutorSurfaceCommand, validateTutorSurfaceCommands } from "./validators.js";

export { buildGeometryCommand } from "./geometry-command.js";
export type { GeometryCommandInput } from "./geometry-command.js";

export { buildScratchpadCommand } from "./scratchpad-command.js";
export type { ScratchpadCommandInput } from "./scratchpad-command.js";

export { buildGraphCommand, buildNumberLineCommand } from "./graph-command.js";
export type { GraphCommandInput, NumberLineCommandInput } from "./graph-command.js";

export { buildReadingAnnotationCommand, buildSaveSnapshotCommand } from "./annotation-command.js";
export type { AnnotationCommandInput, SaveSnapshotCommandInput } from "./annotation-command.js";

export { normalizeTutorSurfaceResponse } from "./runtime-normalizer.js";
export type { NormalizationOutcome } from "./runtime-normalizer.js";

export { validateTutorSurfaceResponse } from "./runtime-validator.js";
export type { TutorSurfaceResponse } from "./runtime-validator.js";
export * from "./learner-stage-v1.js";
export * from "./learner-stage-fixtures.js";
export * from "./learner-input.js";
export * from "./learner-spatial-fixtures.js";

export * from "./studio-registry.js";

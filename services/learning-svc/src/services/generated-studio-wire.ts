/**
 * From the installed studio runtime to the wire.
 *
 * `./generated-studio-v1` is the studio runtime exactly as its installer
 * wrote it; nothing in that directory is edited. This file sits beside it
 * and does two things, both pure:
 *
 *   1. it turns a compiled lesson into the two documents a learner's client
 *      is served (`aivo.lesson-sequence.v1`, `aivo.lesson-delivery.v1`), by
 *      calling the runtime's own `requestForStep` and then parsing the
 *      result with the contract's strict schemas, so a field that is not
 *      learner-facing fails here instead of leaving the service;
 *   2. it proves at compile time that the contract's types and the
 *      runtime's types are the same shapes, and that the contract's error
 *      tables name exactly the runtime's failure codes.
 *
 * No route, no store and no model call. Binding the runtime's ports is the
 * work of the order that wires generation into the prepare path.
 */
import {
  findServerHeldFields,
  lessonDeliveryDocumentSchema,
  lessonSequenceDocumentSchema,
  studioStepKey,
  LESSON_DELIVERY_CONTRACT,
  LESSON_SCHEMA_VERSION,
  LESSON_SEQUENCE_CONTRACT,
  LESSON_STUDIO_FORMAT,
  type LessonDeliveryDocument,
  type LessonSequenceDocument,
  type LessonPresentation as WirePresentation,
  type ServedLessonDelivery as WireDelivery,
  type ServedLessonIdentity as WireIdentity,
  type ServedStepRequest as WireStepRequest,
  type StudioAttempt as WireAttempt,
  type StudioCheck as WireCheck,
  type StudioCompileErrorCode,
  type StudioEvidenceCeiling,
  type StudioGenerationErrorCode,
  type StudioSession as WireSession,
  type StudioSubmittedWork as WireSubmittedWork,
  type StudioWork as WireWork,
} from "@aivo/lesson-studio";
import { requestForStep, type CompiledLesson, type GenerationErrorCode, type LessonCompileError, type StoredGeneratedLesson, type TrustedLessonPlan } from "./generated-studio-v1/index.js";
import type { LessonPresentation, ServedLessonDelivery, ServedLessonIdentity, ServedLessonRequest } from "./generated-studio-v1/src/core/projectServedLesson.js";
import type { Attempt, Check, Session, Work } from "./generated-studio-v1/src/core/types.js";

/* --------------------------- Compile-time parity -------------------------- */

type Expect<T extends true> = T;
type Assignable<From, To> = [From] extends [To] ? true : false;
/** The runtime marks some lists `readonly`; the contract's parsed values are plain arrays. */
type Plain<T> = T extends readonly (infer Item)[] ? Plain<Item>[] : T extends object ? { -readonly [Key in keyof T]: Plain<T[Key]> } : T;

/** What the service sends: a parsed contract value is the runtime's type. */
export type WireMatchesRuntime = [
  Expect<Assignable<WireDelivery, ServedLessonDelivery>>,
  Expect<Assignable<WireIdentity, ServedLessonIdentity>>,
  Expect<Assignable<WireStepRequest, ServedLessonRequest>>,
  Expect<Assignable<WirePresentation, LessonPresentation>>,
  Expect<Assignable<WireSession, Session>>,
  Expect<Assignable<WireWork, Work>>,
  Expect<Assignable<WireCheck, Check>>,
  Expect<Assignable<WireAttempt, Attempt>>,
];
/** What the screens send: the runtime's value is a contract value. */
export type RuntimeMatchesWire = [
  Expect<Assignable<Plain<ServedLessonDelivery>, WireDelivery>>,
  Expect<Assignable<Plain<Session>, WireSession>>,
  Expect<Assignable<Plain<Work>, WireWork>>,
  Expect<Assignable<Omit<Plain<Work>, "sourceMarks">, WireSubmittedWork>>,
  Expect<Assignable<Plain<Check>, WireCheck>>,
];
/** The contract's error tables cover the runtime's codes, and no others. */
export type ErrorCodesMatchRuntime = [
  Expect<Assignable<GenerationErrorCode, StudioGenerationErrorCode>>,
  Expect<Assignable<StudioGenerationErrorCode, GenerationErrorCode>>,
  Expect<Assignable<LessonCompileError["code"], StudioCompileErrorCode>>,
  Expect<Assignable<StudioCompileErrorCode, LessonCompileError["code"]>>,
];

/* ------------------------------- Projection ------------------------------- */

export class StudioWireProjectionError extends Error {
  constructor(readonly code: "generation_mismatch" | "evidence_missing" | "step_out_of_range" | "not_learner_safe") {
    super(code);
    this.name = "StudioWireProjectionError";
  }
}

export interface AcceptedStudioGeneration {
  /** The plan the generation was compiled against. Its request names the assignment occurrence. */
  plan: Pick<TrustedLessonPlan, "request">;
  compiled: CompiledLesson;
  /** The published record: its generation and content digest are what the document states. */
  stored: Pick<StoredGeneratedLesson, "generationId" | "contentSha256">;
  /** The evidence ceiling of each step, in order, from the host's rubric binding. */
  evidence: readonly StudioEvidenceCeiling[];
}

function checked(accepted: AcceptedStudioGeneration): void {
  if (accepted.stored.generationId !== accepted.compiled.generationId) throw new StudioWireProjectionError("generation_mismatch");
  if (accepted.evidence.length !== accepted.compiled.steps.length) throw new StudioWireProjectionError("evidence_missing");
}

function learnerSafe<T>(document: T): T {
  if (findServerHeldFields(document).length > 0) throw new StudioWireProjectionError("not_learner_safe");
  return document;
}

/** `aivo.lesson-sequence.v1` for an accepted generation: `{ title, steps: compiled.steps.map(requestForStep) }` and its bindings. */
export function lessonSequenceDocument(accepted: AcceptedStudioGeneration): LessonSequenceDocument {
  checked(accepted);
  const { compiled, plan, stored } = accepted;
  return learnerSafe(
    lessonSequenceDocumentSchema.parse({
      contract: LESSON_SEQUENCE_CONTRACT,
      format: LESSON_STUDIO_FORMAT,
      lessonSchemaVersion: LESSON_SCHEMA_VERSION,
      generationId: compiled.generationId,
      contentSha256: stored.contentSha256,
      assignment: { assignmentId: plan.request.assignmentId, occurrenceId: plan.request.occurrenceId },
      sequence: { title: compiled.title, steps: compiled.steps.map(requestForStep) },
      stepSummaries: compiled.steps.map((step, stepIndex) => ({ stepIndex, occurrenceId: step.occurrenceId, tool: step.studio.tool, evidence: accepted.evidence[stepIndex] })),
    }),
  );
}

/** `aivo.lesson-delivery.v1` for one step of an accepted generation. */
export function lessonDeliveryDocument(accepted: AcceptedStudioGeneration, stepIndex: number): LessonDeliveryDocument {
  checked(accepted);
  const delivery = accepted.compiled.steps[stepIndex];
  if (!delivery) throw new StudioWireProjectionError("step_out_of_range");
  return learnerSafe(
    lessonDeliveryDocumentSchema.parse({
      contract: LESSON_DELIVERY_CONTRACT,
      stepIndex,
      evidence: accepted.evidence[stepIndex],
      stepKey: studioStepKey(delivery as WireDelivery),
      delivery,
    }),
  );
}

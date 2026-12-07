/**
 * The wire documents a client receives and sends when it plays an accepted
 * `aivo.lesson.v1` sequence. Each one is the HTTP shape of a port the studio
 * screens already call, wrapped in a small versioned envelope:
 *
 *   document                    | port of the screens
 *   ----------------------------+------------------------------------------
 *   aivo.lesson-sequence.v1     | the `sequence` prop of the sequence screen
 *   aivo.lesson-delivery.v1     | `ServedLessonHost.resolve`
 *   aivo.lesson-journey.v1      | `LessonJourneyHost.load` and `.advance`
 *   aivo.lesson-work.v1         | `StudioPorts.load` and `.save`
 *   aivo.lesson-check.v1        | `StudioPorts.check`
 *
 * The value under `sequence`, `delivery`, `cursor`, `session`, `work` and
 * `check` is the runtime's own object, unchanged, so a port implementation
 * is a fetch and a property read. The receipt is the merged
 * `learner-work/v1` receipt; this contract defines no other.
 *
 * Client-safe: zod and the client entry of `@aivo/lesson-shell`.
 */
import { z } from "zod";
import { lessonExplainerDescriptorSchema } from "@aivo/lesson-media";
import { learnerWorkReceiptSchema, type LearnerWorkReceipt } from "@aivo/lesson-shell/client";
import {
  LESSON_SCHEMA_VERSION,
  LESSON_STUDIO_FORMAT,
  STUDIO_RESPONSE_MODES,
  STUDIO_TOOLS,
  parseStudioStepKey,
  servedIdentifierSchema,
  servedLessonDeliverySchema,
  servedStepRequestSchema,
  studioStepKey,
  studioStepKeySchema,
} from "./served.js";
import { studioCheckSchema, studioSessionSchema, studioSubmittedWorkSchema, type StudioCheckStatus } from "./work.js";
import { lessonEnvelopeSchema } from "./envelope.js";

export const LESSON_SEQUENCE_CONTRACT = "aivo.lesson-sequence.v1" as const;
export const LESSON_DELIVERY_CONTRACT = "aivo.lesson-delivery.v1" as const;
export const LESSON_JOURNEY_CONTRACT = "aivo.lesson-journey.v1" as const;
export const LESSON_WORK_CONTRACT = "aivo.lesson-work.v1" as const;
export const LESSON_CHECK_CONTRACT = "aivo.lesson-check.v1" as const;

const timestamp = z.string().datetime({ offset: true });
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/**
 * The most a step's work can become:
 *   - `practice`: kept, never assessed (`unassessed`);
 *   - `observed`: an adult's or partner's observation at most (`supported`);
 *   - `review`: may be verified, at once or after review (`submitted`,
 *     then `supported` or `independent`).
 * It is a ceiling. It never promises the higher outcome.
 */
export const STUDIO_EVIDENCE_CEILINGS = ["practice", "observed", "review"] as const;
export type StudioEvidenceCeiling = (typeof STUDIO_EVIDENCE_CEILINGS)[number];

/* -------------------------------- Sequence -------------------------------- */

/**
 * Generated-lesson reserve: how a sequence got its generation. `reserve` is a
 * lesson generated AHEAD for this learner's occurrence, served because the
 * fresh generation failed or ran past its deadline. It is an ordinary
 * generated lesson (same checks, evidence and journey): render it as normal.
 * Absent from a fresh or reopened generation, and from a server that predates it.
 */
export const LESSON_SEQUENCE_SERVE_STATES = ["reserve"] as const;
export const lessonSequenceServingReceiptSchema = z
  .object({
    origin: z.literal("reserve_generation"),
    /** The claimed reserve row. */
    reserveItemId: z.string().uuid(),
    /** The item's own generation (the document's `generationId`). */
    generationId: servedIdentifierSchema,
    contentSha256: sha256Hex,
    /** When the served generation was produced. */
    contentGeneratedAt: timestamp,
  })
  .strict();
export type LessonSequenceServingReceipt = z.infer<typeof lessonSequenceServingReceiptSchema>;

/** `LessonSequence`: the title and the ordered step requests. Pass it to the sequence screen as it is. */
export const lessonSequenceValueSchema = z
  .object({ title: z.string().min(1).max(200), steps: z.array(servedStepRequestSchema).min(1).max(8) })
  .strict()
  .superRefine((sequence, ctx) => {
    const first = sequence.steps[0]!;
    const seen = new Set<string>();
    sequence.steps.forEach((step, index) => {
      // The screens' own rule (`checkedSequence`): one learner scope, assignment, profile revision and generation; distinct step occurrences.
      for (const pin of ["learnerKey", "assignmentId", "profileRevision", "expectedGenerationId"] as const) {
        if (step[pin] !== first[pin]) ctx.addIssue({ code: "custom", path: ["steps", index, pin], message: "every step shares this pin" });
      }
      if (seen.has(step.occurrenceId)) ctx.addIssue({ code: "custom", path: ["steps", index, "occurrenceId"], message: "step occurrences are distinct" });
      seen.add(step.occurrenceId);
    });
  });
export type LessonSequenceValue = z.infer<typeof lessonSequenceValueSchema>;

const stepSummarySchema = z
  .object({
    /** Zero-based position, the same index as `sequence.steps`. */
    stepIndex: z.number().int().min(0).max(7),
    /** The step's own occurrence: its identity within the assignment. */
    occurrenceId: servedIdentifierSchema,
    tool: z.enum(STUDIO_TOOLS),
    evidence: z.enum(STUDIO_EVIDENCE_CEILINGS),
  })
  .strict();

/**
 * `aivo.lesson-sequence.v1`: one accepted generation, as it is served.
 * `sequence` is `{ title, steps: compiled.steps.map(requestForStep) }`.
 */
export const lessonSequenceDocumentSchema = z
  .object({
    contract: z.literal(LESSON_SEQUENCE_CONTRACT),
    format: z.literal(LESSON_STUDIO_FORMAT),
    lessonSchemaVersion: z.literal(LESSON_SCHEMA_VERSION),
    /** The accepted generation. Every step request pins it as `expectedGenerationId`. */
    generationId: servedIdentifierSchema,
    /** Lowercase hex SHA-256 of the accepted lesson content, as the generator stored it. */
    contentSha256: sha256Hex,
    /** The assignment occurrence the generation is bound to (the parent of the step occurrences). */
    assignment: z.object({ assignmentId: servedIdentifierSchema, occurrenceId: servedIdentifierSchema }).strict(),
    sequence: lessonSequenceValueSchema,
    /** One entry per step, in order: what kind of step it is and its evidence ceiling. */
    stepSummaries: z.array(stepSummarySchema).min(1).max(8),
    /** Generated-lesson reserve (optional): `reserve` when the generation was made ahead. */
    serveState: z.enum(LESSON_SEQUENCE_SERVE_STATES).optional(),
    /** Present with `serveState: "reserve"`: the claimed row and the item's own generation. Adult provenance only. */
    servingReceipt: lessonSequenceServingReceiptSchema.optional(),
    /** Optional canonical `aivo.lesson-envelope.v1` stamped by the server gate runner for unified LearningStudioHost rendering. */
    envelope: lessonEnvelopeSchema.optional(),
    /** Optional, ungraded overview and its engagement-only playback session. */
    explainer: lessonExplainerDescriptorSchema.optional(),
    explainerSessionId: z.string().uuid().optional(),
    explainerUnavailableReason: z.literal("language_unsupported").optional(),
  })
  .strict()
  .superRefine((doc, ctx) => {
    if (Boolean(doc.explainer) !== Boolean(doc.explainerSessionId) ||
        (doc.explainer && (doc.explainer.contentHash !== `sha256:${doc.contentSha256}` || doc.explainerUnavailableReason))) {
      ctx.addIssue({ code: "custom", path: ["explainer"], message: "the explainer must bind to this generation and its playback session" });
    }
    if (doc.stepSummaries.length !== doc.sequence.steps.length) ctx.addIssue({ code: "custom", path: ["stepSummaries"], message: "one summary per step" });
    if (Boolean(doc.serveState) !== Boolean(doc.servingReceipt)) ctx.addIssue({ code: "custom", path: ["servingReceipt"], message: "a reserve serve carries its receipt, and only a reserve serve" });
    if (doc.servingReceipt && doc.servingReceipt.generationId !== doc.generationId) ctx.addIssue({ code: "custom", path: ["servingReceipt", "generationId"], message: "the receipt names the document's generation" });
    doc.sequence.steps.forEach((step, index) => {
      if (step.expectedGenerationId !== doc.generationId) ctx.addIssue({ code: "custom", path: ["sequence", "steps", index, "expectedGenerationId"], message: "steps pin the document's generation" });
      if (step.assignmentId !== doc.assignment.assignmentId) ctx.addIssue({ code: "custom", path: ["sequence", "steps", index, "assignmentId"], message: "steps belong to the document's assignment" });
      const summary = doc.stepSummaries[index];
      if (summary && (summary.stepIndex !== index || summary.occurrenceId !== step.occurrenceId)) {
        ctx.addIssue({ code: "custom", path: ["stepSummaries", index], message: "summary must describe the step at its index" });
      }
    });
  });
export type LessonSequenceDocument = z.infer<typeof lessonSequenceDocumentSchema>;

/* -------------------------------- Delivery -------------------------------- */

/** The body of a resolve call: the step request, exactly as the sequence listed it. */
export const lessonDeliveryRequestSchema = z.object({ contract: z.literal(LESSON_DELIVERY_CONTRACT), request: servedStepRequestSchema }).strict();
export type LessonDeliveryRequest = z.infer<typeof lessonDeliveryRequestSchema>;

/**
 * `aivo.lesson-delivery.v1`: one step, resolved. `delivery` is the
 * `ServedLessonDelivery` the screens' resolver returns.
 */
export const lessonDeliveryDocumentSchema = z
  .object({
    contract: z.literal(LESSON_DELIVERY_CONTRACT),
    stepIndex: z.number().int().min(0).max(7),
    evidence: z.enum(STUDIO_EVIDENCE_CEILINGS),
    /** `aivo.lesson-step-key.v1` for this step: the key of its saved work. */
    stepKey: studioStepKeySchema,
    delivery: servedLessonDeliverySchema,
  })
  .strict()
  .superRefine((doc, ctx) => {
    if (doc.stepKey !== studioStepKey(doc.delivery)) ctx.addIssue({ code: "custom", path: ["stepKey"], message: "stepKey must be the key of this delivery" });
  });
export type LessonDeliveryDocument = z.infer<typeof lessonDeliveryDocumentSchema>;

/* --------------------------------- Journey -------------------------------- */

/** `LessonCursor`: what `journey.load` and `journey.advance` return. */
export const lessonCursorSchema = z.object({ stepIndex: z.number().int().min(0).max(7), complete: z.boolean() }).strict();
export type LessonCursor = z.infer<typeof lessonCursorSchema>;

/** The check status a step can advance on: the `StepState.checkStatus` of the screens. */
export const JOURNEY_CHECK_STATUSES = ["matched", "review"] as const satisfies readonly StudioCheckStatus[];
export type JourneyCheckStatus = (typeof JOURNEY_CHECK_STATUSES)[number];

/**
 * Where a step's work stands, from the server's own records:
 *   - `not_started`: nothing saved;
 *   - `draft_saved`: saved work that is not the checked attempt (never
 *     checked, or edited since the last check);
 *   - `submitted`: the saved work is a checked attempt, the first on the step;
 *   - `revised`: the saved work is a checked attempt that revises an earlier one;
 *   - `skipped`: an explicit pass was recorded. The screens have no skip
 *     control today, so they never cause this state.
 */
export const JOURNEY_STEP_STATES = ["not_started", "draft_saved", "submitted", "revised", "skipped"] as const;
export type JourneyStepState = (typeof JOURNEY_STEP_STATES)[number];

const journeyStepSchema = z
  .object({
    stepIndex: z.number().int().min(0).max(7),
    occurrenceId: servedIdentifierSchema,
    state: z.enum(JOURNEY_STEP_STATES),
    /** The saved revision of the step's work; 0 = nothing saved. */
    workRevision: z.number().int().min(0),
    /** The server's check of the work as it is saved now; null when there is none. */
    checkStatus: z.enum(JOURNEY_CHECK_STATUSES).nullable(),
  })
  .strict()
  .superRefine((step, ctx) => {
    if ((step.state === "not_started") !== (step.workRevision === 0)) ctx.addIssue({ code: "custom", path: ["workRevision"], message: "revision 0 means not started, and only that" });
    if (step.checkStatus !== null && step.state !== "submitted" && step.state !== "revised") {
      ctx.addIssue({ code: "custom", path: ["checkStatus"], message: "only a checked attempt has a check status" });
    }
  });

/** How a journey reply came about. `held` = the request was understood and the cursor did not move. */
export const JOURNEY_OUTCOMES = ["loaded", "advanced", "replayed", "held"] as const;
/** Why the cursor did not move. Neither is an error; the learner's work is kept. */
export const JOURNEY_HELD_REASONS = ["evidence_not_verified", "next_step_not_released"] as const;

/**
 * `aivo.lesson-journey.v1`: where the learner is in one generation.
 * `cursor` is the `LessonCursor` the screens' journey port returns.
 */
export const lessonJourneyDocumentSchema = z
  .object({
    contract: z.literal(LESSON_JOURNEY_CONTRACT),
    generationId: servedIdentifierSchema,
    assignment: z.object({ assignmentId: servedIdentifierSchema, occurrenceId: servedIdentifierSchema }).strict(),
    cursor: lessonCursorSchema,
    /** The step the cursor is on, by identity. */
    currentStep: z.object({ stepIndex: z.number().int().min(0).max(7), occurrenceId: servedIdentifierSchema }).strict(),
    steps: z.array(journeyStepSchema).min(1).max(8),
    outcome: z.enum(JOURNEY_OUTCOMES),
    heldReason: z.enum(JOURNEY_HELD_REASONS).optional(),
    updatedAt: timestamp,
  })
  .strict()
  .superRefine((doc, ctx) => {
    const last = doc.steps.length - 1;
    // The screens' own rule (`safeCursor`).
    if (doc.cursor.stepIndex > last || (doc.cursor.complete && doc.cursor.stepIndex !== last)) ctx.addIssue({ code: "custom", path: ["cursor"], message: "cursor is outside the sequence" });
    const current = doc.steps[doc.cursor.stepIndex];
    if (doc.currentStep.stepIndex !== doc.cursor.stepIndex || (current && current.occurrenceId !== doc.currentStep.occurrenceId)) {
      ctx.addIssue({ code: "custom", path: ["currentStep"], message: "currentStep must be the step the cursor is on" });
    }
    doc.steps.forEach((step, index) => {
      if (step.stepIndex !== index) ctx.addIssue({ code: "custom", path: ["steps", index, "stepIndex"], message: "steps are listed in order" });
    });
    if (new Set(doc.steps.map((step) => step.occurrenceId)).size !== doc.steps.length) ctx.addIssue({ code: "custom", path: ["steps"], message: "step occurrences are distinct" });
    if ((doc.outcome === "held") !== (doc.heldReason !== undefined)) ctx.addIssue({ code: "custom", path: ["heldReason"], message: "heldReason is given exactly when the outcome is held" });
  });
export type LessonJourneyDocument = z.infer<typeof lessonJourneyDocumentSchema>;

/** The body of `journey.load(sequence)`. */
export const lessonJourneyLoadRequestSchema = z.object({ contract: z.literal(LESSON_JOURNEY_CONTRACT), sequence: lessonSequenceValueSchema }).strict();
export type LessonJourneyLoadRequest = z.infer<typeof lessonJourneyLoadRequestSchema>;

/** `JourneyAdvance`: what the screens pass to `journey.advance`. */
export const journeyAdvanceSchema = z
  .object({
    sequence: lessonSequenceValueSchema,
    stepIndex: z.number().int().min(0).max(7),
    step: servedStepRequestSchema,
    studioId: servedIdentifierSchema,
    studioVersion: servedIdentifierSchema,
    /** The step key of the work the learner checked. */
    draftKey: studioStepKeySchema,
    /** The check the client saw. A claim: the server advances on its own record only. */
    checkStatus: z.enum(JOURNEY_CHECK_STATUSES),
  })
  .strict()
  .superRefine((advance, ctx) => {
    const step = advance.sequence.steps[advance.stepIndex];
    if (!step || JSON.stringify(step) !== JSON.stringify(servedStepRequestSchema.parse(advance.step))) {
      ctx.addIssue({ code: "custom", path: ["step"], message: "step must be the sequence's step at stepIndex" });
    }
    const key = parseStudioStepKey(advance.draftKey);
    if (key && (key.studioId !== advance.studioId || key.studioVersion !== advance.studioVersion || key.identity.occurrenceId !== advance.step.occurrenceId || key.identity.generationId !== advance.step.expectedGenerationId)) {
      ctx.addIssue({ code: "custom", path: ["draftKey"], message: "draftKey must name this step" });
    }
  });
export type JourneyAdvance = z.infer<typeof journeyAdvanceSchema>;

/** The body of `journey.advance(input)`. */
export const lessonJourneyAdvanceRequestSchema = z.object({ contract: z.literal(LESSON_JOURNEY_CONTRACT), advance: journeyAdvanceSchema }).strict();
export type LessonJourneyAdvanceRequest = z.infer<typeof lessonJourneyAdvanceRequestSchema>;

/* ----------------------------------- Work --------------------------------- */

/** The body of `ports.load(key)`. */
export const lessonWorkLoadRequestSchema = z.object({ contract: z.literal(LESSON_WORK_CONTRACT), draftKey: studioStepKeySchema }).strict();
export type LessonWorkLoadRequest = z.infer<typeof lessonWorkLoadRequestSchema>;

/**
 * The reply to a load. `session` is what `ports.load` returns: null when
 * nothing is saved for this step of this generation. `revision` is the
 * `baseRevision` of the next save.
 */
export const lessonWorkDocumentSchema = z
  .object({
    contract: z.literal(LESSON_WORK_CONTRACT),
    draftKey: studioStepKeySchema,
    /** The saved revision; 0 = nothing saved. */
    revision: z.number().int().min(0),
    savedAt: timestamp.nullable(),
    session: studioSessionSchema.nullable(),
    /**
     * The receipt of `session.work` as it stands: the receipt of its check
     * when that work has been checked and not edited since, otherwise the
     * draft receipt. Null when nothing is saved. Its `revision` can be older
     * than the document's: a save that changes only the fresh task or the
     * hint flag is a new revision of the session and leaves the checked work,
     * and its receipt, as they were.
     */
    receipt: learnerWorkReceiptSchema.nullable(),
  })
  .strict()
  .superRefine((doc, ctx) => {
    const empty = doc.revision === 0;
    if (empty !== (doc.session === null) || empty !== (doc.savedAt === null) || empty !== (doc.receipt === null)) {
      ctx.addIssue({ code: "custom", path: ["revision"], message: "revision 0 means nothing is saved, and only that" });
    }
    if (doc.receipt && doc.receipt.revision > doc.revision) ctx.addIssue({ code: "custom", path: ["receipt", "revision"], message: "the receipt cannot be about a later revision" });
  });
export type LessonWorkDocument = z.infer<typeof lessonWorkDocumentSchema>;

/**
 * The body of `ports.save(key, session)`, with the revision the session was
 * edited from (`learner-work/v1` semantics: 0 = never saved).
 */
export const lessonWorkSaveRequestSchema = z
  .object({
    contract: z.literal(LESSON_WORK_CONTRACT),
    draftKey: studioStepKeySchema,
    baseRevision: z.number().int().min(0),
    session: studioSessionSchema,
    /** The mode the learner is working in, when the client knows it. */
    inputMode: z.enum(STUDIO_RESPONSE_MODES).optional(),
  })
  .strict();
export type LessonWorkSaveRequest = z.infer<typeof lessonWorkSaveRequestSchema>;

/**
 * The reply to a save. The same fields as the merged draft route
 * (`{ saved, replayed, revision, savedAt, receipt }`); `replayed` is true
 * when an identical retry was answered from the stored save.
 */
export const lessonWorkSaveResponseSchema = z
  .object({
    contract: z.literal(LESSON_WORK_CONTRACT),
    draftKey: studioStepKeySchema,
    saved: z.literal(true),
    replayed: z.boolean(),
    revision: z.number().int().min(1),
    savedAt: timestamp,
    receipt: learnerWorkReceiptSchema,
  })
  .strict()
  .superRefine((doc, ctx) => {
    if (doc.receipt.status !== "draft") ctx.addIssue({ code: "custom", path: ["receipt", "status"], message: "a save is a draft" });
    if (doc.receipt.revision !== doc.revision) ctx.addIssue({ code: "custom", path: ["receipt", "revision"], message: "the receipt is about the saved revision" });
  });
export type LessonWorkSaveResponse = z.infer<typeof lessonWorkSaveResponseSchema>;

/* ---------------------------------- Check --------------------------------- */

/**
 * The four outcomes the front end asked for, and the receipt each one is.
 * They are read from the receipt; they are not a second field on the wire.
 */
export const STUDIO_DISPOSITIONS = ["practice", "observed", "pending_review", "independent"] as const;
export type StudioDisposition = (typeof STUDIO_DISPOSITIONS)[number];

/** The receipt status and reason code of each outcome. `independent` has no reason code. */
export const STUDIO_DISPOSITION_RECEIPT = {
  practice: { status: "unassessed", reasonCode: "practice_only" },
  observed: { status: "supported", reasonCode: "assisted_observation" },
  pending_review: { status: "submitted", reasonCode: "adult_review_pending" },
  independent: { status: "independent", reasonCode: null },
} as const satisfies Record<StudioDisposition, { status: LearnerWorkReceipt["status"]; reasonCode: string | null }>;

type ReceiptFacts = Pick<LearnerWorkReceipt, "status" | "reasonCode"> & Partial<Pick<LearnerWorkReceipt, "assistance">>;

/** The front end's outcome for a receipt, or null when the receipt is none of the four. */
export function studioDispositionOf(receipt: ReceiptFacts): StudioDisposition | null {
  if (receipt.status === "independent") return "independent";
  if (receipt.status === "supported" && (receipt.reasonCode === STUDIO_DISPOSITION_RECEIPT.observed.reasonCode || receipt.assistance === "observation")) return "observed";
  if (receipt.status === "submitted" && receipt.reasonCode === STUDIO_DISPOSITION_RECEIPT.pending_review.reasonCode) return "pending_review";
  if (receipt.status === "unassessed" && receipt.reasonCode === STUDIO_DISPOSITION_RECEIPT.practice.reasonCode) return "practice";
  return null;
}

/**
 * The screens' `Check.status` for a receipt. The receipt is the record; the
 * check status is this reading of it, and nothing else.
 *
 *   receipt.status                         | Check.status
 *   ---------------------------------------+-------------
 *   independent                            | matched
 *   supported (hint, retry after feedback) | matched
 *   supported (an observation)             | review
 *   submitted, review pending              | review
 *   submitted, any other reason            | revise
 *   unassessed                             | review
 *   draft, conflict, skipped               | empty
 */
export function studioCheckStatusFor(receipt: ReceiptFacts): StudioCheckStatus {
  switch (receipt.status) {
    case "independent":
      return "matched";
    case "supported":
      return studioDispositionOf(receipt) === "observed" ? "review" : "matched";
    case "submitted":
      return receipt.reasonCode === STUDIO_DISPOSITION_RECEIPT.pending_review.reasonCode ? "review" : "revise";
    case "unassessed":
      return "review";
    default:
      return "empty";
  }
}

/** The screens open the fresh task on exactly these two check statuses. */
export function studioTransferOffered(status: StudioCheckStatus): boolean {
  return status === "matched" || status === "review";
}

/**
 * The body of `ports.check(studio, work, { key, hintUsed })`. `attemptKey`
 * names the attempt: a new key per check, the same key on a transport retry.
 * `baseRevision` is the saved revision the work was taken from.
 */
export const lessonCheckRequestSchema = z
  .object({
    contract: z.literal(LESSON_CHECK_CONTRACT),
    draftKey: studioStepKeySchema,
    attemptKey: z.string().regex(/^[A-Za-z0-9_.~-]{1,128}$/),
    baseRevision: z.number().int().min(0),
    work: studioSubmittedWorkSchema,
    /** True when the learner opened the hint before this check. */
    hintUsed: z.boolean(),
    inputMode: z.enum(STUDIO_RESPONSE_MODES).optional(),
  })
  .strict();
export type LessonCheckRequest = z.infer<typeof lessonCheckRequestSchema>;

/**
 * The reply to a check. `check` is what `ports.check` returns: the status
 * and ONE cue about the learner's work. `workReceipt` is the record.
 */
export const lessonCheckResponseSchema = z
  .object({
    contract: z.literal(LESSON_CHECK_CONTRACT),
    draftKey: studioStepKeySchema,
    check: studioCheckSchema,
    workReceipt: learnerWorkReceiptSchema,
    /** Whether the fresh task is offered now. */
    transferOffered: z.boolean(),
    /** True when the same `attemptKey` was answered from the stored verdict. */
    replayed: z.boolean(),
    /** The saved revision the receipt is about. */
    revision: z.number().int().min(0),
  })
  .strict()
  .superRefine((doc, ctx) => {
    if (doc.check.status !== studioCheckStatusFor(doc.workReceipt)) ctx.addIssue({ code: "custom", path: ["check", "status"], message: "the check status is read from the receipt" });
    if (doc.transferOffered !== studioTransferOffered(doc.check.status)) ctx.addIssue({ code: "custom", path: ["transferOffered"], message: "the fresh task is offered on matched and review only" });
    if (doc.workReceipt.revision !== doc.revision) ctx.addIssue({ code: "custom", path: ["workReceipt", "revision"], message: "the receipt is about the saved revision" });
    if (doc.check.status !== "empty" && doc.check.message.trim().length === 0) ctx.addIssue({ code: "custom", path: ["check", "message"], message: "a recorded attempt has a cue" });
  });
export type LessonCheckResponse = z.infer<typeof lessonCheckResponseSchema>;

/** The journey state of a step whose latest receipt is `receipt` (null = nothing saved). */
export function journeyStepStateFor(receipt: Pick<LearnerWorkReceipt, "status" | "revisedFrom"> | null): JourneyStepState {
  if (!receipt) return "not_started";
  if (receipt.status === "draft" || receipt.status === "conflict") return "draft_saved";
  if (receipt.status === "skipped") return "skipped";
  return receipt.revisedFrom ? "revised" : "submitted";
}

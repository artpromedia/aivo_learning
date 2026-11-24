/**
 * learner-work/v1: the learner's actual work on a step, as it is saved,
 * restored and submitted.
 *
 * This extends the two contracts that already exist; it is not a second
 * store or a second attempt model:
 *   - the versioned draft (`PUT /lesson-shell/:sessionId/task-draft`,
 *     `TaskDraftRecord`, optimistic `baseRevision`) gains an optional
 *     `work` envelope, and is no longer limited to task-support steps;
 *   - the answer attempt (`answerRequestSchema`, one attempt key = one
 *     durable verdict) gains an optional `work` submission, and its verdict
 *     gains a `workReceipt`.
 *
 * What the envelope carries:
 *   - typed steps, edits of a served starter or of earlier work, structured
 *     placements and symbol selections, as bounded structured values;
 *   - ink, voice and photo-derived work by ARTIFACT REFERENCE only. The
 *     schemas are strict: there is no field a stroke list, an audio clip or
 *     an image can ride in. A runtime authorizes every reference against the
 *     store that owns the artifact before it stores the reference;
 *   - the learner's interpretation of an artifact (what the ink or the
 *     recording says). `unconfirmed` stays editable in a draft and is never
 *     submitted as a response; `confirmed` is the learner's own statement;
 *   - a confirmed SOURCE STIMULUS (the worksheet question a photo was read
 *     into), kept in its own field with its own digest. It is never part of
 *     the response and is never scored as one.
 *
 * The receipt (`LearnerWorkReceipt`) says what a piece of saved or submitted
 * work is: draft, submitted, supported, independent, skipped, unassessed or
 * conflict. It carries identifiers, revisions and digests only: no learner
 * text, no media, no answer.
 *
 * Client-safe: zod, the stage protocol's operation schema and the canonical
 * JSON helper. Hashing is the runtime's job (`canonicalLearnerWorkResponse`
 * is the text it hashes), so the browser and the servers agree on identity
 * without a crypto dependency here.
 */
import { z } from "zod";
import { SemanticOperationSchema } from "@aivo/tutor-surface-protocol";
import { stableStringify } from "./answer-receipt.js";

export const LEARNER_WORK_CONTRACT_VERSION = "learner-work/v1" as const;

/** Bound on one serialized work envelope (same budget as a task draft). */
export const LEARNER_WORK_MAX_BYTES = 16 * 1024;
export const LEARNER_WORK_MAX_PARTS = 64;

const workId = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:~-]+$/);
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/* ------------------------------ Artifacts -------------------------------- */

export const LEARNER_WORK_CAPTURE_MODES = ["ink", "voice", "photo"] as const;
export type LearnerWorkCaptureMode = (typeof LEARNER_WORK_CAPTURE_MODES)[number];

/**
 * A reference to an artifact another store owns. Never the artifact:
 *   - `ink`: a scratch-pad artifact revision (and, optionally, the
 *     recognition record the interpretation came from);
 *   - `voice`: a speech-eval attempt, by its receipt (`attemptId`, `digest`);
 *   - `photo`: an uploaded homework page (and, optionally, the assignment
 *     version that read it).
 */
export const learnerWorkArtifactRefSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("ink"),
      scratchPadSessionId: z.string().min(1).max(128),
      artifactId: z.string().min(1).max(128),
      artifactRevision: z.number().int().min(1).max(10_000),
      recognitionId: z.string().min(1).max(128).optional(),
    })
    .strict(),
  z.object({ kind: z.literal("voice"), attemptId: z.string().uuid(), digest: sha256Hex }).strict(),
  z
    .object({
      kind: z.literal("photo"),
      artifactId: z.string().uuid(),
      assignmentId: z.string().uuid().optional(),
      assignmentVersion: z.number().int().min(1).max(10_000).optional(),
    })
    .strict(),
]);
export type LearnerWorkArtifactRef = z.infer<typeof learnerWorkArtifactRefSchema>;

export const LEARNER_WORK_INTERPRETATION_STATUSES = ["unconfirmed", "confirmed"] as const;
export type LearnerWorkInterpretationStatus = (typeof LEARNER_WORK_INTERPRETATION_STATUSES)[number];

/**
 * What an artifact says, in the learner's words. `text` is null for work
 * that has no reading (a drawing). An unconfirmed interpretation is a
 * recognizer's or a helper's guess: it is saved, shown and editable, and a
 * runtime refuses to submit it as the learner's response.
 */
export const learnerWorkInterpretationSchema = z
  .object({
    status: z.enum(LEARNER_WORK_INTERPRETATION_STATUSES),
    text: z.string().max(2000).nullable(),
  })
  .strict();
export type LearnerWorkInterpretation = z.infer<typeof learnerWorkInterpretationSchema>;

/** Why a capture surface could not be used. Never a miss, never a response. */
export const LEARNER_WORK_CAPTURE_DENIED_REASONS = ["permission_denied", "no_consent", "policy", "unsupported", "unavailable"] as const;
export type LearnerWorkCaptureDeniedReason = (typeof LEARNER_WORK_CAPTURE_DENIED_REASONS)[number];

/* -------------------------------- Parts ---------------------------------- */

export const LEARNER_WORK_PART_KINDS = ["typed_step", "edit", "placement", "selection", "artifact", "capture_denied", "observation"] as const;
export type LearnerWorkPartKind = (typeof LEARNER_WORK_PART_KINDS)[number];

/** C17: who recorded an observation of the learner. Never the learner. */
export const LEARNER_WORK_OBSERVER_ROLES = ["adult", "partner"] as const;
export type LearnerWorkObserverRole = (typeof LEARNER_WORK_OBSERVER_ROLES)[number];

/**
 * C17: what the observer saw. The first four are the observation ladder the
 * kindergarten and Pre-K observation records use; `declined` means the
 * observer chose not to observe. `not_observed` and `declined` say nothing
 * about the learner: neither is ever a miss.
 */
export const LEARNER_WORK_OBSERVATION_STATUSES = ["independent", "prompted", "partner_assisted", "not_observed", "declined"] as const;
export type LearnerWorkObservationStatus = (typeof LEARNER_WORK_OBSERVATION_STATUSES)[number];

export const learnerWorkPartSchema = z.discriminatedUnion("kind", [
  /** One typed line of working. Order is the order of `parts`. */
  z.object({ kind: z.literal("typed_step"), id: workId, text: z.string().max(2000) }).strict(),
  /**
   * The learner's changed text for `targetId`: a served starter region, or
   * the id of an earlier part. The original is whatever was served or saved
   * under that id; it is not repeated here.
   */
  z.object({ kind: z.literal("edit"), id: workId, targetId: workId, text: z.string().max(4000) }).strict(),
  /** Structured placements on a surface (place / remove / order / set-value). */
  z.object({ kind: z.literal("placement"), id: workId, surfaceId: workId, operations: z.array(SemanticOperationSchema).max(256) }).strict(),
  /** Chosen ids on a surface (choices, symbols, an AAC board). */
  z.object({ kind: z.literal("selection"), id: workId, surfaceId: workId, ids: z.array(workId).max(64) }).strict(),
  /** Ink, voice or photo-derived work: the reference and what it says. */
  z.object({ kind: z.literal("artifact"), id: workId, ref: learnerWorkArtifactRefSchema, interpretation: learnerWorkInterpretationSchema }).strict(),
  /** A capture the learner could not or chose not to give. No artifact exists. */
  z
    .object({
      kind: z.literal("capture_denied"),
      id: workId,
      mode: z.enum(LEARNER_WORK_CAPTURE_MODES),
      reason: z.enum(LEARNER_WORK_CAPTURE_DENIED_REASONS),
    })
    .strict(),
  /**
   * C17, additive: an adult's or a partner's observation of the learner on
   * this step. It is a record made by someone else, never the learner's own
   * response: a runtime refuses it from a learner caller and never reads it
   * as an independent demonstration. `mode` names how the learner was
   * observed (an option id of the served task). The observer's note, when
   * there is one, is a separate `typed_step` part: free text stays in the
   * parts that already carry free text.
   */
  z
    .object({
      kind: z.literal("observation"),
      id: workId,
      observerRole: z.enum(LEARNER_WORK_OBSERVER_ROLES),
      status: z.enum(LEARNER_WORK_OBSERVATION_STATUSES),
      mode: workId.optional(),
    })
    .strict(),
]);
export type LearnerWorkPart = z.infer<typeof learnerWorkPartSchema>;

/* ------------------------------- Stimulus -------------------------------- */

/**
 * The confirmed source the learner is responding to (a worksheet question
 * read from a photo, or typed in). It is bound to the same learner, session,
 * item version and attempt as the response, and it is kept apart from it:
 * its own field, its own digest, never scored. `revision` only moves
 * forward; a material correction of the source is a new revision and the
 * learner's `parts` are kept.
 */
export const learnerWorkStimulusSchema = z
  .object({
    revision: z.number().int().min(1).max(10_000),
    /** The source artifact, or null for a source that was typed in. */
    ref: learnerWorkArtifactRefSchema.nullable(),
    interpretation: learnerWorkInterpretationSchema,
  })
  .strict();
export type LearnerWorkStimulus = z.infer<typeof learnerWorkStimulusSchema>;

/* ------------------------------- Envelope -------------------------------- */

/**
 * What a submission of this work is:
 *   - `response`: the learner's answer (the default);
 *   - `skipped`: an explicit pass. Recorded, never scored;
 *   - `capture_denied`: the response needed a capture that was not
 *     available. Recorded, never scored, never a miss; the learner stays on
 *     the step and can answer another way.
 * A draft keeps the value it was saved with; it only takes effect on submit.
 */
export const LEARNER_WORK_DISPOSITIONS = ["response", "skipped", "capture_denied"] as const;
export type LearnerWorkDisposition = (typeof LEARNER_WORK_DISPOSITIONS)[number];

/** How the work is being given (the answer request's input modes). */
export const LEARNER_WORK_RESPONSE_MODES = ["tap", "type", "pen", "voice", "aac", "switch", "partner", "look", "draw", "ink"] as const;
export type LearnerWorkResponseMode = (typeof LEARNER_WORK_RESPONSE_MODES)[number];

export const learnerWorkSchema = z
  .object({
    contractVersion: z.literal(LEARNER_WORK_CONTRACT_VERSION),
    disposition: z.enum(LEARNER_WORK_DISPOSITIONS).default("response"),
    /** View state restored on resume. Not part of the work's identity. */
    responseMode: z.enum(LEARNER_WORK_RESPONSE_MODES).optional(),
    /** View state restored on resume: the part to return focus to. */
    focusPartId: workId.optional(),
    /**
     * C17, additive. View state restored on resume: how many strokes the
     * drawing surface held on the client that drew them. The strokes
     * themselves are not here (ink is work only by artifact reference), so
     * this number is not part of the work's identity and is never evidence.
     */
    inkStrokeCount: z.number().int().min(0).max(100_000).optional(),
    parts: z.array(learnerWorkPartSchema).max(LEARNER_WORK_MAX_PARTS),
    stimulus: learnerWorkStimulusSchema.nullable().default(null),
  })
  .strict()
  .superRefine((work, ctx) => {
    const ids = work.parts.map((part) => part.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["parts"], message: "part ids must be unique" });
    if (work.focusPartId && !ids.includes(work.focusPartId)) ctx.addIssue({ code: "custom", path: ["focusPartId"], message: "focusPartId must name a part" });
    if (work.disposition === "capture_denied" && !work.parts.some((part) => part.kind === "capture_denied")) {
      ctx.addIssue({ code: "custom", path: ["disposition"], message: "capture_denied needs a capture_denied part" });
    }
  });
export type LearnerWork = z.infer<typeof learnerWorkSchema>;
export type LearnerWorkInput = z.input<typeof learnerWorkSchema>;

/**
 * What saved or submitted work is bound to. `planVersion` is always
 * required. `itemKey` + `itemVersion` name the banked item and are required
 * exactly when the step carries one; a step without a banked item is
 * identified by the runtime's own digest of the served step
 * (`TaskDraftRecord.stepDigest`), which a client never supplies.
 */
export const learnerWorkBindingSchema = z
  .object({
    itemKey: z.string().min(1).max(200).optional(),
    itemVersion: z.number().int().min(1).optional(),
    planVersion: z.number().int().min(0),
  })
  .strict()
  .refine((binding) => (binding.itemKey === undefined) === (binding.itemVersion === undefined), {
    message: "itemKey and itemVersion are given together or not at all",
  });
export type LearnerWorkBinding = z.infer<typeof learnerWorkBindingSchema>;

/** `answerRequestSchema.work`: the work one attempt submits. */
export const learnerWorkSubmissionSchema = z
  .object({
    binding: learnerWorkBindingSchema,
    /** The saved revision this submission was composed from (0 = never saved). */
    baseRevision: z.number().int().min(0),
    value: learnerWorkSchema,
  })
  .strict();
export type LearnerWorkSubmission = z.infer<typeof learnerWorkSubmissionSchema>;

/* -------------------------------- Identity ------------------------------- */

/**
 * The canonical text of the RESPONSE: the parts and the disposition. View
 * state (`responseMode`, `focusPartId`, `inkStrokeCount`) and the stimulus are not part of it,
 * so moving focus or correcting the source does not make the learner's work
 * a different piece of work.
 */
export function canonicalLearnerWorkResponse(work: Pick<LearnerWork, "contractVersion" | "disposition" | "parts">): string {
  return stableStringify({ contractVersion: work.contractVersion, disposition: work.disposition, parts: work.parts });
}

/** The canonical text of the stimulus, or null when there is none. */
export function canonicalLearnerWorkStimulus(work: Pick<LearnerWork, "stimulus">): string | null {
  return work.stimulus ? stableStringify(work.stimulus) : null;
}

/** Every artifact reference in the envelope, with where it sits. */
export function learnerWorkArtifactRefs(work: Pick<LearnerWork, "parts" | "stimulus">): Array<{ where: string; ref: LearnerWorkArtifactRef }> {
  const refs: Array<{ where: string; ref: LearnerWorkArtifactRef }> = [];
  for (const part of work.parts) if (part.kind === "artifact") refs.push({ where: part.id, ref: part.ref });
  if (work.stimulus?.ref) refs.push({ where: "stimulus", ref: work.stimulus.ref });
  return refs;
}

/** Where an interpretation is still a guess: part ids, and "stimulus". */
export function unconfirmedLearnerWork(work: Pick<LearnerWork, "parts" | "stimulus">): string[] {
  const open = work.parts.flatMap((part) => (part.kind === "artifact" && part.interpretation.status !== "confirmed" ? [part.id] : []));
  if (work.stimulus && work.stimulus.interpretation.status !== "confirmed") open.push("stimulus");
  return open;
}

/**
 * A description of the envelope that is safe to log: counts and modes. It
 * has no text, no reference id and no digest of short text.
 */
export function learnerWorkShape(work: Pick<LearnerWork, "disposition" | "parts" | "stimulus" | "responseMode">): {
  disposition: LearnerWorkDisposition;
  responseMode: LearnerWorkResponseMode | null;
  partCount: number;
  partKinds: Partial<Record<LearnerWorkPartKind, number>>;
  artifactModes: LearnerWorkCaptureMode[];
  captureDenied: LearnerWorkCaptureMode[];
  unconfirmed: number;
  hasStimulus: boolean;
} {
  const partKinds: Partial<Record<LearnerWorkPartKind, number>> = {};
  for (const part of work.parts) partKinds[part.kind] = (partKinds[part.kind] ?? 0) + 1;
  const modes = (values: LearnerWorkCaptureMode[]) => [...new Set(values)].sort();
  return {
    disposition: work.disposition,
    responseMode: work.responseMode ?? null,
    partCount: work.parts.length,
    partKinds,
    artifactModes: modes(work.parts.flatMap((part) => (part.kind === "artifact" ? [part.ref.kind] : []))),
    captureDenied: modes(work.parts.flatMap((part) => (part.kind === "capture_denied" ? [part.mode] : []))),
    unconfirmed: unconfirmedLearnerWork(work).length,
    hasStimulus: work.stimulus !== null && work.stimulus !== undefined,
  };
}

/* -------------------------------- Receipt -------------------------------- */

/**
 * What a piece of work is, as the runtime recorded it:
 *   - `draft`: saved, not submitted. Never scored;
 *   - `submitted`: an accepted submission with a durable verdict that is not
 *     a success (a miss the learner may revise, or work waiting for review);
 *   - `supported`: a success reached with help (a hint, a retry after
 *     feedback, guided practice, a modelled answer, solve-together);
 *   - `independent`: a counted success with none of that;
 *   - `skipped`: an explicit pass, or a task that was not attempted;
 *   - `unassessed`: accepted and kept, with no assessment made (no scorer,
 *     practice only, inconclusive, an access barrier, a denied capture);
 *   - `conflict`: the saved work is not what this request or this served
 *     item is based on. Nothing was overwritten.
 */
export const LEARNER_WORK_STATUSES = ["draft", "submitted", "supported", "independent", "skipped", "unassessed", "conflict"] as const;
export type LearnerWorkStatus = (typeof LEARNER_WORK_STATUSES)[number];

/** Statuses a committed verdict can have. */
export type LearnerWorkVerdictStatus = Exclude<LearnerWorkStatus, "draft" | "conflict">;

/**
 * CR-A: the help the RUNTIME recorded for the step this receipt is about.
 * One value, the strongest that applies, in this order:
 *   - `worked_example`: the item's answer was modelled to the learner (a
 *     worked example or try-with-me on the item, a complete model or answer
 *     reveal, the explainer's narration of this item, solve-together);
 *   - `cue`: a hint or cue was shown (a hint rung, a strategy prompt, a
 *     linguistic cue, a partial model), or the learner answered again after
 *     the runtime's feedback on a miss;
 *   - `observation`: the response is an adult's observation record (an
 *     adult-reviewed observational item), not the learner's scored answer;
 *   - `partner`: an adult was co-learning on this item, or the response was
 *     entered by a partner (`inputMode: "partner"`). Partner-assisted entry
 *     is an access route: on its own it never lowers `status`;
 *   - `none`: the runtime's ledgers for this step hold none of the above.
 * The field is ABSENT when the runtime cannot say (a receipt written before
 * the field existed, or guided practice whose reason is not one of these
 * categories). Absent means unknown, never `none`.
 */
export const LEARNER_WORK_ASSISTANCE = ["none", "cue", "worked_example", "partner", "observation"] as const;
export type LearnerWorkAssistance = (typeof LEARNER_WORK_ASSISTANCE)[number];

/** Assistance that is instructional help: work it touched is never `independent`. */
export const LEARNER_WORK_INSTRUCTIONAL_ASSISTANCE: readonly LearnerWorkAssistance[] = ["cue", "worked_example"];

/* ------------------------- Evidence binding (C17) ------------------------- */

/**
 * C17: what a committed submission IS as evidence, in one word. It is a
 * reading of `status` and `reasonCode` (`learnerWorkEvidenceOutcome`), never
 * a second verdict:
 *   - `accepted_attempt`: an accepted attempt that is not yet a success (a
 *     criterion was not met; the learner may revise);
 *   - `supported_success`: a success reached with instructional help;
 *   - `independent_demonstration`: a counted, unaided success on an
 *     eligible item;
 *   - `clarification_requested`: nothing could be read as a response yet
 *     (blank, an untouched starter, a part still empty, something that is
 *     not on the served task). The work is saved; never a miss;
 *   - `outside_rubric_review`: a rubric read the work and it is not one of
 *     the responses the rubric anticipates. Kept for review; never a miss;
 *   - `review_pending`: kept for a person or a scorer that has not read it
 *     (a rubric only a person applies, a scorer that was unavailable);
 *   - `non_assessable_access`: the response could not be given through an
 *     available route (a denied capture, a required support that was not
 *     there). Says nothing about the learner;
 *   - `observed`: an adult's or a partner's observation record;
 *   - `practice`: practice only, by design. Never counts;
 *   - `skipped`: an explicit pass;
 *   - `not_assessed`: accepted and kept with no assessment, for a reason
 *     that is none of the above.
 */
export const LEARNER_WORK_EVIDENCE_OUTCOMES = [
  "accepted_attempt",
  "supported_success",
  "independent_demonstration",
  "clarification_requested",
  "outside_rubric_review",
  "review_pending",
  "non_assessable_access",
  "observed",
  "practice",
  "skipped",
  "not_assessed",
] as const;
export type LearnerWorkEvidenceOutcome = (typeof LEARNER_WORK_EVIDENCE_OUTCOMES)[number];

/** Reasons of a `submitted` receipt whose work is waiting to be read. */
export const LEARNER_WORK_REVIEW_PENDING_REASONS = ["adult_review_pending", "outside_rubric_review", "rubric_review_pending", "scorer_unavailable"] as const;
/**
 * Reasons of a `supported` receipt that is an observation record, not the
 * learner's scored answer: the evidence adapter's two, the studio practice
 * try's (`practice_adult_observation`) and the lesson studio's
 * (`assisted_observation`).
 */
export const LEARNER_WORK_OBSERVATION_REASONS = ["adult_observation", "partner_observation", "practice_adult_observation", "assisted_observation"] as const;
/** Reasons of an `unassessed` receipt that asks the learner for something readable. */
export const LEARNER_WORK_CLARIFICATION_REASONS = [
  "blank_response",
  "unchanged_starter",
  "incomplete_response",
  "one_choice_needed",
  "response_not_on_served_task",
  "form_response_required",
] as const;
/** Reasons of an `unassessed` receipt where the route, not the learner, was the problem. */
export const LEARNER_WORK_ACCESS_REASONS = ["capture_denied", "required_support_unavailable"] as const;
/** Reasons of an `unassessed` receipt that is practice by design (plus every `practice_` reason of a studio practice step). */
export const LEARNER_WORK_PRACTICE_REASONS = ["practice_only", "studio_practice", "ungraded_step"] as const;

const oneOf = (list: readonly string[], value: string | null | undefined): boolean => typeof value === "string" && list.includes(value);

/** The evidence outcome a committed receipt's status and reason amount to. Pure. */
export function learnerWorkEvidenceOutcome(receipt: { status: LearnerWorkStatus; reasonCode?: string | null }): LearnerWorkEvidenceOutcome {
  const reason = receipt.reasonCode ?? null;
  switch (receipt.status) {
    case "independent":
      return "independent_demonstration";
    case "supported":
      return oneOf(LEARNER_WORK_OBSERVATION_REASONS, reason) ? "observed" : "supported_success";
    case "submitted":
      if (reason === "outside_rubric_review") return "outside_rubric_review";
      return oneOf(LEARNER_WORK_REVIEW_PENDING_REASONS, reason) ? "review_pending" : "accepted_attempt";
    case "skipped":
      return "skipped";
    default:
      if (oneOf(LEARNER_WORK_CLARIFICATION_REASONS, reason)) return "clarification_requested";
      if (oneOf(LEARNER_WORK_ACCESS_REASONS, reason)) return "non_assessable_access";
      // studio-practice-turn/v1 stamps every outcome of a practice step with a `practice_` reason.
      return oneOf(LEARNER_WORK_PRACTICE_REASONS, reason) || (reason ?? "").startsWith("practice_") ? "practice" : "not_assessed";
  }
}

/**
 * C17: what the submission was read against. Identifiers only: no criterion
 * text, no accepted value, no learner text.
 *   - `content`: the served content version (a generated activity's
 *     template, a studio task by its content-hashed id, an evidence form);
 *   - `servedDigest`: `sha256:<hex>` of the step as a learner client is
 *     served it (its client projection: no key, no rubric). Two receipts
 *     with the same digest were answered against the same served step; a
 *     step whose prompt, options or form changed has another digest. Set by
 *     a runtime that hashes; absent otherwise;
 *   - `rubricId`: the criterion set, or null when the step has none;
 *   - `scorer`: the approved scorer that read this response against that
 *     rubric, or null when none did. A scored claim (`independent`, a
 *     counted `supported`) on such a step is made only with a scorer here;
 *   - `method`: where the response went and how it was given. `route` says
 *     whether the input mode is one the step's own carrier lists
 *     (`primary`), one of its accessible equivalents (`accessible`), or
 *     neither (`other`). It is recorded, and it never changes credit: an
 *     equivalent response earns the same through any route.
 */
export const learnerWorkEvidenceSchema = z
  .object({
    outcome: z.enum(LEARNER_WORK_EVIDENCE_OUTCOMES),
    content: z
      .object({ kind: z.enum(["generated_activity", "studio_task", "evidence_form"]), id: z.string().min(1).max(200), version: z.number().int().min(1).max(9999) })
      .strict(),
    servedDigest: z.string().regex(/^sha256:[0-9a-f]{64}$/).optional(),
    rubricId: z.string().min(1).max(200).nullable(),
    scorer: z.string().min(1).max(80).nullable(),
    method: z
      .object({
        surfaceId: z.string().min(1).max(200),
        carrier: z.string().min(1).max(40),
        mode: z.enum(LEARNER_WORK_RESPONSE_MODES).nullable(),
        route: z.enum(["primary", "accessible", "other"]),
      })
      .strict(),
  })
  .strict();
export type LearnerWorkEvidence = z.infer<typeof learnerWorkEvidenceSchema>;

/** A link to earlier submitted work on the same step. Identifiers only. */
export const learnerWorkLinkSchema = z
  .object({ attemptKey: z.string().min(1).max(128), revision: z.number().int().min(0), workDigest: z.string().nullable() })
  .strict();
export type LearnerWorkLink = z.infer<typeof learnerWorkLinkSchema>;

export const learnerWorkReceiptSchema = z
  .object({
    contractVersion: z.literal(LEARNER_WORK_CONTRACT_VERSION),
    status: z.enum(LEARNER_WORK_STATUSES),
    lessonSessionId: z.string().min(1),
    stepId: z.string().min(1),
    binding: z.object({ itemKey: z.string().nullable(), itemVersion: z.number().int().nullable(), planVersion: z.number().int().min(0) }).strict(),
    /** The saved revision this receipt is about (0 = the attempt carried no saved work). */
    revision: z.number().int().min(0),
    /** `sha256:<hex>` of the response, or null when no envelope was saved. */
    workDigest: z.string().nullable(),
    /** The confirmed source, by revision and digest, apart from the response. */
    stimulus: z.object({ revision: z.number().int().min(1), digest: z.string(), confirmed: z.boolean() }).strict().nullable(),
    /** The attempt key of the submission; null for a draft or a conflict. */
    attemptKey: z.string().nullable(),
    /** The earlier submission this work revises; null for a first submission. */
    revisedFrom: learnerWorkLinkSchema.nullable(),
    /** False for every status except a counted `supported` or `independent`. */
    countsTowardMastery: z.boolean(),
    /** A stable code. Never free text. */
    reasonCode: z.string().max(80).nullable(),
    recordedAt: z.string(),
    /**
     * CR-A: the help the runtime recorded for this step (see
     * `LEARNER_WORK_ASSISTANCE`). Absent = not known; never read it as `none`.
     */
    assistance: z.enum(LEARNER_WORK_ASSISTANCE).optional(),
    /**
     * CR-A: how the work was given, as the runtime recorded it: the answer
     * request's `inputMode` for a submission, the saved envelope's
     * `responseMode` for a draft. Absent when none was recorded.
     */
    inputMode: z.enum(LEARNER_WORK_RESPONSE_MODES).optional(),
    /**
     * C17: what the submission was read against and what it is as evidence
     * (see `learnerWorkEvidenceSchema`). Present on a verdict receipt of a
     * step that carries a generated activity, a studio task or an evidence
     * form. Absent on every other receipt and on receipts written before the
     * field existed; absent means not bound, never "no rubric".
     */
    evidence: learnerWorkEvidenceSchema.optional(),
  })
  .strict();
export type LearnerWorkReceipt = z.infer<typeof learnerWorkReceiptSchema>;

/** The server's own facts about one committed verdict. Nothing here is a client claim. */
export interface LearnerWorkVerdictFacts {
  result: "correct" | "incorrect" | "support" | "accepted" | "recorded";
  masteryDelta: number;
  practice?: "independent" | "guided" | null;
  validity?: string | null;
  reasonCode?: string | null;
  countsTowardMastery?: boolean;
  /** Hints the ladder holds for this step at the attempt. */
  hintsUsed: number;
  /** Attempts on this step before this one. */
  priorAttempts: number;
  /** The exposure ledger says this item's answer was modelled to the learner. */
  answerExposed: boolean;
  /** The lesson is practice only: it records no skill evidence. */
  practiceOnly: boolean;
  disposition: LearnerWorkDisposition;
  /**
   * CR-A: why the step was passed, when the pass was the explicit unscored
   * alternative (`stimulus_unavailable`, `access_need`, `learner_choice`, …).
   * Used as the reason of a `skipped` receipt; absent = `learner_skipped`.
   */
  skipReason?: string | null;
  /** CR-A: the help the runtime recorded for this step (`learnerWorkAssistance`). */
  assistance?: LearnerWorkAssistance;
}

/** The runtime's own records of help on one step. Nothing here is a client claim, except `inputMode`, which is the request's. */
export interface LearnerWorkAssistanceFacts {
  /** Hint rungs the ladder holds for this step (the larger of the runtime's and the request's). */
  hintsUsed: number;
  /** Attempts on this step that the runtime answered with feedback before this one. */
  priorAttempts: number;
  /** The exposure ledger says this item's answer was modelled to the learner. */
  answerExposed: boolean;
  /** The committed verdict is a solve-together reveal. */
  solveTogether?: boolean;
  /** The runtime's guided-practice reason for this attempt, when it classified one. */
  practiceReason?: string | null;
  /** Kinds of every support the task-support ledger holds for this step. */
  supportKinds?: readonly string[];
  /** The response is an adult-observation record. */
  adultObservation?: boolean;
  /** The request's input mode. */
  inputMode?: string | null;
}

const WORKED_EXAMPLE_REASONS: ReadonlySet<string> = new Set(["worked_example_narrated", "worked_example_served", "answer_exposed_by_support"]);
const WORKED_EXAMPLE_SUPPORT_KINDS: ReadonlySet<string> = new Set(["complete_model", "answer_reveal"]);
const CUE_SUPPORT_KINDS: ReadonlySet<string> = new Set(["strategy_prompt", "linguistic_cue", "partial_model"]);
/** Guided-practice reasons that are none of the five categories: reported as unknown, never guessed. */
const UNCATEGORIZED_GUIDED_REASONS: ReadonlySet<string> = new Set(["teaching_guided_phase", "scored_lesson_practice", "target_read_aloud"]);

/**
 * The single `assistance` value for a step, from the runtime's records, or
 * undefined when they do not say. Pure and shared, so every runtime labels
 * the same way. An accommodation (read-aloud, repeat, symbol labels) is
 * access, never assistance, and is not counted here.
 */
export function learnerWorkAssistance(facts: LearnerWorkAssistanceFacts): LearnerWorkAssistance | undefined {
  const kinds = facts.supportKinds ?? [];
  const reason = facts.practiceReason ?? null;
  if (facts.answerExposed || facts.solveTogether || (reason !== null && WORKED_EXAMPLE_REASONS.has(reason)) || kinds.some((kind) => WORKED_EXAMPLE_SUPPORT_KINDS.has(kind))) {
    return "worked_example";
  }
  if (facts.hintsUsed > 0 || facts.priorAttempts > 0 || kinds.some((kind) => CUE_SUPPORT_KINDS.has(kind))) return "cue";
  if (facts.adultObservation) return "observation";
  if (reason === "adult_co_learning" || facts.inputMode === "partner") return "partner";
  if (reason !== null && UNCATEGORIZED_GUIDED_REASONS.has(reason)) return undefined;
  // task-support guided practice with no instructional record left in the ledger: not known.
  if (reason === "task_support_assistance") return undefined;
  return "none";
}

/**
 * The receipt status of a committed verdict. Pure, and shared so every
 * runtime classifies the same way. It can only narrow a claim: a result is
 * `independent` when it is correct, counted, unassisted and first-try; any
 * help makes it `supported`; anything the runtime did not assess is
 * `unassessed`. A skip, a denied capture, a draft and a conflict never count
 * toward mastery. CR-A: `independent` is never returned when `assistance`
 * is instructional (`cue`, `worked_example`). C17: nor for an observation
 * record or for work that is waiting to be read.
 */
export function classifyLearnerWork(facts: LearnerWorkVerdictFacts): {
  status: LearnerWorkVerdictStatus;
  countsTowardMastery: boolean;
  reasonCode: string | null;
} {
  const none = (status: LearnerWorkVerdictStatus, reasonCode: string | null) => ({ status, countsTowardMastery: false, reasonCode });
  const reason = facts.reasonCode ?? null;
  if (facts.disposition === "capture_denied") return none("unassessed", "capture_denied");
  if (facts.disposition === "skipped") return none("skipped", facts.skipReason ?? "learner_skipped");
  if (reason === "task_not_attempted") return none("skipped", reason);
  if (facts.validity === "access_barrier") return none("unassessed", reason ?? "required_support_unavailable");
  if (facts.validity === "inconclusive") return none("unassessed", reason ?? "inconclusive");
  // C17: work kept for a reader that has not read it yet (an adult, a rubric
  // only a person applies, a scorer that was unavailable, a response outside
  // the rubric). Accepted, never a miss, never a success.
  if (oneOf(LEARNER_WORK_REVIEW_PENDING_REASONS, reason)) return none("submitted", reason);
  // C17: an observation record. Supported at most, whatever level was seen.
  if (oneOf(LEARNER_WORK_OBSERVATION_REASONS, reason)) return none("supported", reason);
  if (facts.validity === "unscored" || facts.result === "recorded") return none("unassessed", reason ?? "not_scored");
  if (facts.result === "accepted") return none("unassessed", reason ?? "ungraded_step");
  if (facts.result === "incorrect") return none("submitted", reason);
  if (facts.result === "support") return none("supported", reason ?? "solve_together");
  if (facts.practiceOnly) return none("unassessed", "practice_only");
  const counts = facts.countsTowardMastery ?? facts.masteryDelta > 0;
  const supported = (reasonCode: string) => ({ status: "supported" as const, countsTowardMastery: counts, reasonCode });
  if (facts.practice === "guided") return supported(reason ?? "guided_practice");
  if (facts.answerExposed) return supported("answer_exposed_by_support");
  if (facts.hintsUsed > 0) return supported("hint_used");
  if (facts.priorAttempts > 0) return supported("revised_after_feedback");
  // CR-A: any instructional help the runtime recorded for the step. The
  // branches above already cover it; this keeps the rule true by itself.
  if (facts.assistance !== undefined && LEARNER_WORK_INSTRUCTIONAL_ASSISTANCE.includes(facts.assistance)) return supported("assistance_recorded");
  if (!counts) return none("unassessed", reason ?? "no_mastery_credit");
  return { status: "independent", countsTowardMastery: true, reasonCode: null };
}

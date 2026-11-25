/**
 * k-lesson/1 learner work: what a kindergarten step answer, draft and
 * receipt carry beyond the original `{ choiceId, placements, touchTrace }`.
 *
 * This is an extension of two contracts that already exist, not a third:
 *   - the kindergarten answer contract (`k-lesson/1`, tutor-svc
 *     `POST /api/tutor/k-lessons/:sessionId/steps/:stepId/answer`). The old
 *     body is still accepted exactly as it was. A body that names a
 *     `responseMode` is the extended form;
 *   - learner-work/v1 (`./learner-work.ts`). Artifact references, the
 *     interpretation status, the dispositions, the capture-denied reasons
 *     and the receipt are that contract's own types. Nothing here defines a
 *     second reference format or a second status vocabulary.
 *
 * What the extended body can say about one step:
 *   - how the response was given (`responseMode`);
 *   - ink, voice or photo work, by ARTIFACT REFERENCE only (`artifactRef`).
 *     The schemas are strict: there is no field that strokes, an SVG, audio
 *     or an image can ride in. The service authorizes every reference
 *     against the store that owns the artifact;
 *   - an adult's observation of the learner (`observation`), on the shared
 *     four-level ladder. It is what an adult saw, never a score;
 *   - a deferral (`defer`): an explicit, unscored "not now" that leaves the
 *     step open for a later attempt;
 *   - an access failure (`capture_denied`): the capture the step needed
 *     could not be used. Never a miss.
 *
 * None of these is scored by the service. A drawing, a recording, a symbol
 * selection on a step with no key, an observation, a deferral and an access
 * failure are recorded and never count toward mastery; the receipt says so.
 *
 * Client-safe: zod and learner-work/v1 only.
 */
import { z } from "zod";
import {
  LEARNER_WORK_CAPTURE_DENIED_REASONS,
  LEARNER_WORK_CAPTURE_MODES,
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_DISPOSITIONS,
  LEARNER_WORK_INTERPRETATION_STATUSES,
  learnerWorkArtifactRefSchema,
  learnerWorkInterpretationSchema,
  learnerWorkReceiptSchema,
  learnerWorkSchema,
  type LearnerWork,
  type LearnerWorkDisposition,
} from "./learner-work.js";

export const K_LESSON_WORK_CONTRACT = "k-lesson/1" as const;

/**
 * How one kindergarten response is given. One vocabulary for the whole
 * answer body:
 *   - `choice`, `placements`, `touch`: the original scored responses (a
 *     chosen card, items sorted into bins, a chosen card with its
 *     touch-to-count trace);
 *   - `symbol`: a selection made on a symbol or AAC board. On a step that
 *     has choices it is a `choiceId` and is scored like any choice; on a
 *     step that has none it is `symbolIds`, kept and never scored;
 *   - `ink`, `voice`, `photo`: work held by another store, by reference;
 *   - `observation`: an adult's observation of the learner;
 *   - `defer`: an explicit, unscored deferral;
 *   - `capture_denied`: the capture the step needed was not available.
 */
export const K_RESPONSE_MODES = ["choice", "placements", "touch", "symbol", "ink", "voice", "photo", "observation", "defer", "capture_denied"] as const;
export type KResponseMode = (typeof K_RESPONSE_MODES)[number];

/** The modes that carry an `artifactRef`; each names its reference kind. */
export const K_ARTIFACT_RESPONSE_MODES = ["ink", "voice", "photo"] as const;
export type KArtifactResponseMode = (typeof K_ARTIFACT_RESPONSE_MODES)[number];

/** The adult observation ladder (the same four levels as prek-observation/1 and the K facilitator observations). */
export const K_OBSERVATION_LEVELS = ["independent", "prompted", "partner_assisted", "not_observed"] as const;
export type KObservationLevel = (typeof K_OBSERVATION_LEVELS)[number];

/** One attempt key names one durable record. No `:` (the speech attempt key has the same rule). */
export const K_ATTEMPT_KEY_RE = /^[A-Za-z0-9_.~-]{1,128}$/;
export const K_SYMBOL_IDS_MAX = 16;

const kId = z.string().min(1).max(120).regex(/^[A-Za-z0-9_.:~-]+$/);

const kWorkFields = {
  responseMode: z.enum(K_RESPONSE_MODES),
  /** A learner-work/v1 artifact reference. Required for `ink`, `voice` and `photo`; refused otherwise. */
  artifactRef: learnerWorkArtifactRefSchema.optional(),
  /**
   * Whether the learner confirmed the captured work is theirs to hand in.
   * `text` is always null here: a kindergarten record keeps no free text.
   */
  interpretation: learnerWorkInterpretationSchema.optional(),
  /** `symbol` on a step without choices: the chosen symbol ids, in order. */
  symbolIds: z.array(kId).min(1).max(K_SYMBOL_IDS_MAX).optional(),
  /** `observation`: what the adult saw. */
  observation: z.object({ level: z.enum(K_OBSERVATION_LEVELS) }).strict().optional(),
  /** `capture_denied`: which capture, and why it could not be used. */
  captureDenied: z
    .object({ mode: z.enum(LEARNER_WORK_CAPTURE_MODES), reason: z.enum(LEARNER_WORK_CAPTURE_DENIED_REASONS) })
    .strict()
    .optional(),
};

type KWorkFieldValues = {
  responseMode: KResponseMode;
  artifactRef?: unknown;
  interpretation?: { status: string; text: string | null };
  symbolIds?: string[];
  observation?: unknown;
  captureDenied?: unknown;
};

const isArtifactMode = (mode: KResponseMode): mode is KArtifactResponseMode => (K_ARTIFACT_RESPONSE_MODES as readonly string[]).includes(mode);

/** Each mode carries exactly the fields it needs and none of another mode's. */
function checkModeFields(work: KWorkFieldValues, ctx: z.RefinementCtx, options: { interpretationRequired: boolean }): void {
  const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (isArtifactMode(work.responseMode)) {
    const ref = work.artifactRef as { kind?: string } | undefined;
    if (!ref) issue("artifactRef", `${work.responseMode} needs an artifactRef`);
    else if (ref.kind !== work.responseMode) issue("artifactRef", `${work.responseMode} needs an artifactRef of kind ${work.responseMode}`);
    if (options.interpretationRequired && !work.interpretation) issue("interpretation", `${work.responseMode} needs an interpretation status`);
  } else {
    if (work.artifactRef !== undefined) issue("artifactRef", "artifactRef is only accepted with ink, voice or photo");
    if (work.interpretation !== undefined) issue("interpretation", "interpretation is only accepted with ink, voice or photo");
  }
  if (work.interpretation && work.interpretation.text !== null) issue("interpretation", "interpretation.text must be null");
  if (work.symbolIds !== undefined && work.responseMode !== "symbol") issue("symbolIds", "symbolIds is only accepted with symbol");
  if ((work.observation !== undefined) !== (work.responseMode === "observation")) issue("observation", "observation is given with the observation mode, and only with it");
  if ((work.captureDenied !== undefined) !== (work.responseMode === "capture_denied")) issue("captureDenied", "captureDenied is given with the capture_denied mode, and only with it");
}

/**
 * The fields an extended answer adds to `{ taskId, taskVersion, choiceId?,
 * placements?, touchTrace? }`. `attemptKey` makes the submission
 * idempotent: a retry with the same key and the same work replays the
 * record, and the same key with other work is refused.
 */
export const kAnswerWorkSchema = z
  .object({
    ...kWorkFields,
    attemptKey: z.string().regex(K_ATTEMPT_KEY_RE),
    /** The saved draft revision this answer was composed from. Checked when given. */
    baseRevision: z.number().int().min(0).optional(),
  })
  .strict()
  .superRefine((work, ctx) => checkModeFields(work, ctx, { interpretationRequired: true }));
export type KAnswerWork = z.infer<typeof kAnswerWorkSchema>;

/** The fields a draft save adds to `{ taskId, taskVersion, choiceId?, placements?, touchTrace? }`. */
export const kDraftWorkSchema = z
  .object({
    ...kWorkFields,
    /** The revision this save is based on (0 = nothing saved yet). */
    baseRevision: z.number().int().min(0),
  })
  .strict()
  .superRefine((work, ctx) => checkModeFields(work, ctx, { interpretationRequired: false }));
export type KDraftWork = z.infer<typeof kDraftWorkSchema>;

/** What a submission in this mode is, in learner-work/v1 terms. */
export function kDispositionOf(mode: KResponseMode): LearnerWorkDisposition {
  if (mode === "defer") return "skipped";
  if (mode === "capture_denied") return "capture_denied";
  return "response";
}

/**
 * The learner-work/v1 envelope of an extended answer or draft: the
 * disposition and the parts that are not already in the original fields
 * (an artifact, a symbol selection, a denied capture). Null for the scored
 * modes, whose response is `choiceId` / `placements` / `touchTrace`.
 */
export function kLearnerWorkValue(work: Pick<KAnswerWork, "responseMode" | "artifactRef" | "interpretation" | "symbolIds" | "captureDenied">): LearnerWork | null {
  const envelope = (parts: unknown[]): LearnerWork =>
    learnerWorkSchema.parse({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, disposition: kDispositionOf(work.responseMode), parts, stimulus: null });
  switch (work.responseMode) {
    case "ink":
    case "voice":
    case "photo":
      return envelope([{ kind: "artifact", id: "response", ref: work.artifactRef, interpretation: work.interpretation ?? { status: "unconfirmed", text: null } }]);
    case "symbol":
      return work.symbolIds ? envelope([{ kind: "selection", id: "response", surfaceId: "symbols", ids: work.symbolIds }]) : null;
    case "capture_denied":
      return envelope([{ kind: "capture_denied", id: "capture", mode: work.captureDenied?.mode, reason: work.captureDenied?.reason }]);
    case "defer":
    case "observation":
      return envelope([]);
    default:
      return null;
  }
}

/* -------------------------------- Receipt -------------------------------- */

/**
 * Whether an adult can review what was kept:
 *   - `pending`: an adult review of this answer is queued;
 *   - `available`: the learner's work is kept (by reference, or as a symbol
 *     selection) with no verdict, and no review is queued for it;
 *   - `reviewed`: kept work (a drawing, a recording or a photo) that an
 *     adult the learner is assigned to, or a guardian, has looked at. It
 *     says only that: no score, no verdict and no mastery come with it;
 *   - `none`: there is nothing to review.
 */
export const K_REVIEW_STATES = ["none", "available", "pending", "reviewed"] as const;
export type KReviewState = (typeof K_REVIEW_STATES)[number];

/**
 * The receipt of one kindergarten record: a submitted attempt or a saved
 * draft. `work` is the learner-work/v1 receipt, and its `status` and
 * `countsTowardMastery` are the service's own classification; the other
 * fields say what kind of record it is. Identifiers, modes and statuses
 * only: no artifact id, no learner content.
 */
export const kStepWorkReceiptSchema = z
  .object({
    contract: z.literal(K_LESSON_WORK_CONTRACT),
    work: learnerWorkReceiptSchema,
    /** The attempt number on this step; null for a draft. */
    attemptNo: z.number().int().min(1).nullable(),
    /** Null for a record made with the original body. */
    responseMode: z.enum(K_RESPONSE_MODES).nullable(),
    disposition: z.enum(LEARNER_WORK_DISPOSITIONS),
    artifact: z.object({ kind: z.enum(LEARNER_WORK_CAPTURE_MODES), interpretation: z.enum(LEARNER_WORK_INTERPRETATION_STATUSES) }).strict().nullable(),
    observation: z.object({ level: z.enum(K_OBSERVATION_LEVELS), observedByRole: z.string().max(32) }).strict().nullable(),
    captureDenied: z.object({ mode: z.enum(LEARNER_WORK_CAPTURE_MODES), reason: z.enum(LEARNER_WORK_CAPTURE_DENIED_REASONS) }).strict().nullable(),
    review: z.enum(K_REVIEW_STATES),
    /** The step is still owed a response: this record is a draft, a deferral or an access failure. */
    retryAvailable: z.boolean(),
  })
  .strict();
export type KStepWorkReceipt = z.infer<typeof kStepWorkReceiptSchema>;

export type KEvidenceKind = "independent" | "supported" | "reviewable" | "none";

/**
 * What a receipt is evidence of, read from the service's classification:
 *   - `independent`: a counted, unassisted success;
 *   - `supported`: a success or an observation reached with help;
 *   - `reviewable`: kept work, or an answer, that an adult can review and
 *     that carries no credit of its own;
 *   - `none`: a draft, a deferral, an access failure, a miss, or a step that
 *     is not graded.
 * Only `independent` is independent evidence.
 */
export function kEvidenceKind(receipt: Pick<KStepWorkReceipt, "work" | "review">): KEvidenceKind {
  if (receipt.work.status === "independent" && receipt.work.countsTowardMastery) return "independent";
  if (receipt.work.status === "supported") return "supported";
  if (receipt.review !== "none") return "reviewable";
  return "none";
}

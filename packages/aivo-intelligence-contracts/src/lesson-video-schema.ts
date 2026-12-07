import { z } from "zod";

import { AIVO_SFT_BCP47_RE } from "./aivo-tutor-training-example.js";
import {
  OVERVIEW_SHOT_MOTIONS,
  OVERVIEW_SHOT_SUBJECTS,
  OVERVIEW_SHOT_TEMPLATES,
  SHOT_REVIEW_REASONS,
  VIDEO_CLIP_RESOLUTIONS,
  type ClipGateReceipt,
  type ExplainerPresentationPreference,
  type GeneratedOverviewExtension,
  type OverviewLevelInput,
  type OverviewShotList,
  type ShotReviewVerdict,
  type VideoClipJobRequest,
  type VideoClipJobStatus,
} from "./lesson-video.js";
import { OPERATIONAL_GRADE_BANDS } from "./subject-measurement.js";

const text = z.string().min(1);
const grade = z.enum(OPERATIONAL_GRADE_BANDS);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const digest = z.string().regex(/^sha256:[0-9a-f]{64}$/);
const seed = z.number().int().safe();
const approved = z.literal(true);

export const overviewLevelInputSchema = z.object({
  deliveryLevel: grade,
  readingDemand: grade.nullable(),
  source: z.literal("lesson_cell"),
}).strict() satisfies z.ZodType<OverviewLevelInput>;

export const overviewLevelInputWireSchema = z.object({
  delivery_level: grade,
  reading_demand: grade.nullable(),
  source: z.literal("lesson_cell"),
}).strict();

const extensionContent = {
  locale: z.string().regex(AIVO_SFT_BCP47_RE),
  ideas: z.array(z.object({
    title: text,
    chunks: z.array(text.max(160)).max(6),
  }).strict()).max(4),
  misconceptions: z.array(z.object({ mistake: text, correction: text }).strict()).max(3),
  connections: z.array(text).max(2),
};

const workedExamples = z.array(z.object({
  id: text,
  prompt: text,
  steps: z.array(text),
  answer: text,
  check: text.optional(),
}).strict()).max(3);

const extensionProvenance = z.object({
  writerRole: z.literal("aivo-tutor"),
  writerModelRef: text,
  promptVersion: text,
  verifierRole: z.literal("aivo-reasoner"),
  verifierModelRef: text.nullable(),
}).strict();

const extensionWireProvenance = z.object({
  writer_role: z.literal("aivo-tutor"),
  writer_model_ref: text,
  prompt_version: text,
  verifier_role: z.literal("aivo-reasoner"),
  verifier_model_ref: text.nullable(),
}).strict();

const verificationChecks = z.object({
  factsMatchLesson: z.boolean(),
  levelFit: z.boolean(),
  noLessonItemRevealed: z.boolean(),
  objectiveAligned: z.boolean(),
}).strict();

const verificationWireChecks = z.object({
  facts_match_lesson: z.boolean(),
  level_fit: z.boolean(),
  no_lesson_item_revealed: z.boolean(),
  objective_aligned: z.boolean(),
}).strict();

const extension = z.object({
  ...extensionContent,
  extensionId: text,
  lessonContentHash: digest,
  level: overviewLevelInputSchema,
  workedExamples,
  provenance: extensionProvenance,
  verification: z.object({
    status: z.enum(["rejected", "not_run"]),
    checks: verificationChecks,
    verdictId: text.nullable(),
  }).strict(),
}).strict();

const extensionWire = z.object({
  ...extensionContent,
  extension_id: text,
  lesson_content_hash: digest,
  level: overviewLevelInputWireSchema,
  worked_examples: workedExamples,
  provenance: extensionWireProvenance,
  verification: z.object({
    status: z.enum(["rejected", "not_run"]),
    checks: verificationWireChecks,
    verdict_id: text.nullable(),
  }).strict(),
}).strict();

// A successful verdict has a reviewer and explicitly passes every required check.
export const generatedOverviewExtensionSchema = z.union([
  extension,
  extension.extend({
    provenance: extensionProvenance.extend({ verifierModelRef: text }),
    verification: z.object({
      status: z.literal("verified"),
      checks: verificationChecks.extend({
        factsMatchLesson: approved,
        levelFit: approved,
        noLessonItemRevealed: approved,
        objectiveAligned: approved,
      }),
      verdictId: text,
    }).strict(),
  }),
]) satisfies z.ZodType<GeneratedOverviewExtension>;

export const generatedOverviewExtensionWireSchema = z.union([
  extensionWire,
  extensionWire.extend({
    provenance: extensionWireProvenance.extend({ verifier_model_ref: text }),
    verification: z.object({
      status: z.literal("verified"),
      checks: verificationWireChecks.extend({
        facts_match_lesson: approved,
        level_fit: approved,
        no_lesson_item_revealed: approved,
        objective_aligned: approved,
      }),
      verdict_id: text,
    }).strict(),
  }),
]);

const shotFields = {
  template: z.enum(OVERVIEW_SHOT_TEMPLATES),
  subjects: z.array(z.enum(OVERVIEW_SHOT_SUBJECTS)).min(1),
  motion: z.enum(OVERVIEW_SHOT_MOTIONS),
  seed,
};

export const overviewShotListSchema = z.object({
  overviewId: text,
  shots: z.array(z.object({
    ...shotFields,
    shotId: text,
    sceneId: text,
    keyframeRef: text,
    durationS: z.literal(5),
  }).strict()).max(4),
}).strict() satisfies z.ZodType<OverviewShotList>;

export const overviewShotListWireSchema = z.object({
  overview_id: text,
  shots: z.array(z.object({
    ...shotFields,
    shot_id: text,
    scene_id: text,
    keyframe_ref: text,
    duration_s: z.literal(5),
  }).strict()).max(4),
}).strict();

const reviewFields = {
  approved: z.boolean(),
  reasons: z.array(z.enum(SHOT_REVIEW_REASONS)),
};

export const shotReviewVerdictSchema = z.object({
  shotId: text,
  ...reviewFields,
}).strict() satisfies z.ZodType<ShotReviewVerdict>;

export const shotReviewVerdictWireSchema = z.object({
  shot_id: text,
  ...reviewFields,
}).strict();

const keyframe = z.object({ uri: text, sha256 }).strict();
const clipFields = {
  model: z.literal("aivo-video"),
  steps: z.literal(4),
  resolution: z.enum(VIDEO_CLIP_RESOLUTIONS),
  frames: z.literal(81),
  seed,
  prompt: text,
};

const clipRequest = z.object({ ...clipFields, negativePrompt: text }).strict();
const clipWireRequest = z.object({ ...clipFields, negative_prompt: text }).strict();

export const videoClipJobRequestSchema = z.discriminatedUnion("variant", [
  clipRequest.extend({ variant: z.literal("i2v-a14b"), keyframe }),
  clipRequest.extend({ variant: z.literal("t2v-a14b"), keyframe: z.null() }),
  clipRequest.extend({ variant: z.literal("ti2v-5b"), keyframe: keyframe.nullable() }),
]) satisfies z.ZodType<VideoClipJobRequest>;

export const videoClipJobRequestWireSchema = z.discriminatedUnion("variant", [
  clipWireRequest.extend({ variant: z.literal("i2v-a14b"), keyframe }),
  clipWireRequest.extend({ variant: z.literal("t2v-a14b"), keyframe: z.null() }),
  clipWireRequest.extend({ variant: z.literal("ti2v-5b"), keyframe: keyframe.nullable() }),
]);

const elapsedMs = z.number().int().nonnegative().safe();
const timings = z.object({
  queue: elapsedMs.optional(),
  inference: elapsedMs.optional(),
  total: elapsedMs.optional(),
}).strict();

const artifact = keyframe.extend({ frames: z.literal(81), fps: z.number().finite().positive() });

const videoStatus = z.object({
  jobId: text,
  timingsMs: timings,
  weightsDigest: digest,
  loraDigest: digest,
}).strict();

const videoWireStatus = z.object({
  job_id: text,
  timings_ms: timings,
  weights_digest: digest,
  lora_digest: digest,
}).strict();

export const videoClipJobStatusSchema = z.discriminatedUnion("status", [
  videoStatus.extend({ status: z.enum(["queued", "running"]), artifact: z.null(), error: z.null() }),
  videoStatus.extend({ status: z.literal("succeeded"), artifact, error: z.null() }),
  videoStatus.extend({ status: z.literal("failed"), artifact: z.null(), error: text }),
]) satisfies z.ZodType<VideoClipJobStatus>;

export const videoClipJobStatusWireSchema = z.discriminatedUnion("status", [
  videoWireStatus.extend({ status: z.enum(["queued", "running"]), artifact: z.null(), error: z.null() }),
  videoWireStatus.extend({ status: z.literal("succeeded"), artifact, error: z.null() }),
  videoWireStatus.extend({ status: z.literal("failed"), artifact: z.null(), error: text }),
]);

const check = z.object({
  passed: z.boolean(),
  checker: text,
  modelRef: text.nullable(),
  modelDigest: digest.nullable(),
  reasonCodes: z.array(text),
}).strict();

const checkWire = z.object({
  passed: z.boolean(),
  checker: text,
  model_ref: text.nullable(),
  model_digest: digest.nullable(),
  reason_codes: z.array(text),
}).strict();

const passedCheck = check.extend({ passed: approved });
const passedWireCheck = checkWire.extend({ passed: approved });

const receipt = z.object({
  clipId: text,
  frameSafety: check,
  depiction: check,
  onScreenText: check,
  photosensitivity: check,
  visionReview: check,
  c2paManifestDigest: digest.nullable(),
  passed: z.literal(false),
}).strict();

const receiptWire = z.object({
  clip_id: text,
  frame_safety: checkWire,
  depiction: checkWire,
  on_screen_text: checkWire,
  photosensitivity: checkWire,
  vision_review: checkWire,
  c2pa_manifest_digest: digest.nullable(),
  passed: z.literal(false),
}).strict();

export const clipGateReceiptSchema = z.discriminatedUnion("passed", [
  receipt,
  receipt.extend({
    passed: approved,
    frameSafety: passedCheck,
    depiction: passedCheck,
    onScreenText: passedCheck,
    photosensitivity: passedCheck,
    visionReview: passedCheck,
  }),
]) satisfies z.ZodType<ClipGateReceipt>;

export const clipGateReceiptWireSchema = z.discriminatedUnion("passed", [
  receiptWire,
  receiptWire.extend({
    passed: approved,
    frame_safety: passedWireCheck,
    depiction: passedWireCheck,
    on_screen_text: passedWireCheck,
    photosensitivity: passedWireCheck,
    vision_review: passedWireCheck,
  }),
]);

const firstOffer = z.enum(["overview", "preview"]);
const pace = z.enum(["standard", "slower"]);

export const explainerPresentationPreferenceSchema = z.object({
  firstOffer,
  pace,
}).strict() satisfies z.ZodType<ExplainerPresentationPreference>;

export const explainerPresentationPreferenceWireSchema = z.object({ first_offer: firstOffer, pace }).strict();

export const LESSON_VIDEO_CONTRACT_SCHEMAS = {
  OverviewLevelInput: overviewLevelInputSchema,
  OverviewLevelInputWire: overviewLevelInputWireSchema,
  GeneratedOverviewExtension: generatedOverviewExtensionSchema,
  GeneratedOverviewExtensionWire: generatedOverviewExtensionWireSchema,
  OverviewShotList: overviewShotListSchema,
  OverviewShotListWire: overviewShotListWireSchema,
  ShotReviewVerdict: shotReviewVerdictSchema,
  ShotReviewVerdictWire: shotReviewVerdictWireSchema,
  VideoClipJobRequest: videoClipJobRequestSchema,
  VideoClipJobRequestWire: videoClipJobRequestWireSchema,
  VideoClipJobStatus: videoClipJobStatusSchema,
  VideoClipJobStatusWire: videoClipJobStatusWireSchema,
  ClipGateReceipt: clipGateReceiptSchema,
  ClipGateReceiptWire: clipGateReceiptWireSchema,
  ExplainerPresentationPreference: explainerPresentationPreferenceSchema,
  ExplainerPresentationPreferenceWire: explainerPresentationPreferenceWireSchema,
} as const;

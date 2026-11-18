import { z } from "zod";
import { registeredStudioSupported } from "./studio-registry.js";
import { SpatialSceneSchema } from "./learner-input.js";

export const REGISTERED_STUDIO_RENDERER_KEYS = ["sage", "spark", "chrono", "atlas", "echo", "harmony", "pixel", "forge", "muse", "cadence", "vigor", "lingua", "compass", "nova"] as const;
export type RegisteredStudioRendererKey = typeof REGISTERED_STUDIO_RENDERER_KEYS[number];
const studioRendererKey = z.enum(REGISTERED_STUDIO_RENDERER_KEYS).refine((key) => registeredStudioSupported(key, 1), "unregistered Studio renderer");

const id = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:-]+$/);
const text = z.string().min(1).max(8000).refine((value) => !/<\/?[a-z!]|javascript:|data:|<svg/i.test(value), "plain text required");
const revision = z.number().int().nonnegative();
const point = z.number().finite().min(0).max(1);
export const LessonRefSchema = z.object({ sessionId: id, problemId: id, revision }).strict();
export const TextCueSchema = z.object({ id, text, lang: z.string().min(2).max(40).regex(/^[A-Za-z0-9-]+$/) }).strict();
const cues = z.array(TextCueSchema).min(1).max(32);

export const StageAssetSchema = z.object({
  assetId: id,
  format: z.enum(["audio/mpeg", "audio/mp4", "image/png", "image/jpeg", "image/webp"]),
  path: z.string().max(512).regex(/^\/api\/lesson-shell\/assets\/[A-Za-z0-9_-]+$/),
}).strict();
export const NarrationSchema = z.object({
  cueRevision: revision, cues,
  asset: StageAssetSchema.extend({
    format: z.enum(["audio/mpeg", "audio/mp4"]), durationMs: z.number().int().positive().max(600000),
    windows: z.array(z.object({ cueId: id, startMs: z.number().int().nonnegative(), endMs: z.number().int().positive() }).strict().refine((w) => w.endMs > w.startMs)).max(128),
  }).strict().optional(),
}).strict().superRefine((value, ctx) => {
  const ids = new Set(value.cues.map((cue) => cue.id));
  if (value.asset?.windows.some((window) => !ids.has(window.cueId) || window.endMs > value.asset!.durationMs)) ctx.addIssue({ code: "custom", message: "invalid cue window" });
});

export const WorkspaceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choices"), surfaceId: id, options: z.array(z.object({ id, label: text }).strict()).min(2).max(32) }).strict(),
  z.object({ kind: z.literal("text"), surfaceId: id, maxLength: z.number().int().positive().max(8000), purpose: z.enum(["answer", "reflection"]) }).strict(),
  z.object({ kind: z.literal("instruction"), surfaceId: id }).strict(),
  z.object({ kind: z.literal("fraction-bar"), surfaceId: id, wholeId: id, divisions: z.array(z.number().int().positive().max(100)).min(1).max(32), transferKey: id, scene: SpatialSceneSchema.optional() }).strict(),
  z.object({ kind: z.literal("spatial"), surfaceId: id, sceneId: id, transferKey: id, scene: SpatialSceneSchema.optional() }).strict(),
  z.object({ kind: z.literal("ink"), surfaceId: id, templateId: id, purpose: z.enum(["scratch", "answer"]) }).strict(),
  z.object({ kind: z.literal("speech"), surfaceId: id, audioPolicy: z.enum(["permitted", "alternative-required"]), alternateSurfaceId: id.optional() }).strict(),
  z.object({ kind: z.literal("registered-studio"), surfaceId: id, rendererKey: studioRendererKey, rendererVersion: z.literal(1) }).strict(),
]);
export const SemanticOperationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("place"), objectId: id, targetId: id, x: point.optional(), y: point.optional(), operationId: id.optional() }).strict(),
  z.object({ kind: z.literal("remove"), objectId: id }).strict(),
  z.object({ kind: z.literal("order"), objectIds: z.array(id).max(128) }).strict(),
  z.object({ kind: z.literal("set-value"), objectId: id, value: z.number().finite().min(-1000000).max(1000000) }).strict(),
]);
const operations = z.array(SemanticOperationSchema).max(256);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const AttemptEvidenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("selection"), surfaceId: id, ids: z.array(id).min(1).max(32) }).strict(),
  z.object({ kind: z.literal("text"), surfaceId: id, value: z.string().max(8000) }).strict(),
  z.object({ kind: z.literal("manipulation"), surfaceId: id, operations, answerText: z.string().max(400).optional() }).strict(),
  z.object({ kind: z.literal("ink-ref"), surfaceId: id, attemptId: id, digest }).strict(),
  z.object({ kind: z.literal("voice-ref"), surfaceId: id, attemptId: id, digest }).strict(),
]);
export const WorkspaceDraftSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("selection"), surfaceId: id, ids: z.array(id).max(32) }).strict(),
  z.object({ kind: z.literal("text"), surfaceId: id, value: z.string().max(8000) }).strict(),
  z.object({ kind: z.literal("spatial"), surfaceId: id, operations, answerText: z.string().max(400).optional() }).strict(),
  z.object({ kind: z.literal("ink"), surfaceId: id, purpose: z.enum(["scratch", "answer"]), attemptId: id, digest }).strict(),
  z.object({ kind: z.literal("speech"), surfaceId: id, attemptId: id, digest }).strict(),
  z.object({ kind: z.literal("registered-studio"), surfaceId: id, rendererKey: studioRendererKey, operations }).strict(),
]);
export const LearnerStageCapabilitiesSchema = z.object({
  version: z.literal(1), rendererVersions: z.array(z.literal(1)).min(1).max(1),
  inputKinds: z.array(z.enum(["selection", "text", "manipulation", "ink-ref", "voice-ref"])).max(5),
  responseModes: z.array(z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look"])).max(8),
  scopedAttemptReceipts: z.boolean(), scopedCompletionReceipts: z.boolean(),
  spatialWorkspaceV1: z.boolean().optional(),
}).strict();
export const LearnerSnapshotV1Schema = z.object({
  version: z.literal(1), ref: LessonRefSchema, position: z.number().int().nonnegative().max(10000), skillId: id,
  locale: z.string().min(2).max(40).regex(/^[A-Za-z0-9-]+$/), prompt: cues,
  narration: NarrationSchema.optional(), workspace: WorkspaceSchema, fallbackWorkspace: WorkspaceSchema.optional(),
  allowedActions: z.array(z.enum(["submit", "continue", "help", "replay", "break", "exit"])).min(1).max(6),
}).strict();
export const ScaffoldPatchV1Schema = z.object({
  version: z.literal(1), sessionId: id, problemId: id, patchId: id, baseRevision: revision, revision,
  decisionId: id, support: z.enum(["access", "hint", "representation", "worked-example", "walkthrough"]),
  prompt: cues.optional(), narration: NarrationSchema.optional(), workspace: WorkspaceSchema.optional(),
  draftPolicy: z.enum(["retain", "map", "park"]),
  provenance: z.object({
    source: z.enum(["authored-variant", "deterministic-representation", "generated-safe-fallback"]),
    policyId: id, accommodationRevision: id.nullable().optional(), requestId: id, stepId: id,
    basePlanVersion: revision, structural: z.boolean(),
  }).strict().optional(),
  exposesAnswer: z.boolean().optional(), originalViewRestorable: z.boolean().optional(), parentConcept: id.optional(), anchors: z.array(id).max(64).optional(),
  draftMap: z.array(z.object({ from: id, to: id }).strict()).max(128).optional(),
  walkthrough: z.array(z.object({ id, cue: TextCueSchema, sceneId: id.optional(), model: z.object({
    kind: z.literal("fraction-bars"), wholeId: id,
    bars: z.array(z.object({ id, den: z.number().int().min(1).max(12), fill: z.number().int().min(0), label: text.optional() }).strict().refine((bar) => bar.fill <= bar.den, "fill exceeds whole")).min(1).max(4),
  }).strict().superRefine((model, ctx) => {
    if (new Set(model.bars.map((bar) => bar.id)).size !== model.bars.length) ctx.addIssue({ code: "custom", message: "bar ids must be unique" });
  }).optional() }).strict()).min(1).max(32).optional(),
}).strict().superRefine((patch, ctx) => {
  const advisory = patch.revision === patch.baseRevision && patch.provenance?.structural === false && !patch.workspace && (patch.support === "access" || patch.support === "hint");
  if (patch.revision <= patch.baseRevision && !advisory) ctx.addIssue({ code: "custom", message: "revision must advance unless advisory" });
  if (patch.support === "walkthrough" && !patch.walkthrough) ctx.addIssue({ code: "custom", message: "walkthrough steps required" });
  if (patch.walkthrough && new Set(patch.walkthrough.map((step) => step.id)).size !== patch.walkthrough.length) ctx.addIssue({ code: "custom", message: "walkthrough step ids must be unique" });
  const exposedHint = patch.support === "hint" && patch.provenance?.structural === false && !patch.workspace && !!patch.walkthrough;
  if (patch.exposesAnswer && patch.support !== "worked-example" && patch.support !== "walkthrough" && !exposedHint) ctx.addIssue({ code: "custom", message: "answer exposure requires a model or authored hint" });
  if (patch.draftPolicy === "map" && !patch.draftMap?.length) ctx.addIssue({ code: "custom", message: "explicit draft mapping required" });
});
export const StageCompletionReceiptSchema = z.object({
  completionId: id, sessionId: id, completedAt: z.string().datetime({ offset: true }),
  masteryStatus: z.enum(["mastered", "practice-completed", "pending"]),
}).strict();
export const StageCommandSchema = z.object({
  commandId: id, ref: LessonRefSchema,
  authority: z.object({
    supportsRevision: revision.optional(), planVersion: revision,
    profileRevisionId: id.nullable().optional(), hintsUsed: z.number().int().nonnegative().max(1000),
    inputMode: z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look", "draw", "ink"]),
  }).strict().optional(),
  payload: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("attempt"), response: AttemptEvidenceSchema }).strict(),
    z.object({ kind: z.literal("request-support"), reason: z.enum(["learner-help", "verified-difficulty", "required-support"]) }).strict(),
    z.object({ kind: z.literal("complete"), completionOpId: id }).strict(),
  ]),
}).strict();
export const StageResultSchema = z.object({
  ref: LessonRefSchema, commandId: id, receiptId: id,
  verdict: z.enum(["correct", "retry", "accepted-unscored", "unreadable"]), advance: z.boolean(),
}).strict();
export const StageReceiptSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("attempt"), result: StageResultSchema }).strict(),
  z.object({ kind: z.literal("completion"), completionOpId: id, receipt: StageCompletionReceiptSchema }).strict(),
  z.object({ kind: z.literal("support"), commandId: id, patch: ScaffoldPatchV1Schema }).strict(),
  z.object({ kind: z.literal("support-unavailable"), commandId: id, ref: LessonRefSchema, reason: z.enum(["material-unavailable", "policy-refused", "required-support-unmet", "offline", "stale"]), practiceOnly: z.boolean() }).strict(),
]);
export const UnsupportedStageSchema = z.object({
  kind: z.literal("unsupported"), reason: z.enum(["renderer", "capability", "receipt", "policy"]),
  compatibleFallback: z.literal("lesson-shell"),
}).strict();
export const LearnerStageEnvelopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("snapshot"), capabilities: LearnerStageCapabilitiesSchema, snapshot: LearnerSnapshotV1Schema }).strict(),
  UnsupportedStageSchema,
]);

export type LessonRef = z.infer<typeof LessonRefSchema>;
export type StageIdentity = LessonRef;
export type LearnerSnapshotV1 = z.infer<typeof LearnerSnapshotV1Schema>;
export type ScaffoldPatchV1 = z.infer<typeof ScaffoldPatchV1Schema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
export type WorkspaceDraft = z.infer<typeof WorkspaceDraftSchema>;
export type SemanticOperation = z.infer<typeof SemanticOperationSchema>;
export type AttemptEvidence = z.infer<typeof AttemptEvidenceSchema>;
export type StageCommand = z.infer<typeof StageCommandSchema>;
export type StageResult = z.infer<typeof StageResultSchema>;
export type StageReceipt = z.infer<typeof StageReceiptSchema>;
export type StageCompletionReceipt = z.infer<typeof StageCompletionReceiptSchema>;
export type LearnerStageCapabilities = z.infer<typeof LearnerStageCapabilitiesSchema>;
export type LearnerStageEnvelope = z.infer<typeof LearnerStageEnvelopeSchema>;
export type Verdict = StageResult["verdict"];

export function parseLearnerStageEnvelope(value: unknown): LearnerStageEnvelope | null {
  try {
    if (JSON.stringify(value).length > 65536) return null;
    const result = LearnerStageEnvelopeSchema.safeParse(value);
    return result.success ? result.data : null;
  } catch { return null; }
}

const stageLocale = z.string().min(2).max(40).regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);
const segmentFields = { id, locale: stageLocale, text: text.refine((value) => value.length <= 600, "segment too long"), captionText: text.refine((value) => value.length <= 600, "segment too long") };
export const AudioSegmentSchema = z.discriminatedUnion("source", [
  z.object({ ...segmentFields, source: z.literal("tts") }).strict(),
  z.object({ ...segmentFields, source: z.literal("authored-media"), mediaAssetId: id }).strict(),
]);
export const AudioGuidanceSchema = z.object({
  cueId: id, segment: AudioSegmentSchema, availability: z.enum(["manual", "profile-auto", "restricted"]),
  a11yLabel: text.refine((value) => value.length <= 300, "label too long"),
}).strict();
export const CapturePurposeSchema = z.enum(["assessed-speech", "dictation"]);
export const CapturePolicySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("enabled"), purpose: CapturePurposeSchema, locale: stageLocale, policyVersion: id }).strict(),
  z.object({ kind: z.literal("disabled"), reason: z.enum(["no-consent", "offline", "policy-unavailable", "unsupported", "construct"]) }).strict(),
]);
export const SpeechAttemptReceiptSchema = z.object({ version: z.literal("speech-attempt-receipt@v1"), attemptId: id, digest }).strict();
export const SPEECH_CAPTURE_MIME_TYPES = ["audio/webm", "audio/mp4", "audio/m4a", "audio/aac", "audio/wav"] as const;
/** 20 s of compressed speech is far below this; providers may accept less. */
export const SPEECH_CAPTURE_MAX_BYTES = 1_000_000;
export const SPEECH_CAPTURE_MAX_MS = 20_000;
/** Learner-bound stage capture upload. The learner is taken from the authenticated session, never from this body. */
export const StageSpeechAttemptRequestSchema = z.object({
  ref: LessonRefSchema, commandId: id, purpose: z.literal("assessed-speech"), locale: stageLocale,
  mimeType: z.enum(SPEECH_CAPTURE_MIME_TYPES),
  audioBase64: z.string().min(16).max(Math.ceil(SPEECH_CAPTURE_MAX_BYTES / 3) * 4).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();
export const StageSpeechAttemptResultSchema = z.object({
  ref: LessonRefSchema, commandId: id, status: z.enum(["accepted", "uncertain", "unavailable"]),
  receipt: SpeechAttemptReceiptSchema, transcript: z.string().max(2000).nullable(),
}).strict();

export type AudioSegment = z.infer<typeof AudioSegmentSchema>;
export type AudioGuidance = z.infer<typeof AudioGuidanceSchema>;
export type CapturePurpose = z.infer<typeof CapturePurposeSchema>;
export type CapturePolicy = z.infer<typeof CapturePolicySchema>;
export type SpeechAttemptReceipt = z.infer<typeof SpeechAttemptReceiptSchema>;
export type StageSpeechAttemptRequest = z.infer<typeof StageSpeechAttemptRequestSchema>;
export type StageSpeechAttemptResult = z.infer<typeof StageSpeechAttemptResultSchema>;

/**
 * G6 — Resolved item access & hardware input certification contract.
 * Exposes learner-safe modality/accommodation rules without clinical notes.
 */
export const HardwareInputCertificationStatusSchema = z.enum([
  "certified",
  "device-proof-pending",
  "not-enabled",
]);
export type HardwareInputCertificationStatus = z.infer<typeof HardwareInputCertificationStatusSchema>;

export const ResolvedItemAccessPolicySchema = z.object({
  itemId: id,
  construct: z.enum([
    "math_reasoning",
    "reading_decoding",
    "reading_comprehension",
    "writing_expression",
    "handwriting_strokes",
    "oral_fluency",
    "general_academic",
  ]),
  supportedModes: z.array(z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look"])).min(1).max(8),
  preferredMode: z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look"]),
  readAloudMode: z.enum(["enabled", "available", "construct_restricted", "off"]),
  audioOff: z.boolean(),
  relaxablePacing: z.boolean(),
  reducedMotion: z.boolean(),
  accommodationTreatment: z.enum(["none", "construct_preserving", "construct_altering"]),
  equivalentApprovedOptionAvailable: z.boolean(),
  hardwareCertification: z.object({
    pen: HardwareInputCertificationStatusSchema,
    voice: HardwareInputCertificationStatusSchema,
    switch: HardwareInputCertificationStatusSchema,
    aac: HardwareInputCertificationStatusSchema,
  }).strict(),
}).strict();
export type ResolvedItemAccessPolicy = Readonly<z.infer<typeof ResolvedItemAccessPolicySchema>>;

/**
 * G7 — Scratch-pad handwriting attempt receipt & uncertain recognition recourse.
 * Binds final artifact revision, principal, session, step, replay ID, and scoring construct.
 */
export const ScratchPadScoringConstructSchema = z.enum([
  "handwriting_strokes",
  "math_expression",
  "symbolic_choice",
  "open_work",
]);
export type ScratchPadScoringConstruct = z.infer<typeof ScratchPadScoringConstructSchema>;

export const ScratchPadResolutionModeSchema = z.enum([
  "recognized_confident",
  "learner_confirmed",
  "learner_corrected_text",
  "typed_fallback",
  "switch_fallback",
  "unconfirmed_draft",
]);
export type ScratchPadResolutionMode = z.infer<typeof ScratchPadResolutionModeSchema>;

export const ScratchPadAttemptReceiptSchema = z.object({
  version: z.literal("scratch-pad-attempt-receipt@v1"),
  scratchPadSessionId: id,
  artifactId: id,
  artifactRevision: revision,
  lessonSessionId: id,
  stepId: id,
  operationId: id,
  scoringConstruct: ScratchPadScoringConstructSchema,
  resolutionMode: ScratchPadResolutionModeSchema,
  interpretedValue: z.string().max(2000).nullable(),
  digest,
}).strict();
export type ScratchPadAttemptReceipt = Readonly<z.infer<typeof ScratchPadAttemptReceiptSchema>>;

export const UncertainRecognitionRecourseActionSchema = z.enum([
  "confirm_interpreted",
  "correct_text",
  "typed_fallback",
  "switch_fallback",
  "rewrite_ink",
]);
export type UncertainRecognitionRecourseAction = z.infer<typeof UncertainRecognitionRecourseActionSchema>;

export const UncertainRecognitionRecourseSchema = z.object({
  status: z.literal("uncertain"),
  recognitionId: id,
  artifactId: id,
  artifactRevision: revision,
  interpretedCandidate: z.string().max(2000).nullable(),
  confidence: z.number().min(0).max(1),
  draftRetained: z.literal(true),
  marksWrong: z.literal(false),
  allowedRecourses: z.array(UncertainRecognitionRecourseActionSchema).min(1).max(5),
  constructEffectByRecourse: z.object({
    confirm_interpreted: z.enum(["scored", "practice_only", "disallowed"]),
    correct_text: z.enum(["scored", "practice_only"]),
    typed_fallback: z.enum(["scored", "participation_only"]),
    switch_fallback: z.enum(["scored", "participation_only"]),
    rewrite_ink: z.literal("scored"),
  }).strict(),
}).strict();
export type UncertainRecognitionRecourse = Readonly<z.infer<typeof UncertainRecognitionRecourseSchema>>;


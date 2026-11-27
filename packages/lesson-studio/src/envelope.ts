/**
 * Canonical `aivo.lesson-envelope.v1` contract (WS5 — One Learning Studio contract).
 *
 * Every lesson pipeline (`lesson_shell`, `lesson_studio`, `kindergarten`,
 * `homework`) projects to this single envelope and passes through the same
 * server-side gate runner before either web or mobile renders it.
 *
 * Client-safe: imports `zod` only (never server-only modules or runtime error tables).
 */
import { z } from "zod";

export const LESSON_ENVELOPE_CONTRACT = "aivo.lesson-envelope.v1" as const;

export const LESSON_ENVELOPE_PIPELINES = [
  "lesson_shell",
  "lesson_studio",
  "kindergarten",
  "homework",
] as const;
export type LessonEnvelopePipeline = (typeof LESSON_ENVELOPE_PIPELINES)[number];

export const LESSON_ENVELOPE_THEMES = [
  "standard",
  "kindergarten",
  "homework",
] as const;
export type LessonEnvelopeTheme = (typeof LESSON_ENVELOPE_THEMES)[number];

export const LESSON_ENVELOPE_MEDIA_KINDS = [
  "video",
  "audio",
  "image",
  "explainer",
  "captions",
] as const;
export type LessonEnvelopeMediaKind = (typeof LESSON_ENVELOPE_MEDIA_KINDS)[number];

export const LESSON_ENVELOPE_GATE_STATUSES = [
  "passed",
  "failed",
  "not_run",
] as const;
export type LessonEnvelopeGateStatus = (typeof LESSON_ENVELOPE_GATE_STATUSES)[number];

export const lessonEnvelopeObjectiveSchema = z.object({
  skillCode: z.string().min(1),
  title: z.string().min(1),
  targetGrade: z.string().min(1),
  standardCode: z.string().min(1).optional(),
  framework: z.string().min(1).optional(),
});
export type LessonEnvelopeObjective = z.infer<typeof lessonEnvelopeObjectiveSchema>;

export const lessonEnvelopeBridgeSkillSchema = z.object({
  skillId: z.string().min(1),
  title: z.string().min(1),
  gradeBand: z.string().min(1),
  standardCode: z.string().min(1).optional(),
});
export type LessonEnvelopeBridgeSkill = z.infer<typeof lessonEnvelopeBridgeSkillSchema>;

export const lessonEnvelopeMediaSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(LESSON_ENVELOPE_MEDIA_KINDS),
  src: z.string().min(1),
  alt: z.string().optional(),
  captionsSrc: z.string().optional(),
  transcript: z.string().optional(),
});
export type LessonEnvelopeMedia = z.infer<typeof lessonEnvelopeMediaSchema>;

/** Learner-facing choice on an envelope step (never carries server answer keys). */
export const lessonEnvelopeChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  emoji: z.string().optional(),
});
export type LessonEnvelopeChoice = z.infer<typeof lessonEnvelopeChoiceSchema>;

export const lessonEnvelopeReadAloudSchema = z.union([
  z.boolean(),
  z.string().min(1),
  z.object({
    enabled: z.boolean(),
    text: z.string().optional(),
    audioSrc: z.string().optional(),
  }),
]);
export type LessonEnvelopeReadAloud = z.infer<typeof lessonEnvelopeReadAloudSchema>;

export const lessonEnvelopeTimerPolicySchema = z.object({
  timed: z.boolean(),
  seconds: z.number().positive().optional(),
  multiplier: z.number().positive().optional(),
  disabled: z.boolean().optional(),
});
export type LessonEnvelopeTimerPolicy = z.infer<typeof lessonEnvelopeTimerPolicySchema>;

export const lessonEnvelopeStepSchema = z.object({
  id: z.string().min(1),
  stage: z.string().min(1),
  kind: z.string().min(1),
  prompt: z.string(),
  simplePrompt: z.string().min(1).optional(),
  choices: z.array(lessonEnvelopeChoiceSchema).optional(),
  media: z.array(lessonEnvelopeMediaSchema).optional(),
  readAloud: lessonEnvelopeReadAloudSchema.optional(),
  timerPolicy: lessonEnvelopeTimerPolicySchema.optional(),
  metadata: z.record(z.unknown()).optional(),
});
export type LessonEnvelopeStep = z.infer<typeof lessonEnvelopeStepSchema>;

export const lessonEnvelopeAccommodationSchema = z.object({
  token: z.string().min(1),
  verified: z.boolean(),
  propertyChecked: z.string().min(1),
});
export type LessonEnvelopeAccommodation = z.infer<typeof lessonEnvelopeAccommodationSchema>;

export const lessonEnvelopeRenderProfileSchema = z.object({
  readAloudAuto: z.boolean(),
  largeText: z.boolean(),
  reducedChoices: z.boolean(),
  chunking: z.boolean(),
  extraWaitTime: z.boolean(),
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
  simplifiedCopy: z.boolean(),
  visualsFirst: z.boolean(),
});
export type LessonEnvelopeRenderProfile = z.infer<typeof lessonEnvelopeRenderProfileSchema>;

export const DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE: Readonly<LessonEnvelopeRenderProfile> = Object.freeze({
  readAloudAuto: false,
  largeText: false,
  reducedChoices: false,
  chunking: false,
  extraWaitTime: false,
  highContrast: false,
  reducedMotion: false,
  simplifiedCopy: false,
  visualsFirst: false,
});

export const lessonEnvelopeGateCheckSchema = z.object({
  gateId: z.string().min(1),
  status: z.enum(LESSON_ENVELOPE_GATE_STATUSES),
  note: z.string(),
});
export type LessonEnvelopeGateCheck = z.infer<typeof lessonEnvelopeGateCheckSchema>;

export const lessonEnvelopeReviewVerdictSchema = z.object({
  verdictId: z.string().min(1),
  reviewerModelId: z.string().min(1),
  reviewerModelFamily: z.string().min(1),
  generatorModelFamily: z.string().min(1),
  passed: z.boolean(),
  /** Phase 1 staging test bridge: a same-family reviewer cleared this verdict. Never a Phase 2 certification. */
  bridgeSameFamilyOverride: z.boolean().optional(),
});
export type LessonEnvelopeReviewVerdict = z.infer<typeof lessonEnvelopeReviewVerdictSchema>;

export const lessonEnvelopeGateReceiptsSchema = z.object({
  runnerVersion: z.string().min(1),
  evaluatedAt: z.string().min(1),
  allPassed: z.boolean(),
  checks: z.array(lessonEnvelopeGateCheckSchema).min(1),
  reviewVerdict: lessonEnvelopeReviewVerdictSchema.optional(),
});
export type LessonEnvelopeGateReceipts = z.infer<typeof lessonEnvelopeGateReceiptsSchema>;

export const lessonEnvelopeSchema = z.object({
  contract: z.literal(LESSON_ENVELOPE_CONTRACT),
  envelopeId: z.string().min(1),
  pipeline: z.enum(LESSON_ENVELOPE_PIPELINES),
  theme: z.enum(LESSON_ENVELOPE_THEMES),
  objective: lessonEnvelopeObjectiveSchema,
  deliveryLevel: z.string().min(1),
  bridgeSkills: z.array(lessonEnvelopeBridgeSkillSchema),
  steps: z.array(lessonEnvelopeStepSchema).min(1),
  media: z.array(lessonEnvelopeMediaSchema),
  accommodationsApplied: z.array(lessonEnvelopeAccommodationSchema),
  renderProfile: lessonEnvelopeRenderProfileSchema,
  learnerContextDigest: z.string().min(1),
  gateReceipts: lessonEnvelopeGateReceiptsSchema,
});
export type LessonEnvelope = z.infer<typeof lessonEnvelopeSchema>;

/** An envelope prior to stamping `gateReceipts` by the unified gate runner. */
export type UnverifiedLessonEnvelope = Omit<LessonEnvelope, "gateReceipts"> & {
  gateReceipts?: LessonEnvelopeGateReceipts;
};

export type EnvelopeRenderRefusalCode =
  | "missing_gate_receipts"
  | "gate_receipts_failed"
  | "review_verdict_missing"
  | "invalid_envelope";

export type ValidateEnvelopeForRenderingResult =
  | { ok: true; envelope: LessonEnvelope }
  | { ok: false; code: EnvelopeRenderRefusalCode; reason: string };

/**
 * Fail-closed guard shared by both web and mobile `LearningStudioHost`
 * components. Refuses any envelope lacking valid, passing `gateReceipts`
 * and an independent passing `reviewVerdict`.
 */
export function validateEnvelopeForRendering(
  envelope: unknown,
): ValidateEnvelopeForRenderingResult {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    return {
      ok: false,
      code: "invalid_envelope",
      reason: "Envelope must be a non-null object conforming to aivo.lesson-envelope.v1.",
    };
  }

  const record = envelope as Record<string, unknown>;
  if (!("gateReceipts" in record) || record.gateReceipts == null) {
    return {
      ok: false,
      code: "missing_gate_receipts",
      reason: "Envelope is missing required gateReceipts and cannot be rendered.",
    };
  }

  const parsed = lessonEnvelopeSchema.safeParse(envelope);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const issuePath = firstIssue?.path.join(".") || "envelope";
    return {
      ok: false,
      code: "invalid_envelope",
      reason: `Envelope failed schema validation at ${issuePath}: ${firstIssue?.message ?? "invalid payload"}.`,
    };
  }

  const valid = parsed.data;
  const receipts = valid.gateReceipts;

  if (!receipts.allPassed) {
    const failedIds = receipts.checks
      .filter((check) => check.status === "failed")
      .map((check) => check.gateId);
    return {
      ok: false,
      code: "gate_receipts_failed",
      reason:
        failedIds.length > 0
          ? `Envelope gate receipts did not pass (failed gates: ${failedIds.join(", ")}).`
          : "Envelope gate receipts reported allPassed=false.",
    };
  }

  const failedChecks = receipts.checks.filter((check) => check.status === "failed");
  if (failedChecks.length > 0) {
    return {
      ok: false,
      code: "gate_receipts_failed",
      reason: `Envelope contains failing gate check(s): ${failedChecks.map((c) => c.gateId).join(", ")}.`,
    };
  }

  const unverifiedAccommodations = valid.accommodationsApplied.filter((item) => !item.verified);
  if (unverifiedAccommodations.length > 0) {
    return {
      ok: false,
      code: "gate_receipts_failed",
      reason: `Envelope has unverified required accommodation(s): ${unverifiedAccommodations.map((a) => a.token).join(", ")}.`,
    };
  }

  if (!receipts.reviewVerdict) {
    return {
      ok: false,
      code: "review_verdict_missing",
      reason: "Envelope gateReceipts is missing a required reviewVerdict.",
    };
  }

  if (!receipts.reviewVerdict.passed) {
    return {
      ok: false,
      code: "gate_receipts_failed",
      reason: `Envelope reviewVerdict ${receipts.reviewVerdict.verdictId} did not pass.`,
    };
  }

  if (
    receipts.reviewVerdict.reviewerModelFamily.trim().toLowerCase() ===
    receipts.reviewVerdict.generatorModelFamily.trim().toLowerCase()
  ) {
    return {
      ok: false,
      code: "gate_receipts_failed",
      reason: "Envelope reviewVerdict violates model family independence (reviewer and generator share model family).",
    };
  }

  return { ok: true, envelope: valid };
}

export interface RenderedStepDescriptor {
  id: string;
  kind: string;
  stage: string;
  prompt: string;
}

/**
 * Deterministic ordered step sequence shared by web and mobile
 * `LearningStudioHost` renderers. Guarantees identical step ordering and
 * learner-facing prompt selection (respecting `renderProfile.simplifiedCopy`).
 */
export function extractRenderedStepSequence(
  envelope: Pick<LessonEnvelope, "steps" | "renderProfile">,
): RenderedStepDescriptor[] {
  const useSimplified = envelope.renderProfile.simplifiedCopy === true;
  return envelope.steps.map((step) => ({
    id: step.id,
    kind: step.kind,
    stage: step.stage,
    prompt:
      useSimplified && typeof step.simplePrompt === "string" && step.simplePrompt.trim().length > 0
        ? step.simplePrompt
        : step.prompt,
  }));
}

/**
 * Deterministic choice resolver shared by web and mobile hosts. When
 * `renderProfile.reducedChoices` is active and `step.metadata.reduced` supplies
 * valid indices, returns the reduced subset in index order; otherwise returns
 * `step.choices` unchanged.
 */
export function resolveEnvelopeStepChoices(
  step: LessonEnvelopeStep,
  renderProfile: LessonEnvelopeRenderProfile,
): LessonEnvelopeChoice[] {
  const choices = step.choices ?? [];
  if (!renderProfile.reducedChoices || choices.length === 0) {
    return choices;
  }
  const rawReduced = step.metadata?.reduced;
  if (Array.isArray(rawReduced) && rawReduced.length > 0) {
    const indices = rawReduced.filter(
      (i): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < choices.length,
    );
    if (indices.length > 0) {
      return indices.map((i) => choices[i]!);
    }
  }
  return choices;
}

/** Enforce an untimed presentation before handing an approved envelope to any tool renderer. */
export function applyLessonEnvelopeTiming(envelope: LessonEnvelope): LessonEnvelope {
  if (!envelope.renderProfile.extraWaitTime &&
      !envelope.accommodationsApplied.some(item => /^(extended[_ -]?time|extra[_ -]?wait[_ -]?time)$/i.test(item.token))) return envelope;
  return {
    ...envelope,
    renderProfile: { ...envelope.renderProfile, extraWaitTime: true },
    steps: envelope.steps.map(step => ({ ...step, timerPolicy: { timed: false, disabled: true } })),
  };
}

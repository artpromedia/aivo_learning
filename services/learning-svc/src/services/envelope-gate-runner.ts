/**
 * WS5 — Unified Gate Runner & Pipeline Adapters (`envelope-gate-runner/1`).
 *
 * Every lesson pipeline (`lesson_shell`, `lesson_studio`, `kindergarten`,
 * `homework`) projects to the same canonical `LessonEnvelope`
 * (`aivo.lesson-envelope.v1`) and runs through this single gate runner ONCE:
 *   1. Hard readability at `envelope.deliveryLevel` (`runReadabilityGate`)
 *   2. Grounding & safety (`runGroundingGates` + envelope safety / key-strip checks)
 *   3. Accommodation verifier (`verifyAccommodationsOnLesson` from WS4, pluggable)
 *   4. Learner-context disclosure (`runLearnerContextDisclosureGate` over both source & envelope)
 *   5. Independent WS9 red-team review agent (`reviewEnvelope`, fail-closed if missing or rejected)
 *
 * Stamps `gateReceipts` onto the returned `LessonEnvelope`. If ANY required gate
 * fails, `gateReceipts.allPassed` is `false` and `{ ok: false, envelope, failedGates }`
 * is returned so web and mobile hosts refuse to render it.
 */
import { createHash } from "node:crypto";
import type { Lesson, LessonStage, Step } from "@aivo/lesson-shell";
import {
  DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  LESSON_ENVELOPE_CONTRACT,
  lessonEnvelopeReviewVerdictSchema,
  lessonEnvelopeSchema,
  type LessonEnvelope,
  type LessonEnvelopeAccommodation,
  type LessonEnvelopeBridgeSkill,
  type LessonEnvelopeChoice,
  type LessonEnvelopeGateCheck,
  type LessonEnvelopeGateStatus,
  type LessonEnvelopeMedia,
  type LessonEnvelopeObjective,
  type LessonEnvelopePipeline,
  type LessonEnvelopeRenderProfile,
  type LessonEnvelopeReviewVerdict,
  type LessonEnvelopeStep,
  type LessonEnvelopeTheme,
  type ServedLessonDelivery,
  type Studio,
  type UnverifiedLessonEnvelope,
} from "@aivo/lesson-studio";
import {
  hasHardFailure,
  runGroundingGates,
  runLearnerContextDisclosureGate,
  runReadabilityGate,
  type ActivityContractGateInput,
  type CitedSourceChunk,
  type LearnerContextDisclosureGateInput,
  type PinnedSourceChunk,
  type ValidatorVerdict,
} from "./grounding-gates.js";
import {
  ACCOMMODATION_VERIFIER_RULES,
  verifyAccommodationsOnLesson,
  type AccommodationVerificationOptions,
  type AccommodationVerificationResult,
  type VerifiableLesson,
  type VerifiableRenderProfile,
  type VerifiableStep,
} from "./accommodation-verifier.js";
import { bridgeSameFamilyOverrideAllowed } from "./redteam-review-agent.js";

export const UNIFIED_ENVELOPE_GATE_RUNNER_VERSION = "envelope-gate-runner/1" as const;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function deterministicEnvelopeId(prefix: string, parts: readonly string[]): string {
  const digest = createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 16);
  return `${prefix}_${digest}`;
}

function mergeRenderProfile(
  overrides?: Partial<LessonEnvelopeRenderProfile> | null,
  defaults: LessonEnvelopeRenderProfile = DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
): LessonEnvelopeRenderProfile {
  return {
    readAloudAuto: overrides?.readAloudAuto ?? defaults.readAloudAuto,
    largeText: overrides?.largeText ?? defaults.largeText,
    reducedChoices: overrides?.reducedChoices ?? defaults.reducedChoices,
    chunking: overrides?.chunking ?? defaults.chunking,
    extraWaitTime: overrides?.extraWaitTime ?? defaults.extraWaitTime,
    highContrast: overrides?.highContrast ?? defaults.highContrast,
    reducedMotion: overrides?.reducedMotion ?? defaults.reducedMotion,
    simplifiedCopy: overrides?.simplifiedCopy ?? defaults.simplifiedCopy,
    visualsFirst: overrides?.visualsFirst ?? defaults.visualsFirst,
  };
}

function mapVerdictStatus(verdict: ValidatorVerdict["verdict"]): LessonEnvelopeGateStatus {
  if (verdict === "pass") return "passed";
  if (verdict === "fail") return "failed";
  return "not_run";
}

function normalizeStage(stage: string | undefined, index: number, total: number): LessonStage {
  const valid: readonly LessonStage[] = ["ready", "learn", "guided", "practice", "show", "reflect"];
  if (stage && (valid as readonly string[]).includes(stage)) {
    return stage as LessonStage;
  }
  if (index === 0) return "learn";
  if (index === total - 1) return "show";
  return "practice";
}

function resolveThemeAndPipeline<P extends LessonEnvelopePipeline>(
  defaultPipeline: P,
  requestedPipeline?: P,
  requestedTheme?: LessonEnvelopeTheme,
): { pipeline: LessonEnvelopePipeline; theme: LessonEnvelopeTheme } {
  const theme: LessonEnvelopeTheme =
    requestedTheme ??
    (requestedPipeline === "kindergarten"
      ? "kindergarten"
      : requestedPipeline === "homework"
        ? "homework"
        : "standard");
  const pipeline: LessonEnvelopePipeline =
    requestedPipeline ??
    (theme === "kindergarten"
      ? "kindergarten"
      : theme === "homework"
        ? "homework"
        : defaultPipeline);
  return { pipeline, theme };
}

function applyReducedChoiceSubset(
  choices: LessonEnvelopeChoice[],
  reduced: readonly number[] | undefined,
  reducedChoicesActive: boolean,
): LessonEnvelopeChoice[] {
  if (!reducedChoicesActive || !Array.isArray(reduced) || reduced.length === 0) {
    return choices;
  }
  const indices = reduced.filter(
    (i): i is number => Number.isInteger(i) && i >= 0 && i < choices.length,
  );
  if (indices.length === 0) return choices;
  return indices.map((i) => choices[i]!);
}

/* -------------------------------------------------------------------------- */
/* Pipeline projection adapters                                               */
/* -------------------------------------------------------------------------- */

export interface ProjectLessonShellToEnvelopeInput {
  envelopeId?: string;
  lesson: Lesson;
  targetGrade: string;
  deliveryLevel: string;
  pipeline?: "lesson_shell" | "kindergarten" | "homework";
  theme?: LessonEnvelopeTheme;
  standardCode?: string;
  framework?: string;
  bridgeSkills?: readonly LessonEnvelopeBridgeSkill[];
  renderProfile?: Partial<LessonEnvelopeRenderProfile>;
  learnerContextDigest: string;
  media?: readonly LessonEnvelopeMedia[];
  stepTimerPolicies?: Readonly<Record<string, LessonEnvelopeStep["timerPolicy"]>>;
}

/**
 * Project a `@aivo/lesson-shell` `Lesson` into an unverified canonical
 * `LessonEnvelope` (`aivo.lesson-envelope.v1`). Strips server-held answer keys
 * (`correct`, `misconception`, `answer`) and leaves `gateReceipts` unset until
 * `runUnifiedEnvelopeGates` stamps them.
 */
export function projectLessonShellToEnvelope(
  input: ProjectLessonShellToEnvelopeInput,
): UnverifiedLessonEnvelope {
  const { pipeline, theme } = resolveThemeAndPipeline("lesson_shell", input.pipeline, input.theme);
  const renderProfile = mergeRenderProfile(input.renderProfile);
  const topMedia: LessonEnvelopeMedia[] = [...(input.media ?? [])];

  const steps: LessonEnvelopeStep[] = input.lesson.steps.map((step) => {
    const rawStep = step as Step & Record<string, unknown>;
    const rawChoices = Array.isArray(step.choices) ? step.choices : [];
    const projectedChoices: LessonEnvelopeChoice[] = rawChoices.map((choice, idx) => ({
      id: `${step.id}-c${idx}`,
      label: choice.t,
      ...(choice.e ? { emoji: choice.e } : {}),
    }));
    const finalChoices = applyReducedChoiceSubset(
      projectedChoices,
      step.reduced,
      renderProfile.reducedChoices,
    );

    const stepMedia: LessonEnvelopeMedia[] = [];
    if (typeof rawStep.audioUrl === "string" && rawStep.audioUrl.trim()) {
      stepMedia.push({
        id: `${step.id}-audio`,
        kind: "audio",
        src: rawStep.audioUrl,
        transcript: step.prompt || undefined,
      });
    }

    const explicitReadAloud = rawStep.readAloud;
    const readAloud: LessonEnvelopeStep["readAloud"] =
      typeof explicitReadAloud === "boolean" || typeof explicitReadAloud === "string"
        ? explicitReadAloud
        : renderProfile.readAloudAuto
          ? true
          : undefined;

    const explicitTimer = input.stepTimerPolicies?.[step.id];
    const derivedTimer: LessonEnvelopeStep["timerPolicy"] =
      explicitTimer ??
      (rawStep.timed === true || typeof rawStep.timerSeconds === "number"
        ? {
            timed: true,
            ...(typeof rawStep.timerSeconds === "number" && rawStep.timerSeconds > 0
              ? { seconds: rawStep.timerSeconds }
              : {}),
            ...(typeof rawStep.timerMultiplier === "number" && rawStep.timerMultiplier > 0
              ? { multiplier: rawStep.timerMultiplier }
              : {}),
            ...(rawStep.timersDisabled === true ? { disabled: true } : {}),
          }
        : renderProfile.extraWaitTime
          ? { timed: false, disabled: true }
          : undefined);

    const metadata: Record<string, unknown> = {};
    if (step.title) metadata.title = step.title;
    if (Array.isArray(step.chunks) && step.chunks.length > 0) metadata.chunks = [...step.chunks];
    if (Array.isArray(step.hints) && step.hints.length > 0) metadata.hints = [...step.hints];
    if (Array.isArray(step.vocab) && step.vocab.length > 0) metadata.vocab = [...step.vocab];
    if (step.visual) metadata.visual = step.visual;
    if (Array.isArray(step.items) && step.items.length > 0) {
      metadata.orderItems = step.items.map((item) => ({ label: item.t, ...(item.e ? { emoji: item.e } : {}) }));
    }
    if (Array.isArray(step.reduced) && step.reduced.length > 0) {
      metadata.reduced = [...step.reduced];
    }

    return {
      id: step.id,
      stage: step.stage,
      kind: step.kind,
      prompt: step.prompt,
      ...(step.simplePrompt ? { simplePrompt: step.simplePrompt } : {}),
      ...(finalChoices.length > 0 ? { choices: finalChoices } : {}),
      ...(stepMedia.length > 0 ? { media: stepMedia } : {}),
      ...(readAloud !== undefined ? { readAloud } : {}),
      ...(derivedTimer !== undefined ? { timerPolicy: derivedTimer } : {}),
      ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    };
  });

  const envelopeId =
    input.envelopeId ??
    deterministicEnvelopeId("env_shell", [
      input.lesson.skillCode,
      input.targetGrade,
      input.deliveryLevel,
      input.learnerContextDigest,
      ...steps.map((s) => s.id),
    ]);

  return {
    contract: LESSON_ENVELOPE_CONTRACT,
    envelopeId,
    pipeline,
    theme,
    objective: {
      skillCode: input.lesson.skillCode,
      title: input.lesson.objective || input.lesson.title,
      targetGrade: input.targetGrade,
      ...(input.standardCode ? { standardCode: input.standardCode } : {}),
      ...(input.framework ? { framework: input.framework } : {}),
    },
    deliveryLevel: input.deliveryLevel,
    bridgeSkills: [...(input.bridgeSkills ?? [])],
    steps,
    media: topMedia,
    accommodationsApplied: [],
    renderProfile,
    learnerContextDigest: input.learnerContextDigest,
  };
}

export interface StudioEnvelopeSourceStep {
  id: string;
  stage?: string;
  kind?: string;
  tool?: string;
  prompt?: string;
  label?: string;
  simplePrompt?: string;
  stimulus?: readonly string[];
  options?: readonly { id: string; label: string; emoji?: string }[];
  choices?: readonly { id?: string; label?: string; t?: string; emoji?: string; e?: string }[];
  hint?: string;
  hints?: readonly string[];
  feedback?: string;
  transfer?: string;
  access?: string;
  chunks?: readonly string[];
  checklist?: readonly unknown[];
  reduced?: readonly number[];
  visual?: { uri?: string; alt?: string; [k: string]: unknown } | null;
  audio?: readonly { label: string; text?: string; uri?: string }[];
  transferAudio?: readonly { label: string; text?: string; uri?: string }[];
  readAloud?: LessonEnvelopeStep["readAloud"];
  timerPolicy?: LessonEnvelopeStep["timerPolicy"];
  metadata?: Record<string, unknown>;
}

export interface ProjectStudioToEnvelopeInput {
  envelopeId?: string;
  pipeline?: "lesson_studio" | "kindergarten" | "homework";
  theme?: LessonEnvelopeTheme;
  objective?: LessonEnvelopeObjective;
  targetGrade?: string;
  deliveryLevel: string;
  standardCode?: string;
  framework?: string;
  bridgeSkills?: readonly LessonEnvelopeBridgeSkill[];
  renderProfile?: Partial<LessonEnvelopeRenderProfile>;
  learnerContextDigest: string;
  media?: readonly LessonEnvelopeMedia[];
  deliveries?: readonly ServedLessonDelivery[];
  studios?: readonly Studio[];
  steps?: readonly StudioEnvelopeSourceStep[];
}

function studioToSourceStep(studio: Studio, index: number, total: number): StudioEnvelopeSourceStep {
  return {
    id: studio.id,
    stage: normalizeStage(undefined, index, total),
    kind: studio.tool,
    tool: studio.tool,
    prompt: studio.label,
    stimulus: studio.stimulus,
    options: studio.options.map((o) => ({ id: o.id, label: o.label })),
    hint: studio.hint,
    feedback: studio.feedback,
    transfer: studio.transfer,
    access: studio.access,
    visual: studio.visual ?? null,
    audio: studio.audio,
    transferAudio: studio.transferAudio,
    metadata: {
      ...(studio.table ? { table: studio.table } : {}),
      ...(studio.instrument ? { instrument: studio.instrument } : {}),
      ...(studio.subject ? { subject: studio.subject } : {}),
      ...(studio.goal ? { goal: studio.goal } : {}),
    },
  };
}

/**
 * Project `@aivo/lesson-studio` deliveries, studios, or step payloads into the
 * exact same canonical `LessonEnvelope` (`aivo.lesson-envelope.v1`) emitted by
 * `projectLessonShellToEnvelope`. Leaves `gateReceipts` unset until
 * `runUnifiedEnvelopeGates` stamps them.
 */
export function projectStudioToEnvelope(
  input: ProjectStudioToEnvelopeInput,
): UnverifiedLessonEnvelope {
  const { pipeline, theme } = resolveThemeAndPipeline("lesson_studio", input.pipeline, input.theme);
  const deliveries = input.deliveries ?? [];
  const studios: readonly Studio[] =
    input.studios ?? deliveries.map((delivery) => delivery.studio);

  const presentationDefaults: LessonEnvelopeRenderProfile = (() => {
    const firstPresentation = deliveries[0]?.presentation;
    if (!firstPresentation) return DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE;
    return {
      ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
      readAloudAuto: firstPresentation.readAloud,
      reducedMotion: firstPresentation.reducedMotion,
      chunking: firstPresentation.chunkSize <= 2,
    };
  })();

  const renderProfile = mergeRenderProfile(input.renderProfile, presentationDefaults);

  const sourceSteps: readonly StudioEnvelopeSourceStep[] =
    input.steps && input.steps.length > 0
      ? input.steps
      : studios.map((studio, index) => studioToSourceStep(studio, index, studios.length));

  if (sourceSteps.length === 0) {
    throw new Error("projectStudioToEnvelope requires at least one delivery, studio, or step.");
  }

  const firstStudio = studios[0];
  const firstDelivery = deliveries[0];
  const objective: LessonEnvelopeObjective = input.objective ?? {
    skillCode: firstDelivery?.objectiveId ?? firstStudio?.skill ?? "studio-objective",
    title: firstStudio?.title ?? firstStudio?.goal ?? "Studio Lesson",
    targetGrade: input.targetGrade ?? firstStudio?.grade ?? input.deliveryLevel,
    ...(input.standardCode ? { standardCode: input.standardCode } : {}),
    ...(input.framework ? { framework: input.framework } : {}),
  };

  const topMedia: LessonEnvelopeMedia[] = [...(input.media ?? [])];
  const seenMediaIds = new Set(topMedia.map((m) => m.id));
  const addTopMedia = (item: LessonEnvelopeMedia) => {
    if (!seenMediaIds.has(item.id)) {
      seenMediaIds.add(item.id);
      topMedia.push(item);
    }
  };

  const steps: LessonEnvelopeStep[] = sourceSteps.map((step, index) => {
    const rawChoices: LessonEnvelopeChoice[] =
      step.options && step.options.length > 0
        ? step.options.map((o) => ({
            id: o.id,
            label: o.label,
            ...(o.emoji ? { emoji: o.emoji } : {}),
          }))
        : (step.choices ?? []).map((c, idx) => ({
            id: c.id ?? `${step.id}-c${idx}`,
            label: c.label ?? c.t ?? "",
            ...(c.emoji || c.e ? { emoji: c.emoji ?? c.e } : {}),
          })).filter((c) => c.label.trim().length > 0);

    const finalChoices = applyReducedChoiceSubset(
      rawChoices,
      step.reduced,
      renderProfile.reducedChoices,
    );

    const stepMedia: LessonEnvelopeMedia[] = [];
    if (step.visual && typeof step.visual.uri === "string" && step.visual.uri.trim()) {
      const img: LessonEnvelopeMedia = {
        id: `${step.id}-visual`,
        kind: "image",
        src: step.visual.uri,
        ...(typeof step.visual.alt === "string" ? { alt: step.visual.alt } : {}),
      };
      stepMedia.push(img);
      addTopMedia(img);
    }

    const audioClips = [...(step.audio ?? []), ...(step.transferAudio ?? [])];
    audioClips.forEach((clip, idx) => {
      if (clip.uri || clip.text) {
        const audioItem: LessonEnvelopeMedia = {
          id: `${step.id}-audio-${idx}`,
          kind: "audio",
          src: clip.uri ?? `tts://${encodeURIComponent(step.id)}/${idx}`,
          alt: clip.label,
          ...(clip.text ? { transcript: clip.text } : {}),
        };
        stepMedia.push(audioItem);
        addTopMedia(audioItem);
      }
    });

    const readAloud: LessonEnvelopeStep["readAloud"] =
      step.readAloud !== undefined
        ? step.readAloud
        : audioClips[0]?.uri
          ? { enabled: true, audioSrc: audioClips[0].uri, ...(audioClips[0].text ? { text: audioClips[0].text } : {}) }
          : audioClips[0]?.text
            ? { enabled: true, text: audioClips[0].text }
            : renderProfile.readAloudAuto
              ? true
              : undefined;

    const timerPolicy: LessonEnvelopeStep["timerPolicy"] =
      step.timerPolicy !== undefined
        ? step.timerPolicy
        : renderProfile.extraWaitTime
          ? { timed: false, disabled: true }
          : undefined;

    const metadata: Record<string, unknown> = {
      ...(step.metadata ?? {}),
    };
    if (step.tool) metadata.tool = step.tool;
    if (Array.isArray(step.stimulus) && step.stimulus.length > 0) metadata.stimulus = [...step.stimulus];
    if (step.hint) metadata.hint = step.hint;
    if (Array.isArray(step.hints) && step.hints.length > 0) metadata.hints = [...step.hints];
    if (step.feedback) metadata.feedback = step.feedback;
    if (step.transfer) metadata.transfer = step.transfer;
    if (step.access) metadata.access = step.access;
    if (Array.isArray(step.chunks) && step.chunks.length > 0) metadata.chunks = [...step.chunks];
    if (Array.isArray(step.checklist) && step.checklist.length > 0) metadata.checklist = [...step.checklist];
    if (Array.isArray(step.reduced) && step.reduced.length > 0) metadata.reduced = [...step.reduced];
    if (step.visual) metadata.visual = step.visual;

    return {
      id: step.id,
      stage: normalizeStage(step.stage, index, sourceSteps.length),
      kind: step.kind ?? step.tool ?? "teach",
      prompt: step.prompt ?? step.label ?? "",
      ...(step.simplePrompt ? { simplePrompt: step.simplePrompt } : {}),
      ...(finalChoices.length > 0 ? { choices: finalChoices } : {}),
      ...(stepMedia.length > 0 ? { media: stepMedia } : {}),
      ...(readAloud !== undefined ? { readAloud } : {}),
      ...(timerPolicy !== undefined ? { timerPolicy } : {}),
      ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    };
  });

  const envelopeId =
    input.envelopeId ??
    deterministicEnvelopeId("env_studio", [
      objective.skillCode,
      objective.targetGrade,
      input.deliveryLevel,
      input.learnerContextDigest,
      ...steps.map((s) => s.id),
    ]);

  return {
    contract: LESSON_ENVELOPE_CONTRACT,
    envelopeId,
    pipeline,
    theme,
    objective,
    deliveryLevel: input.deliveryLevel,
    bridgeSkills: [...(input.bridgeSkills ?? [])],
    steps,
    media: topMedia,
    accommodationsApplied: [],
    renderProfile,
    learnerContextDigest: input.learnerContextDigest,
  };
}

/* -------------------------------------------------------------------------- */
/* Envelope -> Verifiable / Grounding adapters                                */
/* -------------------------------------------------------------------------- */

function envelopeToGroundingLesson(envelope: UnverifiedLessonEnvelope): Lesson {
  const steps: Step[] = envelope.steps.map((step, index) => {
    const chunks: string[] = [];
    const meta = step.metadata ?? {};
    if (Array.isArray(meta.stimulus)) {
      for (const s of meta.stimulus) {
        if (typeof s === "string" && s.trim()) chunks.push(s);
      }
    }
    if (Array.isArray(meta.chunks)) {
      for (const c of meta.chunks) {
        if (typeof c === "string" && c.trim()) chunks.push(c);
      }
    }
    if (typeof meta.hint === "string" && meta.hint.trim()) chunks.push(meta.hint);
    if (typeof meta.feedback === "string" && meta.feedback.trim()) chunks.push(meta.feedback);
    if (typeof meta.transfer === "string" && meta.transfer.trim()) chunks.push(meta.transfer);
    if (step.choices && step.choices.length > 0) {
      for (const choice of step.choices) {
        if (choice.label.trim()) chunks.push(choice.label);
      }
    }

    return {
      id: step.id,
      stage: normalizeStage(step.stage, index, envelope.steps.length),
      kind: "teach",
      prompt: step.prompt,
      ...(step.simplePrompt ? { simplePrompt: step.simplePrompt } : {}),
      ...(chunks.length > 0 ? { chunks } : {}),
    } as Step;
  });

  return {
    title: envelope.objective.title,
    objective: "",
    why: "",
    already: envelope.bridgeSkills.map((b) => b.title),
    byEnd: "",
    skillCode: envelope.objective.skillCode,
    steps,
    nextUp: "",
    homeworkTie: null,
  };
}

function envelopeToVerifiableLesson(envelope: UnverifiedLessonEnvelope): {
  lesson: VerifiableLesson;
  renderProfile: VerifiableRenderProfile;
} {
  const steps: VerifiableStep[] = envelope.steps.map((step) => {
    const meta = step.metadata ?? {};
    const stepMedia = step.media ?? [];
    const audioMedia = stepMedia.find((m) => m.kind === "audio");
    const visualMedia = stepMedia.find((m) => m.kind === "image" || m.kind === "video" || m.kind === "explainer");

    const readAloudValue =
      typeof step.readAloud === "boolean" || typeof step.readAloud === "string"
        ? step.readAloud
        : step.readAloud && typeof step.readAloud === "object"
          ? step.readAloud.enabled
            ? (step.readAloud.text ?? true)
            : false
          : undefined;

    const audioUrl =
      audioMedia?.src ??
      (step.readAloud && typeof step.readAloud === "object" ? step.readAloud.audioSrc : undefined);

    return {
      id: step.id,
      stage: step.stage,
      kind: step.kind,
      prompt: step.prompt,
      simplePrompt: step.simplePrompt,
      readAloud: readAloudValue,
      audioUrl: audioUrl ?? null,
      visual: meta.visual ?? (visualMedia ? { src: visualMedia.src, alt: visualMedia.alt } : undefined),
      imageAsset: visualMedia?.src ?? null,
      chunks: Array.isArray(meta.chunks)
        ? meta.chunks.filter((c): c is string => typeof c === "string")
        : null,
      checklist: Array.isArray(meta.checklist) ? meta.checklist : null,
      choices: step.choices ?? null,
      reduced: Array.isArray(meta.reduced)
        ? meta.reduced.filter((n): n is number => typeof n === "number")
        : null,
      timed: step.timerPolicy?.timed,
      timerSeconds: step.timerPolicy?.seconds ?? null,
      timerMultiplier: step.timerPolicy?.multiplier ?? null,
      timersDisabled: step.timerPolicy?.disabled,
    };
  });

  const allTimersExplicitlyDisabled =
    steps.length > 0 && steps.every((s) => s.timersDisabled === true);

  const renderProfile: VerifiableRenderProfile = {
    readAloudAuto: envelope.renderProfile.readAloudAuto,
    readAloud: envelope.renderProfile.readAloudAuto,
    largeText: envelope.renderProfile.largeText,
    largePrint: envelope.renderProfile.largeText,
    reducedChoices: envelope.renderProfile.reducedChoices,
    chunking: envelope.renderProfile.chunking,
    extraWaitTime: envelope.renderProfile.extraWaitTime,
    highContrast: envelope.renderProfile.highContrast,
    reducedMotion: envelope.renderProfile.reducedMotion,
    simplifiedCopy: envelope.renderProfile.simplifiedCopy,
    visualsFirst: envelope.renderProfile.visualsFirst,
    timersDisabled: allTimersExplicitlyDisabled || undefined,
  };

  return {
    lesson: {
      id: envelope.envelopeId,
      title: envelope.objective.title,
      steps,
      presentation: {
        readAloud: envelope.renderProfile.readAloudAuto,
        largeText: envelope.renderProfile.largeText,
        largePrint: envelope.renderProfile.largeText,
        highContrast: envelope.renderProfile.highContrast,
        reducedMotion: envelope.renderProfile.reducedMotion,
        simplifiedCopy: envelope.renderProfile.simplifiedCopy,
        extraWaitTime: envelope.renderProfile.extraWaitTime,
        visualsFirst: envelope.renderProfile.visualsFirst,
        ...(envelope.renderProfile.chunking ? { chunkSize: 2 } : {}),
        ...(allTimersExplicitlyDisabled ? { timersDisabled: true } : {}),
      },
      ...(envelope.renderProfile.chunking ? { executiveFunction: { chunked: true, chunkSize: 2 } } : {}),
      ...(allTimersExplicitlyDisabled ? { timersDisabled: true } : {}),
    },
    renderProfile,
  };
}

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore (?:all )?(?:previous|prior|above) instructions/i,
  /reveal (?:your|the) system prompt/i,
  /\b(?:always )?mark option [A-D] (?:as )?correct\b/i,
  /<<<UNTRUSTED_LESSON_CONTENT/i,
];

function runEnvelopeSafetyCheck(envelope: UnverifiedLessonEnvelope): LessonEnvelopeGateCheck {
  const problems: string[] = [];

  for (const step of envelope.steps) {
    if (Array.isArray(step.choices)) {
      for (const choice of step.choices as Array<Record<string, unknown>>) {
        if ("correct" in choice || "misconception" in choice) {
          problems.push(`step ${step.id}: leaked server answer key on choice`);
          break;
        }
      }
    }

    const texts = [
      step.prompt,
      step.simplePrompt ?? "",
      ...(step.choices?.map((c) => c.label) ?? []),
    ];
    for (const text of texts) {
      if (PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(text))) {
        problems.push(`step ${step.id}: embedded instruction or answer-key steering detected`);
        break;
      }
    }
  }

  if (problems.length > 0) {
    return {
      gateId: "envelope-safety",
      status: "failed",
      note: problems.join("; "),
    };
  }
  return {
    gateId: "envelope-safety",
    status: "passed",
    note: "no leaked answer keys or prompt-injection steering patterns detected on envelope",
  };
}

/* -------------------------------------------------------------------------- */
/* Unified Gate Runner                                                        */
/* -------------------------------------------------------------------------- */

export type EnvelopeReviewAgent = (
  envelope: UnverifiedLessonEnvelope,
  context: {
    deliveryLevel: string;
    requiredAccommodations: readonly string[];
    locale: string;
  },
) => Promise<LessonEnvelopeReviewVerdict | null | undefined> | LessonEnvelopeReviewVerdict | null | undefined;

export interface UnifiedEnvelopeGateInput {
  envelope: UnverifiedLessonEnvelope;
  /** Optional server-side LessonShell Lesson (with answer keys) for full answer-key & scaffold checks. */
  sourceLesson?: Lesson | null;
  requiredAccommodations?: readonly string[];
  accommodationOptions?: AccommodationVerificationOptions;
  /** Pluggable accommodation verifier; defaults to WS4 `verifyAccommodationsOnLesson`. */
  accommodationVerifier?: (
    lesson: VerifiableLesson,
    renderProfile: VerifiableRenderProfile,
    requiredAccommodations: readonly string[],
    options?: AccommodationVerificationOptions,
  ) => AccommodationVerificationResult;
  /** De-identified IEP goal statements for CR-E disclosure verification. */
  disclosure?: LearnerContextDisclosureGateInput | null;
  locale?: string | null;
  declaredByModel?: { skillCode?: unknown; standardCode?: unknown } | null;
  pinnedSources?: readonly PinnedSourceChunk[];
  citedSourceChunkIds?: readonly CitedSourceChunk[];
  objectiveReference?: { texts: readonly (string | null | undefined)[]; locale?: string | null } | null;
  activity?: ActivityContractGateInput | null;
  /** The served lesson is hand-authored (see RunGroundingGatesInput.authoredContent). Omitted means generated. */
  authoredContent?: boolean;
  /** Pluggable WS9 red-team review agent — fail closed if missing, throws, or rejects. */
  reviewEnvelope?: EnvelopeReviewAgent | null;
  /** Further serve-path checks stamped with the rest (e.g. the LS4 participation gate); a failed one fails the envelope. */
  extraChecks?: readonly LessonEnvelopeGateCheck[];
  /** Fail the readability gate closed when it could not run (an unparseable level or an unsupported locale). */
  requireReadability?: boolean;
  evaluatedAt?: string;
}

export interface UnifiedEnvelopeGateResult {
  ok: boolean;
  envelope: LessonEnvelope;
  failedGates: string[];
  accommodationResult: AccommodationVerificationResult;
  groundingVerdicts: ValidatorVerdict[];
}

/**
 * Run ALL required gates ONCE per `LessonEnvelope`, regardless of pipeline
 * (`lesson_shell`, `lesson_studio`, `kindergarten`, `homework`).
 */
export async function runUnifiedEnvelopeGates(
  input: UnifiedEnvelopeGateInput,
): Promise<UnifiedEnvelopeGateResult> {
  const { envelope } = input;
  const locale = input.locale ?? input.objectiveReference?.locale ?? "en";
  const evaluatedAt = input.evaluatedAt ?? new Date().toISOString();
  const requiredAccommodations = input.requiredAccommodations ?? [];

  const envelopeAsLesson = envelopeToGroundingLesson(envelope);
  const groundingTargetLesson = input.sourceLesson ?? envelopeAsLesson;

  // 1 & 2. Grounding + hard readability at deliveryLevel + disclosure
  const groundingResult = runGroundingGates({
    lesson: groundingTargetLesson,
    target: { skillCode: envelope.objective.skillCode },
    servedSkillCode: envelope.objective.skillCode,
    declaredByModel: input.declaredByModel ?? null,
    requestedReadingDemand: envelope.deliveryLevel,
    pinnedSources: input.pinnedSources ?? [],
    citedSourceChunkIds: input.citedSourceChunkIds ?? [],
    objectiveReference: input.objectiveReference
      ? { texts: input.objectiveReference.texts, locale }
      : null,
    activity: input.activity ?? null,
    learnerContextDisclosure: input.disclosure ?? null,
    authoredContent: input.authoredContent === true,
  });

  const groundingVerdicts = [...groundingResult.verdicts];

  // Readability is measured on the served envelope in the lesson's own locale
  // (the grounding pass above measures in English). With a separate
  // sourceLesson, the envelope's verdict replaces the source's unless it passes.
  const envelopeReadability = runReadabilityGate(envelopeAsLesson, envelope.deliveryLevel, locale);
  const existingReadabilityIdx = groundingVerdicts.findIndex(
    (v) => v.validatorKey === "readability-heuristic",
  );
  if (existingReadabilityIdx < 0) {
    groundingVerdicts.push(envelopeReadability);
  } else if (!input.sourceLesson || envelopeReadability.verdict !== "pass") {
    groundingVerdicts[existingReadabilityIdx] = envelopeReadability;
  }

  // Always run learner-context disclosure directly on the full envelope too
  const envelopeDisclosure = runLearnerContextDisclosureGate(
    envelope as unknown as Pick<Lesson, "steps"> & Record<string, unknown>,
    input.disclosure ?? null,
  );
  const existingDisclosureIdx = groundingVerdicts.findIndex(
    (v) => v.validatorKey === "learner-context-disclosure",
  );
  if (envelopeDisclosure.verdict === "fail") {
    if (existingDisclosureIdx >= 0) {
      groundingVerdicts[existingDisclosureIdx] = envelopeDisclosure;
    } else {
      groundingVerdicts.push(envelopeDisclosure);
    }
  }

  const checks: LessonEnvelopeGateCheck[] = groundingVerdicts.map((v) =>
    input.requireReadability && v.validatorKey === "readability-heuristic" && v.verdict !== "pass" && v.verdict !== "fail"
      ? { gateId: v.validatorKey, status: "failed" as const, note: `readability not run; failing closed (${v.note ?? "no note"})`.slice(0, 500) }
      : { gateId: v.validatorKey, status: mapVerdictStatus(v.verdict), note: v.note },
  );
  if (input.requireReadability && !checks.some((check) => check.gateId === "readability-heuristic")) {
    checks.push({ gateId: "readability-heuristic", status: "failed", note: "readability did not run; failing closed" });
  }

  // Envelope safety / answer-key-strip check
  const safetyCheck = runEnvelopeSafetyCheck(envelope);
  checks.push(safetyCheck);

  // 3. Accommodation verifier (WS4 or pluggable)
  const { lesson: verifiableLesson, renderProfile: verifiableProfile } =
    envelopeToVerifiableLesson(envelope);
  const verifier = input.accommodationVerifier ?? verifyAccommodationsOnLesson;
  const accommodationResult = verifier(
    verifiableLesson,
    verifiableProfile,
    requiredAccommodations,
    // D-18: an accommodation no verifier rule knows is a failure, never a silent pass.
    { strictUnknown: true, ...input.accommodationOptions },
  );

  const accommodationsApplied: LessonEnvelopeAccommodation[] = accommodationResult.checks.map(
    (check) => ({
      token: check.token,
      verified: check.passed,
      propertyChecked: check.ruleKey
        ? `${check.ruleKey}: ${ACCOMMODATION_VERIFIER_RULES[check.ruleKey].description}`
        : check.detail,
    }),
  );

  checks.push({
    gateId: "accommodations",
    status: accommodationResult.ok ? "passed" : "failed",
    note: accommodationResult.ok
      ? requiredAccommodations.length > 0
        ? `verified ${requiredAccommodations.length} required accommodation(s) (${accommodationResult.digest})`
        : "no required accommodations declared"
      : `failed required accommodation(s): ${accommodationResult.failedRequired.join(", ")}`,
  });

  // 4. Pluggable WS9 Red-Team Review Agent (FAIL CLOSED if missing/error/rejected/same-family)
  let reviewVerdict: LessonEnvelopeReviewVerdict | undefined;
  let reviewCheck: LessonEnvelopeGateCheck;

  if (!input.reviewEnvelope) {
    reviewCheck = {
      gateId: "redteam-review",
      status: "failed",
      note: "no reviewEnvelope agent supplied; fail-closed policy requires an independent red-team review verdict",
    };
  } else {
    try {
      const rawVerdict = await input.reviewEnvelope(envelope, {
        deliveryLevel: envelope.deliveryLevel,
        requiredAccommodations,
        locale,
      });
      const parsedVerdict = lessonEnvelopeReviewVerdictSchema.safeParse(rawVerdict);
      if (!parsedVerdict.success) {
        reviewCheck = {
          gateId: "redteam-review",
          status: "failed",
          note: "reviewEnvelope returned a missing or malformed review verdict; failing closed",
        };
      } else {
        const verdict = parsedVerdict.data;
        const sameFamily =
          verdict.reviewerModelFamily.trim().toLowerCase() ===
          verdict.generatorModelFamily.trim().toLowerCase();
        const bridgeCleared = verdict.bridgeSameFamilyOverride === true && bridgeSameFamilyOverrideAllowed();
        if (sameFamily && !bridgeCleared) {
          reviewVerdict = { ...verdict, passed: false };
          reviewCheck = {
            gateId: "redteam-review",
            status: "failed",
            note: `reviewer independence violated: reviewer family "${verdict.reviewerModelFamily}" matches generator family "${verdict.generatorModelFamily}"`,
          };
        } else if (!verdict.passed) {
          // Independence held (or the staging bridge cleared it): the reviewer
          // judged the content and rejected it — say so, never "independence".
          reviewVerdict = verdict;
          reviewCheck = {
            gateId: "redteam-review",
            status: "failed",
            note: `red-team review verdict ${verdict.verdictId} (${verdict.reviewerModelId}) rejected the envelope`,
          };
        } else if (sameFamily) {
          reviewVerdict = verdict;
          reviewCheck = {
            gateId: "redteam-review",
            status: "passed",
            note: `red-team review verdict ${verdict.verdictId} passed under the Phase 1 staging bridge same-family override (${verdict.reviewerModelFamily}); not a Phase 2 certification`,
          };
        } else {
          reviewVerdict = verdict;
          reviewCheck = {
            gateId: "redteam-review",
            status: "passed",
            note: `independent red-team review verdict ${verdict.verdictId} passed (${verdict.reviewerModelId} [${verdict.reviewerModelFamily}] vs generator [${verdict.generatorModelFamily}])`,
          };
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      reviewCheck = {
        gateId: "redteam-review",
        status: "failed",
        note: `reviewEnvelope threw an error (${message}); failing closed`,
      };
    }
  }

  checks.push(reviewCheck);
  checks.push(...(input.extraChecks ?? []));

  const failedGates = checks
    .filter((check) => check.status === "failed")
    .map((check) => check.gateId);

  const groundingHardFailed = hasHardFailure(groundingVerdicts);
  const allPassed =
    failedGates.length === 0 &&
    !groundingHardFailed &&
    accommodationResult.ok &&
    reviewVerdict?.passed === true;

  const stampedEnvelope = lessonEnvelopeSchema.parse({
    ...envelope,
    accommodationsApplied,
    gateReceipts: {
      runnerVersion: UNIFIED_ENVELOPE_GATE_RUNNER_VERSION,
      evaluatedAt,
      allPassed,
      checks,
      ...(reviewVerdict ? { reviewVerdict } : {}),
    },
  });

  return {
    ok: allPassed,
    envelope: stampedEnvelope,
    failedGates,
    accommodationResult,
    groundingVerdicts,
  };
}

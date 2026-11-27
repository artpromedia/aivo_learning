/**
 * WS4.4 — Declarative accommodation verifier (`accommodation-verifier/1`).
 *
 * Maps required accommodation tokens (from a learner's IEP / governing profile)
 * to verifiable properties on a lesson or LessonEnvelope plus its renderProfile.
 *
 * Unlike prompt-only instructions, this gate inspects the actual output payload
 * (after generation and before serving authored lessons). Any failed required
 * accommodation yields `ok: false` with structured diagnostics and a deterministic
 * sha256 digest so serving and generation both fail closed.
 */
import { createHash } from "node:crypto";
import { stableStringify } from "@aivo/lesson-shell";

export const ACCOMMODATION_VERIFIER_VERSION = "accommodation-verifier/1" as const;

export type CanonicalAccommodationKey =
  | "read_aloud"
  | "extended_time"
  | "large_print"
  | "reduced_choices"
  | "chunking"
  | "visual_supports"
  | "simplified_copy"
  | "extra_wait_time"
  | "high_contrast"
  | "reduced_motion";

export interface VerifiableTextBlock {
  text?: string | null;
  prompt?: string | null;
  audioUrl?: string | null;
  audioAsset?: string | null;
  readAloud?: string | boolean | null;
  ttsEnabled?: boolean;
  visual?: unknown;
  imageAsset?: string | null;
}

export interface VerifiableStep {
  id?: string;
  stage?: string;
  kind?: string;
  prompt?: string | null;
  simplePrompt?: string | null;
  text?: string | null;
  readAloud?: string | boolean | null;
  readAloudScope?: string | null;
  audioUrl?: string | null;
  audioAsset?: string | null;
  ttsEnabled?: boolean;
  visual?: unknown;
  imageAsset?: string | null;
  scene?: unknown;
  teaching?: unknown;
  chunks?: readonly string[] | null;
  checklist?: readonly unknown[] | null;
  choices?: readonly unknown[] | null;
  options?: readonly unknown[] | null;
  reduced?: readonly number[] | null;
  timed?: boolean;
  timerSeconds?: number | null;
  timeLimitSeconds?: number | null;
  countdownSeconds?: number | null;
  timerMultiplier?: number | null;
  timersDisabled?: boolean;
  blocks?: readonly VerifiableTextBlock[] | null;
  presentation?: {
    readAloud?: boolean;
    visualsFirst?: boolean;
    modality?: string;
  } | null;
}

export interface VerifiableLesson {
  id?: string;
  title?: string;
  steps?: readonly VerifiableStep[] | null;
  presentation?: {
    chunkSize?: number;
    readAloud?: boolean;
    reducedMotion?: boolean;
    focusMode?: boolean;
    largeText?: boolean;
    largePrint?: boolean;
    fontScale?: number;
    highContrast?: boolean;
    visualsFirst?: boolean;
    simplifiedCopy?: boolean;
    extraWaitTime?: boolean;
    timerMultiplier?: number;
    timersDisabled?: boolean;
  } | null;
  executiveFunction?: {
    chunked?: boolean;
    chunkSize?: number;
    maxStepCount?: number;
    checklist?: readonly unknown[];
  } | null;
  checklist?: readonly unknown[] | null;
  timersDisabled?: boolean;
  timerMultiplier?: number | null;
}

export interface VerifiableRenderProfile {
  readAloudAuto?: boolean;
  readAloud?: boolean;
  ttsEnabled?: boolean;
  chunking?: boolean;
  chunkSize?: number;
  reducedChoices?: boolean;
  largeText?: boolean;
  largePrint?: boolean;
  fontScale?: number;
  visualsFirst?: boolean;
  simplifiedCopy?: boolean;
  extraWaitTime?: boolean;
  highContrast?: boolean;
  reducedMotion?: boolean;
  timersDisabled?: boolean;
  timerMultiplier?: number;
}

export interface AccommodationVerificationOptions {
  /** Maximum choices allowed on any multiple-choice step when `reduced_choices` is required (default 3). */
  maxChoices?: number;
  /** Minimum timer multiplier required when a step is timed and `extended_time` is required (default 1.5). */
  minTimerMultiplier?: number;
  /** Minimum fontScale that satisfies `large_print` / `large_text` when boolean flag is absent (default 1.25). */
  minFontScale?: number;
  /** Maximum step count when `chunking` / `chunked_tasks` is required (default 8, or `lesson.executiveFunction.maxStepCount`). */
  maxStepsForChunking?: number;
  /** Maximum characters in a single unchunked prompt when `chunking` is required (default 280). */
  maxCharsPerChunk?: number;
  /** When true, unmapped accommodation tokens fail verification instead of passing as unmapped. Default false. */
  strictUnknown?: boolean;
}

export interface AccommodationRuleEvaluation {
  passed: boolean;
  detail: string;
  offendingStepIds?: string[];
}

export interface AccommodationVerifierRule {
  key: CanonicalAccommodationKey;
  /** Normalized tokens (lowercase, underscores) that map to this rule. */
  aliases: readonly string[];
  /** Human-readable description of what the rule verifies on the lesson/profile. */
  description: string;
  verify: (
    lesson: VerifiableLesson,
    renderProfile: VerifiableRenderProfile | null | undefined,
    options: Required<Omit<AccommodationVerificationOptions, "strictUnknown">>,
  ) => AccommodationRuleEvaluation;
}

export interface AccommodationCheckResult {
  token: string;
  ruleKey: CanonicalAccommodationKey | null;
  status: "passed" | "failed" | "unmapped";
  passed: boolean;
  detail: string;
  offendingStepIds?: string[];
}

export interface AccommodationVerificationResult {
  version: typeof ACCOMMODATION_VERIFIER_VERSION;
  ok: boolean;
  failedRequired: string[];
  checks: AccommodationCheckResult[];
  digest: string;
}

const DEFAULT_OPTIONS: Required<Omit<AccommodationVerificationOptions, "strictUnknown">> = {
  maxChoices: 3,
  minTimerMultiplier: 1.5,
  minFontScale: 1.25,
  maxStepsForChunking: 8,
  maxCharsPerChunk: 280,
};

function normalizeToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function nonEmptyString(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function stepLabel(step: VerifiableStep, index: number): string {
  return nonEmptyString(step.id) ? String(step.id) : `step_${index + 1}`;
}

function stepHasCountdownTimer(step: VerifiableStep): boolean {
  if (step.timersDisabled === true) return false;
  if (step.timed === true) return true;
  if (typeof step.timerSeconds === "number" && step.timerSeconds > 0) return true;
  if (typeof step.timeLimitSeconds === "number" && step.timeLimitSeconds > 0) return true;
  if (typeof step.countdownSeconds === "number" && step.countdownSeconds > 0) return true;
  return false;
}

function effectiveTimerMultiplier(
  step: VerifiableStep,
  lesson: VerifiableLesson,
  renderProfile: VerifiableRenderProfile | null | undefined,
): number | null {
  const candidates = [
    step.timerMultiplier,
    lesson.timerMultiplier,
    lesson.presentation?.timerMultiplier,
    renderProfile?.timerMultiplier,
  ];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c) && c > 0) return c;
  }
  return null;
}

function isTeachingOrGuidedStep(step: VerifiableStep): boolean {
  const stage = (step.stage ?? "").toLowerCase();
  const kind = (step.kind ?? "").toLowerCase();
  return stage === "learn" || stage === "guided" || kind === "teach" || kind === "guided";
}

function stepHasVisualAffordance(step: VerifiableStep): boolean {
  if (step.visual != null) return true;
  if (nonEmptyString(step.imageAsset)) return true;
  if (step.scene != null) return true;
  if (step.teaching != null) return true;
  if (step.presentation?.visualsFirst === true) return true;
  if (Array.isArray(step.blocks) && step.blocks.some((b) => b.visual != null || nonEmptyString(b.imageAsset))) return true;
  return false;
}

/**
 * Declarative table mapping canonical accommodation keys (and their aliases)
 * to deterministic checks over a lesson/envelope and its render profile.
 */
export const ACCOMMODATION_VERIFIER_RULES: Readonly<Record<CanonicalAccommodationKey, AccommodationVerifierRule>> = {
  read_aloud: {
    key: "read_aloud",
    aliases: ["read_aloud", "readaloud", "text_to_speech", "tts", "audio_support", "audio_read_aloud", "spoken_directions"],
    description: "Every learner-facing text block/step has an audio URL or readAloud/TTS affordance enabled.",
    verify(lesson, renderProfile) {
      const globalTts =
        renderProfile?.readAloudAuto === true ||
        renderProfile?.readAloud === true ||
        renderProfile?.ttsEnabled === true ||
        lesson.presentation?.readAloud === true;

      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      if (steps.length === 0) {
        return globalTts
          ? { passed: true, detail: "TTS/read-aloud affordance enabled on lesson presentation/renderProfile." }
          : { passed: false, detail: "No steps with audio/readAloud and TTS affordance is not enabled." };
      }

      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        const id = stepLabel(step, i);
        const explicitlyDisabled = step.readAloud === false || step.ttsEnabled === false;
        const stepHasAudioOrTts =
          !explicitlyDisabled &&
          (nonEmptyString(step.audioUrl) ||
            nonEmptyString(step.audioAsset) ||
            nonEmptyString(step.readAloud) ||
            step.readAloud === true ||
            step.ttsEnabled === true ||
            step.presentation?.readAloud === true ||
            globalTts);

        const blocks: readonly VerifiableTextBlock[] = Array.isArray(step.blocks) ? step.blocks : [];
        const hasTextBlocks = blocks.some((b) => nonEmptyString(b.text) || nonEmptyString(b.prompt));
        const hasStepText = nonEmptyString(step.prompt) || nonEmptyString(step.text);

        if (hasStepText && !stepHasAudioOrTts) {
          offending.push(id);
          continue;
        }
        if (hasTextBlocks) {
          const allBlocksCovered = blocks.every((block) => {
            if (!nonEmptyString(block.text) && !nonEmptyString(block.prompt)) return true;
            if (block.readAloud === false || block.ttsEnabled === false) return false;
            return (
              nonEmptyString(block.audioUrl) ||
              nonEmptyString(block.audioAsset) ||
              nonEmptyString(block.readAloud) ||
              block.readAloud === true ||
              block.ttsEnabled === true ||
              stepHasAudioOrTts
            );
          });
          if (!allBlocksCovered) offending.push(id);
        }
      }

      if (offending.length > 0) {
        return {
          passed: false,
          detail: `Steps missing audio URL or readAloud/TTS affordance: ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: "All learner-facing text blocks/steps provide audio or readAloud/TTS affordance." };
    },
  },

  extended_time: {
    key: "extended_time",
    aliases: ["extended_time", "extra_time", "time_extension", "untimed", "extended_time_1_5x", "extended_time_2x"],
    description: "No step has an unextended strict countdown timer, or timer multiplier >= 1.5 / timers disabled.",
    verify(lesson, renderProfile, options) {
      const timersDisabled =
        lesson.timersDisabled === true ||
        lesson.presentation?.timersDisabled === true ||
        renderProfile?.timersDisabled === true;
      if (timersDisabled) {
        return { passed: true, detail: "Timers are explicitly disabled for this lesson." };
      }

      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        if (!stepHasCountdownTimer(step)) continue;
        const mult = effectiveTimerMultiplier(step, lesson, renderProfile);
        if (mult === null || mult < options.minTimerMultiplier) {
          offending.push(stepLabel(step, i));
        }
      }

      if (offending.length > 0) {
        return {
          passed: false,
          detail: `Steps have strict countdown timers without timersDisabled or timerMultiplier >= ${options.minTimerMultiplier}: ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: "No unextended countdown timers present." };
    },
  },

  large_print: {
    key: "large_print",
    aliases: ["large_print", "large_text", "enlarged_print", "large_font", "enlarged_text"],
    description: "Render profile or presentation hints carry largeText: true (or fontScale >= 1.25).",
    verify(lesson, renderProfile, options) {
      const fontScale = renderProfile?.fontScale ?? lesson.presentation?.fontScale;
      const satisfied =
        renderProfile?.largeText === true ||
        renderProfile?.largePrint === true ||
        lesson.presentation?.largeText === true ||
        lesson.presentation?.largePrint === true ||
        (typeof fontScale === "number" && Number.isFinite(fontScale) && fontScale >= options.minFontScale);

      return satisfied
        ? { passed: true, detail: "Large print/text render hint or fontScale >= 1.25 is active." }
        : { passed: false, detail: `Render profile/presentation lacks largeText: true or fontScale >= ${options.minFontScale}.` };
    },
  },

  reduced_choices: {
    key: "reduced_choices",
    aliases: ["reduced_choices", "fewer_choices", "reduced_answer_choices", "choice_reduction", "limited_choices"],
    description: "Every multiple-choice step satisfies choices.length <= maxChoices (default 3).",
    verify(lesson, renderProfile, options) {
      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        const list = Array.isArray(step.choices) ? step.choices : Array.isArray(step.options) ? step.options : null;
        if (!list || list.length === 0) continue;
        // If renderProfile.reducedChoices is active and the step explicitly provides a `reduced` subset,
        // the rendered choice count is `step.reduced.length`; otherwise it is `list.length`.
        const effectiveCount =
          renderProfile?.reducedChoices === true && Array.isArray(step.reduced) && step.reduced.length > 0
            ? step.reduced.length
            : list.length;
        if (effectiveCount > options.maxChoices) {
          offending.push(stepLabel(step, i));
        }
      }

      if (offending.length > 0) {
        return {
          passed: false,
          detail: `Multiple-choice steps exceed maxChoices (${options.maxChoices}): ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: `All multiple-choice steps have <= ${options.maxChoices} choices.` };
    },
  },

  chunking: {
    key: "chunking",
    aliases: ["chunking", "chunked_tasks", "task_chunking", "small_steps", "micro_steps", "executive_function_chunking", "checklist"],
    description: "Step count, text chunking, and chunking/checklist affordances satisfy executive-function bounds.",
    verify(lesson, renderProfile, options) {
      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const maxSteps =
        typeof lesson.executiveFunction?.maxStepCount === "number" && lesson.executiveFunction.maxStepCount > 0
          ? Math.min(options.maxStepsForChunking, lesson.executiveFunction.maxStepCount)
          : options.maxStepsForChunking;

      if (steps.length > maxSteps) {
        return {
          passed: false,
          detail: `Lesson has ${steps.length} steps, exceeding chunking bound of ${maxSteps}.`,
        };
      }

      const hasChunkAffordance =
        renderProfile?.chunking === true ||
        (typeof renderProfile?.chunkSize === "number" && renderProfile.chunkSize <= 2) ||
        (typeof lesson.presentation?.chunkSize === "number" && lesson.presentation.chunkSize <= 2) ||
        lesson.executiveFunction?.chunked === true ||
        (Array.isArray(lesson.executiveFunction?.checklist) && lesson.executiveFunction.checklist.length > 0) ||
        (Array.isArray(lesson.checklist) && lesson.checklist.length > 0) ||
        steps.some(
          (s) =>
            (Array.isArray(s.chunks) && s.chunks.length > 0) ||
            (Array.isArray(s.checklist) && s.checklist.length > 0),
        );

      if (!hasChunkAffordance) {
        return {
          passed: false,
          detail: "Chunking affordance (renderProfile.chunking, chunkSize <= 2, step chunks, or micro-step checklist) is absent.",
        };
      }

      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        const promptLen = (step.prompt ?? step.text ?? "").trim().length;
        const hasValidChunks =
          Array.isArray(step.chunks) &&
          step.chunks.length > 0 &&
          step.chunks.every((c: unknown) => typeof c === "string" && c.trim().length <= options.maxCharsPerChunk);
        if (promptLen > options.maxCharsPerChunk && !hasValidChunks) {
          offending.push(stepLabel(step, i));
        }
      }

      if (offending.length > 0) {
        return {
          passed: false,
          detail: `Steps exceed ${options.maxCharsPerChunk} chars without chunked text: ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: "Lesson satisfies executive-function step count and chunking/checklist bounds." };
    },
  },

  visual_supports: {
    key: "visual_supports",
    aliases: ["visual_supports", "visual_support", "visuals_first", "picture_supports", "graphic_organizers", "visual_schedules"],
    description: "Teaching/guided steps carry visual affordances or visualsFirst: true is enabled.",
    verify(lesson, renderProfile) {
      if (renderProfile?.visualsFirst === true || lesson.presentation?.visualsFirst === true) {
        return { passed: true, detail: "visualsFirst is enabled on renderProfile/presentation." };
      }
      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const teachingSteps = steps.filter(isTeachingOrGuidedStep);
      if (teachingSteps.length === 0) {
        const anyVisual = steps.some(stepHasVisualAffordance);
        return anyVisual
          ? { passed: true, detail: "Lesson carries visual affordances on steps." }
          : { passed: false, detail: "No visualsFirst flag and no step carries a visual affordance." };
      }
      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        if (isTeachingOrGuidedStep(step) && !stepHasVisualAffordance(step)) {
          offending.push(stepLabel(step, i));
        }
      }
      if (offending.length > 0) {
        return {
          passed: false,
          detail: `Teaching/guided steps lack visual affordances and visualsFirst is off: ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: "All teaching/guided steps carry visual affordances." };
    },
  },

  simplified_copy: {
    key: "simplified_copy",
    aliases: ["simplified_copy", "plain_language", "simplified_language", "simplified_instructions", "simplified_text"],
    description: "simplifiedCopy: true is enabled or every prompted step provides simplePrompt.",
    verify(lesson, renderProfile) {
      if (renderProfile?.simplifiedCopy === true || lesson.presentation?.simplifiedCopy === true) {
        return { passed: true, detail: "simplifiedCopy is enabled on renderProfile/presentation." };
      }
      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const prompted = steps.filter(
        (s) => (s.kind ?? "").toLowerCase() !== "welcome" && (nonEmptyString(s.prompt) || nonEmptyString(s.text)),
      );
      if (prompted.length === 0) {
        return { passed: false, detail: "simplifiedCopy is not enabled and no simplePrompt is present." };
      }
      const offending: string[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        if ((step.kind ?? "").toLowerCase() === "welcome") continue;
        if ((nonEmptyString(step.prompt) || nonEmptyString(step.text)) && !nonEmptyString(step.simplePrompt)) {
          offending.push(stepLabel(step, i));
        }
      }
      if (offending.length > 0) {
        return {
          passed: false,
          detail: `simplifiedCopy is off and steps lack simplePrompt: ${offending.join(", ")}.`,
          offendingStepIds: offending,
        };
      }
      return { passed: true, detail: "All prompted steps provide simplePrompt." };
    },
  },

  extra_wait_time: {
    key: "extra_wait_time",
    aliases: ["extra_wait_time", "wait_time", "processing_time", "no_rush", "extended_response_time"],
    description: "extraWaitTime: true is enabled on renderProfile or lesson presentation.",
    verify(lesson, renderProfile) {
      const enabled = renderProfile?.extraWaitTime === true || lesson.presentation?.extraWaitTime === true;
      if (!enabled) {
        return { passed: false, detail: "extraWaitTime: true is not enabled on renderProfile/presentation." };
      }
      const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
      const timersDisabled =
        lesson.timersDisabled === true ||
        lesson.presentation?.timersDisabled === true ||
        renderProfile?.timersDisabled === true;
      if (!timersDisabled) {
        const timed = steps.filter(stepHasCountdownTimer).map((s, idx) => stepLabel(s, idx));
        if (timed.length > 0) {
          return {
            passed: false,
            detail: `extraWaitTime conflicts with strict countdown timers on steps: ${timed.join(", ")}.`,
            offendingStepIds: timed,
          };
        }
      }
      return { passed: true, detail: "extraWaitTime is enabled." };
    },
  },

  high_contrast: {
    key: "high_contrast",
    aliases: ["high_contrast", "high_contrast_mode", "contrast_enhancement"],
    description: "highContrast: true is enabled on renderProfile or lesson presentation.",
    verify(lesson, renderProfile) {
      const enabled = renderProfile?.highContrast === true || lesson.presentation?.highContrast === true;
      return enabled
        ? { passed: true, detail: "highContrast is enabled." }
        : { passed: false, detail: "highContrast: true is not enabled on renderProfile/presentation." };
    },
  },

  reduced_motion: {
    key: "reduced_motion",
    aliases: ["reduced_motion", "no_animation", "calm_screens", "reduce_motion"],
    description: "reducedMotion: true is enabled on renderProfile or lesson presentation.",
    verify(lesson, renderProfile) {
      const enabled = renderProfile?.reducedMotion === true || lesson.presentation?.reducedMotion === true;
      return enabled
        ? { passed: true, detail: "reducedMotion is enabled." }
        : { passed: false, detail: "reducedMotion: true is not enabled on renderProfile/presentation." };
    },
  },
};

const ALIAS_INDEX: ReadonlyMap<string, CanonicalAccommodationKey> = (() => {
  const map = new Map<string, CanonicalAccommodationKey>();
  for (const rule of Object.values(ACCOMMODATION_VERIFIER_RULES)) {
    map.set(rule.key, rule.key);
    for (const alias of rule.aliases) {
      map.set(normalizeToken(alias), rule.key);
    }
  }
  return map;
})();

/** Resolve an arbitrary accommodation token to its canonical verifier rule key, or null if unmapped. */
export function resolveAccommodationRuleKey(token: string): CanonicalAccommodationKey | null {
  const norm = normalizeToken(token);
  if (!norm) return null;
  const direct = ALIAS_INDEX.get(norm);
  if (direct) return direct;
  if (/read_?aloud|text_?to_?speech|\btts\b/.test(norm)) return "read_aloud";
  if (/extended_?time|extra_?time|time_?exten/.test(norm)) return "extended_time";
  if (/large_?print|large_?text|large_?font/.test(norm)) return "large_print";
  if (/reduced_?choice|fewer_?choice|choice_?reduc/.test(norm)) return "reduced_choices";
  if (/chunk|micro_?step|small_?step|checklist/.test(norm)) return "chunking";
  if (/visual_?support|visuals?_?first|picture_?support/.test(norm)) return "visual_supports";
  if (/simplified_?copy|plain_?language|simplified_?language/.test(norm)) return "simplified_copy";
  if (/extra_?wait|wait_?time|processing_?time/.test(norm)) return "extra_wait_time";
  if (/high_?contrast/.test(norm)) return "high_contrast";
  if (/reduced_?motion|reduce_?motion/.test(norm)) return "reduced_motion";
  return null;
}

/**
 * Verify that a lesson (or LessonEnvelope) and its renderProfile satisfy every
 * required accommodation. Returns `ok: false` with `failedRequired` populated
 * whenever any required accommodation is not proven in the output.
 */
export function verifyAccommodationsOnLesson(
  lesson: VerifiableLesson,
  renderProfile: VerifiableRenderProfile | null | undefined,
  requiredAccommodations: readonly string[],
  options: AccommodationVerificationOptions = {},
): AccommodationVerificationResult {
  const resolvedOpts: Required<Omit<AccommodationVerificationOptions, "strictUnknown">> = {
    maxChoices: options.maxChoices ?? DEFAULT_OPTIONS.maxChoices,
    minTimerMultiplier: options.minTimerMultiplier ?? DEFAULT_OPTIONS.minTimerMultiplier,
    minFontScale: options.minFontScale ?? DEFAULT_OPTIONS.minFontScale,
    maxStepsForChunking: options.maxStepsForChunking ?? DEFAULT_OPTIONS.maxStepsForChunking,
    maxCharsPerChunk: options.maxCharsPerChunk ?? DEFAULT_OPTIONS.maxCharsPerChunk,
  };
  const strictUnknown = options.strictUnknown === true;

  const seenTokens = new Set<string>();
  const uniqueTokens: string[] = [];
  for (const raw of requiredAccommodations) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const norm = normalizeToken(trimmed);
    if (!norm || seenTokens.has(norm)) continue;
    seenTokens.add(norm);
    uniqueTokens.push(trimmed);
  }

  const checks: AccommodationCheckResult[] = [];
  const failedRequired: string[] = [];

  for (const token of uniqueTokens) {
    const ruleKey = resolveAccommodationRuleKey(token);
    if (!ruleKey) {
      const passed = !strictUnknown;
      checks.push({
        token,
        ruleKey: null,
        status: passed ? "unmapped" : "failed",
        passed,
        detail: passed
          ? "No digital verifier rule mapped for this accommodation token."
          : `Unknown accommodation token "${token}" rejected under strictUnknown mode.`,
      });
      if (!passed) failedRequired.push(token);
      continue;
    }

    const rule = ACCOMMODATION_VERIFIER_RULES[ruleKey];
    const outcome = rule.verify(lesson, renderProfile, resolvedOpts);
    checks.push({
      token,
      ruleKey,
      status: outcome.passed ? "passed" : "failed",
      passed: outcome.passed,
      detail: outcome.detail,
      ...(outcome.offendingStepIds?.length ? { offendingStepIds: outcome.offendingStepIds } : {}),
    });
    if (!outcome.passed) {
      failedRequired.push(ruleKey);
    }
  }

  const uniqueFailed = [...new Set(failedRequired)];
  const ok = uniqueFailed.length === 0;
  const digest = `sha256:${createHash("sha256")
    .update(
      stableStringify({
        version: ACCOMMODATION_VERIFIER_VERSION,
        ok,
        failedRequired: uniqueFailed,
        checks: checks.map((c) => ({
          token: normalizeToken(c.token),
          ruleKey: c.ruleKey,
          status: c.status,
          passed: c.passed,
          offendingStepIds: c.offendingStepIds ?? [],
        })),
      }),
    )
    .digest("hex")}`;

  return {
    version: ACCOMMODATION_VERIFIER_VERSION,
    ok,
    failedRequired: uniqueFailed,
    checks,
    digest,
  };
}

import type {
  LessonPresentation,
  ResponseMode,
  ServedLessonDelivery,
  ServedLessonRequest,
} from '../src/core/projectServedLesson.js';
import {
  projectServedDelivery,
  servedPinNames,
} from '../src/core/projectServedLesson.js';
import type { Grade, Studio, Visual } from '../src/core/types.js';
import type { Instrument } from '../src/core/instrument.js';
import { validateLesson, type GeneratedTool } from './validate.js';

export interface TrustedLessonPlan {
  request: ServedLessonRequest;
  grade: Grade;
  subject: string;
  subjectSlug: string;
  presentation: LessonPresentation;
  allowedModes: readonly ResponseMode[];
  allowedTools: readonly GeneratedTool[];
  /** Maximum number of visible selection alternatives in a mark response. */
  maxChoices?: number;
  /** Ordered, distinct child task occurrences issued by the authenticated planner. */
  stepOccurrences: readonly string[];
  /** Only authorized, ready-to-serve resources and reviewed descriptors for this assignment. */
  assets?: {
    images?: Readonly<Record<string, Visual>>;
    audio?: Readonly<Record<string, NonNullable<Studio['audio']>>>;
    instruments?: Readonly<Record<string, Instrument>>;
  };
}
export interface CompiledLesson {
  title: string;
  generationId: string;
  steps: ServedLessonDelivery[];
}
export const pinNames = servedPinNames;
const tools = [
  'mark',
  'order',
  'model',
  'compose',
  'sketch',
  'board',
  'observe',
] as const;
const modes = [
  'type',
  'aac',
  'dictate',
  'ink',
  'manipulate',
  'partner',
] as const;
const alias = /^[a-z][a-z0-9_-]{0,63}$/;
const reserved = new Set(['constructor', 'prototype', '__proto__']);
export class LessonCompileError extends Error {
  constructor(
    readonly code:
      | 'invalid_plan'
      | 'invalid_payload'
      | 'step_count'
      | 'choice_limit'
      | 'disallowed_tool'
      | 'unsupported_response'
      | 'asset_unavailable'
      | 'generation_mismatch',
  ) {
    super(code);
    this.name = 'LessonCompileError';
  }
}
export const isPin = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.length > 0 &&
  v.length <= 512 &&
  v === v.trim() &&
  !/[\x00-\x1F\x7F]/u.test(v);
const unique = <T>(values: readonly T[]) =>
  new Set(values).size === values.length;
function memberList<T extends string>(
  v: unknown,
  allowed: readonly T[],
): v is T[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((x) => allowed.includes(x)) &&
    unique(v)
  );
}
function shape(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
export function assertTrustedPlan(plan: TrustedLessonPlan) {
  const p = plan?.presentation;
  if (
    !plan ||
    !pinNames.every((k) => isPin(plan.request?.[k])) ||
    (plan.request.expectedGenerationId !== undefined &&
      !isPin(plan.request.expectedGenerationId)) ||
    !/^(Pre-K|K|[1-9]|1[0-2])$/.test(plan.grade) ||
    !isPin(plan.subject) ||
    !alias.test(plan.subjectSlug) ||
    !p ||
    !Number.isInteger(p.chunkSize) ||
    p.chunkSize < 1 ||
    p.chunkSize > 100 ||
    [p.readAloud, p.reducedMotion, p.focusMode].some(
      (v) => typeof v !== 'boolean',
    ) ||
    !memberList(plan.allowedModes, modes) ||
    !memberList(plan.allowedTools, tools) ||
    (plan.maxChoices !== undefined &&
      (!Number.isInteger(plan.maxChoices) ||
        plan.maxChoices < 1 ||
        plan.maxChoices > 12)) ||
    !memberList(p.inputModes, plan.allowedModes) ||
    !Array.isArray(plan.stepOccurrences) ||
    plan.stepOccurrences.length < 1 ||
    plan.stepOccurrences.length > 8 ||
    !unique(plan.stepOccurrences) ||
    !plan.stepOccurrences.every(isPin)
  )
    throw new LessonCompileError('invalid_plan');
  for (const map of [
    plan.assets?.images,
    plan.assets?.audio,
    plan.assets?.instruments,
  ]) {
    if (
      map !== undefined &&
      (!shape(map) ||
        Object.keys(map).some((k) => !alias.test(k) || reserved.has(k)))
    )
      throw new LessonCompileError('invalid_plan');
  }
}
function material<T>(
  map: Readonly<Record<string, T>> | undefined,
  key: string,
): T {
  if (!map || !Object.hasOwn(map, key) || !map[key])
    throw new LessonCompileError('asset_unavailable');
  return map[key];
}
function approvedUri(value: unknown) {
  return (
    typeof value === 'string' &&
    !/[\x00-\x20\\]/u.test(value) &&
    (/^https:\/\//.test(value) || /^\/(?!\/)/.test(value))
  );
}
function canUse(
  tool: GeneratedTool,
  modes: readonly ResponseMode[],
  pieces: number,
) {
  const write = modes.some((v) => ['type', 'aac', 'dictate'].includes(v));
  const move = modes.some((v) => ['manipulate', 'partner', 'aac'].includes(v));
  if (tool === 'compose' || tool === 'observe')
    return write || modes.includes('partner');
  if (tool === 'sketch')
    return (
      modes.includes('ink') ||
      modes.includes('partner') ||
      write ||
      (pieces > 0 && move)
    );
  return tool === 'board' ? write || move : move;
}
function effectivePresentation(plan: TrustedLessonPlan): LessonPresentation {
  const { chunkSize, readAloud, reducedMotion, focusMode, inputModes } =
    plan.presentation;
  return {
    chunkSize,
    ...(plan.presentation.functioningLevel ? { functioningLevel: plan.presentation.functioningLevel } : {}),
    ...(plan.presentation.switchScan !== undefined ? { switchScan: plan.presentation.switchScan } : {}),
    ...(plan.presentation.extraWaitTime !== undefined ? { extraWaitTime: plan.presentation.extraWaitTime } : {}),
    readAloud,
    reducedMotion,
    focusMode,
    inputModes: [...inputModes],
  };
}
export function compileLesson(
  value: unknown,
  plan: TrustedLessonPlan,
  generationId: string,
): CompiledLesson {
  assertTrustedPlan(plan);
  if (
    !isPin(generationId) ||
    (plan.request.expectedGenerationId !== undefined &&
      plan.request.expectedGenerationId !== generationId)
  )
    throw new LessonCompileError('generation_mismatch');
  const checked = validateLesson(value);
  if (!checked.ok) throw new LessonCompileError('invalid_payload');
  const { title, steps } = checked.lesson;
  if (steps.length !== plan.stepOccurrences.length)
    throw new LessonCompileError('step_count');
  const pins = Object.fromEntries(
    pinNames.map((k) => [k, plan.request[k]]),
  ) as Omit<ServedLessonRequest, 'expectedGenerationId'>;
  const deliveries = steps.map((step, index): ServedLessonDelivery => {
    if (
      step.tool === 'mark' &&
      plan.maxChoices !== undefined &&
      step.options.length > plan.maxChoices
    )
      throw new LessonCompileError('choice_limit');
    if (!plan.allowedTools.includes(step.tool))
      throw new LessonCompileError('disallowed_tool');
    if (!canUse(step.tool, plan.presentation.inputModes, step.options.length))
      throw new LessonCompileError('unsupported_response');
    const presentation = effectivePresentation(plan);
    const studio: Studio = {
      id: 'generated-step-' + (index + 1),
      version: generationId,
      grade: plan.grade,
      subject: plan.subject,
      slug: plan.subjectSlug,
      skill: pins.objectiveId,
      title: step.title,
      goal: step.goal,
      stimulus: [...step.materials],
      tool: step.tool,
      label: step.prompt,
      options: step.options.map((label, i) => ({ id: 'p' + (i + 1), label })),
      hint: step.hint,
      feedback: step.feedback,
      transfer: step.transfer,
      access: step.access,
    };
    if (step.imageAsset) {
      const img = material(plan.assets?.images, step.imageAsset);
      if (
        !isPin(img.alt) ||
        !approvedUri(img.uri) ||
        ![img.width, img.height].every((v) => Number.isFinite(v) && v > 0)
      )
        throw new LessonCompileError('asset_unavailable');
      studio.visual = {
        uri: img.uri,
        alt: img.alt,
        width: img.width,
        height: img.height,
      };
    }
    if (step.audioAsset) {
      const list = material(plan.assets?.audio, step.audioAsset);
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.some(
          (c) =>
            !c ||
            !isPin(c.label) ||
            (!c.text && !c.uri) ||
            (c.uri !== undefined && !approvedUri(c.uri)),
        )
      )
        throw new LessonCompileError('asset_unavailable');
      studio.audio = list.map(({ label, language, text, uri }) => ({
        label,
        language,
        text,
        uri,
      }));
    }
    if (step.instrumentRef) {
      const instrument = material(plan.assets?.instruments, step.instrumentRef);
      if (
        !['evidence', 'melody', 'protractor', 'rainfall'].includes(
          instrument.kind,
        )
      )
        throw new LessonCompileError('asset_unavailable');
      studio.instrument = JSON.parse(JSON.stringify(instrument)) as Instrument;
    }
    if (step.table)
      studio.table = {
        caption: step.table.caption,
        rows: step.table.rows.map((r) => [...r]),
      };
    const delivery = {
      ...pins,
      occurrenceId: plan.stepOccurrences[index],
      generationId,
      studio,
      presentation,
      allowedModes: [...plan.allowedModes],
    };
    try {
      const safe = projectServedDelivery(requestForStep(delivery), delivery);
      return {
        ...safe.identity,
        studio: safe.studio,
        presentation: safe.presentation,
        allowedModes: safe.allowedModes,
      };
    } catch {
      throw new LessonCompileError('asset_unavailable');
    }
  });
  return { title, generationId, steps: deliveries };
}
export function requestForStep(
  step: ServedLessonDelivery,
): ServedLessonRequest {
  const pins = Object.fromEntries(pinNames.map((k) => [k, step[k]])) as Omit<
    ServedLessonRequest,
    'expectedGenerationId'
  >;
  return { ...pins, expectedGenerationId: step.generationId };
}

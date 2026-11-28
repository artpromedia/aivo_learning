import { grades } from './types.js';
import type { Studio, Tool } from './types.js';
import type { Instrument } from './instrument.js';

export const responseModes = [
  'type',
  'ink',
  'aac',
  'dictate',
  'manipulate',
  'partner',
] as const;
export type ResponseMode = (typeof responseModes)[number];

/** Opaque identifiers from an authenticated assignment. The host resolves the
 * approved profile revision server-side. No raw IEP or learner characteristics. */
interface AssignmentPins {
  learnerKey: string;
  assignmentId: string;
  occurrenceId: string;
  profileRevision: string;
  objectiveId: string;
  objectiveVersion: string;
  rubricId: string;
  rubricVersion: string;
}
export interface ServedLessonRequest extends AssignmentPins {
  /** Resume pin from the authorized assignment record. Omit for a new start. */
  expectedGenerationId?: string;
}
export interface ServedLessonIdentity extends AssignmentPins {
  generationId: string;
}
export interface LessonPresentation {
  /** Number of source blocks per visible chunk, independent of target grade. */
  chunkSize: number;
  functioningLevel?: 'STANDARD' | 'SUPPORTED' | 'LOW_VERBAL' | 'NON_VERBAL' | 'PRE_SYMBOLIC';
  switchScan?: boolean;
  extraWaitTime?: boolean;
  readAloud: boolean;
  reducedMotion: boolean;
  focusMode: boolean;
  inputModes: readonly ResponseMode[];
}
export interface ServedLessonDelivery extends ServedLessonIdentity {
  studio: Studio;
  /** Evidence-preserving modalities authorized by the versioned rubric. */
  allowedModes: readonly ResponseMode[];
  /** The effective, approved accommodations for this occurrence. */
  presentation: LessonPresentation;
}
export interface ServedLessonHost {
  resolve(
    request: Readonly<ServedLessonRequest>,
    signal: AbortSignal,
  ): Promise<ServedLessonDelivery>;
}
export interface ResolvedLesson {
  identity: ServedLessonIdentity;
  studio: Studio;
  presentation: LessonPresentation;
  allowedModes: readonly ResponseMode[];
}
export const servedPinNames = [
  'learnerKey',
  'assignmentId',
  'occurrenceId',
  'profileRevision',
  'objectiveId',
  'objectiveVersion',
  'rubricId',
  'rubricVersion',
] as const;
const tools: readonly Tool[] = [
  'mark',
  'order',
  'model',
  'compose',
  'sketch',
  'board',
  'observe',
];
const displayText = (v: unknown): v is string =>
  typeof v === 'string' && !!v.trim();
export const isServedIdentifier = (v: unknown): v is string =>
  displayText(v) &&
  v.length <= 512 &&
  v.trim() === v &&
  !/[\x00-\x1F\x7F]/u.test(v);
function invalid(): never {
  throw new Error('This assignment could not be verified.');
}
function checkedPins(input: ServedLessonRequest): AssignmentPins {
  if (!input || !servedPinNames.every((key) => isServedIdentifier(input[key])))
    return invalid();
  // Project field by field; never forward extra properties attached by a caller.
  return Object.fromEntries(
    servedPinNames.map((key) => [key, input[key]]),
  ) as unknown as AssignmentPins;
}
function safeModes(modes: readonly ResponseMode[]): ResponseMode[] {
  if (
    !Array.isArray(modes) ||
    !modes.length ||
    !modes.every((m) => responseModes.includes(m)) ||
    new Set(modes).size !== modes.length
  )
    return invalid();
  return [...modes];
}
function presentationFor(
  value: LessonPresentation,
  allowed: readonly ResponseMode[],
): LessonPresentation {
  if (
    !value ||
    (value.functioningLevel !== undefined && !["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"].includes(value.functioningLevel)) ||
    [value.extraWaitTime, value.switchScan].some(flag => flag !== undefined && typeof flag !== 'boolean') ||
    !Number.isSafeInteger(value.chunkSize) ||
    value.chunkSize < 1 ||
    value.chunkSize > 100 ||
    [value.readAloud, value.reducedMotion, value.focusMode].some(
      (v) => typeof v !== 'boolean',
    )
  )
    return invalid();
  const inputModes = safeModes(value.inputModes);
  if (inputModes.some((m) => !allowed.includes(m))) return invalid();
  return {
    chunkSize: value.chunkSize,
    ...(value.functioningLevel !== undefined ? { functioningLevel: value.functioningLevel } : {}),
    ...(value.switchScan !== undefined ? { switchScan: value.switchScan } : {}),
    ...(value.extraWaitTime !== undefined ? { extraWaitTime: value.extraWaitTime } : {}),
    readAloud: value.readAloud,
    reducedMotion: value.reducedMotion,
    focusMode: value.focusMode,
    inputModes,
  };
}
function safeInstrument(instrument: Instrument, studio: Studio): Instrument {
  switch (instrument?.kind) {
    case 'protractor':
      if (
        !Number.isInteger(instrument.outerDegrees) ||
        instrument.outerDegrees < 0 ||
        instrument.outerDegrees > 180
      )
        return invalid();
      return { kind: 'protractor', outerDegrees: instrument.outerDegrees };
    case 'evidence':
      if (
        !Array.isArray(instrument.sources) ||
        !instrument.sources.length ||
        !instrument.sources.every(
          (i) => Number.isInteger(i) && i >= 0 && i < studio.stimulus.length,
        )
      )
        return invalid();
      return { kind: 'evidence', sources: [...instrument.sources] };
    case 'rainfall':
      if (
        !Array.isArray(instrument.columns) ||
        !instrument.columns.length ||
        !instrument.columns.every(
          (c) =>
            c &&
            studio.options.some((o) => o.id === c.id) &&
            displayText(c.season),
        )
      )
        return invalid();
      return {
        kind: 'rainfall',
        columns: instrument.columns.map((c) => ({
          id: c.id,
          season: c.season,
        })),
      };
    case 'melody':
      if (
        !['names', 'degrees'].includes(instrument.mode) ||
        !Array.isArray(instrument.prefix) ||
        !instrument.prefix.every(
          (n) => typeof n === 'string' && /^[A-G]$/.test(n),
        ) ||
        instrument.prefix.length > 16 ||
        !Array.isArray(instrument.parts) ||
        !instrument.parts.length ||
        !instrument.parts.every(
          (p) =>
            p &&
            studio.options.some((o) => o.id === p.field) &&
            displayText(p.label),
        )
      )
        return invalid();
      return {
        kind: 'melody',
        mode: instrument.mode,
        prefix: [...instrument.prefix],
        parts: instrument.parts.map((p) => ({
          field: p.field,
          label: p.label,
        })),
      };
    default:
      return invalid();
  }
}
function safeAudio(
  clips: NonNullable<Studio['audio']>,
): NonNullable<Studio['audio']> {
  if (!Array.isArray(clips)) return invalid();
  return clips.map((c) => {
    if (
      !c ||
      !displayText(c.label) ||
      !(displayText(c.uri) || displayText(c.text)) ||
      (c.language !== undefined && !displayText(c.language)) ||
      (c.uri !== undefined && !displayText(c.uri)) ||
      (c.text !== undefined && !displayText(c.text))
    )
      return invalid();
    return {
      label: c.label,
      ...(c.uri && { uri: c.uri }),
      ...(c.text && { text: c.text }),
      ...(c.language && { language: c.language }),
    };
  });
}
/** Whitelist learner-facing fields. Host-owned keys, private rationales, profile
 * records and arbitrary nested extensions do not enter the screen or draft. */
function learnerStudio(item: Studio, identity: ServedLessonIdentity): Studio {
  if (
    !item ||
    item.skill !== identity.objectiveId ||
    !isServedIdentifier(item.id) ||
    !isServedIdentifier(item.version) ||
    !grades.includes(item.grade) ||
    !tools.includes(item.tool) ||
    !isServedIdentifier(item.slug) ||
    ![
      item.subject,
      item.goal,
      item.title,
      item.label,
      item.hint,
      item.feedback,
      item.transfer,
      item.access,
    ].every(displayText) ||
    !Array.isArray(item.stimulus) ||
    !item.stimulus.length ||
    !item.stimulus.every(displayText) ||
    !Array.isArray(item.options) ||
    !item.options.every(
      (o) =>
        o &&
        isServedIdentifier(o.id) &&
        !['__proto__', 'constructor', 'prototype'].includes(o.id) &&
        displayText(o.label),
    ) ||
    new Set(item.options.map((o) => o.id)).size !== item.options.length
  )
    return invalid();
  if (
    ['mark', 'order', 'model', 'board', 'compose'].includes(item.tool) &&
    !item.options.length
  )
    return invalid();
  // JSON tuple encoding keeps punctuation inside opaque IDs collision-free.
  const instanceKey = JSON.stringify([
    'served',
    ...servedPinNames.map((k) => identity[k]),
    identity.generationId,
  ]);
  const safe: Studio = {
    id: item.id,
    version: item.version,
    instanceKey,
    served: { ...identity },
    grade: item.grade,
    subject: item.subject,
    slug: item.slug,
    skill: item.skill,
    title: item.title,
    goal: item.goal,
    stimulus: [...item.stimulus],
    tool: item.tool,
    label: item.label,
    options: item.options.map((o) => ({ id: o.id, label: o.label })),
    hint: item.hint,
    feedback: item.feedback,
    transfer: item.transfer,
    access: item.access,
  };
  if (item.course !== undefined) {
    if (typeof item.course !== 'string') return invalid();
    safe.course = item.course;
  }
  if (item.visual !== undefined) {
    const v = item.visual;
    if (
      !v ||
      !displayText(v.uri) ||
      !displayText(v.alt) ||
      !Number.isFinite(v.height) ||
      !Number.isFinite(v.width) ||
      v.width <= 0 ||
      v.height <= 0
    )
      return invalid();
    safe.visual = { uri: v.uri, alt: v.alt, width: v.width, height: v.height };
  }
  if (item.table !== undefined) {
    const t = item.table;
    if (
      !t ||
      !displayText(t.caption) ||
      !Array.isArray(t.rows) ||
      !t.rows.length ||
      !t.rows.every(
        (r) =>
          Array.isArray(r) &&
          r.length > 0 &&
          r.every((c) => typeof c === 'string'),
      )
    )
      return invalid();
    safe.table = { caption: t.caption, rows: t.rows.map((r) => [...r]) };
  }
  if (item.audio !== undefined) safe.audio = safeAudio(item.audio);
  if (item.transferAudio !== undefined)
    safe.transferAudio = safeAudio(item.transferAudio);
  if (item.instrument !== undefined)
    safe.instrument = safeInstrument(item.instrument, safe);
  return safe;
}
export async function resolveServedLesson(
  request: ServedLessonRequest,
  host: ServedLessonHost,
  signal: AbortSignal,
): Promise<ResolvedLesson> {
  const expected = checkedPins(request);
  const expectedGenerationId = request.expectedGenerationId;
  if (
    expectedGenerationId !== undefined &&
    !isServedIdentifier(expectedGenerationId)
  )
    return invalid();
  signal.throwIfAborted?.();
  if (signal.aborted) throw new Error('Request cancelled.');
  // Freeze a separate copy: even a buggy adapter cannot mutate the pins used
  // to match the reply.
  const delivery = await host.resolve(
    Object.freeze({
      ...expected,
      ...(expectedGenerationId !== undefined && { expectedGenerationId }),
    }),
    signal,
  );
  if (signal.aborted) throw new Error('Request cancelled.');
  return projectServedDelivery({ ...expected, expectedGenerationId }, delivery);
}

/** Shared pure boundary for an approved stored generation and the client renderer. */
export function projectServedDelivery(
  request: ServedLessonRequest,
  delivery: ServedLessonDelivery,
): ResolvedLesson {
  const expected = checkedPins(request);
  const expectedGenerationId = request.expectedGenerationId;
  if (
    !delivery ||
    servedPinNames.some((k) => delivery[k] !== expected[k]) ||
    !isServedIdentifier(delivery.generationId) ||
    (expectedGenerationId !== undefined &&
      delivery.generationId !== expectedGenerationId)
  )
    return invalid();
  const identity = { ...expected, generationId: delivery.generationId };
  const allowedModes = safeModes(delivery.allowedModes);
  return {
    identity,
    studio: learnerStudio(delivery.studio, identity),
    allowedModes,
    presentation: presentationFor(delivery.presentation, allowedModes),
  };
}

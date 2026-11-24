import {
  projectServedDelivery,
  servedPinNames,
  type Check,
  type LessonCursor,
  type LessonJourneyHost,
  type LessonSequence,
  type ServedLessonDelivery,
  type ServedLessonHost,
  type ServedLessonRequest,
  type Session,
  type Studio,
  type StudioPorts,
} from '@aivo/studio-slices/core';
import {
  answerLessonShellStep,
  saveLessonShellTaskDraft,
} from '@/lib/api/lesson-shell';

type RecordValue = Record<string, unknown>;

const record = (value: unknown): RecordValue | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordValue)
    : null;

const payloadOf = (value: unknown): RecordValue | null => {
  const source = record(value);
  const studioTask = record(source?.studioTask);
  return source && studioTask ? { ...source, ...studioTask } : source;
};

const validId = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.trim() === value &&
  !/[\x00-\x1f\x7f]/u.test(value);

export class StudioSliceUnavailableError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super('This studio activity is not available yet.');
    this.name = 'StudioSliceUnavailableError';
    this.missing = missing;
  }
}

export function servedLessonRequestFromStudioTask(
  value: unknown,
): ServedLessonRequest | null {
  const payload = payloadOf(value);
  const request = record(payload?.request) ?? payload;
  if (!request || !servedPinNames.every((name) => validId(request[name]))) {
    return null;
  }
  return {
    ...Object.fromEntries(servedPinNames.map((name) => [name, request[name]])),
    ...(validId(request.expectedGenerationId)
      ? { expectedGenerationId: request.expectedGenerationId }
      : {}),
  } as ServedLessonRequest;
}

function assertCurrent(scope: string, getCurrentScope: () => string, signal?: AbortSignal) {
  if (signal?.aborted || getCurrentScope() !== scope) {
    throw new Error('Request cancelled.');
  }
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Error('Request cancelled.'));
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new Error('Request cancelled.'));
    signal.addEventListener('abort', cancel, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
  });
}

export type ScopedStudioPorts = StudioPorts & { dispose: () => void };

function draftRecord(payload: RecordValue | null, stepId: string): RecordValue | null {
  const resumeDrafts = record(record(payload?.resume)?.drafts);
  const taskSupportDrafts = record(record(payload?.taskSupport)?.drafts);
  return record(resumeDrafts?.[stepId]) ?? record(taskSupportDrafts?.[stepId]);
}

export function createServedLessonHost(deps: {
  scope: string;
  getCurrentScope: () => string;
  getPrepared: () => unknown;
}): ServedLessonHost {
  return {
    async resolve(
      request: Readonly<ServedLessonRequest>,
      signal: AbortSignal,
    ): Promise<ServedLessonDelivery> {
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      const prepared = payloadOf(deps.getPrepared());
      const missing = [
        ...servedPinNames.filter((name) => !validId(prepared?.[name])),
        ...(['generationId', 'studio', 'presentation', 'allowedModes'] as const).filter(
          (name) => prepared?.[name] === undefined || prepared?.[name] === null,
        ),
      ];
      if (missing.length) throw new StudioSliceUnavailableError(missing);

      const delivery = prepared as unknown as ServedLessonDelivery;
      projectServedDelivery(request as ServedLessonRequest, delivery);
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      return delivery;
    },
  };
}

export function createStudioPorts(deps: {
  scope: string;
  getCurrentScope: () => string;
  sessionId: string;
  stepId: string;
  getPrepared: () => unknown;
  randomUUID?: () => string;
}): ScopedStudioPorts {
  const getPayload = () => payloadOf(deps.getPrepared());
  const controller = new AbortController();

  return Object.assign({
    async load(): Promise<Session | null> {
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      const saved = draftRecord(getPayload(), deps.stepId);
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      return (record(saved?.draft) as unknown as Session | null) ?? null;
    },

    async save(
      _key: Parameters<StudioPorts['save']>[0],
      session: Parameters<StudioPorts['save']>[1],
    ): Promise<void> {
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      const payload = getPayload();
      const binding = record(payload?.taskBinding);
      const revision = draftRecord(payload, deps.stepId)?.revision;
      if (!binding) {
        throw new StudioSliceUnavailableError([
          'taskBinding',
        ]);
      }
      const result = await abortable(saveLessonShellTaskDraft(deps.sessionId, {
        stepId: deps.stepId,
        draft: session as unknown as Record<string, unknown>,
        binding: binding as never,
        baseRevision: typeof revision === 'number' ? revision : 0,
        stage: null,
      }, controller.signal), controller.signal);
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      if (result.status !== 'success' || !result.data?.saved) {
        throw new Error('Studio work could not be saved.');
      }
    },

    async check(
      _studio: Parameters<StudioPorts['check']>[0],
      work: Parameters<StudioPorts['check']>[1],
      context: Parameters<StudioPorts['check']>[2],
    ): Promise<Check> {
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      const payload = getPayload();
      const inputMode = payload?.inputMode;
      const domainResponse = record(payload?.domainResponse);
      const taskBinding = record(payload?.taskBinding);
      if (!validId(inputMode) || !domainResponse || !taskBinding) {
        throw new StudioSliceUnavailableError([
          ...(!validId(inputMode) ? ['inputMode'] : []),
          ...(!domainResponse ? ['domainResponse'] : []),
          ...(!taskBinding ? ['taskBinding'] : []),
        ]);
      }
      const result = await abortable(answerLessonShellStep(deps.sessionId, {
        stepId: deps.stepId,
        response: { studioWork: work },
        hintsUsed: context.hintUsed ? 1 : 0,
        inputMode: inputMode as never,
        clientEventId: (deps.randomUUID ?? (() => globalThis.crypto.randomUUID()))(),
        domainResponse: domainResponse as never,
        taskBinding: taskBinding as never,
      }, controller.signal), controller.signal);
      assertCurrent(deps.scope, deps.getCurrentScope, controller.signal);
      if (result.status !== 'success' || !result.data) {
        throw new Error('Studio work could not be checked.');
      }

      const answer = record(result.data);
      const receipt = record(answer?.receipt);
      const evidence = receipt?.evidence;
      const independent =
        evidence === 'independent' ||
        record(evidence)?.independent === true ||
        record(evidence)?.kind === 'independent';
      return {
        status: independent ? 'matched' : 'review',
        message: typeof answer?.feedback === 'string' ? answer.feedback : '',
      };
    },
  }, { dispose: () => controller.abort() });
}

export function createLessonJourneyHost(deps: {
  scope: string;
  getCurrentScope: () => string;
  load: (
    sequence: LessonSequence,
    signal: AbortSignal,
  ) => Promise<LessonCursor>;
  advance: (
    input: Parameters<LessonJourneyHost['advance']>[0],
    signal: AbortSignal,
  ) => Promise<LessonCursor>;
}): LessonJourneyHost {
  const assertSequencePins = (sequence: LessonSequence) => {
    const missing = servedPinNames.filter((name) =>
      !sequence.steps.every((step) => validId(step[name])),
    );
    if (missing.length) throw new StudioSliceUnavailableError(missing);
  };

  return {
    async load(sequence, signal) {
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      assertSequencePins(sequence);
      const cursor = await deps.load(sequence, signal);
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      return cursor;
    },
    async advance(input, signal) {
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      assertSequencePins(input.sequence);
      const cursor = await deps.advance(input, signal);
      assertCurrent(deps.scope, deps.getCurrentScope, signal);
      return cursor;
    },
  };
}

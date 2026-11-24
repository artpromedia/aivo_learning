import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resolveServedLesson,
  type ServedLessonRequest,
  type Session,
} from '@aivo/studio-slices/core';

vi.mock('@/lib/api/lesson-shell', () => ({
  answerLessonShellStep: vi.fn(),
  saveLessonShellTaskDraft: vi.fn(),
}));

import {
  answerLessonShellStep,
  saveLessonShellTaskDraft,
} from '@/lib/api/lesson-shell';
import {
  createLessonJourneyHost,
  createServedLessonHost,
  createStudioPorts,
  StudioSliceUnavailableError,
} from './host';

const pins = {
  learnerKey: 'learner-1',
  assignmentId: 'assignment-1',
  occurrenceId: 'occurrence-1',
  profileRevision: 'profile-1',
  objectiveId: 'objective-1',
  objectiveVersion: 'objective-v1',
  rubricId: 'rubric-1',
  rubricVersion: 'rubric-v1',
};

const request: ServedLessonRequest = { ...pins, expectedGenerationId: 'generation-1' };
const studio = {
  id: 'studio-1',
  version: '1',
  grade: '4' as const,
  subject: 'Science',
  slug: 'science',
  skill: 'objective-1',
  title: 'Observe',
  goal: 'Notice details',
  stimulus: ['A leaf has veins.'],
  tool: 'observe' as const,
  label: 'What do you notice?',
  options: [],
  hint: 'Look closely.',
  feedback: 'Keep looking.',
  transfer: 'Try another leaf.',
  access: 'You can write or speak.',
};
const session = { work: {}, hintUsed: false } as Session;

function delivery(overrides: Record<string, unknown> = {}) {
  return {
    ...pins,
    generationId: 'generation-1',
    studio,
    allowedModes: ['type'],
    presentation: {
      chunkSize: 1,
      readAloud: false,
      reducedMotion: false,
      focusMode: false,
      inputModes: ['type'],
    },
    ...overrides,
  };
}

function scope(
  getCurrentScope: () => string = () => 'learner-1:session-1',
  scopeId = 'learner-1:session-1',
) {
  return {
    scope: scopeId,
    getCurrentScope,
    sessionId: 'session-1',
    stepId: 'step-1',
  };
}

describe('Studio Slices host adapters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fails closed on a main-shaped prepare response and lists absent pins', async () => {
    const host = createServedLessonHost({
      ...scope(),
      getPrepared: () => ({ status: 'ready', sessionId: 'session-1' }),
    });
    await expect(host.resolve(request, new AbortController().signal)).rejects.toMatchObject({
      name: 'StudioSliceUnavailableError',
      missing: expect.arrayContaining(Object.keys(pins)),
    });
  });

  it('preserves every server pin in a full delivery', async () => {
    const host = createServedLessonHost({ ...scope(), getPrepared: () => delivery() });
    const resolved = await resolveServedLesson(request, host, new AbortController().signal);
    expect(resolved.identity).toMatchObject(pins);
    expect(resolved.studio.id).toBe('studio-1');
  });

  it('uses the package recovery error for a generation mismatch', async () => {
    const host = createServedLessonHost({
      ...scope(),
      getPrepared: () => delivery({ generationId: 'generation-2' }),
    });
    await expect(resolveServedLesson(request, host, new AbortController().signal))
      .rejects.toThrow('This assignment could not be verified.');
  });

  it('keeps the same pins while applying each learner’s served presentation', async () => {
    const first = createServedLessonHost({ ...scope(), getPrepared: () => delivery() });
    const secondScope = 'learner-2:session-1';
    const second = createServedLessonHost({
      ...scope(() => secondScope, secondScope),
      getPrepared: () => delivery({
        learnerKey: 'learner-2',
        profileRevision: 'profile-2',
        presentation: {
          chunkSize: 2,
          readAloud: true,
          reducedMotion: true,
          focusMode: true,
          inputModes: ['aac'],
        },
        allowedModes: ['aac'],
      }),
    });
    const secondRequest = { ...request, learnerKey: 'learner-2', profileRevision: 'profile-2' };
    const a = await resolveServedLesson(request, first, new AbortController().signal);
    const b = await resolveServedLesson(secondRequest, second, new AbortController().signal);
    expect(a.identity).toMatchObject(pins);
    expect(b.identity).toMatchObject({
      ...pins,
      learnerKey: 'learner-2',
      profileRevision: 'profile-2',
    });
    expect(a.identity.objectiveId).toBe(b.identity.objectiveId);
    expect(a.identity.rubricId).toBe(b.identity.rubricId);
    expect(a.allowedModes).not.toEqual(b.allowedModes);
    expect(a.presentation).not.toEqual(b.presentation);
  });

  it('loads the server-resumed draft for the active step', async () => {
    const ports = createStudioPorts({
      ...scope(),
      getPrepared: () => ({
        studioTask: { taskBinding: { itemKey: 'item-1', itemVersion: 1, planVersion: 1 } },
        resume: { drafts: { 'step-1': { draft: session } } },
      }),
    });
    await expect(ports.load('ignored')).resolves.toEqual(session);
  });

  it('loads the prepare response task-support draft when no Studio Slice resume draft exists', async () => {
    const ports = createStudioPorts({
      ...scope(),
      getPrepared: () => ({
        taskSupport: { drafts: { 'step-1': { draft: session, revision: 2 } } },
      }),
    });
    await expect(ports.load('ignored')).resolves.toEqual(session);
  });

  it('rejects save when the server does not acknowledge the write', async () => {
    vi.mocked(saveLessonShellTaskDraft).mockResolvedValue({ status: 'error' } as never);
    const ports = createStudioPorts({
      ...scope(),
      getPrepared: () => ({
        taskBinding: { itemKey: 'item-1', itemVersion: 1, planVersion: 1 },
        resume: { drafts: { 'step-1': { revision: 2 } } },
      }),
    });
    await expect(ports.save('key', session)).rejects.toThrow('Studio work could not be saved.');
  });

  it('checks with the exact server answer payload and maps non-independent receipts to review', async () => {
    vi.mocked(answerLessonShellStep).mockResolvedValue({
      status: 'success',
      data: { feedback: 'Keep practicing.', receipt: { eventType: 'answer_correct' } },
    } as never);
    const taskBinding = { itemKey: 'item-1', itemVersion: 1, planVersion: 1 };
    const domainResponse = { schema: 'studio-task@v1', value: {} };
    const ports = createStudioPorts({
      ...scope(),
      randomUUID: () => 'event-1',
      getPrepared: () => ({ inputMode: 'type', domainResponse, taskBinding }),
    });
    const result = await ports.check(studio, session.work, { key: 'key', hintUsed: true });
    const [sessionId, payload, signal] = vi.mocked(answerLessonShellStep).mock.calls[0]!;
    expect(sessionId).toBe('session-1');
    expect(payload).toEqual({
      stepId: 'step-1',
      response: { studioWork: session.work },
      hintsUsed: 1,
      inputMode: 'type',
      clientEventId: 'event-1',
      domainResponse,
      taskBinding,
    });
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(result).toEqual({ status: 'review', message: 'Keep practicing.' });
  });

  it('drops a late check after the authenticated scope changes', async () => {
    let current = 'learner-1:session-1';
    let resolve: ((value: unknown) => void) | undefined;
    vi.mocked(answerLessonShellStep).mockReturnValue(new Promise((done) => { resolve = done; }) as never);
    const ports = createStudioPorts({
      ...scope(() => current),
      getPrepared: () => ({
        inputMode: 'type',
        domainResponse: { schema: 'studio-task@v1', value: {} },
        taskBinding: { itemKey: 'item-1', itemVersion: 1, planVersion: 1 },
      }),
    });
    const pending = ports.check(studio, session.work, { key: 'key', hintUsed: false });
    current = 'learner-2:session-2';
    ports.dispose();
    expect(vi.mocked(answerLessonShellStep).mock.calls[0]?.[2]?.aborted).toBe(true);
    resolve?.({ status: 'success', data: { feedback: 'late', receipt: { evidence: 'independent' } } });
    await expect(pending).rejects.toThrow('Request cancelled.');
  });

  it('loads and advances the existing server-authoritative lesson cursor', async () => {
    const load = vi.fn().mockResolvedValue({ stepIndex: 0, complete: false });
    const advance = vi.fn().mockResolvedValue({ stepIndex: 1, complete: false });
    const journey = createLessonJourneyHost({
      ...scope(),
      load,
      advance,
    });
    const sequence = { title: 'Today', steps: [pins as ServedLessonRequest] };
    const input = {
      sequence,
      stepIndex: 0,
      step: request,
      studioId: 'studio-1',
      studioVersion: '1',
      draftKey: 'draft-1',
      checkStatus: 'matched' as const,
    };
    const signal = new AbortController().signal;
    await expect(journey.load(sequence, signal)).resolves.toEqual({ stepIndex: 0, complete: false });
    await expect(journey.advance(input, signal)).resolves.toEqual({ stepIndex: 1, complete: false });
    expect(load).toHaveBeenCalledWith(sequence, signal);
    expect(advance).toHaveBeenCalledWith(input, signal);
  });

  it('fails closed when a journey cursor has incomplete served pins', async () => {
    const journey = createLessonJourneyHost({
      ...scope(),
      load: vi.fn(),
      advance: vi.fn(),
    });
    await expect(journey.load({ title: 'Today', steps: [{} as ServedLessonRequest] }, new AbortController().signal))
      .rejects.toMatchObject({ name: 'StudioSliceUnavailableError' });
  });
});

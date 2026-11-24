import { useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveServedLesson,
  type ServedLessonRequest,
  type ResolvedLesson,
} from './servedLesson';
import {
  responseFits,
  type ServedLessonScreenProps,
} from './servedPresentation';
import { draftKey, hasWork } from './work';
import { readStudioDraft } from './session';
import type { Session, Studio } from './types';

/** Learner-safe projection of one accepted generation, in authoritatively assigned order. */
export interface LessonSequence {
  title: string;
  steps: readonly ServedLessonRequest[];
}
export interface LessonCursor {
  stepIndex: number;
  complete: boolean;
}
export interface StepState {
  draftKey: string;
  ready: boolean;
  busy: boolean;
  saveState: 'loading' | 'saving' | 'saved' | 'error';
  checkStatus: 'matched' | 'review' | null;
}
export interface JourneyAdvance {
  sequence: LessonSequence;
  stepIndex: number;
  step: ServedLessonRequest;
  studioId: string;
  studioVersion: string;
  draftKey: string;
  checkStatus: 'matched' | 'review';
}
/** Verify the saved attempt, authorization, and cursor on the host. Treat retries as idempotent. */
export interface LessonJourneyHost {
  load(sequence: LessonSequence, signal: AbortSignal): Promise<LessonCursor>;
  advance(input: JourneyAdvance, signal: AbortSignal): Promise<LessonCursor>;
}
export interface LessonSequenceScreenProps
  extends Omit<ServedLessonScreenProps, 'request' | 'onStepState'> {
  sequence: LessonSequence | null;
  journey?: LessonJourneyHost;
}
const pins = [
  'learnerKey',
  'assignmentId',
  'occurrenceId',
  'profileRevision',
  'objectiveId',
  'objectiveVersion',
  'rubricId',
  'rubricVersion',
  'expectedGenerationId',
] as const;
const scopePins = [
  'learnerKey',
  'assignmentId',
  'profileRevision',
  'expectedGenerationId',
] as const;
export function sequenceIdentity(sequence: LessonSequence | null) {
  if (!sequence || !Array.isArray(sequence.steps)) return '';
  return JSON.stringify([
    sequence.title,
    sequence.steps.map((step) => pins.map((p) => step?.[p])),
  ]);
}
function checkedSequence(sequence: LessonSequence | null): LessonSequence {
  if (
    !sequence ||
    typeof sequence.title !== 'string' ||
    !sequence.title.trim() ||
    !Array.isArray(sequence.steps) ||
    sequence.steps.length < 1 ||
    sequence.steps.length > 8
  )
    throw Error('Invalid sequence.');
  const first = sequence.steps[0],
    seen = new Set<string>();
  const steps = sequence.steps.map((step) => {
    if (
      !step ||
      !pins.every(
        (p) =>
          typeof step[p] === 'string' &&
          step[p]?.trim() === step[p] &&
          Boolean(step[p]),
      ) ||
      scopePins.some((p) => step[p] !== first[p]) ||
      seen.has(step.occurrenceId)
    )
      throw Error('Invalid step scope.');
    seen.add(step.occurrenceId);
    return Object.freeze(
      Object.fromEntries(
        pins.map((p) => [p, step[p]]),
      ) as unknown as ServedLessonRequest,
    );
  });
  return Object.freeze({ title: sequence.title, steps: Object.freeze(steps) });
}
export function verifiedStatus(
  studio: Studio,
  session: Session | null,
): StepState['checkStatus'] {
  const status = session?.check?.status;
  if (
    !session?.last ||
    (status !== 'matched' && status !== 'review') ||
    session.last.check?.status !== status
  )
    return null;
  try {
    const work = session.work;
    const evidence =
      studio.tool === 'observe'
        ? Boolean(
            work.fields.learnerReport?.trim() ||
              (work.support !== 'not-observed' &&
                (work.observation?.trim() || work.description?.trim())),
          )
        : studio.tool === 'compose'
          ? studio.options.some((option) =>
              Boolean(work.fields[option.id]?.trim()),
            )
          : hasWork(studio.tool, work);
    return evidence &&
      JSON.stringify(session.work) === JSON.stringify(session.last.work)
      ? status
      : null;
  } catch {
    return null;
  }
}
function safeCursor(cursor: LessonCursor, count: number) {
  if (
    !cursor ||
    !Number.isSafeInteger(cursor.stepIndex) ||
    cursor.stepIndex < 0 ||
    cursor.stepIndex >= count ||
    typeof cursor.complete !== 'boolean' ||
    (cursor.complete && cursor.stepIndex !== count - 1)
  )
    throw Error('Invalid assignment cursor.');
  return cursor;
}
function live(signal: AbortSignal) {
  if (signal.aborted) throw Error('Cancelled.');
}
type Panel = {
  status: 'idle' | 'loading' | 'error' | 'working' | 'advancing' | 'complete';
  stepIndex: number;
  lesson?: ResolvedLesson;
  notice?: string;
  retryable?: boolean;
};
const initial: Panel = { status: 'loading', stepIndex: 0 };
export function useLessonSequence({
  sequence,
  host,
  ports,
  journey,
}: LessonSequenceScreenProps) {
  const identity = sequenceIdentity(sequence);
  const ctx = useMemo(
    () => ({
      identity,
      host,
      ports,
      journey,
      source: sequence,
      lessons: new Map<number, ResolvedLesson>(),
      trace: new Map<number, 'review' | 'matched'>(),
    }),
    [identity, host, ports, journey],
  );
  const [result, publish] = useState<{ ctx: typeof ctx; panel: Panel } | null>(
    null,
  );
  const [approval, setApproval] = useState<StepState | null>(null);
  const active = useRef<AbortController | null>(null),
    job = useRef<AbortController | null>(null);
  const latest = useRef<StepState | null>(null);
  const panel: Panel =
    result?.ctx === ctx
      ? result.panel
      : sequence
        ? initial
        : { status: 'idle', stepIndex: 0 };
  async function resolve(
    index: number,
    accepted: LessonSequence,
    signal: AbortSignal,
  ) {
    live(signal);
    const cached = ctx.lessons.get(index);
    if (cached) return cached;
    const lesson = await resolveServedLesson(
      accepted.steps[index],
      host,
      signal,
    );
    live(signal);
    if (!responseFits(lesson.studio, lesson.presentation.inputModes))
      throw Error('Unavailable response tools.');
    ctx.lessons.set(index, lesson);
    return lesson;
  }
  const show = (next: Panel) => publish({ ctx, panel: next });
  function resetEvidence() {
    latest.current = null;
    setApproval(null);
  }
  async function open(
    index: number,
    accepted: LessonSequence,
    signal: AbortSignal,
  ) {
    resetEvidence();
    show({ status: 'loading', stepIndex: index });
    const lesson = await resolve(index, accepted, signal);
    live(signal);
    show({ status: 'working', stepIndex: index, lesson });
  }
  async function start(signal: AbortSignal) {
    try {
      resetEvidence();
      if (!ctx.source) {
        show({ status: 'idle', stepIndex: 0 });
        return;
      }
      show(initial);
      const accepted = checkedSequence(ctx.source);
      if (journey) {
        const cursor = safeCursor(
          await journey.load(accepted, signal),
          accepted.steps.length,
        );
        live(signal);
        if (cursor.complete) {
          show({ status: 'complete', stepIndex: cursor.stepIndex });
          return;
        }
        await open(cursor.stepIndex, accepted, signal);
        return;
      }
      // The local preview resumes at the first unfinished saved step. Official routes use the host cursor.
      for (let i = 0; i < accepted.steps.length; i++) {
        const lesson = await resolve(i, accepted, signal),
          key = draftKey(lesson.identity.learnerKey, lesson.studio);
        const status = verifiedStatus(
          lesson.studio,
          await readStudioDraft(ports, key),
        );
        live(signal);
        if (status) ctx.trace.set(i, status);
        if (!status || i === accepted.steps.length - 1) {
          await open(i, accepted, signal);
          return;
        }
      }
    } catch (error) {
      if (!signal.aborted) show({ status: 'error', stepIndex: 0, retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true });
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    void start(controller.signal);
    return () => {
      controller.abort();
      job.current?.abort();
      job.current = null;
    };
  }, [ctx]);
  const update = useMemo(
    () => (state: StepState) => {
      latest.current = state;
      setApproval(state);
    },
    [ctx],
  );
  const key = panel.lesson
    ? draftKey(panel.lesson.identity.learnerKey, panel.lesson.studio)
    : '';
  const valid = (state: StepState | null) =>
    Boolean(
      state &&
        state.draftKey === key &&
        state.ready &&
        !state.busy &&
        state.saveState === 'saved' &&
        state.checkStatus,
    );
  async function navigate(delta: -1 | 1) {
    if (
      !ctx.source ||
      job.current ||
      !active.current ||
      active.current.signal.aborted ||
      panel.status !== 'working' ||
      !panel.lesson
    )
      return;
    const state = latest.current;
    if (delta === 1 && !valid(state)) return;
    if (
      delta === -1 &&
      (panel.stepIndex === 0 ||
        !state?.ready ||
        state.draftKey !== key ||
        state.busy ||
        state.saveState !== 'saved')
    )
      return;
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    const old = panel;
    const accepted = checkedSequence(ctx.source),
      index = old.stepIndex;
    try {
      if (delta === -1) {
        await open(index - 1, accepted, signal);
        return;
      }
      show({ status: 'advancing', stepIndex: index });
      const status = verifiedStatus(
        panel.lesson.studio,
        await readStudioDraft(ports, key),
      );
      live(signal);
      if (!status || status !== state!.checkStatus) {
        resetEvidence();
        show({
          ...old,
          notice:
            'Your saved work changed. Check this attempt before continuing.',
        });
        return;
      }
      ctx.trace.set(index, status);
      if (journey) {
        const cursor = safeCursor(
          await journey.advance(
            {
              sequence: accepted,
              stepIndex: index,
              step: accepted.steps[index],
              studioId: panel.lesson.studio.id,
              studioVersion: panel.lesson.studio.version,
              draftKey: key,
              checkStatus: status,
            },
            signal,
          ),
          accepted.steps.length,
        );
        live(signal);
        if (cursor.complete && index === accepted.steps.length - 1) {
          show({ status: 'complete', stepIndex: index });
          return;
        }
        if (cursor.stepIndex <= index) {
          const lesson = await resolve(cursor.stepIndex, accepted, signal);
          live(signal);
          resetEvidence();
          show({
            status: 'working',
            stepIndex: cursor.stepIndex,
            lesson,
            notice: 'Your work is saved. The next step has not been released.',
          });
          return;
        }
      }
      if (index === accepted.steps.length - 1) {
        show({ status: 'complete', stepIndex: index });
        return;
      }
      await open(index + 1, accepted, signal);
    } catch {
      if (!signal.aborted) {
        resetEvidence();
        show({
          ...old,
          notice:
            'The step change could not be confirmed. Your saved work is here. Try again.',
        });
      }
    } finally {
      if (job.current === controller) job.current = null;
    }
  }
  function retry() {
    if (!active.current || active.current.signal.aborted) return;
    void start(active.current.signal);
  }
  function revisit() {
    if (!ctx.source || panel.status !== 'complete' || !active.current) return;
    const signal = active.current.signal;
    void open(panel.stepIndex, checkedSequence(ctx.source), signal).catch(
      (error) => {
        if (!signal.aborted) show({ status: 'error', stepIndex: 0, retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true });
      },
    );
  }
  return {
    panel,
    update,
    canNext: panel.status === 'working' && valid(approval),
    canPrevious:
      panel.status === 'working' &&
      panel.stepIndex > 0 &&
      approval?.draftKey === key &&
      approval.ready &&
      !approval.busy &&
      approval.saveState === 'saved',
    navigate,
    retry,
    revisit,
    trace: ctx.trace,
  };
}

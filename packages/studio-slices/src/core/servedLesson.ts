import { useEffect, useMemo, useState } from 'react';
import {
  servedPinNames as pins,
  isServedIdentifier as identifier,
  resolveServedLesson,
} from './projectServedLesson';
import type {
  ResolvedLesson,
  ServedLessonRequest,
  ServedLessonHost,
} from './projectServedLesson';
export * from './projectServedLesson';

export type ServedLessonView =
  | { status: 'idle' | 'loading'; lesson?: undefined }
  | { status: 'error'; lesson?: undefined; retryable: boolean }
  | { status: 'ready'; lesson: ResolvedLesson };

export function useServedLesson(
  request: ServedLessonRequest | null,
  host: ServedLessonHost,
): ServedLessonView & { retry: () => void } {
  const [revision, refresh] = useState(0);
  const [result, publish] = useState<{
    ticket: object;
    view: ServedLessonView;
  } | null>(null);
  // Derive a key from the authorized fields so fresh object literals do not
  // refetch, and a learner/assignment change hides the old content on render.
  const key = request
    ? JSON.stringify([
        ...pins.map((k) => (identifier(request[k]) ? request[k] : false)),
        // Absent and invalid must be distinct so a malformed resume never opens a new start.
        ...(request.expectedGenerationId === undefined
          ? []
          : [
              identifier(request.expectedGenerationId)
                ? request.expectedGenerationId
                : false,
            ]),
      ])
    : null;
  const ticket = useMemo(
    () => ({ key, host, revision }),
    [key, host, revision],
  );
  useEffect(() => {
    if (key === null) return;
    let current = true;
    const controller = new AbortController();
    const values = JSON.parse(key) as string[];
    const next = Object.fromEntries(
      pins.map((p, i) => [p, values[i]]),
    ) as unknown as ServedLessonRequest;
    if (values.length > pins.length)
      next.expectedGenerationId = values[pins.length];
    resolveServedLesson(next, host, controller.signal).then(
      (lesson) => {
        if (current) publish({ ticket, view: { status: 'ready', lesson } });
      },
      (error) => {
        if (current) publish({ ticket, view: { status: 'error', retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true } });
      },
    );
    return () => {
      current = false;
      controller.abort();
    };
  }, [key, host, ticket]);
  const view: ServedLessonView =
    key === null
      ? { status: 'idle' }
      : result?.ticket === ticket
        ? result.view
        : { status: 'loading' };
  return { ...view, retry: () => refresh((n) => n + 1) };
}

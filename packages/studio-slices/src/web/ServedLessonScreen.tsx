'use client';
import * as React from 'react';
import { useServedLesson } from '../core/servedLesson';
import {
  responseFits,
  type ServedLessonScreenProps,
} from '../core/servedPresentation';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { StudioStatusScreen } from './StudioStatusScreen';
export type { ServedLessonScreenProps } from '../core/servedPresentation';

export function ServedLessonScreen({
  request,
  host,
  onBack,
  backLabel = 'Back to Today',
  ...ports
}: ServedLessonScreenProps) {
  const view = useServedLesson(request, host);
  if (
    view.status === 'ready' &&
    responseFits(view.lesson.studio, view.lesson.presentation.inputModes)
  ) {
    const { studio, identity, presentation } = view.lesson;
    return (
      <main className="aivo-page aivo-served-page">
        <LessonWorkspaceScreen
          {...ports}
          key={studio.instanceKey}
          studio={studio}
          learnerKey={identity.learnerKey}
          presentation={presentation}
          backLabel={backLabel}
          onBack={onBack}
        />
      </main>
    );
  }
  const status =
    view.status === 'idle'
      ? 'idle'
      : view.status === 'error' || view.status === 'ready'
        ? 'error'
        : 'loading';
  return (
    <StudioStatusScreen
      status={status}
      retryable={view.status === 'error' && view.retryable}
      onRetry={view.status === 'error' ? view.retry : undefined}
      onBack={onBack}
      backLabel={backLabel}
    />
  );
}

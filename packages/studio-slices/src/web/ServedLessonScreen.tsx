'use client';
import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import { useServedLesson } from '../core/servedLesson';
import {
  responseFits,
  type ServedLessonScreenProps,
} from '../core/servedPresentation';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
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
  const failed = view.status === 'error' || view.status === 'ready';
  return (
    <section className="aivo-workspace aivo-served-status">
      <ScreenBrand />
      <h1>
        {view.status === 'idle'
          ? 'Pick an assignment on Today to start.'
          : failed
            ? "Let's get this ready"
            : 'Opening your lesson'}
      </h1>
      <p role={failed ? 'alert' : 'status'}>
        {failed
          ? 'Your work is saved. Try again, or go back to Today.'
          : view.status === 'idle'
            ? ''
            : 'Getting the materials for this assignment…'}
      </p>
      {view.status === 'error' && view.retryable && (
        <button type="button" onClick={view.retry}>
          Try again
        </button>
      )}
      {onBack && (
        <button type="button" className="aivo-inline-action" onClick={onBack}>
          {backLabel}
        </button>
      )}
    </section>
  );
}

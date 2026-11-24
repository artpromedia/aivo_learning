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
  backLabel = 'Back',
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
          ? 'No lesson selected'
          : failed
            ? 'Lesson unavailable'
            : 'Opening your lesson'}
      </h1>
      <p role={failed ? 'alert' : 'status'}>
        {failed
          ? 'Your lesson could not be opened with the requested materials and response tools.'
          : view.status === 'idle'
            ? 'Choose an assignment to open its lesson.'
            : 'Getting the materials for this assignment…'}
      </p>
      {failed && (
        <button type="button" onClick={view.retry}>
          Retry lesson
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

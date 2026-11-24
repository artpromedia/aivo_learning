'use client';
import * as React from 'react';
import {
  useLessonSequence,
  type LessonSequenceScreenProps,
} from '../core/lessonSequence';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { ScreenBrand, BrandProvided } from './AivoBrand';
import './Studio.css';
export type {
  LessonSequenceScreenProps,
  LessonSequence,
  LessonJourneyHost,
} from '../core/lessonSequence';
export function LessonSequenceScreen(props: LessonSequenceScreenProps) {
  const {
    sequence,
    host,
    journey,
    onBack,
    backLabel = 'Back to Today',
    ...workspace
  } = props;
  const {
    panel,
    update,
    canNext,
    canPrevious,
    navigate,
    retry,
    revisit,
    trace,
  } = useLessonSequence(props);
  const count = Array.isArray(sequence?.steps) ? sequence.steps.length : 0,
    number = panel.stepIndex + 1;
  return (
    <main className="aivo-page aivo-workspace aivo-sequence-player">
      <ScreenBrand />
      <BrandProvided>
        {panel.status === 'working' && panel.lesson ? (
          <>
            <header className="aivo-sequence-header">
              <p>{sequence?.title}</p>
              <strong>
                Step {number} of {count}
              </strong>
            </header>
            <LessonWorkspaceScreen
              {...workspace}
              key={panel.lesson.studio.instanceKey}
              studio={panel.lesson.studio}
              learnerKey={panel.lesson.identity.learnerKey}
              presentation={panel.lesson.presentation}
              onStepState={update}
              onBack={onBack}
              backLabel={backLabel}
            />
            <footer className="aivo-sequence-footer">
              <p className="aivo-minor" role="status">
                {panel.notice ||
                  (!canNext
                    ? panel.lesson.studio.tool === 'observe'
                      ? 'Record what you tried or what your partner observed, then check your work.'
                      : 'Check and save your work to continue.'
                    : 'Your checked work is saved.')}
              </p>
              <div className="aivo-actions">
                {number > 1 && (
                  <button
                    type="button"
                    disabled={!canPrevious}
                    onClick={() => void navigate(-1)}
                  >
                    Previous step
                  </button>
                )}
                <button
                  type="button"
                  className="aivo-primary"
                  disabled={!canNext}
                  onClick={() => void navigate(1)}
                >
                  {number === count ? 'Finish lesson' : 'Next step'}
                </button>
              </div>
            </footer>
          </>
        ) : panel.status === 'complete' ? (
          <section className="aivo-work-card">
            <h1>Lesson work recorded</h1>
            <p>{sequence?.title}</p>
            {trace.size > 0 && (
              <ul>
                {[...trace]
                  .sort(([a], [b]) => a - b)
                  .map(([i, status]) => (
                    <li key={i}>
                      Step {i + 1} ·{' '}
                      {status === 'review'
                        ? 'Ready for review'
                        : 'Matched the activity check'}
                    </li>
                  ))}
              </ul>
            )}
            <div className="aivo-actions">
              <button type="button" onClick={revisit}>
                Review last step
              </button>
              {onBack && (
                <button type="button" onClick={onBack}>
                  {backLabel}
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="aivo-served-status">
            <h1>
              {panel.status === 'idle'
                ? ''
                : panel.status === 'error'
                  ? "Let's get this ready"
                  : panel.status === 'advancing'
                    ? 'Saving your place'
                    : 'Opening your lesson'}
            </h1>
            <p role={panel.status === 'error' ? 'alert' : 'status'}>
              {panel.status === 'idle'
                ? 'Pick an assignment on Today to start.'
                : panel.status === 'error'
                  ? 'Your work is saved. Try again, or go back to Today.'
                  : panel.status === 'advancing'
                    ? 'Confirming your checked work…'
                    : 'Getting your materials…'}
            </p>
            {panel.status === 'error' && panel.retryable && (
              <button type="button" onClick={retry}>
                Try again
              </button>
            )}
            {onBack && (
              <button type="button" onClick={onBack}>
                {backLabel}
              </button>
            )}
          </section>
        )}
      </BrandProvided>
    </main>
  );
}

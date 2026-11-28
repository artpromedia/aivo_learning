'use client';
import * as React from 'react';
import {
  useLessonSequence,
  type LessonSequenceScreenProps,
} from '../core/lessonSequence';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { ScreenBrand, BrandProvided } from './AivoBrand';
import { StudioStatusContent } from './StudioStatusScreen';
import './Studio.css';
export type {
  LessonSequenceScreenProps,
  LessonSequence,
  LessonJourneyHost,
} from '../core/lessonSequence';
export function LessonSequenceScreen(props: LessonSequenceScreenProps & {
  onActiveStepChange?: (index: number | null) => void;
}) {
  const {
    sequence,
    host,
    journey,
    onBack,
    onActiveStepChange,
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
  const activeStepIndex = panel.status === 'working' ? panel.stepIndex : null;
  React.useEffect(() => {
    onActiveStepChange?.(activeStepIndex);
  }, [activeStepIndex, onActiveStepChange]);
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
          <StudioStatusContent
            status={panel.status === 'working' ? 'loading' : panel.status}
            retryable={panel.status === 'error' && panel.retryable}
            onRetry={panel.status === 'error' ? retry : undefined}
            onBack={onBack}
            backLabel={backLabel}
          />
        )}
      </BrandProvided>
    </main>
  );
}

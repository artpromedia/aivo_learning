'use client';

import { ScreenBrand } from './AivoBrand';
import { studioStatusCopy, type StudioStatusScreenProps } from '../core/servedStatus';
import { StudioHero } from './StudioHero';
import './Studio.css';

export type { StudioStatusScreenProps } from '../core/servedStatus';

export function StudioStatusContent({
  status,
  retryable,
  onRetry,
  onBack,
  backLabel = 'Back to Today',
}: StudioStatusScreenProps) {
  const copy = studioStatusCopy(status);
  return (
    <section className="aivo-served-status" data-status={status}>
      <StudioHero
        title={copy.title}
        subtitle={copy.message}
        subtitleRole={status === 'error' ? 'alert' : 'status'}
        testId="studio-status-hero"
      />
      {(retryable && onRetry) || onBack ? (
        <div className="aivo-actions">
          {retryable && onRetry && (
            <button type="button" className="aivo-primary" onClick={onRetry}>
              Try again
            </button>
          )}
          {onBack && (
            <button type="button" className="aivo-inline-action" onClick={onBack}>
              {backLabel}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function StudioStatusScreen(props: StudioStatusScreenProps) {
  return (
    <main className="aivo-page aivo-workspace">
      <ScreenBrand />
      <StudioStatusContent {...props} />
    </main>
  );
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { SourceEnvelope } from '@aivo/adaptive-states';
import type { ReviewCheckVM, ReviewOutcome } from '@aivo/adaptive-states/src/view-models';
import { fetchReviewCheck, submitReviewOutcome } from '@/lib/adaptive/planAdapter';
import { useReceiptToast } from '@/components/adaptive/ReceiptToast';
import { StateChip } from '@/components/adaptive/StateChip';

type Phase = { step: 'question' } | { step: 'result'; outcome: ReviewOutcome; queued: boolean };

export function ReviewCheck({ checkId }: { checkId: string }) {
  const t = useTranslations('learner.review');
  const { show } = useReceiptToast();
  const [envelope, setEnvelope] = useState<SourceEnvelope<ReviewCheckVM> | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: 'question' });

  useEffect(() => { void fetchReviewCheck(checkId).then(setEnvelope); }, [checkId]);

  const respond = useCallback(async (choiceId: string, outcome: ReviewOutcome) => {
    // Result copy renders immediately but ONLY in the explicit 'queued' state;
    // the chip clears when the server receipt lands. Never optimistic success.
    setPhase({ step: 'result', outcome, queued: true });
    const result = await submitReviewOutcome(checkId, choiceId, outcome);
    if (result.ok) {
      setPhase({ step: 'result', outcome, queued: false });
      show({ message: t('chip' + cap(outcome)), receipt: result.receipt });
    }
  }, [checkId, show, t]);

  if (!envelope) return <div aria-hidden data-testid="review-skeleton" className="mx-auto mt-4 h-72 max-w-2xl rounded-3xl border border-slate-100 bg-white motion-safe:animate-pulse" />;
  const check = envelope.data;
  if (!check) {
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border border-slate-100 bg-white p-9 text-center shadow-sm">
        <h1 className="font-heading text-2xl font-semibold text-slate-900">{t('unavailableTitle')}</h1>
        <p className="mt-2 text-sm font-bold text-slate-400">{t('unavailableBody')}</p>
        <Link href="/learner" className="mt-5 inline-block min-h-[44px] rounded-full bg-gradient-to-r from-violet-500 to-violet-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-2xl shadow-purple-900/40">{t('backToday')}</Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl">
      <Link href="/learner" className="text-[13px] font-extrabold text-violet-600">← {t('backToday')}</Link>
      <div className="mt-3 rounded-3xl border border-slate-100 bg-white p-7 shadow-sm">
        <header className="mb-4 flex items-center gap-3">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: check.tutor.color + '1A' }}>{check.tutor.emoji}</span>
          <div className="flex-1">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-amber-700">{t('kicker')} · {check.tutor.name} · {check.subjectLabel}</p>
            <p className="text-[12.5px] font-bold text-slate-400">{t('learnedAgo', { days: check.delayDays, minutes: check.estMinutes })}</p>
          </div>
          {phase.step === 'result' && phase.queued ? <StateChip tone="early">{t('queued')}</StateChip> : null}
        </header>

        {phase.step === 'question' ? (
          <>
            <h1 className="font-heading text-[22px] font-semibold leading-snug text-slate-900">{check.prompt}</h1>
            <p className="mb-4 mt-2 text-[13.5px] font-bold text-slate-400">{t('noRush')}</p>
            <div className="flex flex-col gap-2.5" role="group" aria-label={check.prompt}>
              {check.choices.map((c, idx) => (
                <button key={c.id} type="button" data-testid={'review-choice-' + idx}
                  onClick={() => respond(c.id, idx === 0 ? 'remembered' : idx === check.choices.length - 1 ? 'almost' : 'restored')}
                  className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 text-left text-[15px] font-extrabold text-slate-900 hover:border-violet-200 hover:bg-violet-50/30 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">
                  <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border-2 border-slate-300" />
                  {c.label}
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-2 text-[12.5px]">
              <button type="button" className="rounded-full border border-slate-200 bg-white px-4 py-2 font-extrabold text-slate-600">{t('sayIt')}</button>
              <button type="button" className="rounded-full border border-slate-200 bg-white px-4 py-2 font-extrabold text-slate-600">{t('drawIt')}</button>
              <span className="flex-1" />
              <Link href="/learner" className="self-center font-extrabold text-slate-400">{t('skip')}</Link>
            </div>
          </>
        ) : (
          <ResultPanel outcome={phase.outcome} days={check.delayDays} supportBody={check.supportBody} onRetry={() => setPhase({ step: 'question' })} />
        )}
      </div>
      <p className="mt-3 text-center text-xs font-bold text-slate-400">{t('footer')}</p>
    </section>
  );
}

function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

function ResultPanel({ outcome, days, supportBody, onRetry }: { outcome: ReviewOutcome; days: number; supportBody: string; onRetry: () => void }) {
  const t = useTranslations('learner.review');
  const tone = outcome === 'remembered' ? 'bg-emerald-50 text-emerald-900' : outcome === 'almost' ? 'bg-amber-50 text-amber-900' : 'bg-violet-50 text-violet-950';
  const next = outcome === 'remembered' ? t('nextWeeks') : t('nextDays');
  return (
    <div data-testid={'review-result-' + outcome}>
      <div className={'rounded-2xl p-5 ' + tone}>
        <h2 className="font-heading text-[21px] font-semibold">{t(outcome + 'Title')}</h2>
        <p className="mt-1.5 text-sm font-bold leading-relaxed">{t(outcome + 'Body', { days, next })}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <StateChip tone={outcome === 'remembered' ? 'positive' : outcome === 'almost' ? 'early' : 'brand'}>{t('chip' + cap(outcome))}</StateChip>
        <StateChip tone="unknown">{t('chipNext', { next })}</StateChip>
      </div>
      {outcome !== 'remembered' ? (
        <div className="mt-3 rounded-2xl bg-violet-50/60 p-4">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-violet-600">{t('supportKicker')}</p>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-700">{supportBody}</p>
        </div>
      ) : null}
      <div className="mt-5 flex gap-2.5">
        <Link href="/learner" className="min-h-[44px] rounded-full bg-gradient-to-r from-violet-500 to-violet-600 px-6 py-2.5 text-[13.5px] font-extrabold text-white shadow-2xl shadow-purple-900/40">{t('backToday')}</Link>
        {outcome !== 'remembered' ? (
          <button type="button" onClick={onRetry} className="min-h-[44px] rounded-full border border-slate-200 bg-white px-6 text-[13.5px] font-extrabold text-slate-600">{t('tryPicture')}</button>
        ) : null}
      </div>
    </div>
  );
}

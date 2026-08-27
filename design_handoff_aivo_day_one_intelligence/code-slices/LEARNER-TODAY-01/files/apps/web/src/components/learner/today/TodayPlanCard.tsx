'use client';
import { useTranslations } from 'next-intl';
import type { TodayPlanItemVM } from '@aivo/adaptive-states/src/view-models';

const KIND_LABEL_KEY: Record<TodayPlanItemVM['kind'], string> = {
  finished: 'kinds.finished', resume: 'kinds.resume', due: 'kinds.due', review: 'kinds.review',
  idea: 'kinds.idea', choice: 'kinds.choice', build: 'kinds.build', reset: 'kinds.reset',
};

const KIND_COLOR: Record<TodayPlanItemVM['kind'], string> = {
  finished: 'text-emerald-500', resume: 'text-violet-600', due: 'text-emerald-600', review: 'text-amber-700',
  idea: 'text-orange-600', choice: 'text-cyan-600', build: 'text-slate-400', reset: 'text-pink-600',
};

export interface TodayPlanCardProps {
  item: TodayPlanItemVM;
  onStart: (item: TodayPlanItemVM) => void;
  onWhyThis: (item: TodayPlanItemVM) => void;
}

export function TodayPlanCard({ item, onStart, onWhyThis }: TodayPlanCardProps) {
  const t = useTranslations('learner.today');
  const completed = item.itemState === 'completed';
  const unavailable = item.itemState === 'unavailable';
  const statusKey = completed ? 'done' : unavailable ? 'preparing' : item.required ? 'required'
    : item.kind === 'review' ? 'review' : item.kind === 'choice' ? 'flexible' : item.kind === 'resume' ? 'resume' : 'start';
  const ctaKey = completed ? 'revisit' : unavailable ? 'seeOptions' : item.kind === 'choice' ? 'choose'
    : item.kind === 'resume' ? 'resume' : 'start';
  const primaryCta = !completed && !unavailable && item.kind !== 'choice';

  return (
    <div
      className={
        'flex items-center gap-4 rounded-3xl border bg-white p-4 shadow-sm ' +
        (completed ? 'border-emerald-100 bg-emerald-50/30 opacity-90 ' : unavailable ? 'border-dashed border-slate-200 bg-slate-50/60 ' : 'border-slate-100 ')
      }
      data-testid={'plan-card-' + item.kind}
    >
      <div aria-hidden className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl text-2xl"
        style={{ backgroundColor: item.tutor.color + '1A', height: 52, width: 52 }}>
        {item.tutor.emoji}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={'text-[10.5px] font-extrabold uppercase tracking-[0.12em] ' + KIND_COLOR[item.kind]}>
            {t(KIND_LABEL_KEY[item.kind])}
          </span>
          <span className={'rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ' +
            (item.required && !completed ? 'bg-red-50 text-red-600' : completed ? 'bg-emerald-50 text-emerald-600' : unavailable ? 'bg-slate-100 text-slate-500' : 'bg-violet-50 text-violet-600')}>
            {t(statusKey)}
          </span>
        </div>
        <h3 className="mt-0.5 font-heading text-lg font-semibold text-slate-900">{item.title}</h3>
        <p className="mt-0.5 text-[13px] font-bold text-slate-400">{item.meta}</p>
      </div>
      {item.whyThis ? (
        <button type="button" aria-label={t('whyThis')} onClick={() => onWhyThis(item)}
          className="h-11 w-11 shrink-0 rounded-full border border-slate-100 bg-white text-[15px] font-extrabold text-violet-600 hover:bg-violet-50 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">
          ?
        </button>
      ) : null}
      <button type="button" onClick={() => onStart(item)}
        className={
          'min-h-[44px] shrink-0 rounded-full px-5 text-[13px] font-extrabold transition hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-offset-2 motion-reduce:transform-none ' +
          (primaryCta
            ? 'bg-gradient-to-r from-violet-500 to-violet-600 text-white shadow-2xl shadow-purple-900/40 focus-visible:ring-violet-400'
            : 'border border-slate-200 bg-white text-slate-600 focus-visible:ring-slate-300')
        }>
        {t(ctaKey)}
      </button>
    </div>
  );
}

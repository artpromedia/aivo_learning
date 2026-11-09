'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { TodayPlanItemVM } from '@aivo/adaptive-states/src/view-models';
import { StateChip } from '@/components/adaptive/StateChip';

export interface WhyThisDrawerProps {
  item: TodayPlanItemVM | null;
  onClose: () => void;
  onStart: (item: TodayPlanItemVM) => void;
  onChoose: (item: TodayPlanItemVM, choiceId: string) => void;
}

/** L02 — why-this explainer. Right drawer ≥1024px; bottom sheet below (CSS only). */
export function WhyThisDrawer({ item, onClose, onStart, onChoose }: WhyThisDrawerProps) {
  const t = useTranslations('learner.whyThis');
  const closeRef = useRef<HTMLButtonElement>(null);
  const why = item?.whyThis ?? null;

  useEffect(() => {
    if (!item) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item || !why) return null;

  const toneMap = { positive: 'positive', early: 'early', unknown: 'unknown', supported: 'supported' } as const;

  return (
    <>
      <button aria-hidden tabIndex={-1} onClick={onClose} className="fixed inset-0 z-40 cursor-default bg-slate-900/40" />
      <aside role="dialog" aria-modal="true" aria-label={t('title')}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[86vh] flex-col rounded-t-3xl bg-white shadow-2xl lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:h-full lg:max-h-none lg:w-[432px] lg:rounded-none">
        <header className="flex items-center gap-3 border-b border-slate-100 p-5">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: item.tutor.color + '1A' }}>{item.tutor.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-violet-600">{t('title')}</p>
            <h2 className="truncate font-heading text-[17px] font-semibold text-slate-900">{item.title}</h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t('close')}
            className="h-11 w-11 rounded-full bg-slate-100 text-sm font-extrabold text-slate-600 hover:bg-slate-200 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">✕</button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {why.sections.map((s) => (
            <section key={s.headingKey}>
              <h3 className="mb-1 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-slate-400">{t(s.headingKey)}</h3>
              <p className="text-sm font-semibold leading-relaxed text-slate-700">{s.body}</p>
            </section>
          ))}
          {why.evidence.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {why.evidence.map((e) => <StateChip key={e.label} tone={toneMap[e.tone]}>{e.label}</StateChip>)}
            </div>
          ) : null}
          {why.choices.length > 0 ? (
            <section>
              <h3 className="mb-2 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-slate-400">{t('chooseHow')}</h3>
              <div className="flex flex-col gap-2">
                {why.choices.map((c) => (
                  <button key={c.id} type="button" onClick={() => onChoose(item, c.id)}
                    className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-left hover:border-violet-200 hover:bg-violet-50/40 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">
                    <span aria-hidden className="text-xl">{c.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-extrabold text-slate-900">{c.title}</span>
                      <span className="block text-xs font-semibold text-slate-400">{c.subtitle}</span>
                    </span>
                    <span aria-hidden className="font-extrabold text-violet-600">→</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
        <footer className="flex items-center gap-3 border-t border-slate-100 p-4">
          <p className="flex-1 text-xs font-bold text-slate-400">{why.footer}</p>
          <button type="button" onClick={() => onStart(item)}
            className="min-h-[44px] rounded-full bg-gradient-to-r from-violet-500 to-violet-600 px-6 text-[13.5px] font-extrabold text-white shadow-2xl shadow-purple-900/40 hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transform-none">
            {t(why.ctaLabelKey)}
          </button>
        </footer>
      </aside>
    </>
  );
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { SourceEnvelope } from '@aivo/adaptive-states';
import type { TodayPlanVM, TodayPlanItemVM } from '@aivo/adaptive-states/src/view-models';
import { planProgress } from '@aivo/adaptive-states/src/view-models';
import { fetchTodayPlan, startPlanItem, choosePlanOption } from '@/lib/adaptive/planAdapter';
import { useReceiptToast } from '@/components/adaptive/ReceiptToast';
import { TodayPlanCard } from './TodayPlanCard';
import { WhyThisDrawer } from '@/components/learner/WhyThisDrawer';

type Envelope = SourceEnvelope<TodayPlanVM>;

export function TodayScreen() {
  const t = useTranslations('learner.today');
  const router = useRouter();
  const { show } = useReceiptToast();
  const [envelope, setEnvelope] = useState<Envelope | null>(null);
  const [whyItem, setWhyItem] = useState<TodayPlanItemVM | null>(null);

  const load = useCallback(() => {
    setEnvelope(null);
    void fetchTodayPlan().then(setEnvelope);
  }, []);
  useEffect(load, [load]);

  const onStart = useCallback(async (item: TodayPlanItemVM) => {
    const plan = envelope?.data;
    if (!plan) return;
    if (item.itemState === 'unavailable' || !item.href) {
      router.push('/learner/preparing/' + item.id);
      return;
    }
    if (item.kind === 'choice') { setWhyItem(item); return; }
    const result = await startPlanItem(plan.planId, item.id);
    if (result.ok) router.push(item.href);
    else if (result.state === 'conflict') { show({ message: t('partialBanner') }); load(); }
    else router.push(item.href); // navigation still works; the destination renders its own source state
  }, [envelope, router, show, t, load]);

  const onChoose = useCallback(async (item: TodayPlanItemVM, choiceId: string) => {
    const plan = envelope?.data;
    if (!plan) return;
    const result = await choosePlanOption(plan.planId, item.id, choiceId);
    setWhyItem(null);
    if (result.ok) { show({ message: t('choiceSaved'), receipt: result.receipt }); load(); }
    else show({ message: t('planUnavailableBody') });
  }, [envelope, show, t, load]);

  if (!envelope) return <TodaySkeleton />;
  const plan = envelope.data;

  if (!plan) {
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border border-slate-100 bg-white p-9 text-center shadow-sm">
        <h1 className="font-heading text-2xl font-semibold text-slate-900">{t('planUnavailableTitle')}</h1>
        <p className="mt-2 text-sm font-bold text-slate-400">{t('planUnavailableBody')}</p>
        <button type="button" onClick={load}
          className="mt-5 min-h-[44px] rounded-full bg-gradient-to-r from-violet-500 to-violet-600 px-6 text-sm font-extrabold text-white shadow-2xl shadow-purple-900/40 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">
          {t('retry')}
        </button>
      </section>
    );
  }

  const { done, total } = planProgress(plan.items);
  const banner = envelope.state === 'partial' ? t('partialBanner') : envelope.state === 'degraded' ? t('degradedBanner') : null;

  return (
    <section className="mx-auto max-w-4xl" aria-label={t('greeting', { name: plan.greetingName })}>
      {banner ? (
        <p role="status" className="mb-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-[13px] font-bold text-amber-800">{banner}</p>
      ) : null}
      <header className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-slate-900">
            {plan.ageBand === 'younger' ? t('greetingYoung', { name: plan.greetingName }) : t('greeting', { name: plan.greetingName })}
          </h1>
          <p className="mt-1 text-sm font-bold text-slate-400">
            {t('madeForYou', { minutes: plan.estMinutesTotal })} ·{' '}
            <button type="button" className="font-extrabold text-violet-600 underline-offset-2 hover:underline" onClick={() => setWhyItem(plan.items.find((i) => i.whyThis) ?? null)}>
              {t('howMade')}
            </button>
          </p>
        </div>
        <p className="text-[12.5px] font-extrabold text-slate-500" aria-live="polite">{t('progress', { done, total })}</p>
      </header>
      <div className="mt-5 flex flex-col gap-3" data-testid="plan-list">
        {plan.items.map((item) => (
          <TodayPlanCard key={item.id} item={item} onStart={onStart} onWhyThis={setWhyItem} />
        ))}
      </div>
      <p className="mt-3 text-xs font-bold text-slate-400">{t('noTimers')}</p>
      <WhyThisDrawer item={whyItem} onClose={() => setWhyItem(null)} onStart={onStart} onChoose={onChoose} />
    </section>
  );
}

function TodaySkeleton() {
  return (
    <div className="mx-auto max-w-4xl motion-safe:animate-pulse" aria-hidden data-testid="today-skeleton">
      <div className="h-9 w-72 rounded-full bg-slate-200/70" />
      <div className="mt-2 h-4 w-96 rounded-full bg-slate-200/50" />
      <div className="mt-6 flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-[92px] rounded-3xl border border-slate-100 bg-white" />)}
      </div>
    </div>
  );
}

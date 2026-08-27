'use client';
import { useTranslations } from 'next-intl';

// Route error boundary — honest recovery, never a generic 500.
export default function LearnerTodayError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('learner.today');
  return (
    <section className="mx-auto max-w-2xl rounded-3xl border border-slate-100 bg-white p-9 text-center shadow-sm">
      <h1 className="font-heading text-2xl font-semibold text-slate-900">{t('planUnavailableTitle')}</h1>
      <p className="mt-2 text-sm font-bold text-slate-400">{t('planUnavailableBody')}</p>
      <button type="button" onClick={reset}
        className="mt-5 min-h-[44px] rounded-full bg-gradient-to-r from-violet-500 to-violet-600 px-6 text-sm font-extrabold text-white shadow-2xl shadow-purple-900/40 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2">
        {t('retry')}
      </button>
    </section>
  );
}

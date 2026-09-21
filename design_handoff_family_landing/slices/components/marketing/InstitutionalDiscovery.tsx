"use client";
import { useTranslations } from "next-intl";
import { Button } from "../_primitives";

export function InstitutionalDiscovery({ onEnquire }: { onEnquire: () => void }) {
  const t = useTranslations("discovery");
  const cards = [1, 2, 3, 4].map((i) => ({ t: t(`c${i}t`), d: t(`c${i}d`) }));
  return (
    <div>
      <section className="bg-[linear-gradient(135deg,#0F172A,#1E1B4B)] px-6 py-13 text-white sm:px-10">
        <p className="mb-3 text-xs font-extrabold uppercase tracking-[.1em] text-violet-300">{t("eyebrow")}</p>
        <h1 className="mb-3.5 max-w-[20ch] font-heading text-[clamp(1.75rem,4vw,2.6rem)] font-bold leading-[1.1] tracking-tight">{t("title")}</h1>
        <p className="mb-6 max-w-[60ch] text-[17px] leading-snug text-white/75">{t("body")}</p>
        <Button onClick={onEnquire} className="px-7 py-3.5 text-base">{t("cta")} →</Button>
      </section>
      <section className="bg-white px-6 py-12 sm:px-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <article key={c.t} className="rounded-card border border-slate-200/70 bg-slate-50 p-5.5">
              <div className="mb-1.5 font-heading text-[16.5px] font-bold text-ink">{c.t}</div>
              <div className="text-[13.5px] leading-snug text-muted">{c.d}</div>
            </article>
          ))}
        </div>
      </section>
      <section className="bg-white px-6 pb-13 pt-5 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-card bg-[linear-gradient(90deg,#4F46E5,#7C3AED,#9333EA)] p-8 text-white">
          <div>
            <div className="mb-1.5 font-heading text-[22px] font-bold">{t("blockTitle")}</div>
            <div className="max-w-[52ch] text-[14.5px] opacity-85">{t("blockBody")}</div>
          </div>
          <Button variant="outline" onClick={onEnquire} className="border-0 bg-white px-6 py-3.5 text-[15px] text-primary">{t("blockCta")} →</Button>
        </div>
      </section>
    </div>
  );
}

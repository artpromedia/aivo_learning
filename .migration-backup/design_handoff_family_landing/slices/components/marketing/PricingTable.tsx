"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { getFamilyPlanVMs } from "../../lib/plans";
import { Button } from "../_primitives";
import clsx from "clsx";

export function PricingTable({ onContactSales }: { onContactSales: () => void }) {
  const t = useTranslations("pricing");
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  const plans = getFamilyPlanVMs(interval);
  const unit = (k: string) => (k === "perUnitYear" ? "/learner/yr" : k === "perUnitMonth" ? "/learner/mo" : "");
  return (
    <section className="bg-[linear-gradient(180deg,#fff,#F8FAFC)] px-6 py-14 sm:px-9">
      <div className="mb-2 text-center">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-[.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mb-2.5 font-heading text-[clamp(1.6rem,3.4vw,2.25rem)] font-bold tracking-tight text-ink">{t("title")}</h2>
        <p className="mx-auto max-w-[56ch] text-[15px] leading-relaxed text-muted">{t("subtitle")}</p>
      </div>
      <div className="my-6 flex flex-col items-center gap-2">
        <div role="group" aria-label="Billing interval" className="inline-flex gap-1.5 rounded-pill border border-slate-300 bg-slate-50 p-1.5">
          {(["monthly", "annual"] as const).map((v) => (
            <button key={v} onClick={() => setInterval(v)} aria-pressed={interval === v}
              className={clsx("rounded-pill px-4.5 py-2 text-[13px] font-bold transition",
                interval === v ? "bg-ink text-white" : "text-muted")}>
              {t(v)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{interval === "annual" ? t("pendingNote") : t("defaultNote")}</p>
      </div>
      <div className="mx-auto grid max-w-[1000px] gap-4.5 sm:grid-cols-3">
        {plans.map((p) => (
          <article key={p.id}
            className={clsx("relative flex flex-col rounded-card bg-white p-7",
              p.featured ? "border-2 border-primary shadow-selected" : "border border-slate-300 shadow-card")}>
            {p.featured && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-pill bg-gradient-primary px-3.5 py-1 text-[11px] font-extrabold text-white">
                {t("proNote")}
              </div>
            )}
            <h3 className="font-heading text-[21px] font-bold text-ink">{t(`${p.id}Name`)}</h3>
            <p className="mb-3.5 text-[13px] text-muted">{t(`${p.id}For`)}</p>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="font-heading text-[38px] font-bold leading-none text-ink">{p.displayPrice}</span>
              {p.amountCents > 0 && <span className="text-sm font-bold text-muted">{unit(p.unitKey)}</span>}
            </div>
            <div className="my-4 h-px bg-slate-200" />
            <ul className="mb-5 flex flex-1 flex-col gap-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <li key={i} className="flex gap-2.5 text-[13.5px] leading-snug text-ink-2">
                  <span className="shrink-0 font-black text-success">✓</span>{t(`${p.id}P${i}`)}
                </li>
              ))}
            </ul>
            <a href={p.signupHref}>
              <Button variant={p.featured ? "primary" : "outline"} className="w-full py-3.5 text-[15px]">{t(`${p.id}Cta`)}</Button>
            </a>
            <p className="mt-2.5 min-h-[15px] text-center text-xs text-muted">{t(`${p.id}Note`)}</p>
          </article>
        ))}
      </div>
      <div className="mx-auto mt-5.5 flex max-w-[1000px] flex-wrap items-center justify-between gap-4 rounded-card border border-slate-300 bg-white p-6">
        <div>
          <div className="font-heading text-lg font-bold text-ink">{t("entTitle")}</div>
          <div className="text-[13.5px] text-muted">{t("entBody")}</div>
        </div>
        <Button variant="outline" onClick={onContactSales} className="px-5 py-3 text-sm">{t("entCta")} →</Button>
      </div>
      <p className="mx-auto mt-5 max-w-[56ch] text-center text-xs text-muted">{t("footnote")}</p>
    </section>
  );
}

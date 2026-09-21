"use client";
import { useTranslations } from "next-intl";
import { Button } from "../_primitives";

export function Hero({ onStart, onTour }: { onStart: () => void; onTour: () => void }) {
  const t = useTranslations("home");
  const c = useTranslations("common");
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(135deg,#1E1B4B_0%,#0F172A_58%,#134E4A_100%)] px-6 py-16 text-white sm:px-10">
      <div className="pointer-events-none absolute -right-[8%] -top-[12%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,.4),transparent_62%)] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-[16%] -left-[10%] h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,.28),transparent_62%)] blur-3xl" />
      <div className="relative max-w-2xl">
        <span className="mb-5 inline-flex items-center gap-2 rounded-pill border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />{t("heroEyebrow")}
        </span>
        <h1 className="mb-4 font-heading text-[clamp(2.1rem,5vw,3.5rem)] font-bold leading-[1.05] tracking-tight text-balance">
          {t("heroTitle")}
        </h1>
        <p className="mb-6 font-body text-lg leading-relaxed text-white/[.78]">{t("heroBody")}</p>
        <div className="mb-4 flex flex-wrap gap-3">
          <Button onClick={onStart} className="px-7 py-3.5 text-base">{c("startFree")} <span className="text-lg">→</span></Button>
          <Button variant="ghost" onClick={onTour} className="px-6 py-3.5 text-[15px]">{c("seeJourney")}</Button>
        </div>
        <p className="mb-1.5 text-[13.5px] text-white/70">{t("heroOffer")}</p>
        <p className="text-xs text-white/50">{t("heroScope")}</p>
      </div>
    </section>
  );
}

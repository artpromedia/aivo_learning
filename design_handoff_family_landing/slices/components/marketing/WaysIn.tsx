"use client";
import { useTranslations } from "next-intl";
import { Eyebrow } from "../_primitives";

type Dest = "families" | "schools" | "partners";
export function WaysIn({ onGo }: { onGo: (d: Dest) => void }) {
  const t = useTranslations("home");
  const c = useTranslations("common");
  const cards: { dest: Dest; role: string; quote: string; cta: string }[] = [
    { dest: "families", role: t("famRole"), quote: t("famQuote"), cta: c("startFree") },
    { dest: "schools", role: t("schRole"), quote: t("schQuote"), cta: c("bookCall") },
    { dest: "partners", role: t("parRole"), quote: t("parQuote"), cta: c("explore") },
  ];
  return (
    <section className="border-t border-slate-200/70 bg-slate-50 px-6 py-12 sm:px-10">
      <Eyebrow>{t("waysEyebrow")}</Eyebrow>
      <h2 className="mb-5.5 mt-2 font-heading text-[clamp(1.4rem,2.8vw,1.75rem)] font-bold tracking-tight text-ink">{t("waysTitle")}</h2>
      <div className="grid gap-3.5 sm:grid-cols-3">
        {cards.map((card) => (
          <button key={card.dest} onClick={() => onGo(card.dest)}
            className="flex flex-col gap-3 rounded-card border border-slate-300 bg-white p-5 text-left transition hover:border-primary hover:shadow-selected">
            <div className="text-[15px] font-extrabold text-ink">{card.role}</div>
            <div className="text-[13.5px] italic leading-snug text-ink-2">“{card.quote}”</div>
            <div className="mt-auto text-[13.5px] font-extrabold text-primary">{card.cta} →</div>
          </button>
        ))}
      </div>
    </section>
  );
}

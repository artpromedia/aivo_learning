import * as React from "react";
import { getTranslations } from "next-intl/server";

/** Numbered-chip tints in card order — the same AA triples StatusChip uses for violet/cyan/emerald. */
const TINTS = ["bg-violet-100 text-primary", "bg-cyan-50 text-cyan-700", "bg-emerald-50 text-emerald-700"];

/**
 * First-journey strip: profile → adapted session → plain-language summary.
 * Descriptive only — no measured progress, no fixed duration; breaks and
 * resume are named as normal.
 */
export async function JourneyStrip() {
  const t = await getTranslations("marketing.start.journey");
  const cards = t.raw("cards") as { title: string; body: string }[];

  return (
    <section className="@container border-b border-subtle bg-card">
      <div className="mx-auto max-w-marketing-page px-6 py-9 sm:px-10">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mt-2 font-heading text-2xl font-bold text-ink">{t("title")}</h2>
        <ol className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
          {cards.map((card, i) => (
            <li key={card.title} className="rounded-xl border border-subtle bg-slate-50 p-5">
              <span
                aria-hidden
                className={`flex size-9 items-center justify-center rounded-[11px] font-heading text-[15px] font-bold ${TINTS[i] ?? TINTS[0]}`}
              >
                {i + 1}
              </span>
              <h3 className="mt-3.5 font-body text-[15px] font-bold text-ink">{card.title}</h3>
              <p className="mt-1.5 font-body text-[13px] leading-relaxed text-muted">{card.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

import * as React from "react";
import { getTranslations } from "next-intl/server";

/** Numbered-chip tints in card order — the same AA triples StatusChip uses for violet/cyan/emerald. */
const TINTS = ["bg-[var(--workspace-warm-panel)] text-ink", "bg-[var(--workspace-warm-panel)] text-ink", "bg-[var(--workspace-warm-panel)] text-ink"];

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
        <p className="font-body text-sm font-semibold tracking-wide text-muted-strong">{t("eyebrow")}</p>
        <h2 className="mt-2 font-heading text-2xl font-bold text-ink">{t("title")}</h2>
        <ol className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
          {cards.map((card, i) => (
            <li key={card.title} className="rounded-lg border border-default bg-card p-6">
              <span
                aria-hidden
                className={`flex size-9 items-center justify-center rounded-md font-heading text-base font-bold ${TINTS[i] ?? TINTS[0]}`}
              >
                {i + 1}
              </span>
              <h3 className="mt-3.5 font-heading text-lg font-semibold text-ink">{card.title}</h3>
              <p className="mt-1.5 font-body text-sm leading-relaxed text-muted">{card.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

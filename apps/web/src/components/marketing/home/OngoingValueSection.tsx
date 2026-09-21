import * as React from "react";
import { getTranslations } from "next-intl/server";
import { RefreshCw, Users } from "lucide-react";
import { CategoryComparison } from "./CategoryComparison";

/**
 * Band 4 of 7 — ongoing value (D01 §1 "Homepage").
 *
 * Answers the parent's fourth question — how does tomorrow's learning change —
 * with two cards ported from the family-landing handoff: adaptation after every
 * session (breaks and resume are normal, not failure states), and authorized
 * adult insight (plain-language summaries that keep demonstrated and supported
 * work distinct, with the parent deciding who on the care team sees them).
 *
 * No efficacy, timing or measured-progress claim appears here: the copy
 * describes what the product does, never what a child will achieve by when.
 *
 * The category-comparison table is kept ONLY as supporting detail below the
 * two cards (its comparative-advertising footnote stays); it is not a band.
 */
const CARDS = [
  { key: "adapt", Icon: RefreshCw },
  { key: "loop", Icon: Users },
] as const;

export async function OngoingValueSection() {
  const t = await getTranslations("marketing.home.ongoing");

  return (
    <section data-testid="home-band-ongoing" className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        </div>

        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5">
          {CARDS.map(({ key, Icon }) => (
            <li key={key} className="rounded-card border border-subtle bg-card p-6 shadow-sm">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-violet-50 text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-3.5 font-heading text-[19px] font-semibold text-ink">{t(`${key}.title`)}</h3>
              <p className="mt-2 font-body text-[15px] leading-relaxed text-muted">{t(`${key}.body`)}</p>
            </li>
          ))}
        </ul>

        <CategoryComparison />
      </div>
    </section>
  );
}

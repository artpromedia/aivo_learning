import * as React from "react";
import { getTranslations } from "next-intl/server";

/**
 * D1 §5 — a route for every family, no diagnosis required (M09). Welcomes
 * parents seeking a clearer starting point alongside the school/homeschool/
 * neurodiverse paths, so a family without an IEP or diagnosis has an obvious
 * entry. The tint per card is decorative only; meaning is carried by the text.
 */
const CARDS = [
  { key: "startingPoint", tint: "border-sky-100 bg-sky-50" },
  { key: "school", tint: "border-emerald-100 bg-emerald-50" },
  { key: "homeschool", tint: "border-amber-100 bg-amber-50" },
  { key: "iep", tint: "border-violet-100 bg-violet-50" },
] as const;

export async function FamilyContextCards() {
  const t = await getTranslations("marketing.home.freeAssessment.contexts");

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mt-3 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        <p className="mt-3 max-w-[64ch] font-body text-base leading-relaxed text-muted">{t("sub")}</p>

        <div className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
          {CARDS.map(({ key, tint }) => (
            <div key={key} className={`rounded-card border p-6 ${tint}`}>
              <h3 className="font-heading text-[18px] font-semibold text-ink">{t(`cards.${key}.title`)}</h3>
              <p className="mt-2 font-body text-[14.5px] leading-relaxed text-ink-2">{t(`cards.${key}.body`)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

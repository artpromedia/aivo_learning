import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Eyebrow } from "@/components/marketing/primitives/Editorial";

/**
 * The five questions a parent asks before starting — who it helps, what the
 * free start includes, what adults see, what Aivo does NOT do, and what
 * happens after the assessment — answered plainly, before the structured
 * sections. Server-rendered definition list so the Q/A pairing is semantic.
 */
export async function FamilyStartAnswers() {
  const t = await getTranslations("marketing.gtm.iepNeurodiverse.editorial.answers");
  const items = t.raw("items") as { q: string; a: string }[];
  return (
    <section className="@container bg-card">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h2 className="mt-4 max-w-[640px] font-heading text-section-h2-sub font-bold text-ink">{t("title")}</h2>
        <dl className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-4">
          {items.map((item, i) => (
            <div
              key={item.q}
              className={`rounded-[22px] border p-6 ${
                i === 3 ? "border-amber-200 bg-amber-50/60" : "border-violet-100 bg-violet-50/50"
              }`}
            >
              <dt className="font-heading text-[16px] font-semibold text-ink">{item.q}</dt>
              <dd className="mt-2 font-body text-sm leading-relaxed text-ink-2">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

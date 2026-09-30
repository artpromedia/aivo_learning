import * as React from "react";
import { getTranslations } from "next-intl/server";
import { CloudCoach, CoachBubble, ProductFrame } from "@/components/marketing/primitives/Editorial";

/**
 * Hero visual for /families/iep-neurodiverse: what the learner profile shows
 * after the free assessment, as a CONCEPTUAL summary (no learner data, so no
 * SyntheticBadge — the caption states it is not a product capture), with the
 * Cloud Coach companion beside it.
 */
export async function FamilyStartAside() {
  const t = await getTranslations("marketing.gtm.iepNeurodiverse.editorial.aside");
  const items = t.raw("items") as string[];
  return (
    <figure className="relative w-full max-w-[420px] pb-20">
      <ProductFrame label={t("label")}>
        <p className="font-heading text-[17px] font-semibold text-ink">{t("title")}</p>
        <ul className="mt-3 flex flex-col gap-2.5">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2.5 font-body text-sm leading-relaxed text-ink-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </ProductFrame>
      <div className="absolute -bottom-1 -start-2 flex items-end gap-2 sm:-start-8">
        <CloudCoach alt={t("coachAlt")} size="inline" float />
        <CoachBubble className="mb-8 max-w-[200px]">{t("bubble")}</CoachBubble>
      </div>
      <figcaption className="ms-auto mt-3 max-w-[45%] text-end font-body text-[11.5px] font-semibold leading-snug text-muted-strong">
        {t("caption")}
      </figcaption>
    </figure>
  );
}

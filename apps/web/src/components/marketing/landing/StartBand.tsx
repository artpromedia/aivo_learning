import * as React from "react";
import { getTranslations } from "next-intl/server";
import { CampaignCta } from "./CampaignCta";

/** Closing CTA band — the same Free signup as the hero, on the campaign gradient. */
export async function StartBand() {
  const t = await getTranslations("marketing.start.band");

  return (
    <section
      className="@container text-ink-inverse"
      style={{ background: "linear-gradient(90deg, var(--brand-600), var(--brand-700), var(--brand-800))" }}
      data-testid="start-band"
    >
      <div className="mx-auto flex max-w-marketing-page flex-wrap items-center justify-between gap-5 px-6 py-[30px] sm:px-10">
        <div className="max-w-[560px]">
          <h2 className="font-heading text-xl font-bold">{t("title")}</h2>
          <p className="mt-1.5 font-body text-[15px] leading-relaxed text-white/[.85]">{t("body")}</p>
        </div>
        {/* White pill with primary text on the gradient: the secondary/light
            variant supplies the pill, the important modifier the label colour. */}
        <CampaignCta from="start_band" variant="secondary" surface="light" className="!text-primary hover:!text-primary-dark">
          {t("cta")}
        </CampaignCta>
      </div>
    </section>
  );
}

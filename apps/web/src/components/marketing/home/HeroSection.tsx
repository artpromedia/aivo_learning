import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { AssessmentCta } from "../AssessmentCta";
import { SyntheticBadge } from "../primitives/StatusChip";
import { Eyebrow, LilacWash } from "../primitives/Editorial";
import { FractionComparisonDiagram } from "./FractionComparisonDiagram";
import { appHostUrl } from "@/lib/marketing-links";

/** Homepage hero: single family primary action, mathematically exact fraction diagram, and school/district path. */
export async function HeroSection() {
  const t = await getTranslations("marketing.home.hero");
  const tc = await getTranslations("marketing.cta");

  return (
    <section data-testid="home-band-hero" className="@container marketing-home-hero relative overflow-hidden bg-card">
      <LilacWash />

      {/* min(300px,100%): a fixed 300px floor overflows the 272px content box at 320px (WCAG 1.4.10). */}
      <div className="relative mx-auto grid max-w-marketing-home grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-center gap-[clamp(32px,5cqw,64px)] px-6 py-hero-y">
        <div className="max-w-[640px]">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h1 className="mt-5 font-heading text-hero-h1 font-bold text-ink">{t("headline")}</h1>
          <p className="mt-5 max-w-[56ch] font-body text-hero-body text-pretty text-muted-strong">{t("body")}</p>

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
            <AssessmentCta href={appHostUrl("/signup")} from="homepage_hero">
              {tc("startMyChildFreeAssessment")}
            </AssessmentCta>
            <Cta href="/institutions" variant="secondary">
              {t("forSchools")}
            </Cta>
            <a
              href="#homework-example"
              className="inline-flex min-h-11 items-center font-body text-sm font-bold text-ink underline decoration-subtle underline-offset-4 transition hover:text-primary"
            >
              {t("fractionDiagram.seeExample")}
            </a>
          </div>

          {/* M01: the free offer and its boundary, directly under the action. */}
          <p className="mt-4 font-body text-sm font-bold text-muted-strong">{t("offerDetails")}</p>
          <p className="mt-1.5 font-body text-sm font-bold text-muted-strong">{t("scopeLine")}</p>
        </div>

        {/* Mathematically exact equal-whole fraction comparison diagram (3/4 vs 2/3). */}
        <figure className="relative mx-auto w-full max-w-[520px]">
          <FractionComparisonDiagram
            badge={<SyntheticBadge />}
            stageLabel={t("fractionDiagram.stageLabel")}
            prompt={t("fractionDiagram.prompt")}
            tutorHint={t("fractionDiagram.tutorHint")}
            parentNote={t("fractionDiagram.parentNote")}
            toggleShowLabel={t("fractionDiagram.toggleShowLabel")}
            toggleHideLabel={t("fractionDiagram.toggleHideLabel")}
            accessibleSummary={t("fractionDiagram.accessibleSummary")}
            wholeLabel={t("fractionDiagram.wholeLabel")}
          />
          <figcaption className="mt-3 font-body text-xs font-semibold leading-snug text-muted-strong">
            {t("stage.caption")}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

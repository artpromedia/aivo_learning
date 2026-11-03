import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { SyntheticBadge } from "../primitives/StatusChip";
import { CampaignCta } from "./CampaignCta";

/**
 * Campaign hero. The tutor and minute figures under the CTA bind from the
 * family-pricing view model — degraded ⇒ only the no-card line — and the hero
 * art is the handoff's synthetic product mock, badged as such until a
 * team-verified capture replaces it.
 */
export async function StartHero({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.start.hero");
  const { freeTutors, freeWeeklyMinutes } = vm.facts;
  const showFacts = !vm.degraded && freeTutors !== null && freeWeeklyMinutes !== null;

  return (
    <section
      className="@container relative overflow-hidden border-b border-default bg-[var(--workspace-warm-canvas)] text-ink"
      data-testid="start-hero"
    >
      <div className="relative mx-auto grid max-w-marketing-page grid-cols-1 items-center gap-10 px-6 py-12 sm:py-16 min-[720px]:grid-cols-[1.15fr_.85fr] sm:px-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-input border border-default bg-[var(--workspace-warm-panel)] px-3.5 py-1.5 font-body text-xs font-bold">
            <span aria-hidden className="size-2 rounded-full bg-success" />
            {t("eyebrow")}
          </p>
          <h1 className="mt-5 font-heading text-4xl sm:text-6xl font-bold leading-[1.05] tracking-[-0.02em] text-balance">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-[56ch] font-body text-lg leading-relaxed text-muted-strong">{t("body")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <CampaignCta from="start_hero" size="hero" surface="dark" className="!bg-action !text-white shadow-none hover:!bg-action-hover hover:!shadow-none">
              {t("cta")}
            </CampaignCta>
            <p className="font-body text-sm font-bold leading-snug text-muted-strong">
              {showFacts ? (
                <span className="block">{t("supportLine", { tutors: freeTutors, minutes: freeWeeklyMinutes })}</span>
              ) : null}
              <span className="block">{t("noCard")}</span>
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-panel border border-default" data-testid="start-hero-art">
          <Image
            src="/assets/family-hero.png"
            alt={t("imageAlt")}
            width={1600}
            height={1080}
            priority
            sizes="(min-width: 720px) 40vw, 100vw"
            className="aspect-[1600/1080] h-auto w-full object-cover"
          />
          <SyntheticBadge />
        </div>
      </div>
    </section>
  );
}

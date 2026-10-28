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
      className="@container relative overflow-hidden text-ink-inverse"
      style={{ background: "linear-gradient(135deg, var(--brand-900), var(--slate-900) 60%, var(--slate-800))" }}
      data-testid="start-hero"
    >
      {/* Glow blob, top-end so it mirrors under RTL. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-[120px] -end-24 size-[460px] rounded-full bg-hero-glow-violet blur-[70px]"
      />
      <div className="relative mx-auto grid max-w-marketing-page grid-cols-1 items-center gap-8 px-6 py-hero-y-sub min-[720px]:grid-cols-[1.15fr_.85fr] sm:px-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-pill border border-glass bg-glass px-3.5 py-1.5 font-body text-xs font-bold">
            <span aria-hidden className="size-2 rounded-full bg-success" />
            {t("eyebrow")}
          </p>
          <h1 className="mt-5 font-heading text-[clamp(30px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.02em] text-balance">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-[56ch] font-body text-[17px] leading-relaxed text-white/[.78]">{t("body")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <CampaignCta from="start_hero" size="hero" surface="dark">
              {t("cta")}
            </CampaignCta>
            <p className="font-body text-[13.5px] font-bold leading-snug text-glass-fg-muted">
              {showFacts ? (
                <span className="block">{t("supportLine", { tutors: freeTutors, minutes: freeWeeklyMinutes })}</span>
              ) : null}
              <span className="block">{t("noCard")}</span>
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-[18px] border border-white/[.18] shadow-2xl" data-testid="start-hero-art">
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

import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { FamilyCommercialSummary } from "../pricing/FamilyCommercialSummary";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import { flag } from "@/lib/marketing/flags";

/**
 * Band 6 of 7 — plans (D01 §1 "Homepage").
 *
 * Three columns, one per commercial motion. The Families column leads: it is
 * the shared FamilyCommercialSummary bound to the ONE public family-pricing
 * view model (canonical PLAN_CATALOG + the served household discount policy),
 * so its first message is the current billing model — one plan per learner,
 * automatic graduated household savings — and not a flat plan stack. There is
 * not one price, trial length, minute allowance, seat count, or percentage
 * typed into this file. If the catalog read degrades, the column drops its
 * figures and links to the family pricing page rather than rendering a stale
 * or partial number.
 *
 * Institutional pilot pricing respects `pricing.pilot.state`
 * (public | gated | hidden, default gated) — publishing GTM commercial terms
 * requires an explicit approval, so the default says how pricing is scoped
 * instead of what it costs. Partner CTAs stay discussion-only. The former
 * "wedge-to-platform" band is retired; the platform expansion story lives on
 * /platform.
 */
export async function ChoosePathSection() {
  const t = await getTranslations("marketing.home.paths");
  const tc = await getTranslations("marketing.cta");
  const vm = await getFamilyPricingViewModel();
  const pilotState = flag("pricing.pilot.state");

  return (
    <section className="@container bg-surface" data-testid="home-band-plans">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-start gap-[18px]">
          {/* Families — one plan per learner, automatic household savings (shared view model) */}
          <FamilyCommercialSummary vm={vm} />

          {/* Institutions — approval-gated pricing */}
          <div className="rounded-card border border-subtle bg-card p-[22px] shadow-sm">
            <h3 className="mb-3 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
              {t("institutions.label")}
            </h3>
            <ul className="flex flex-col gap-2.5">
              {(["readiness", "outcomes", "annual"] as const).map((key) => (
                <li key={key} className="rounded-2xl border border-subtle p-3.5">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-body text-[15px] font-extrabold text-ink">
                      {t(`institutions.${key}.title`)}
                    </span>
                    {key !== "annual" ? (
                      <span className="rounded-pill bg-cyan-50 px-2 py-0.5 font-body text-[11px] font-extrabold text-cyan-700">
                        {t(`institutions.${key}.duration`)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-body text-xs leading-relaxed text-muted">
                    {t(`institutions.${key}.body`)}
                  </p>
                </li>
              ))}
            </ul>
            {pilotState !== "hidden" ? (
              <p className="mt-3 font-body text-xs font-bold text-muted">
                {t(pilotState === "public" ? "institutions.pricingPublic" : "institutions.pricingGated")}
              </p>
            ) : null}
          </div>

          {/* Partners — discussion CTA only, never self-serve signup */}
          <div className="rounded-card border border-subtle bg-card p-[22px] shadow-sm">
            <h3 className="mb-3 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
              {t("partners.label")}
            </h3>
            <ul className="flex flex-col gap-2">
              {(["sponsored", "referral", "hosting", "research"] as const).map((key) => (
                <li key={key} className="rounded-xl border border-subtle p-3.5">
                  <p className="font-body text-sm font-extrabold text-ink">{t(`partners.${key}.title`)}</p>
                  <p className="font-body text-xs text-muted">{t(`partners.${key}.body`)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <Cta href="/partners/foundations" variant="tertiary">
                {tc("explorePartnership")}
              </Cta>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

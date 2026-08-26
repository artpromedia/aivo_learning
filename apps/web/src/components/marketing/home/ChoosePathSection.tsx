import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { getMarketingPricing, catalogFacts } from "@/lib/marketing/pricing";
import { flag } from "@/lib/marketing/flags";

/**
 * Homepage section 7 — choose a path.
 *
 * Three columns, one per commercial motion. Every family figure on this page is
 * read from the catalog at request time (getMarketingPricing → PLAN_CATALOG);
 * there is not one price, trial length, minute allowance, or seat count typed
 * into this file. If the catalog read degrades, the column drops its figures
 * and links to the pricing page rather than rendering a stale or partial number.
 *
 * Institutional pilot pricing respects `pricing.pilot.state`
 * (public | gated | hidden, default gated) — publishing GTM commercial terms
 * requires an explicit approval, so the default says how pricing is scoped
 * instead of what it costs.
 */
export async function ChoosePathSection() {
  const t = await getTranslations("marketing.home.paths");
  const tc = await getTranslations("marketing.cta");
  const pricing = getMarketingPricing();
  const facts = catalogFacts(pricing);
  const pilotState = flag("pricing.pilot.state");

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] items-start gap-[18px]">
          {/* Families — catalog-driven */}
          <div className="rounded-card border border-subtle bg-card p-[22px] shadow-sm">
            <h3 className="mb-3 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
              {t("families.label")}
            </h3>
            {pricing.degraded ? (
              <p className="font-body text-sm leading-relaxed text-muted">{t("families.degraded")}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {pricing.plans.map((plan) => {
                  const featured = plan.id === "pro";
                  return (
                    <li
                      key={plan.id}
                      className={`relative rounded-2xl p-3.5 ${
                        featured ? "border-[1.5px] border-violet-200 bg-card-selected" : "border border-subtle"
                      }`}
                    >
                      {featured ? (
                        <span className="absolute -top-2 start-3.5 rounded-pill bg-gradient-primary-br px-2 py-0.5 font-body text-[9px] font-extrabold text-ink-inverse">
                          {t("families.mostChosen")}
                        </span>
                      ) : null}
                      {/* flex-wrap: name + price exceed the card at 320px \u2014 the price drops below instead of overflowing. */}
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-body text-[15px] font-extrabold text-ink">{plan.name}</span>
                        <span className="font-heading text-lg font-semibold text-ink">{plan.price}</span>
                      </div>
                      <p className="mt-1 font-body text-xs leading-relaxed text-muted">
                        {t(`families.inclusions.${plan.id}`, {
                          tutors: plan.includedTutorCount,
                          minutes: plan.weeklyMinutes ?? 0,
                          selectable: plan.selectableSubjectLimit,
                          seats:
                            (plan.seats.parent ?? 0) +
                            (plan.seats.caregiver ?? 0) +
                            (plan.seats.therapist ?? 0) +
                            (plan.seats.teacher ?? 0),
                        })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {facts.trialDays ? (
              <p className="mt-3 font-body text-xs font-bold text-muted">
                {t("families.trial", { days: facts.trialDays })}
              </p>
            ) : null}
            {/* Annual is not merely hidden — we say why, so the absence is not read as a missing feature. */}
            {!pricing.annualAvailable ? (
              <p className="mt-1 font-body text-[11px] text-muted">{t("families.annualPending")}</p>
            ) : null}
          </div>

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

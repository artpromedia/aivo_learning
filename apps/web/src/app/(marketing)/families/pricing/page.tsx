import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { Cta } from "@/components/marketing/primitives/Cta";
import { getMarketingPricing } from "@/lib/marketing/pricing";
import { flag } from "@/lib/marketing/flags";
import { appHostUrl } from "@/lib/marketing-links";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("familyPricing", "/families/pricing");

/**
 * Family pricing — every figure renders from the plan catalog
 * (@aivo/billing-entitlements), never from markup. Annual prices stay hidden
 * until annual checkout ships end to end; the sibling and scholarship cards
 * render only from their approval flags (docs/design/marketing-gtm-aligned-v2.md §11a).
 */
async function PlanCards() {
  const t = await getTranslations("marketing.gtm.familyPricing");
  const pricing = getMarketingPricing();
  const siblingApproved = flag("pricing.sibling.state") === "approved";
  const scholarshipEnabled = flag("pricing.scholarship.enabled");

  if (pricing.degraded) {
    return (
      <section className="@container bg-surface">
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub text-center">
          <p className="font-body text-base text-muted-strong">{t("degraded")}</p>
          <div className="mt-5 flex justify-center">
            <Cta href="/contact" variant="secondary">
              {t("degradedCta")}
            </Cta>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-stretch gap-5">
          {pricing.plans.map((plan, i) => {
            const featured = plan.id === "pro";
            return (
              <div
                key={plan.id}
                className={`flex flex-col rounded-card border p-7 ${
                  featured
                    ? "border-2 border-primary bg-card-selected shadow-selected"
                    : "border-subtle bg-card shadow-card"
                }`}
              >
                <div className="flex items-center gap-2">
                  <h3 className="font-heading text-lg font-bold text-ink">{plan.name}</h3>
                  {featured ? (
                    <span className="rounded-pill bg-primary px-2.5 py-0.5 font-body text-[10px] font-extrabold uppercase tracking-[0.08em] text-ink-inverse">
                      {t("mostChosen")}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 font-heading text-3xl font-bold text-ink">{plan.price}</p>
                <ul className="mt-5 flex-1 space-y-2.5">
                  {(t.raw(`plans.${plan.id}.points`) as string[]).map((point) => (
                    <li key={point} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <Cta
                    href={appHostUrl("/signup")}
                    external
                    variant={featured ? "primary" : "secondary"}
                    className="w-full"
                  >
                    {plan.trialDays > 0
                      ? t("tryFree", { name: plan.name, days: plan.trialDays })
                      : t("startOn", { name: plan.name })}
                  </Cta>
                  {plan.trialDays > 0 ? (
                    <p className="mt-2.5 text-center font-body text-xs text-muted">
                      {plan.requiresCardForTrial ? t("cardRequired") : t("noCardRequired")}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {siblingApproved || scholarshipEnabled ? (
          <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
            {siblingApproved ? (
              <div className="rounded-card border border-subtle bg-card p-6 shadow-card">
                <h3 className="font-body text-[15px] font-extrabold text-ink">{t("sibling.title")}</h3>
                <p className="mt-2 font-body text-sm text-muted-strong">{t("sibling.body")}</p>
              </div>
            ) : null}
            {scholarshipEnabled ? (
              <div className="rounded-card border border-subtle bg-card p-6 shadow-card">
                <h3 className="font-body text-[15px] font-extrabold text-ink">{t("scholarship.title")}</h3>
                <p className="mt-2 font-body text-sm text-muted-strong">{t("scholarship.body")}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="mt-8 text-center font-body text-[13px] text-muted">
          {t("catalogNote", { version: pricing.catalogVersion })}
        </p>
      </div>
    </section>
  );
}

export default function FamilyPricingPage() {
  return (
    <GtmSubPage ns="familyPricing" path="/families/pricing" audience="family">
      <PlanCards />
    </GtmSubPage>
  );
}

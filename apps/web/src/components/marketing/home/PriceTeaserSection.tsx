import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";

export async function PriceTeaserSection() {
  const t = await getTranslations("marketing.home.priceTeaser");
  const familyPricing = await getTranslations("marketing.familyPricing");
  let vm: Awaited<ReturnType<typeof getFamilyPricingViewModel>> | null = null;
  try {
    vm = await getFamilyPricingViewModel();
  } catch {
    vm = null;
  }

  const free = vm && !vm.degraded ? vm.plans.find((plan) => plan.id === "free") : undefined;
  const paidPlans = vm && !vm.degraded
    ? vm.plans
        .filter((plan) => plan.selfServeCheckout && plan.amountCents > 0)
        .sort((a, b) => a.amountCents - b.amountCents)
    : [];
  const available = Boolean(free && paidPlans.length > 0);

  return (
    <section data-testid="home-band-price-teaser" className="bg-card">
      <div className="mx-auto flex max-w-marketing-home flex-col gap-6 px-6 py-section-y sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[680px]">
          <p className="font-body text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{t("eyebrow")}</p>
          <h2 className="mt-3 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2 font-body text-base text-muted">{t("schoolQuoted")}</p>
        </div>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          {available ? (
            <>
              <p className="font-body text-base font-bold text-ink">
                {t("free")} <span className="ms-1 text-muted-strong">{free!.displayPrice}</span>
              </p>
              {paidPlans.map((plan) => (
                <p key={plan.id} className="font-body text-base font-bold text-ink">
                  {plan.name}{" "}
                  <span className="ms-1 text-muted-strong">
                    {plan.displayPrice}
                    {familyPricing("perUnitMonth")}
                  </span>
                </p>
              ))}
            </>
          ) : (
            <p className="font-body text-sm text-muted">{t("unavailable")}</p>
          )}
          <Link href="/testimonials" className="inline-flex min-h-11 items-end font-body text-sm font-bold text-muted-strong underline-offset-4 hover:text-ink hover:underline">
            {t("readExperiences")}
          </Link>
          {/* min-h-11: 44px adult target (design/proposal.md §2). items-end keeps
              the label on the row's bottom edge, where it sat before; only the
              hit area grows upward. */}
          <Link href="/pricing" className="inline-flex min-h-11 items-end font-body text-sm font-extrabold text-ink underline-offset-4 hover:underline">
            {t("seePricing")}
          </Link>
        </div>
      </div>
    </section>
  );
}

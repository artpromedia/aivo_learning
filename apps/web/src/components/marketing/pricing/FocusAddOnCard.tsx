import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, Target } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { FocusAddOnVM } from "@/lib/marketing/family-pricing-types";

/**
 * AIVO Focus add-on card — a full-width card BELOW the plan grid, never a
 * fourth pricing column. Add-ons are independent per-learner subscriptions,
 * not plans, and buying one never changes tutors, subjects, minutes, or
 * seats. Name and price come from ADDON_CATALOG through the view model;
 * renders null when the add-on is not approved/ready or billing does not
 * serve it at the catalog price.
 */
export async function FocusAddOnCard({ focus }: { focus: FocusAddOnVM | null }) {
  if (!focus) return null;
  const t = await getTranslations("marketing.familyPricing.focus");
  const tf = await getTranslations("marketing.familyPricing");
  const statements = t.raw("statements") as string[];
  return (
    <div className="mx-auto max-w-[1240px] px-6 pt-8" data-addon-catalog-version={focus.catalogVersion} data-addon-id={focus.id} data-testid="focus-addon">
      <div className="rounded-card border border-subtle bg-gradient-to-br from-footer to-surface p-7 sm:p-9">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-[420px]">
            <span className="inline-flex rounded-pill bg-primary/10 px-3.5 py-1.5 font-body text-[11px] font-extrabold uppercase tracking-[0.08em] text-primary-dark">
              {t("eyebrow")}
            </span>
            <div className="mt-4 flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-primary text-ink-inverse">
                <Target className="size-[22px]" aria-hidden />
              </span>
              <div>
                <h3 className="font-heading text-[22px] font-bold text-ink">{focus.name}</h3>
                <p className="font-body text-[13.5px] font-semibold text-muted">{t("tagline")}</p>
              </div>
            </div>
            <p className="mt-3.5 font-body text-[14.5px] leading-relaxed text-muted-strong">{t("description")}</p>
            <div className="mt-[18px] flex items-baseline gap-1.5">
              <span className="font-heading text-[34px] font-bold leading-none text-ink">{focus.displayPrice}</span>
              <span className="font-body text-[15px] font-semibold text-muted">{tf("perUnitMonth")}</span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3.5">
              <a
                href={focus.ctaHref}
                className="hit-target inline-flex items-center gap-2 rounded-input bg-gradient-primary px-6 py-3 font-heading text-[15px] font-semibold text-ink-inverse shadow-purple transition hover:shadow-purple-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                {t("cta")} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </a>
              <Link
                href={focus.learnMoreHref}
                className="hit-target inline-flex items-center gap-1.5 font-heading text-[14.5px] font-semibold text-primary hover:text-primary-dark"
              >
                {t("learnMore")} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
          </div>
          <ul className="grid flex-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {statements.map((s) => (
              <li key={s} className="flex items-start gap-2.5 font-body text-[14.5px] leading-snug text-muted-strong">
                <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.4} aria-hidden />
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

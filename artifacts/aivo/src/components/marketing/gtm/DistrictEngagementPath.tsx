import * as React from "react";
import { getTranslations } from "next-intl/server";
import { JOURNEY_RAIL_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { Eyebrow, JourneyRail } from "@/components/marketing/primitives/Editorial";

/**
 * How a district engagement runs, from discovery call to a decision. There
 * is no self-serve district checkout, and the last step says so; pilot
 * findings are labeled as pilot findings, never causal results.
 */
export async function DistrictEngagementPath() {
  const t = await getTranslations("marketing.gtm.schoolsDistricts.editorial.path");
  const steps = t.raw("steps") as { title: string; body: string }[];
  return (
    <section className={`@container relative overflow-hidden bg-card ${JOURNEY_RAIL_OVERRIDES}`}>
      <div className="relative mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h2 className="mt-4 max-w-[640px] font-heading text-section-h2-sub font-bold text-ink">{t("title")}</h2>
        <div className="mt-6">
          <JourneyRail label={t("title")} steps={steps.map((s) => s.title)} />
        </div>
        <ol className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-card border border-default bg-card p-5">
              <p className="font-body text-xs font-semibold text-action">
                {String(i + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-1.5 font-body text-base font-extrabold text-ink">{step.title}</h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

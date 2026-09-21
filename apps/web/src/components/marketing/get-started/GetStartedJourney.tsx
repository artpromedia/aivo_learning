import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { AssessmentCta } from "@/components/marketing/AssessmentCta";
import { Cta } from "@/components/marketing/primitives/Cta";
import { appHostUrl } from "@/lib/marketing-links";
import { PlanChoiceStep } from "./PlanChoiceStep";
import { ProfileReviewExample } from "./ProfileReviewExample";

/**
 * D01 §1 — the family journey, exactly: account → add child → choose a plan
 * → assessment (breaks and resume) → review profile → adapted learning.
 *
 * Steps are data-driven from `marketing.gtm.getStarted.steps`, a six-entry
 * array the catalog test length-checks; the index decides which bespoke slot
 * a step carries (the plan step binds every figure from the family-pricing
 * view model, the review step shows provenance labels on a labeled synthetic
 * example). No form fields: auth lives ONLY on the app host (design contract
 * 02/D3), so the row below hands off with absolute links.
 */
const STEP_KINDS = ["account", "child", "plan", "assessment", "review", "learn"] as const;

interface JourneyStep {
  title: string;
  body: string;
  /** Bullet rows; on the review step they are the example's details, in provenance-label order. */
  rows?: string[];
}

export async function GetStartedJourney({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.gtm.getStarted");
  const tc = await getTranslations("marketing.cta");
  const steps = t.raw("steps") as JourneyStep[];

  return (
    <section className="@container bg-surface" aria-labelledby="get-started-journey">
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <h2 id="get-started-journey" className="font-heading text-section-h2-sub font-bold text-ink">
          {t("journey.title")}
        </h2>
        <p className="mt-3 max-w-[640px] font-body text-base leading-relaxed text-muted-strong">{t("journey.lede")}</p>

        <ol className="mt-8 space-y-4">
          {steps.map((step, i) => {
            const kind = STEP_KINDS[i];
            return (
              <li
                key={step.title}
                data-step={kind}
                className="flex gap-4 rounded-card border border-subtle bg-card p-5 shadow-card sm:p-6"
              >
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-primary font-body text-sm font-extrabold text-ink-inverse"
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-body text-[11px] font-extrabold uppercase tracking-[0.12em] text-primary">
                    {t("journey.stepLabel", { n: i + 1, total: steps.length })}
                  </p>
                  <h3 className="mt-1 font-heading text-[19px] font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{step.body}</p>
                  {kind === "plan" ? <PlanChoiceStep vm={vm} /> : null}
                  {kind === "review" ? <ProfileReviewExample rows={step.rows ?? []} /> : null}
                  {kind !== "review" && step.rows?.length ? <StepRows rows={step.rows} /> : null}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-8 flex flex-wrap items-center gap-3.5" data-testid="get-started-cta-row">
          <AssessmentCta href={appHostUrl("/signup")} from="get_started">
            {t("continueCta")}
          </AssessmentCta>
          <Cta href={appHostUrl("/signin")} external variant="tertiary">
            {tc("logIn")}
          </Cta>
        </div>
        <p className="mt-4 font-body text-[13px] text-muted">{t("handoffNote")}</p>
      </div>
    </section>
  );
}

function StepRows({ rows }: { rows: readonly string[] }) {
  return (
    <ul className="mt-3 rounded-input border border-subtle bg-surface px-4 py-2">
      {rows.map((row) => (
        <li key={row} className="flex gap-2.5 py-1 font-body text-[13.5px] leading-snug text-ink-2">
          <span aria-hidden className="shrink-0 font-extrabold text-primary">
            •
          </span>
          {row}
        </li>
      ))}
    </ul>
  );
}

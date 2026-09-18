import * as React from "react";
import { getTranslations } from "next-intl/server";

/**
 * D1 §3 — how it works: the actual, preserved journey (M03), stated plainly
 * with no implied week-one gains (M07). account → choose Free → assessment →
 * profile → continue. Static; no synthetic previews, no outcome promises.
 */
const STEPS = ["account", "choosePlan", "assessment", "profile", "continue"] as const;

export async function AssessmentSteps() {
  const t = await getTranslations("marketing.home.freeAssessment.steps");

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mt-3 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>

        <ol className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
          {STEPS.map((step, i) => (
            <li key={step} className="rounded-card border border-subtle bg-card p-5">
              <span className="grid size-8 place-items-center rounded-pill bg-violet-50 font-body text-sm font-extrabold text-primary">
                {i + 1}
              </span>
              <h3 className="mt-3 font-heading text-[17px] font-semibold text-ink">{t(`steps.${step}.title`)}</h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-muted">{t(`steps.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

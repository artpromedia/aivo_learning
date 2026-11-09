import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Eyebrow } from "../primitives/Editorial";

/** Explains the assessment and the three steps to begin. */
const ITEMS = ["demonstrated", "shared", "suggestions", "nextStep"] as const;
const STEPS = ["account", "assessment", "continue"] as const;

function CheckMark() {
  return (
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-emerald-50">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}

export async function FreeAssessmentExplained() {
  const t = await getTranslations("marketing.home.freeAssessment");

  return (
    <section data-testid="home-band-free-assessment" className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <Eyebrow>{t("includes.eyebrow")}</Eyebrow>
        <h2 className="mt-4 max-w-[24ch] font-heading text-section-h2 font-bold text-ink">{t("includes.title")}</h2>
        <p className="mt-3 max-w-[62ch] font-body text-base leading-relaxed text-muted">{t("includes.sub")}</p>
        {/* M09: the family route has no prerequisites — folded in from the retired contexts band. */}
        <p className="mt-2 max-w-[62ch] font-body text-sm font-bold leading-relaxed text-ink-2">
          {t("includes.noPrerequisites")}
        </p>

        {/* What you receive on Aivo Free */}
        <ul className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-5">
          {ITEMS.map((key) => (
            <li key={key} className="rounded-card border border-subtle bg-card p-6 shadow-sm">
              <CheckMark />
              <h3 className="mt-3.5 font-heading text-lg font-semibold text-ink">{t(`includes.items.${key}.title`)}</h3>
              <p className="mt-2 font-body text-base leading-relaxed text-muted">{t(`includes.items.${key}.body`)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[78ch] font-body text-sm leading-relaxed text-muted">{t("includes.honestyNote")}</p>

        {/* How it works — the journey, as the second block of the SAME band */}
        <div className="mt-14 border-t border-subtle pt-10">
          <Eyebrow>{t("steps.eyebrow")}</Eyebrow>
          <h3 className="mt-3 font-heading text-[clamp(22px,2.4cqw,28px)] font-bold text-ink">{t("steps.title")}</h3>

          <ol className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
            {STEPS.map((step, i) => (
              <li key={step} className="rounded-card border border-subtle bg-surface p-5">
        <span className="grid size-8 place-items-center rounded-full bg-violet-50 font-body text-sm font-extrabold text-primary">
                  {i + 1}
                </span>
                <h4 className="mt-3 font-heading text-lg font-semibold text-ink">{t(`steps.steps.${step}.title`)}</h4>
                <p className="mt-2 font-body text-sm leading-relaxed text-muted">{t(`steps.steps.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

import * as React from "react";
import { getTranslations } from "next-intl/server";

/**
 * Band 2 of 7 — the free assessment, explained (D01 §1 "Homepage").
 *
 * ONE band, near the hero, answering the parent's first questions in order:
 * what do I get free · what will my child do · what will the result tell me.
 * It merges the two D1 slices that used to be separate bands:
 *
 *  - "What you receive" (`includes.*`): four honest descriptions of actual
 *    free-assessment outputs plus the "one session can't identify everything"
 *    note, so the offer never over-promises (M01/M10).
 *  - "How it works" (`steps.*`): the real, preserved journey (M03) — account →
 *    choose Free → assessment → profile → continue — stated plainly with no
 *    implied week-one gains (M07).
 *
 * The retired FamilyContextCards band survives as a single sentence here: no
 * diagnosis, IEP, school account or second adult is required (M09).
 *
 * Copy only — no synthetic data renders here, so no SyntheticBadge is required
 * (the labeled example is band 3).
 */
const ITEMS = ["demonstrated", "shared", "suggestions", "nextStep"] as const;
const STEPS = ["account", "choosePlan", "assessment", "profile", "continue"] as const;

function CheckMark() {
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-pill bg-emerald-50">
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
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("includes.eyebrow")}</p>
        <h2 className="mt-3 max-w-[24ch] font-heading text-section-h2 font-bold text-ink">{t("includes.title")}</h2>
        <p className="mt-3 max-w-[62ch] font-body text-base leading-relaxed text-muted">{t("includes.sub")}</p>
        {/* M09: the family route has no prerequisites — folded in from the retired contexts band. */}
        <p className="mt-2 max-w-[62ch] font-body text-[14.5px] font-bold leading-relaxed text-ink-2">
          {t("includes.noPrerequisites")}
        </p>

        {/* What you receive on Aivo Free */}
        <ul className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-5">
          {ITEMS.map((key) => (
            <li key={key} className="rounded-card border border-subtle bg-card p-6 shadow-sm">
              <CheckMark />
              <h3 className="mt-3.5 font-heading text-[19px] font-semibold text-ink">{t(`includes.items.${key}.title`)}</h3>
              <p className="mt-2 font-body text-[15px] leading-relaxed text-muted">{t(`includes.items.${key}.body`)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[78ch] font-body text-[14.5px] leading-relaxed text-muted">{t("includes.honestyNote")}</p>

        {/* How it works — the journey, as the second block of the SAME band */}
        <div className="mt-14 border-t border-subtle pt-10">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("steps.eyebrow")}</p>
          <h3 className="mt-3 font-heading text-[clamp(22px,2.4cqw,28px)] font-bold text-ink">{t("steps.title")}</h3>

          <ol className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
            {STEPS.map((step, i) => (
              <li key={step} className="rounded-card border border-subtle bg-surface p-5">
                <span className="grid size-8 place-items-center rounded-pill bg-violet-50 font-body text-sm font-extrabold text-primary">
                  {i + 1}
                </span>
                <h4 className="mt-3 font-heading text-[17px] font-semibold text-ink">{t(`steps.steps.${step}.title`)}</h4>
                <p className="mt-2 font-body text-sm leading-relaxed text-muted">{t(`steps.steps.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

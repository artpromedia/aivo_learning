import * as React from "react";
import { getTranslations } from "next-intl/server";

/**
 * D1 §2 — what parents receive on Aivo Free, before paying anything (M01).
 *
 * Four cards, each an honest description of an actual free-assessment output,
 * plus the "one session can't identify everything" honesty note so the offer
 * never over-promises. Copy is translated; no synthetic data renders here, so
 * no SyntheticBadge is required (the labeled example lives in
 * ProfileToLessonExample).
 */
const ITEMS = ["demonstrated", "shared", "suggestions", "nextStep"] as const;

function CheckMark() {
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-pill bg-emerald-50">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}

export async function FreeAssessmentIncludes() {
  const t = await getTranslations("marketing.home.freeAssessment.includes");

  return (
    <section className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mt-3 max-w-[24ch] font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        <p className="mt-3 max-w-[62ch] font-body text-base leading-relaxed text-muted">{t("sub")}</p>

        <div className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-5">
          {ITEMS.map((key) => (
            <div key={key} className="rounded-card border border-subtle bg-card p-6 shadow-sm">
              <CheckMark />
              <h3 className="mt-3.5 font-heading text-[19px] font-semibold text-ink">{t(`items.${key}.title`)}</h3>
              <p className="mt-2 font-body text-[15px] leading-relaxed text-muted">{t(`items.${key}.body`)}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 max-w-[78ch] font-body text-[14.5px] leading-relaxed text-muted">{t("honestyNote")}</p>
      </div>
    </section>
  );
}

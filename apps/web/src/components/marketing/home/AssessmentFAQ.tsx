import * as React from "react";
import { getTranslations } from "next-intl/server";
import { AssessmentCta } from "../AssessmentCta";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * Band 7 (FAQ / trust entry points), first block — family FAQ + a repeated,
 * honest action. Rendered inside FaqTrustSection's <section>, so its root is a
 * plain block, not a landmark of its own.
 *
 * Native <details> so it is keyboard-operable with no JS. The answers keep the
 * assessment non-diagnostic (M12), state what is free precisely (M10), and
 * preserve the existing signup destination (M01/M03) — the CTA goes to the
 * same /signup the hero uses, instrumented as family_signup_started.
 */
const QUESTIONS = ["diagnosis", "prerequisites", "whatIsFree", "breaks"] as const;

export async function AssessmentFAQ() {
  const t = await getTranslations("marketing.home.freeAssessment.faq");
  const tc = await getTranslations("marketing.cta");

  return (
    <div className="mx-auto max-w-marketing-narrow px-6 py-section-y">
      <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
      <h2 className="mt-3 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>

      <div className="mt-8">
        {QUESTIONS.map((q) => (
          <details key={q} className="border-b border-subtle py-[18px]">
            <summary className="cursor-pointer font-heading text-[17px] font-semibold text-ink marker:text-primary">
              {t(`items.${q}.q`)}
            </summary>
            <p className="mt-2.5 font-body text-[15px] leading-relaxed text-muted-strong">{t(`items.${q}.a`)}</p>
          </details>
        ))}
      </div>

      <div className="mt-9 text-center">
        <AssessmentCta href={appHostUrl("/signup")} from="homepage_faq">
          {tc("startMyChildFreeAssessment")}
        </AssessmentCta>
        <p className="mt-3 font-body text-[13px] font-bold text-muted">{t("ctaNote")}</p>
      </div>
    </div>
  );
}

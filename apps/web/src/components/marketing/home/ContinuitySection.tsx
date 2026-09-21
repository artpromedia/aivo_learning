import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Home, School, UserCheck } from "lucide-react";
import { Cta } from "../primitives/Cta";

/**
 * Band 5 of 7 — school / home continuity (D01 §1 "Homepage").
 *
 * States actual availability in the register the institutional discovery and
 * implementation copy already uses: connect a supported LMS where available,
 * or use syllabus / weekly-plan uploads — in supported school, home and
 * out-of-school contexts. It never implies an LMS or district account is
 * mandatory (an LMS connection is always optional) or that teachers approve
 * routine coursework (adults keep program-level oversight).
 *
 * Links out to the honest rollout page and the homeschool route rather than
 * restating either — this is a continuity band, not an implementation guide.
 */
const CARDS = [
  { key: "school", Icon: School },
  { key: "home", Icon: Home },
  { key: "oversight", Icon: UserCheck },
] as const;

export async function ContinuitySection() {
  const t = await getTranslations("marketing.home.continuity");

  return (
    <section data-testid="home-band-continuity" className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[720px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-muted">{t("body")}</p>
        </div>

        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-5">
          {CARDS.map(({ key, Icon }) => (
            <li key={key} className="rounded-card border border-subtle bg-card p-6 shadow-sm">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-3.5 font-heading text-[19px] font-semibold text-ink">{t(`cards.${key}.title`)}</h3>
              <p className="mt-2 font-body text-[15px] leading-relaxed text-muted">{t(`cards.${key}.body`)}</p>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Cta href="/institutions/implementation" variant="tertiary">
            {t("implementationCta")}
          </Cta>
          <Cta href="/families/homeschool" variant="tertiary">
            {t("homeschoolCta")}
          </Cta>
        </div>
      </div>
    </section>
  );
}

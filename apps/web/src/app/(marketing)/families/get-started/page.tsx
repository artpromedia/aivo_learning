import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { Cta } from "@/components/marketing/primitives/Cta";
import { appHostUrl } from "@/lib/marketing-links";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("getStarted", "/families/get-started");

/**
 * Signup handoff — auth lives ONLY on the app host (design contract 02/D3).
 * This page sets expectations for the four setup steps, then hands off with
 * absolute links; it never renders form fields of its own.
 */
async function HandoffBand() {
  const t = await getTranslations("marketing.gtm.getStarted");
  const tc = await getTranslations("marketing.cta");
  const steps = t.raw("steps") as { title: string; body: string }[];
  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <ol className="space-y-4">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4 rounded-card border border-subtle bg-card p-5 shadow-card">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-primary font-body text-sm font-extrabold text-ink-inverse"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-body text-[15px] font-extrabold text-ink">{step.title}</h3>
                <p className="mt-1 font-body text-sm leading-relaxed text-muted-strong">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap items-center gap-3.5">
          <Cta href={appHostUrl("/signup")} external size="hero">
            {t("continueCta")}
          </Cta>
          <Cta href={appHostUrl("/signin")} external variant="tertiary">
            {tc("logIn")}
          </Cta>
        </div>
        <p className="mt-4 font-body text-[13px] text-muted">{t("handoffNote")}</p>
      </div>
    </section>
  );
}

export default function GetStartedPage() {
  return (
    <GtmSubPage ns="getStarted" path="/families/get-started" audience="family">
      <HandoffBand />
    </GtmSubPage>
  );
}

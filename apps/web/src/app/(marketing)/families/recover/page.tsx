import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { FamilyEntry } from "@/components/public-site/FamilyEntry";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Cta } from "@/components/marketing/primitives/Cta";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { organizationSchema, websiteSchema } from "@/lib/seo";
import { appHostUrl } from "@/lib/marketing-links";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("recover", "/families/recover");

const STATUS_PAGE_URL =
  process.env.NEXT_PUBLIC_STATUS_PAGE_URL || "https://status.aivolearning.com";

/**
 * Service recovery (cohort F). CTA discipline is absolute here: recover access
 * and check status only — no plan CTAs, no offers, nothing to sell until the
 * family is recovered (marketing-gtm-aligned-v2.md §9). Trial-extension
 * decisions belong to the app host, where eligibility is a backend fact.
 */
export default async function RecoverPage() {
  if (oneProductPublicSiteEnabled()) return <FamilyEntry page="recover" statusUrl={STATUS_PAGE_URL} />;
  const t = await getTranslations("marketing.gtm.recover");
  const steps = t.raw("steps") as { title: string; body: string }[];

  return (
    <MarketingSurface variant="journey">
    <>
      <JsonLd graph={[organizationSchema(), websiteSchema()]} />
      <section className="@container bg-canvas">
        <div className="mx-auto max-w-marketing-narrow px-6 py-hero-y-sub">
          <p className="font-body text-sm font-extrabold uppercase tracking-[0.12em] text-muted-strong">
            {t("hero.eyebrow")}
          </p>
          <h1 className="mt-3 font-heading text-page-h1 font-bold text-ink">{t("hero.title")}</h1>
          <p className="mt-4 max-w-[600px] font-body text-hero-body text-muted-strong">
            {t("hero.lede")}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3.5">
            <Cta href={appHostUrl("/signin")} external size="hero">
              {t("recoverCta")}
            </Cta>
            <Cta href={STATUS_PAGE_URL} external variant="secondary">
              {t("statusCta")}
            </Cta>
          </div>
        </div>
      </section>
      <section className="@container bg-surface">
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
          <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("stepsTitle")}</h2>
          <ol className="mt-6 space-y-4">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-4 rounded-card border border-subtle bg-card p-5 shadow-card">
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-body text-sm font-extrabold text-ink-inverse"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-body text-base font-extrabold text-ink">{step.title}</h3>
                  <p className="mt-1 font-body text-sm leading-relaxed text-muted-strong">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 font-body text-sm text-muted-strong">{t("supportNote")}</p>
        </div>
      </section>
    </>
    </MarketingSurface>
  );
}

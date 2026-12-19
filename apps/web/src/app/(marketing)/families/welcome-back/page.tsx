import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { FamilyEntry } from "@/components/public-site/FamilyEntry";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Cta } from "@/components/marketing/primitives/Cta";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { SITE_URL, organizationSchema, websiteSchema } from "@/lib/seo";
import { appHostUrl } from "@/lib/marketing-links";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("welcomeBack", "/families/welcome-back");

/**
 * Returning-family activation. Cohort resolution (A–F) is an AUTHENTICATED
 * concern and runs on the app host, where the account state actually lives —
 * this public page's only honest job is to route the family back into the app
 * with expectations set. Deliberately no upgrade offers: several return
 * cohorts (guided first-value, sponsored access, service recovery) must never
 * see one, and an unauthenticated page cannot tell them apart.
 */
export default async function WelcomeBackPage() {
  if (oneProductPublicSiteEnabled()) return <FamilyEntry page="welcomeBack" />;
  const t = await getTranslations("marketing.gtm.welcomeBack");
  const paths = t.raw("paths") as { title: string; body: string }[];

  return (
    <MarketingSurface variant="journey">
    <>
      <JsonLd graph={[organizationSchema(), websiteSchema()]} />
      <section className="@container relative overflow-hidden bg-canvas">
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
              {t("continueCta")}
            </Cta>
          </div>
          <p className="mt-4 font-body text-sm text-muted">{t("note")}</p>
        </div>
      </section>
      <section className="@container bg-surface">
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
          <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("pathsTitle")}</h2>
          <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
            {paths.map((p) => (
              <div key={p.title} className="rounded-card border border-subtle bg-card p-5 shadow-card">
                <h3 className="font-body text-base font-extrabold text-ink">{p.title}</h3>
                <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{p.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 font-body text-sm text-muted-strong">
            {t("recoveryPointer")}{" "}
            <Cta href="/families/recover" variant="tertiary">
              {t("recoveryLink")}
            </Cta>
          </p>
        </div>
      </section>
    </>
    </MarketingSurface>
  );
}

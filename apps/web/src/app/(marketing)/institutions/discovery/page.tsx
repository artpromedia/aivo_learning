import Institutions from "@/components/gate3/Institutions";
import { InstitutionsDiscovery } from "@/components/public-site/InstitutionsDiscovery";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { GtmSubPage, gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { IntakeForm } from "@/components/marketing/intake/IntakeForm";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("discovery", "/institutions/discovery");

const DISCOVERY_EMAIL = "hello@aivolearning.com";

/**
 * Institutional discovery — a two-step conversation. The §10 field list renders
 * as "come prepared" substance (organization, learner population, challenge,
 * sponsor status, procurement timeline, integrations…) so the first call is a
 * working session; the short intake beside it lands in the durable lead
 * pipeline and hands back a reference. A received request is never presented
 * as a booked meeting, submission never implies qualification, and email is the
 * fallback only while the pipeline is unavailable.
 */
async function PrepareBand() {
  const t = await getTranslations("marketing.gtm.discovery");
  const ti = await getTranslations("marketing.gtm.discovery.intake");
  const step1 = t.raw("step1") as { title: string; fields: string[] };
  const step2 = t.raw("step2") as { title: string; fields: string[] };

  return (
    <section id="intake" className="@container scroll-mt-24 bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
          {[step1, step2].map((step, i) => (
            <div key={step.title} className="rounded-card border border-subtle bg-card p-6 shadow-card">
              <p className="font-body text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">
                {t("stepLabel", { n: i + 1 })}
              </p>
              <h3 className="mt-1.5 font-body text-base font-extrabold text-ink">{step.title}</h3>
              <ul className="mt-3 space-y-1.5">
                {step.fields.map((field) => (
                  <li key={field} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" />
                    {field}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          <div>
            <p className="font-body text-sm font-extrabold uppercase tracking-[0.12em] text-muted-strong">
              {ti("eyebrow")}
            </p>
            <h2 className="mt-3 font-heading text-section-h2-sub font-bold text-ink">{ti("title")}</h2>
            <p className="mt-3 max-w-[520px] font-body text-base leading-relaxed text-muted-strong">{ti("body")}</p>
            <p className="mt-4 max-w-[520px] font-body text-sm text-muted">{t("fallbackNote")}</p>
          </div>
          <IntakeForm kind="discovery" fallbackEmail={DISCOVERY_EMAIL} subjectLine={t("emailSubject")} />
        </div>
      </div>
    </section>
  );
}

export default async function DiscoveryPage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <GtmStructuredData ns="discovery" path="/institutions/discovery" />
        {await InstitutionsDiscovery()}
      </>
    );
  }
  const locale = await getLocale();
  if (locale === "en") return <><GtmStructuredData ns="discovery" path="/institutions/discovery" /><Institutions path="/institutions/discovery" locale={locale} /></>;
  return (
    <MarketingSurface variant="journey">
    <GtmSubPage ns="discovery" path="/institutions/discovery" audience="institution" surface="dark" glow="cyan">
      <PrepareBand />
    </GtmSubPage>
    </MarketingSurface>
  );
}

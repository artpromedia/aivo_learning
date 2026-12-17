import Institutions from "@/components/gate3/Institutions";
import { PartnersEnquiry } from "@/components/public-site/Partners";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { INTAKE_FORM_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { IntakeForm } from "@/components/marketing/intake/IntakeForm";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("enquiry", "/partners/enquiry");

const PARTNER_EMAIL = "hello@aivolearning.com";
const INTAKE_OVERRIDES =
  INTAKE_FORM_OVERRIDES;

/**
 * Partner enquiry — the §10 field list renders as "come prepared" substance
 * beside a short intake that lands in the durable lead pipeline and hands back
 * a reference. Confirmation language never implies partnership, endorsement,
 * or programme approval; email is the fallback only while the pipeline is
 * unavailable.
 */
async function EnquiryBand() {
  const t = await getTranslations("marketing.gtm.enquiry");
  const ti = await getTranslations("marketing.gtm.enquiry.intake");
  const fields = t.raw("fields") as string[];
  return (
    <section id="intake" className="@container scroll-mt-24 bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          <div>
            <p className="font-body text-sm font-semibold tracking-wide text-muted-strong">
              {ti("eyebrow")}
            </p>
            <h2 className="mt-3 font-heading text-section-h2-sub font-bold text-ink">{ti("title")}</h2>
            <p className="mt-3 max-w-[520px] font-body text-base leading-relaxed text-muted-strong">{ti("body")}</p>
            <div className="mt-6 rounded-card border border-default bg-card p-5 sm:p-6">
              <h3 className="font-body text-base font-extrabold text-ink">{t("fieldsTitle")}</h3>
              <ul className="mt-3 space-y-1.5">
                {fields.map((field) => (
                  <li key={field} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" />
                    {field}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-4 max-w-[520px] font-body text-sm text-muted">{t("confirmationNote")}</p>
          </div>
          <div className={INTAKE_OVERRIDES}>
            <IntakeForm kind="partner" fallbackEmail={PARTNER_EMAIL} subjectLine={t("emailSubject")} />
          </div>
        </div>
      </div>
    </section>
  );
}

export default async function PartnerEnquiryPage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <GtmStructuredData ns="enquiry" path="/partners/enquiry" />
        {await PartnersEnquiry()}
      </>
    );
  }
  const locale = await getLocale();
  if (locale === "en") return <><GtmStructuredData ns="enquiry" path="/partners/enquiry" /><Institutions path="/partners/enquiry" locale={locale} /></>;
  return (
    <InnerPage ns="enquiry" path="/partners/enquiry" audience="partner" surface="dark">
      <EnquiryBand />
    </InnerPage>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { IntakeForm } from "@/components/marketing/intake/IntakeForm";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("enquiry", "/partners/enquiry");

const PARTNER_EMAIL = "hello@aivolearning.com";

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
            <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
              {ti("eyebrow")}
            </p>
            <h2 className="mt-3 font-heading text-section-h2-sub font-bold text-ink">{ti("title")}</h2>
            <p className="mt-3 max-w-[520px] font-body text-base leading-relaxed text-muted-strong">{ti("body")}</p>
            <div className="mt-6 rounded-card border border-subtle bg-card p-6 shadow-card">
              <h3 className="font-body text-[15px] font-extrabold text-ink">{t("fieldsTitle")}</h3>
              <ul className="mt-3 space-y-1.5">
                {fields.map((field) => (
                  <li key={field} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-primary" />
                    {field}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-4 max-w-[520px] font-body text-[13px] text-muted">{t("confirmationNote")}</p>
          </div>
          <IntakeForm kind="partner" fallbackEmail={PARTNER_EMAIL} subjectLine={t("emailSubject")} />
        </div>
      </div>
    </section>
  );
}

export default function PartnerEnquiryPage() {
  return (
    <GtmSubPage ns="enquiry" path="/partners/enquiry" audience="partner" surface="dark">
      <EnquiryBand />
    </GtmSubPage>
  );
}

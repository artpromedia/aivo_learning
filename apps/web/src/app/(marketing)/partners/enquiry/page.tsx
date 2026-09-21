import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("enquiry", "/partners/enquiry");

const PARTNER_EMAIL = "hello@aivolearning.com";

/**
 * Partner enquiry — entered by email until the enquiry form backend ships. The
 * §10 field list renders as "come prepared" substance; confirmation language
 * never implies partnership, endorsement, or programme approval.
 */
async function EnquiryBand() {
  const t = await getTranslations("marketing.gtm.enquiry");
  const fields = t.raw("fields") as string[];
  const subject = t("emailSubject");
  return (
    <section id="intake" className="@container scroll-mt-24 bg-surface">
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <div className="rounded-card border border-subtle bg-card p-6 shadow-card">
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
        <div className="mt-6 text-center">
          <a
            href={`mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent(subject)}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-pill bg-gradient-primary-br px-[26px] py-3.5 font-body text-base font-bold text-ink-inverse shadow-purple transition duration-fast ease-out hover:-translate-y-0.5 hover:shadow-purple-lg"
          >
            {t("emailCta")}
          </a>
          <p className="mt-3.5 font-body text-[13px] text-muted">{t("confirmationNote")}</p>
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

import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { TrustStatement } from "@/components/public-site/TrustStatement";
import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { STATUS_CHIP_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { AssuranceChip } from "@/components/marketing/primitives/StatusChip";
import { flag } from "@/lib/marketing/flags";

const STATUS_OVERRIDES =
  STATUS_CHIP_OVERRIDES;

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("trustAccessibility", "/trust/accessibility");

/** WCAG 2.2 AA is internally tested; the ACR renders `planned` until an external audit publishes one. */
async function AcrRow() {
  const t = await getTranslations("marketing.gtm.trustAccessibility");
  return (
    <section className={`@container bg-surface ${STATUS_OVERRIDES}`}>
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-default bg-card p-5">
          <div className="min-w-0 max-w-[520px]">
            <h2 className="font-body text-base font-extrabold text-ink">{t("wcagTitle")}</h2>
            <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{t("wcagBody")}</p>
          </div>
          <AssuranceChip status="internally_tested" />
        </div>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-card border border-default bg-card p-5">
          <div className="min-w-0 max-w-[520px]">
            <h2 className="font-body text-base font-extrabold text-ink">{t("acrTitle")}</h2>
            <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{t("acrBody")}</p>
          </div>
          <AssuranceChip status={flag("trust.acr.status")} />
        </div>
      </div>
    </section>
  );
}

export default function TrustAccessibilityPage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <TrustStatement page="accessibility">
        <AcrRow />
      </TrustStatement>
    );
  }
  return (
    <InnerPage ns="trustAccessibility" path="/trust/accessibility" audience="trust" surface="dark">
      <AcrRow />
      <div id="statement"><LegalDocumentPage pageKey="accessibility" embedded /></div>
    </InnerPage>
  );
}

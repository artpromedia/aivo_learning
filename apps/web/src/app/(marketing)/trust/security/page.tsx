import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { TrustStatement } from "@/components/public-site/TrustStatement";
import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { STATUS_CHIP_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { AssuranceChip } from "@/components/marketing/primitives/StatusChip";
import { GovernedClaim } from "@/components/marketing/GovernedClaim";
import { assuranceStatuses, ASSURANCE_CLAIM_IDS } from "@/lib/marketing/flags";

const STATUS_OVERRIDES =
  STATUS_CHIP_OVERRIDES;

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("trustSecurity", "/trust/security");

/**
 * Security — assurance rows carry their honest status from the flag registry,
 * and the claim TEXT renders verbatim from @aivo/public-claims-registry via
 * GovernedClaim. This page cannot state an assurance more strongly than the
 * registry does; ad-hoc wording here would fail the public-claims gate.
 */
async function AssuranceRows({ publicView = false }: { publicView?: boolean }) {
  const t = await getTranslations("marketing.gtm.trustSecurity");
  const rows = t.raw("assurance") as { key: "securityExam" | "pentest"; title: string }[];
  const statuses = assuranceStatuses();
  const details: Record<string, string | undefined> = {
    securityExam: t("assuranceDetail"),
  };

  return (
    <section className={`@container bg-surface ${STATUS_OVERRIDES}`}>
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("assuranceTitle")}</h2>
        <div className="mt-6 space-y-3">
          {rows.map((row) => {
            const claim = (
              <GovernedClaim
                claimId={ASSURANCE_CLAIM_IDS[row.key]}
                className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong"
              />
            );
            return (
              <div
                key={row.key}
                className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-default bg-card p-5"
              >
                <div className="min-w-0 max-w-[520px]">
                  <h3 className="font-body text-base font-extrabold text-ink">{row.title}</h3>
                  {publicView ? <div lang="en" dir="ltr">{claim}</div> : claim}
                </div>
                <AssuranceChip status={statuses[row.key]} detail={details[row.key]} />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function TrustSecurityPage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <TrustStatement page="security">
        <AssuranceRows publicView />
      </TrustStatement>
    );
  }
  return (
    <InnerPage ns="trustSecurity" path="/trust/security" audience="trust" surface="dark">
      <AssuranceRows />
      <div id="statement"><LegalDocumentPage pageKey="security" embedded /></div>
    </InnerPage>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { AssuranceChip } from "@/components/marketing/primitives/StatusChip";
import { flag } from "@/lib/marketing/flags";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("trustSecurity", "/trust/security");

/**
 * Security — assurance rows carry their honest status from the flag registry.
 * "SOC 2 complete" cannot render from this page: the chip has no such variant
 * short of `independently_verified`, which requires legal sign-off to flip.
 */
async function AssuranceRows() {
  const t = await getTranslations("marketing.gtm.trustSecurity");
  const rows = t.raw("assurance") as { key: "soc2" | "pentest"; title: string; body: string }[];
  const statuses = {
    soc2: flag("trust.soc2.status"),
    pentest: flag("trust.pentest.status"),
  } as const;
  const details: Record<string, string | undefined> = {
    soc2: t("soc2Detail"),
  };

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
        <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("assuranceTitle")}</h2>
        <div className="mt-6 space-y-3">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-subtle bg-card p-5 shadow-card"
            >
              <div className="min-w-0 max-w-[520px]">
                <h3 className="font-body text-[15px] font-extrabold text-ink">{row.title}</h3>
                <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{row.body}</p>
              </div>
              <AssuranceChip status={statuses[row.key]} detail={details[row.key]} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function TrustSecurityPage() {
  return (
    <GtmSubPage ns="trustSecurity" path="/trust/security" audience="trust" surface="dark">
      <AssuranceRows />
    </GtmSubPage>
  );
}

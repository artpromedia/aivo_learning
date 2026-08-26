import * as React from "react";
import { getTranslations } from "next-intl/server";
import { AssuranceChip, EvidenceChip, type EvidenceLevel } from "../primitives/StatusChip";
import { Cta } from "../primitives/Cta";
import { assuranceStatuses } from "@/lib/marketing/flags";

/**
 * Homepage section 6 — evidence and trust.
 *
 * Two honesty mechanisms, side by side:
 *
 *  1. Evidence is LABELLED at its real level. A capability we can demonstrate
 *     and a causal result we do not have are not both "proof", so they never
 *     look alike. Causal is present as `planned` rather than omitted — omitting
 *     it invites the reader to assume it exists.
 *
 *  2. Trust statuses come from flags whose defaults are the conservative value
 *     and whose flips require recorded legal sign-off. The section cannot
 *     print a completion badge for any assurance while its flag sits at the
 *     conservative default — which is why this section can be reviewed once
 *     rather than re-audited every release.
 *
 * Claim TEXT is separately governed: anything stronger than the plain status
 * label belongs in @aivo/public-claims-registry and renders via GovernedClaim.
 */

const EVIDENCE_ITEMS: { key: string; level: EvidenceLevel }[] = [
  { key: "capability", level: "capability" },
  { key: "observation", level: "customer_observation" },
  { key: "pilot", level: "pilot_finding" },
  { key: "causal", level: "causal_result" },
];

export async function EvidenceTrustSection() {
  const t = await getTranslations("marketing.home.evidence");
  const tt = await getTranslations("marketing.trust.items");
  const tc = await getTranslations("marketing.cta");
  const assurance = assuranceStatuses();

  const trustRows = [
    { key: "noTraining", status: "contractual" as const },
    { key: "humanAuthority", status: "internally_tested" as const },
    { key: "coppa", status: "contractual" as const },
    { key: "ferpa", status: "contractual" as const },
    { key: "wcag", status: "internally_tested" as const },
    { key: "securityExam", status: assurance.securityExam, detail: t("assuranceDetail") },
    { key: "pentest", status: assurance.pentest },
  ];

  return (
    <section className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-muted">{t("body")}</p>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-6">
          <ul className="flex flex-col gap-2.5">
            {EVIDENCE_ITEMS.map(({ key, level }) => (
              <li
                key={key}
                className="flex items-start gap-3 rounded-2xl border border-subtle bg-surface p-4"
              >
                <span className="mt-0.5">
                  <EvidenceChip level={level} />
                </span>
                <div>
                  <p className="font-body text-sm font-extrabold text-ink">{t(`items.${key}.title`)}</p>
                  <p className="font-body text-[13px] leading-relaxed text-muted">{t(`items.${key}.body`)}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="rounded-panel border border-subtle bg-card p-5 shadow-sm">
            <h3 className="mb-3 font-body text-[15px] font-extrabold text-ink">{t("trustTitle")}</h3>
            <ul className="flex flex-col">
              {trustRows.map((row, i) => (
                <li
                  key={row.key}
                  // flex-wrap: the widest chip (in-progress + expected-quarter
                  // detail) must drop below its label at 320px, not overflow.
                  className={`flex flex-wrap items-center justify-between gap-2.5 py-2.5 ${
                    i < trustRows.length - 1 ? "border-b border-subtle" : ""
                  }`}
                >
                  <span className="font-body text-[13px] font-bold text-ink-2">{tt(row.key)}</span>
                  <AssuranceChip status={row.status} detail={row.detail} />
                </li>
              ))}
            </ul>
            <div className="mt-3.5">
              <Cta href="/trust" variant="tertiary">
                {tc("visitTrustCenter")}
              </Cta>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

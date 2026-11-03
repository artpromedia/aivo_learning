import * as React from "react";
import { getTranslations } from "next-intl/server";
import { AssuranceChip, EvidenceChip, type EvidenceLevel } from "../primitives/StatusChip";
import { Cta } from "../primitives/Cta";
import { assuranceStatuses } from "@/lib/marketing/flags";
import { Eyebrow } from "../primitives/Editorial";

/** Registry-backed evidence and trust summary for the homepage. */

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
    <section data-testid="home-band-proof" className="bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
      <div className="mb-8 max-w-[680px]">
        <Eyebrow>
          {t("eyebrow")}
        </Eyebrow>
        <h2 className="mt-4.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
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
              <div className="min-w-0 break-words hyphens-auto">
                <p className="font-body text-sm font-extrabold text-ink">{t(`items.${key}.title`)}</p>
                <p className="font-body text-sm leading-relaxed text-muted">{t(`items.${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="rounded-panel border border-subtle bg-card p-5 shadow-sm">
          <h3 className="mb-3 font-body text-base font-extrabold text-ink">{t("trustTitle")}</h3>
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
                <span className="font-body text-sm font-bold text-ink-2">{tt(row.key)}</span>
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

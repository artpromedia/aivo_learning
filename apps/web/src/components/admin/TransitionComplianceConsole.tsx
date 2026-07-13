"use client";

import * as React from "react";
import { ClipboardCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { TransitionComplianceRollup } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * IDEA secondary-transition compliance report (/admin/compliance/transition).
 * District/tenant SPP/APR rollup from GET /api/transition/compliance:
 *   Indicator 13 — % of transition-age (16+) IEPs whose plan meets the full
 *                  8-point §300.320(b) checklist.
 *   Indicator 14 — post-school engagement of surveyed leavers (higher ed /
 *                  competitive employment / other engagement).
 * Read-only reporting view; per-learner editing lives on the learner pages
 * backed by /api/transition/:learnerId.
 */
export function TransitionComplianceConsole() {
  const t = useTranslations("admin.transition");
  const tc = useTranslations("common");

  const res = useResult<TransitionComplianceRollup>(() => api.getTransitionCompliance(), []);

  const header = (
    <div className="mb-5">
      <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
        <ClipboardCheck className="size-7 text-primary" aria-hidden />
        {t("title")}
      </h1>
      <p className="max-w-3xl text-sm text-muted-faint">{t("sub")}</p>
    </div>
  );

  if (res.status === "loading") {
    return (
      <div>
        {header}
        <Loading label={tc("states.loading")} />
      </div>
    );
  }
  if (res.status === "error" || !res.data) {
    return (
      <div>
        {header}
        <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }

  const { indicator13, indicator14 } = res.data;

  return (
    <div>
      {header}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Indicator 13 — compliant transition IEPs */}
        <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <h2 className="font-heading text-base font-bold text-ink">{t("i13Title")}</h2>
          <p className="mt-1 text-[13px] text-muted">{t("i13Sub")}</p>
          {indicator13.eligible === 0 ? (
            <div className="mt-4">
              <EmptyState title={t("i13Title")} body={t("i13Empty")} />
            </div>
          ) : (
            <>
              <div className="mt-4 font-heading text-[34px] font-bold text-ink" aria-live="polite">
                {indicator13.pct}
                <span className="text-[20px]">%</span>
              </div>
              <div
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface"
                role="progressbar"
                aria-valuenow={indicator13.pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("i13Title")}
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${indicator13.pct}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                <div className="rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5">
                  <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("i13Eligible")}</dt>
                  <dd className="font-heading text-lg font-bold text-ink tabular-nums">{indicator13.eligible}</dd>
                </div>
                <div className="rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5">
                  <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("i13Compliant")}</dt>
                  <dd className="font-heading text-lg font-bold text-ink tabular-nums">{indicator13.compliant}</dd>
                </div>
              </dl>
            </>
          )}
        </section>

        {/* Indicator 14 — post-school outcomes */}
        <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <h2 className="font-heading text-base font-bold text-ink">{t("i14Title")}</h2>
          <p className="mt-1 text-[13px] text-muted">{t("i14Sub")}</p>
          {indicator14.surveyed === 0 ? (
            <div className="mt-4">
              <EmptyState title={t("i14Title")} body={t("i14Empty")} />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[360px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-subtle text-left text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    <th className="py-2.5 pr-4 font-extrabold">{t("i14Measure")}</th>
                    <th className="py-2.5 pr-4 font-extrabold">{t("i14Count")}</th>
                    <th className="py-2.5 font-extrabold">{t("i14Pct")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-subtle">
                    <td className="py-2.5 pr-4 text-muted-strong">{t("i14Surveyed")}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-strong">{indicator14.surveyed}</td>
                    <td className="py-2.5 tabular-nums text-muted-strong">—</td>
                  </tr>
                  <tr className="border-b border-subtle">
                    <td className="py-2.5 pr-4 text-muted-strong">{t("i14Engaged")}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-strong">{indicator14.engaged}</td>
                    <td className="py-2.5 tabular-nums font-bold text-ink">{indicator14.engagementPct}%</td>
                  </tr>
                  <tr className="border-b border-subtle">
                    <td className="py-2.5 pr-4 text-muted-strong">{t("i14HigherEd")}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-strong">—</td>
                    <td className="py-2.5 tabular-nums font-bold text-ink">{indicator14.higherEdPct}%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted-strong">{t("i14Employed")}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-strong">—</td>
                    <td className="py-2.5 tabular-nums font-bold text-ink">{indicator14.employedPct}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

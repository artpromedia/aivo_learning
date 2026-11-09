"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { TransitionComplianceRollup } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { ADMIN_PANEL, ADMIN_PANEL_TITLE } from "@/components/admin/ui/admin-console-classes";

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
  const th = useTranslations("admin.complianceHub");
  const ts = useTranslations("admin.schoolConsole");
  const locale = useLocale();
  const pct = React.useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }), [locale]);
  const num = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const res = useResult<TransitionComplianceRollup>(() => api.getTransitionCompliance(), []);
  const data = res.status === "success" ? res.data : null;

  const header = (
    <AdminPageHeader
      crumbs={[{ label: th("title"), href: "/admin/compliance" }, { label: t("title") }]}
      crumbsLabel={ts("breadcrumb")}
      title={t("title")}
      lede={t("sub")}
      className="mb-0"
    />
  );

  if (res.status === "error" || (res.status === "success" && !data)) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <AdminUnavailablePanel reason={ts("transition.unavailableReason")} reference={res.status === "error" ? res.error?.ref : undefined} onRetry={res.reload} />
      </div>
    );
  }

  const i13 = data?.indicator13;
  const i14 = data?.indicator14;
  type I14Row = { id: string; measure: string; count: string; pct: string };
  const i14Rows: I14Row[] = i14
    ? [
        { id: "surveyed", measure: t("i14Surveyed"), count: num.format(i14.surveyed), pct: ts("transition.notApplicable") },
        { id: "engaged", measure: t("i14Engaged"), count: num.format(i14.engaged), pct: pct.format(i14.engagementPct / 100) },
        { id: "higherEd", measure: t("i14HigherEd"), count: ts("transition.countNotServed"), pct: pct.format(i14.higherEdPct / 100) },
        { id: "employed", measure: t("i14Employed"), count: ts("transition.countNotServed"), pct: pct.format(i14.employedPct / 100) },
      ]
    : [];
  const i14Columns: AdminGridColumn<I14Row>[] = [
    { key: "measure", label: t("i14Measure"), cell: (r) => r.measure, cardRole: "title" },
    { key: "count", label: t("i14Count"), align: "end", cell: (r) => r.count },
    { key: "pct", label: t("i14Pct"), align: "end", cell: (r) => r.pct },
  ];

  return (
    <div className="flex flex-col gap-4">
      {header}

      <section aria-labelledby="transition-i13" className={ADMIN_PANEL}>
        <h2 id="transition-i13" className={ADMIN_PANEL_TITLE}>{t("i13Title")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("i13Sub")}</p>
        {res.status === "loading" ? (
          <p role="status" className="mt-3 text-sm text-ink-2">{tc("states.loading")}</p>
        ) : i13 && i13.eligible === 0 ? (
          <AdminEmptyPanel className="mt-3" title={t("i13Title")} body={t("i13Empty")} />
        ) : (
          <AdminStatStrip
            sourceId="transition-compliance"
            label={t("i13Title")}
            items={[
              { id: "pct", label: t("i13Title"), value: i13 ? pct.format(i13.pct / 100) : null, tone: i13 && i13.pct < 100 ? "warn" : "ok" },
              { id: "eligible", label: t("i13Eligible"), value: i13 ? num.format(i13.eligible) : null },
              { id: "compliant", label: t("i13Compliant"), value: i13 ? num.format(i13.compliant) : null },
            ]}
          />
        )}
      </section>

      {i14 && i14.surveyed === 0 ? (
        <section aria-labelledby="transition-i14" className={ADMIN_PANEL}>
          <h2 id="transition-i14" className={ADMIN_PANEL_TITLE}>{t("i14Title")}</h2>
          <p className="mt-1 text-sm text-ink-2">{t("i14Sub")}</p>
          <AdminEmptyPanel className="mt-3" title={t("i14Title")} body={t("i14Empty")} />
        </section>
      ) : (
        <AdminDataGrid
          heading={t("i14Title")}
          columns={i14Columns}
          state={res.status === "loading" ? { status: "loading" } : { status: "ready", rows: i14Rows }}
          sourceId="transition-compliance"
          onRetry={res.reload}
          rowName={(r) => r.measure}
          emptyTitle={t("i14Empty")}
          toolbar={<p className="text-sm text-ink-2">{t("i14Sub")}</p>}
        />
      )}
    </div>
  );
}

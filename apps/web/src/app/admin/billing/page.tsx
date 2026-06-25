"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AdminBillingRow } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

export default function AdminBillingPage() {
  const t = useTranslations("admin.billing");
  const tcol = useTranslations("admin.cols");
  const tv = useTranslations("admin");
  const tc = useTranslations("common");
  const rows = useResult(() => api.listAdminBilling(), []);
  const kpiRes = useResult(() => api.getAdminBillingKpis(), []);

  const kpiMeta = [
    { key: "mrr" as const, color: "text-[#4317A6]", subColor: "text-emerald-600" },
    { key: "arr" as const, color: "text-primary", subColor: "text-emerald-600" },
    { key: "retention" as const, color: "text-emerald-600", subColor: "text-muted-faint" },
  ];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {kpiMeta.map((k) => {
          const value = kpiRes.status === "success" ? kpiRes.data![k.key] : kpiRes.status === "loading" ? "…" : "—";
          const sub =
            k.key === "mrr" && kpiRes.status === "success" ? kpiRes.data!.mrrDelta
            : k.key === "arr" && kpiRes.status === "success" ? kpiRes.data!.arrDelta
            : k.key === "retention" && kpiRes.status === "success" ? kpiRes.data!.retentionSub
            : "";
          return (
            <div key={k.key} className="rounded-[18px] border border-default bg-card p-[22px]">
              <div className="text-[13px] font-bold text-muted-strong">{t(`kpi.${k.key}`)}</div>
              <div className={`mt-1 font-heading text-[30px] font-bold ${k.color}`}>{value}</div>
              <div className={`text-[12px] font-bold ${k.subColor}`}>{sub}</div>
            </div>
          );
        })}
      </div>

      {rows.status === "loading" && <Loading label={tc("states.loading")} />}
      {rows.status === "error" && <ErrorState title={t("errorTitle")} onRetry={rows.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />}
      {rows.status === "success" && rows.data!.length === 0 && <EmptyState title={tv("empty")} variant="compact" />}
      {rows.status === "success" && rows.data!.length > 0 && (
        <div className="overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{tcol("tenant")}</span><span>{tcol("plan")}</span><span>{tcol("mrr")}</span><span>{tcol("renewal")}</span>
          </div>
          {rows.data!.map((b: AdminBillingRow) => (
            <div key={b.id} className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
              <span className="text-[13.5px] font-extrabold text-ink">{b.name}</span>
              <span><span className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11.5px] font-bold text-muted-strong">{b.plan}</span></span>
              <span className="text-[13.5px] font-bold text-ink">{b.mrr}</span>
              <span className="text-[13px] text-muted-strong">{b.renewal}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

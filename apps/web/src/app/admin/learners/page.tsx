"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AdminLearnerRow } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const KPI = [
  { key: "total", value: "1,584", color: "text-[#4317A6]" },
  { key: "iep", value: "389", color: "text-primary" },
  { key: "mastery", value: "74%", color: "text-emerald-600" },
  { key: "active", value: "1,043", color: "text-sky-500" },
] as const;

export default function AdminLearnersPage() {
  const t = useTranslations("admin.learners");
  const tcol = useTranslations("admin.cols");
  const tv = useTranslations("admin");
  const tc = useTranslations("common");
  const learners = useResult(() => api.listAdminLearners(), []);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {KPI.map((k) => (
          <div key={k.key} className="rounded-[18px] border border-default bg-card p-5">
            <div className="text-[13px] font-bold text-muted-strong">{t(`kpi.${k.key}`)}</div>
            <div className={`mt-1 font-heading text-[28px] font-bold ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {learners.status === "loading" && <Loading label={tc("states.loading")} />}
      {learners.status === "error" && <ErrorState title={t("errorTitle")} onRetry={learners.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />}
      {learners.status === "success" && learners.data!.length === 0 && <EmptyState title={tv("empty")} variant="compact" />}
      {learners.status === "success" && learners.data!.length > 0 && (
        <div className="overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="grid grid-cols-[2fr_1.5fr_1fr_1fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{tcol("learners")}</span><span>{tcol("tenant")}</span><span>{tcol("level")}</span><span>{tcol("mastery")}</span>
          </div>
          {learners.data!.map((l: AdminLearnerRow) => (
            <div key={l.id} className="grid grid-cols-[2fr_1.5fr_1fr_1fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
              <div className="flex items-center gap-3">
                <span className="grid size-[34px] shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white" style={{ background: l.avatarColor }}>{l.initials}</span>
                <span className="text-[13.5px] font-extrabold text-ink">{l.name}</span>
              </div>
              <span className="text-[13px] text-muted-strong">{l.tenant}</span>
              <span><span className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11.5px] font-bold text-primary-dark">{t("levelLabel", { n: l.level })}</span></span>
              <span className="text-[13.5px] font-extrabold text-emerald-600">{l.mastery}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

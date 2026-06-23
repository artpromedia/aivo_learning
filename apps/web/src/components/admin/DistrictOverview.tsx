"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import type { AdminTenant } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { AdminAccountMenu } from "./AdminAccountMenu";

const KPI_COLOR = ["text-teal-600", "text-teal-600", "text-amber-600", "text-indigo-500", "text-sky-600"];

export function DistrictOverview() {
  const t = useTranslations("admin.district");
  const ts = useTranslations("admin.status");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const tenants = useResult(() => api.listTenants(), []);

  const kpiKeys = ["schools", "learners", "pilots", "setup", "compliance"] as const;
  const kpiValues: Record<string, string> = { schools: "24", learners: "8,900", pilots: "3", setup: "80%", compliance: "96%" };
  const steps = t.raw("steps") as { title: string; desc: string; detail: string; done: boolean }[];
  const activity = t.raw("activity") as { emoji: string; text: string; time: string }[];
  const schools = (tenants.data ?? []).filter((x: AdminTenant) => x.type === "School");

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal-600">{t("scopeName")}</div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
          <div className="text-sm text-muted-faint">{t("sub")}</div>
        </div>
        <AdminAccountMenu defaultWorkspace={t("scopeName")} />
      </div>

      <div className="mb-5 grid gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {kpiKeys.map((k, i) => (
          <div key={k} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{t(`kpi.${k}`)}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{kpiValues[k]}</div>
            <div className="text-[11.5px] font-bold text-emerald-600">{t(`kpiDelta.${k}`)}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* setup progress */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-heading text-base font-bold text-ink">{t("setupTitle")}</div>
            <span className="text-[13px] font-bold text-muted">{t("setupCount")}</span>
          </div>
          <p className="mb-3 text-[13px] text-muted">{t("setupSub")}</p>
          <div className="mb-4 h-2 overflow-hidden rounded-full bg-[#F1ECE2]"><div className="h-full rounded-full bg-teal-500" style={{ width: "80%" }} /></div>
          <div className="flex flex-col gap-2.5">
            {steps.map((s) => (
              <div key={s.title} className="flex items-center gap-3">
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", s.done ? "bg-emerald-100" : "bg-slate-100")}>
                  {s.done ? <Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden /> : <span className="size-2 rounded-full bg-slate-300" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-extrabold text-ink">{s.title}</div>
                  <div className="text-xs text-muted-faint">{s.desc}</div>
                </div>
                <span className="text-xs font-bold text-muted-strong">{s.detail}</span>
              </div>
            ))}
          </div>
        </div>

        {/* recent activity */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("activityTitle")}</div>
          <div className="flex flex-col gap-2.5">
            {activity.map((a) => (
              <div key={a.text} className="flex items-start gap-3 border-b border-subtle py-2.5 last:border-0">
                <span className="text-lg">{a.emoji}</span>
                <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-ink">{a.text}</div><div className="text-xs text-muted-faint">{a.time}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* schools table */}
      <div className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("schoolsTitle")}</div>
        {tenants.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {tenants.status === "error" && <ErrorState onRetry={tenants.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />}
        {tenants.status === "success" && (
          <>
            <div className="grid grid-cols-[2fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{tcol("school")}</span><span>{tcol("learners")}</span><span>{tcol("status")}</span>
            </div>
            {schools.map((s) => (
              <div key={s.id} className="grid grid-cols-[2fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0">
                <span className="text-[13.5px] font-extrabold text-ink">{s.name}</span>
                <span className="text-[13px] font-bold text-ink">{s.learners}</span>
                <span className={cn("text-[12px] font-extrabold", s.status === "live" ? "text-emerald-600" : "text-amber-600")}>{ts(s.status)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

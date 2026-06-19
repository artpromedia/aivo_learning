"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const KPI_COLOR = ["text-primary", "text-teal-600", "text-sky-500", "text-amber-600"];
const CLASS_STATUS: Record<string, string> = {
  onTrack: "bg-emerald-50 text-emerald-600",
  atRisk: "bg-amber-50 text-amber-700",
  needsSupport: "bg-red-50 text-error",
};

export function SchoolOverview() {
  const t = useTranslations("admin.school");
  const tcol = useTranslations("admin.cols");

  const kpiKeys = ["learners", "classes", "completion", "iep"] as const;
  const kpiValues: Record<string, string> = { learners: "1,240", classes: "52", completion: "78%", iep: "142" };
  const support = t.raw("support") as { label: string; count: string; color: string; pct: number }[];
  const classes = t.raw("classes") as { name: string; teacher: string; learners: string; mastery: string; iep: string; status: string }[];

  return (
    <div>
      <div className="mb-5">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-primary">{t("scopeName")}</div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <div className="text-sm text-muted-faint">{t("sub")}</div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpiKeys.map((k, i) => (
          <div key={k} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{t(`kpi.${k}`)}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{kpiValues[k]}</div>
            <div className="text-[11.5px] font-bold text-muted-faint">{t(`kpiDelta.${k}`)}</div>
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{t("supportTitle")}</div>
          <p className="mb-3.5 text-[13px] text-muted-faint">{t("supportSub")}</p>
          <div className="flex flex-col gap-3.5">
            {support.map((s) => (
              <div key={s.label}>
                <div className="mb-1 flex justify-between text-[13px]"><span className="font-bold text-ink">{s.label}</span><span className="font-extrabold" style={{ color: s.color }}>{s.count}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE2]"><div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: s.color }} /></div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("classesTitle")}</div>
          <div className="grid grid-cols-[1.4fr_1fr_0.7fr] gap-2 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{tcol("classCol")}</span><span>{tcol("teacher")}</span><span>{tcol("status")}</span>
          </div>
          {classes.map((c) => (
            <div key={c.name} className="grid grid-cols-[1.4fr_1fr_0.7fr] items-center gap-2 border-b border-subtle py-2.5 last:border-0">
              <div><div className="text-[13px] font-extrabold text-ink">{c.name}</div><div className="text-[11px] text-muted-faint">{c.learners} · {c.mastery}</div></div>
              <span className="truncate text-[12.5px] text-muted-strong">{c.teacher}</span>
              <span className={cn("justify-self-start rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", CLASS_STATUS[c.status])}>{t(`classStatus.${c.status}`)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

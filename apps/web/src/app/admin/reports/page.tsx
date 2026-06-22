"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { FileBarChart } from "lucide-react";
import * as api from "@/lib/api";
import { useToast } from "@/components/primitives/Toast";

export default function AdminReportsPage() {
  const t = useTranslations("admin.reports");
  const tcol = useTranslations("admin.cols");
  const tv = useTranslations("admin");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const rows = t.raw("rows") as { name: string; scope: string; updated: string }[];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
          <p className="text-sm text-muted-faint">{t("sub")}</p>
        </div>
        <button type="button" onClick={() => api.requestReport("all", "summary").then(() => toast(t("run")))} className="rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("run")}</button>
      </div>

      <div className="overflow-hidden rounded-[18px] border border-default bg-card">
        <div className="grid grid-cols-[2fr_1.4fr_1fr_0.6fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          <span>{tcol("report")}</span><span>{tcol("scope")}</span><span>{tcol("updated")}</span><span />
        </div>
        {rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[2fr_1.4fr_1fr_0.6fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary/10"><FileBarChart className="size-[18px] text-primary" aria-hidden /></span>
              <span className="text-[13.5px] font-extrabold text-ink">{r.name}</span>
            </div>
            <span className="text-[13px] text-muted-strong">{r.scope}</span>
            <span className="text-[13px] text-muted-faint">{r.updated}</span>
            <button type="button" onClick={() => api.exportData(r.name).then((r2) => { if (r2.status === "success" && r2.data?.url) window.open(r2.data.url, "_blank", "noopener"); else toast(tc("states.downloadToast")); })} className="justify-self-end rounded-[9px] border border-default bg-card px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tv("view")}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

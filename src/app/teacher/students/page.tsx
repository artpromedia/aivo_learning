"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const TEACHER_ID = "ms-johnson";

function masteryColor(pct: number) {
  if (pct >= 80) return "#10B981";
  if (pct >= 65) return "#0EA5E9";
  return "#D97706";
}

export default function TeacherStudentsPage() {
  const t = useTranslations("teacher.students");
  const tc = useTranslations("common");
  const students = useResult(() => api.listStudentsForTeacher(TEACHER_ID), []);
  const rows = students.data ?? [];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { count: rows.length || 24 })}</p>

      <div className="mt-4">
        {students.status === "loading" && <Loading label={tc("states.loading")} />}
        {students.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={students.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
        )}
        {students.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} body={t("emptyBody")} variant="compact" />}
        {students.status === "success" && rows.length > 0 && (
          <div className="overflow-hidden rounded-[18px] border border-default bg-card">
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("colStudent")}</span><span>{t("colIep")}</span><span>{t("colMastery")}</span><span>{t("colActive")}</span><span />
            </div>
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: r.avatarColor }}>{r.initials}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">{r.name}</div>
                    <div className="text-xs text-muted">{r.focus}</div>
                  </div>
                </div>
                <span>
                  {r.hasIep
                    ? <span className="rounded-pill bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold text-primary-dark">{t("iepYes")}</span>
                    : <span className="text-[13px] text-muted-faint">{t("iepNo")}</span>}
                </span>
                <span className="text-[13.5px] font-extrabold" style={{ color: masteryColor(r.masteryPct) }}>{r.masteryPct}%</span>
                <span className="text-[12.5px] text-muted">{r.lastActive}</span>
                <button type="button" className="justify-self-start rounded-[9px] border border-subtle bg-card px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("open")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

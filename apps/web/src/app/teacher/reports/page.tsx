"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { FileBarChart } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { downloadPdf } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { kpiLabel } from "@/lib/kpi-i18n";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const KPI_COLOR = ["text-teal-600", "text-primary", "text-sky-500", "text-amber-600"];

export default function TeacherReportsPage() {
  const t = useTranslations("teacher.reports");
  const tc = useTranslations("common");
  const tr = useTranslations("teacher.reportPdf");
  const { toast } = useToast();
  const kpis = useResult(() => api.getTeacherReportKpis(), []);
  const reports = useResult(() => api.listTeacherReports(), []);

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.status === "success" && kpis.data!.map((k, i) => (
          <div key={k.label} className="rounded-[16px] border border-default bg-card p-4">
            <div className="text-xs font-extrabold text-muted">{kpiLabel(t, k.label)}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i % 4])}>{k.value}</div>
            {k.delta && <div className="text-[11.5px] font-bold text-emerald-500">{k.delta}</div>}
          </div>
        ))}
      </div>

      <div className="mt-5">
        {reports.status === "loading" && <Loading label={tc("states.loading")} />}
        {reports.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={reports.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {reports.status === "success" && (reports.data?.length ?? 0) > 0 && (
          <div className="flex flex-col gap-2.5">
            {reports.data!.map((r) => (
              <div key={r.id} className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-4">
                <span className="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-teal-50">
                  <FileBarChart className="size-5 text-teal-600" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-extrabold text-ink">{r.title}</div>
                  <div className="text-[12.5px] text-muted">{t(`reportDesc.${r.type}`)}</div>
                </div>
                <div className="hidden text-[12.5px] font-bold text-muted-strong sm:block">{formatDate(r.generatedAt)}</div>
                <button
                  type="button"
                  onClick={async () => {
                    // Pull the real report content (mastery + per-goal IEP progress) and render
                    // it into the PDF, instead of synthesising title/date strings.
                    const res = await api.getTeacherReportData(r.learnerId);
                    if (res.status !== "success" || !res.data) {
                      toast(tc("validation.saveFailed"), { tone: "error" });
                      return;
                    }
                    const d = res.data;
                    // GL-F09: this document is printed and filed about a
                    // child. An unmeasured learner must not read "Overall
                    // mastery: 0%" (or "null%") — the line states what the
                    // figure rests on, or that nothing has been measured.
                    const masteryLine = () => {
                      if (d.masteryPct === null) return tr("masteryUnmeasured");
                      const obs = d.mastery?.observationCount;
                      const base = tr("masteryOverall", { pct: d.masteryPct });
                      const suffix = obs ? ` (${tr("masteryObservations", { count: obs })})` : "";
                      const stale =
                        d.mastery?.status === "stale" && d.mastery.ageDays != null
                          ? ` — ${tr("masteryStale", { days: d.mastery.ageDays })}`
                          : "";
                      return `${base}${suffix}${stale}`;
                    };
                    const lines = [
                      `Student: ${d.learnerName}`,
                      d.gradeLevel ? `Grade: ${d.gradeLevel}` : "",
                      masteryLine(),
                      `Generated: ${formatDate(d.generatedAt)}`,
                      "",
                      d.goals.length > 0 ? "IEP goals:" : "No IEP goals on file.",
                      // An unrecorded goal progress is unknown, not 0% toward
                      // a legally binding objective.
                      ...d.goals.map((g) =>
                        g.progress === null
                          ? `- [${g.domain}] ${g.goal} - ${tr("goalProgressUnrecorded")} (${g.status})`
                          : `- [${g.domain}] ${g.goal} - ${g.progress}% (${g.status})`,
                      ),
                    ].filter(Boolean);
                    downloadPdf(`${r.title.replace(/\s+/g, "-").toLowerCase()}.pdf`, r.title, lines);
                    toast(tc("states.downloadToast"));
                  }}
                  className="shrink-0 rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-teal-600 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >{t("view")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

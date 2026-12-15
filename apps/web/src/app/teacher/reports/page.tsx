"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { FileBarChart } from "lucide-react";
import * as api from "@/lib/api";
import { TeacherReadFailure, useTeacherList } from "@/components/teacher/TeacherListRead";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { downloadPdf } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { kpiLabel } from "@/lib/kpi-i18n";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherStat, TeacherStatePanel, TeacherSkeleton, TEACHER_ROW, TEACHER_SECONDARY_BUTTON } from "@/components/teacher/ui/TeacherPage";

export default function TeacherReportsPage() {
  const t = useTranslations("teacher.reports");
  const tc = useTranslations("common");
  const tr = useTranslations("teacher.reportPdf");
  const { toast } = useToast();
  const labels = useTranslations("teacher.reads");
  const state = useTranslations("states.data");
  const kpis = useTeacherList(() => api.getTeacherReportKpis());
  const reports = useTeacherList(() => api.listTeacherReports());

  return (
    <TeacherPage>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      <section aria-label={labels("reportSummary")}>
        {kpis.loading && <TeacherSkeleton label={tc("states.loading")} rows={1} />}
        {kpis.failed && <TeacherReadFailure title={labels("reportSummary")} read={kpis} />}
        {kpis.rows?.length === 0 && <TeacherStatePanel kind="empty" title={tc("states.empty")} />}
        {kpis.rows && kpis.rows.length > 0 && (
          <div className="grid grid-cols-1 gap-3 min-[375px]:grid-cols-2 min-[834px]:grid-cols-4">
            {kpis.rows.map((k) => (
              <TeacherStat key={k.label} label={kpiLabel(t, k.label)} value={k.value ?? state("unavailable")} hint={k.delta} />
            ))}
          </div>
        )}
      </section>

      <TeacherSection aria-label={t("title")}>
        {reports.loading && <TeacherSkeleton label={tc("states.loading")} />}
        {reports.failed && <TeacherReadFailure title={t("errorTitle")} read={reports} />}
        {reports.rows?.length === 0 && <TeacherStatePanel kind="empty" title={t("empty")} />}
        {reports.rows && reports.rows.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {reports.rows.map((r) => (
              <div key={r.id} className={cn(TEACHER_ROW, "flex flex-wrap items-center gap-3")}>
                <span className="hidden size-10 shrink-0 place-items-center rounded-md bg-surface min-[834px]:grid">
                  <FileBarChart className="size-5 text-ink-2" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="text-sm font-bold text-ink">{r.title}</div>
                  <div className="text-xs text-ink-2">{t(`reportDesc.${r.type}`)}</div>
                </div>
                <div className="text-xs font-bold text-ink-2">{formatDate(r.generatedAt)}</div>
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
                    const goalsList = Array.isArray(d.goals) ? d.goals : [];
                    const goalsWithheld = Array.isArray((d as { withheld?: string[] }).withheld) &&
                      (d as { withheld?: string[] }).withheld!.includes("iepGoals");
                    const lines = [
                      `Student: ${d.learnerName}`,
                      d.gradeLevel ? `Grade: ${d.gradeLevel}` : "",
                      masteryLine(),
                      `Data as of: ${formatDate(d.generatedAt)}`,
                      "",
                      goalsWithheld
                        ? "IEP goals: withheld under current role authorization."
                        : goalsList.length > 0
                          ? "IEP goals:"
                          : "No IEP goals on file.",
                      // An unrecorded goal progress is unknown, not 0% toward
                      // a legally binding objective.
                      ...goalsList.map((g) =>
                        g.progress === null
                          ? `- [${g.domain}] ${g.goal} - ${tr("goalProgressUnrecorded")} (${g.status})`
                          : `- [${g.domain}] ${g.goal} - ${g.progress}% (${g.status})`,
                      ),
                    ].filter(Boolean);
                    downloadPdf(`${r.title.replace(/\s+/g, "-").toLowerCase()}.pdf`, r.title, lines);
                    toast(tc("states.downloadToast"));
                  }}
                  className={TEACHER_SECONDARY_BUTTON}
                >{t("view")}</button>
              </div>
            ))}
          </div>
        )}
      </TeacherSection>
    </TeacherPage>
  );
}

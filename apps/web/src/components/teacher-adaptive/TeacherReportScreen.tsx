"use client";
/**
 * TEACHER-REPORTS-07 core — the activity ≠ mastery ≠ memory table
 * (design_handoff_aivo_day_one_intelligence). Copy-deck contract: "'Unknown'
 * stays unknown — never rendered as zero." A dimension without evidence
 * renders an explicit Unknown chip (slate tone) with an explanation, never a
 * fabricated 0. Wide table scrolls inside its own container.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import type { TeacherReportVM } from "@/server/services/adaptive-teacher/types";
import { fetchTeacherReport } from "./api";

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function UnknownCell({ label, detail }: { label: string; detail: string }) {
  return (
    <span title={detail}>
      <StateChip tone="unknown">{label}</StateChip>
    </span>
  );
}

export function TeacherReportScreen() {
  const t = useTranslations("teacherAdaptive.report");
  const [envelope, setEnvelope] = useState<SourceEnvelope<TeacherReportVM> | null>(null);

  const load = useCallback(() => {
    setEnvelope(null);
    void fetchTeacherReport().then(setEnvelope);
  }, []);
  useEffect(load, [load]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-black text-slate-900">{t("title")}</h1>
        <a
          href="/staff/teacher/adaptive"
          className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-[13px] font-extrabold text-slate-700 hover:bg-slate-50"
        >
          {t("backToOverview")}
        </a>
      </div>
      <p className="mb-5 text-[13px] font-semibold text-slate-500">{t("subtitle")}</p>

      {!envelope ? (
        <p className="py-10 text-center text-[14px] font-bold text-slate-500" role="status">
          {t("loading")}
        </p>
      ) : !envelope.data || envelope.state === "unavailable" ? (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="text-[15px] font-extrabold text-amber-800">{t("unavailable.title")}</p>
          <p className="mt-1 text-[13px] font-semibold text-amber-700">{t("unavailable.body")}</p>
        </div>
      ) : envelope.data.rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-[16px] font-extrabold text-slate-800">{t("empty.title")}</p>
          <p className="mt-1 text-[13px] font-semibold text-slate-500">{t("empty.body")}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[12px] font-black uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-4 py-3">{t("columns.learner")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.activity")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.immediate")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.retention")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.freshness")}</th>
              </tr>
            </thead>
            <tbody>
              {envelope.data.rows.map((row) => (
                <tr key={row.learnerRef.id} className="border-b border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <a
                      href={"/learners/" + encodeURIComponent(row.learnerRef.id) + "/progress"}
                      className="font-extrabold text-slate-900 underline-offset-2 hover:underline"
                    >
                      {row.learnerRef.name}
                    </a>
                    <div className="text-[12px] font-bold text-slate-400">
                      {t("grade", { grade: row.learnerRef.grade })}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {row.activity.state === "known" ? (
                      <>
                        <div>{t("activity.sessions", { count: row.activity.sessionsCompleted ?? 0 })}</div>
                        {row.activity.lastCompletedAt ? (
                          <div className="text-[12px] font-bold text-slate-400">
                            {t("activity.last", { date: formatDay(row.activity.lastCompletedAt) })}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <UnknownCell label={t("unknown")} detail={t("unknownDetail")} />
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {row.immediate.state === "known" ? (
                      <>
                        <div>{t("immediate.lessons", { count: row.immediate.lessonsWithOutcome ?? 0 })}</div>
                        <div className="text-[12px] font-bold text-slate-400">
                          {t("immediate.stars", { count: row.immediate.starsEarned ?? 0 })}
                        </div>
                        {row.immediate.independentSolo != null || row.immediate.independentSupported != null ? (
                          <div className="text-[12px] font-bold text-slate-400">
                            {t("immediate.independent", {
                              solo: row.immediate.independentSolo ?? 0,
                              supported: row.immediate.independentSupported ?? 0,
                            })}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <UnknownCell label={t("unknown")} detail={t("unknownDetail")} />
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {row.retention.state === "known" ? (
                      <div className="flex flex-wrap gap-1.5">
                        <StateChip tone="positive">
                          {t("retention.remembered", { count: row.retention.remembered ?? 0 })}
                        </StateChip>
                        <StateChip tone="early">
                          {t("retention.almost", { count: row.retention.almost ?? 0 })}
                        </StateChip>
                        <StateChip tone="checking">
                          {t("retention.restored", { count: row.retention.restored ?? 0 })}
                        </StateChip>
                        {row.retention.dueNow > 0 ? (
                          <StateChip tone="supported">
                            {t("retention.dueNow", { count: row.retention.dueNow })}
                          </StateChip>
                        ) : null}
                      </div>
                    ) : (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <UnknownCell label={t("unknown")} detail={t("unknownDetail")} />
                        {row.retention.dueNow > 0 ? (
                          <StateChip tone="supported">
                            {t("retention.dueNow", { count: row.retention.dueNow })}
                          </StateChip>
                        ) : null}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-500">
                    {row.freshestAt ? formatDay(row.freshestAt) : t("noFreshness")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

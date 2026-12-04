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
import {
  STAFF_LINK,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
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
    <StaffPage>
      <StaffPageHeader title={t("title")} purpose={t("subtitle")} back={{ href: "/staff/teacher/adaptive", label: t("backToOverview") }} />

      {!envelope ? (
        <StaffStateBlock kind="loading" title={t("loading")} />
      ) : !envelope.data || envelope.state === "unavailable" ? (
        <StaffStateBlock kind="unavailable" title={t("unavailable.title")} body={t("unavailable.body")} />
      ) : envelope.data.rows.length === 0 ? (
        <StaffStateBlock kind="empty" title={t("empty.title")} body={t("empty.body")} />
      ) : (
        <StaffSection bodyClassName="min-w-0 p-0">
        <div role="region" aria-label={t("title")} tabIndex={0} className="min-w-0 overflow-x-auto rounded-card border border-default bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-subtle text-xs font-bold text-muted-strong">
                <th scope="col" className="px-4 py-3">{t("columns.learner")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.activity")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.immediate")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.retention")}</th>
                <th scope="col" className="px-4 py-3">{t("columns.freshness")}</th>
              </tr>
            </thead>
            <tbody>
              {envelope.data.rows.map((row) => (
                <tr key={row.learnerRef.id} className="border-b border-subtle align-top">
                  <td className="px-4 py-3">
                    <a
                      href={`/teacher/students/${encodeURIComponent(row.learnerRef.id)}/adaptive`}
                      className={STAFF_LINK}
                    >
                      {row.learnerRef.name}
                    </a>
                    <div className="text-xs font-bold text-muted-strong">
                      {t("grade", { grade: row.learnerRef.grade })}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink-2">
                    {row.activity.state === "known" ? (
                      <>
                        <div>{t("activity.sessions", { count: row.activity.sessionsCompleted ?? 0 })}</div>
                        {row.activity.lastCompletedAt ? (
                          <div className="text-xs font-bold text-muted-strong">
                            {t("activity.last", { date: formatDay(row.activity.lastCompletedAt) })}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <UnknownCell label={t("unknown")} detail={t("unknownDetail")} />
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink-2">
                    {row.immediate.state === "known" ? (
                      <>
                        <div>{t("immediate.lessons", { count: row.immediate.lessonsWithOutcome ?? 0 })}</div>
                        <div className="text-xs font-bold text-muted-strong">
                          {t("immediate.stars", { count: row.immediate.starsEarned ?? 0 })}
                        </div>
                        {row.immediate.independentSolo != null || row.immediate.independentSupported != null ? (
                          <div className="text-xs font-bold text-muted-strong">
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
                  <td className="px-4 py-3 font-semibold text-ink-2">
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
                  <td className="px-4 py-3 font-bold text-muted-strong">
                    {row.freshestAt ? formatDay(row.freshestAt) : t("noFreshness")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </StaffSection>
      )}
    </StaffPage>
  );
}

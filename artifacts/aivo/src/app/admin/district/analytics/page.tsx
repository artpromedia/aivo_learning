"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { EngagementOutcomesPanel } from "@/components/admin/engagement/EngagementOutcomesPanel";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { statValue } from "@/lib/admin-dashboard/grid-state";

const fmt = (n: number) => n.toLocaleString();
const LEVEL_COLORS = ["#7C3AED", "#0EA5E9", "#F59E0B", "#10B981", "#EF4444"];

/** Mastery band → bar color: ≥70 strong, ≥40 developing, else needs support. */
const masteryColor = (pct: number) => (pct >= 70 ? "#10B981" : pct >= 40 ? "#F59E0B" : "#EF4444");

const levelLabel = (l: string | null) =>
  l ? l.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

function fmtDuration(sec: number): string {
  if (sec <= 0) return "0s";
  return sec < 60 ? `${sec}s` : `${Math.round(sec / 60)}m`;
}

/**
 * District analytics — real, tenant-scoped engagement (GET /api/district/
 * analytics/engagement) + functioning-level cohorts (GET .../cohorts).
 */
export default function DistrictAnalyticsPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const tm = useTranslations("measurement");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const eng = useResult(() => api.getDistrictEngagement(), []);
  const coh = useResult(() => api.getDistrictCohorts(), []);
  const mas = useResult(() => api.getDistrictMastery(), []);

  const e = eng.status === "success" ? eng.data : undefined;
  const c = coh.status === "success" ? coh.data : undefined;
  const m = mas.status === "success" ? mas.data : undefined;

  const activeLearners = e ? statValue(e.activeLearners, numberFormat) : null;
  const totalLearners = e ? statValue(e.totalLearners, numberFormat) : null;
  const completionRate = e ? statValue(e.completionRate, numberFormat) : null;
  const averageSession = e && Number.isFinite(e.avgSessionDuration) ? fmtDuration(e.avgSessionDuration) : null;

  return (
    <div>
      <AdminPageHeader
        title={t("analyticsTitle")}
        description={`${t("analyticsSub")} · ${t("last30d")}`}
        actions={
          <Link
            href="/admin/district/measurement"
            className="inline-flex min-h-11 items-center rounded-xl border border-default bg-card px-4 text-sm font-bold text-primary hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {tm("districtTitle")}
          </Link>
        }
      />

      {/* engagement KPIs */}
      {eng.status === "loading" && <Loading label={tc("states.loading")} />}
      {eng.status === "error" && <AdminUnavailablePanel onRetry={eng.reload} />}
      <AdminStatStrip
        sourceId="district-engagement"
        items={[
          {
            id: "activeLearners",
            label: t("activeLearners"),
            value: activeLearners !== null && totalLearners !== null ? `${activeLearners} / ${totalLearners}` : null,
          },
          { id: "completionRate", label: t("completionRate"), value: completionRate === null ? null : `${completionRate}%` },
          { id: "averageSession", label: t("avgSession"), value: averageSession },
        ]}
      />

      <EngagementOutcomesPanel />

      {/* functioning-level cohorts */}
      <div className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("functioningLevels")}</div>
        {coh.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {coh.status === "error" && (
          <ErrorState
            onRetry={coh.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {c &&
          (c.cohorts.length === 0 ? (
            <EmptyState title={t("functioningLevels")} body={t("noneRecorded")} />
          ) : (
            <div className="flex flex-col gap-3.5">
              {c.cohorts.map((row, i) => {
                const color = LEVEL_COLORS[i % LEVEL_COLORS.length];
                return (
                  <div key={row.level ?? `lvl-${i}`}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-bold text-ink">{levelLabel(row.level)}</span>
                      <span className="font-extrabold" style={{ color }}>
                        {fmt(row.count)} · {row.pct}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-chip bg-[#F1ECE2]">
                      <div className="h-full rounded-chip" style={{ width: `${row.pct}%`, background: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
      </div>

      {/* mastery roll-up — real, by subject / grade / school */}
      <div className="mt-5 rounded-lg border border-default bg-card p-5 ">
        <div className="font-heading text-base font-bold text-ink">{t("masteryTitle")}</div>
        {m && <p className="mb-3.5 mt-0.5 text-sm text-muted">{t("masterySub", { days: m.windowDays })}</p>}
        {mas.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {mas.status === "error" && (
          <ErrorState
            onRetry={mas.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {m &&
          (m.totalSessions === 0 ? (
            <EmptyState title={t("masteryTitle")} body={t("noMastery")} />
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              <MasteryGroup
                title={t("bySubject")}
                sessionsLabel={t("sessionsLabel")}
                rows={m.bySubject.map((r) => ({ label: levelLabel(r.subject), mastery: r.mastery, sessions: r.sessions }))}
              />
              <MasteryGroup
                title={t("byGrade")}
                sessionsLabel={t("sessionsLabel")}
                rows={m.byGrade.map((r) => ({ label: r.grade, mastery: r.mastery, sessions: r.sessions }))}
              />
              <MasteryGroup
                title={t("bySchool")}
                sessionsLabel={t("sessionsLabel")}
                rows={m.bySchool.map((r) => ({ label: r.schoolName, mastery: r.mastery, sessions: r.sessions }))}
              />
            </div>
          ))}
      </div>
    </div>
  );
}

function MasteryGroup({
  title,
  rows,
  sessionsLabel,
}: {
  title: string;
  rows: Array<{ label: string; mastery: number; sessions: number }>;
  sessionsLabel: string;
}) {
  return (
    <div>
      <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">{title}</div>
      {rows.length === 0 ? (
        <div className="text-sm text-muted-faint">—</div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => {
            const color = masteryColor(r.mastery);
            return (
              <div key={r.label}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-bold text-ink">{r.label}</span>
                  <span className="shrink-0 font-extrabold" style={{ color }}>
                    {r.mastery}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-chip bg-[#F1ECE2]">
                  <div className="h-full rounded-chip" style={{ width: `${r.mastery}%`, background: color }} />
                </div>
                <div className="mt-0.5 text-xs text-muted-faint">
                  {fmt(r.sessions)} {sessionsLabel}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

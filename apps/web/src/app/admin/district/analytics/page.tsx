"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { EngagementOutcomesPanel } from "@/components/admin/engagement/EngagementOutcomesPanel";

const fmt = (n: number) => n.toLocaleString();
const KPI_COLOR = ["text-teal-600", "text-amber-600", "text-sky-600"];
const LEVEL_COLORS = ["#7C3AED", "#0EA5E9", "#F59E0B", "#10B981", "#EF4444"];

/** Mastery band → bar color: ≥70 strong, ≥40 developing, else needs support. */
const masteryColor = (pct: number) => (pct >= 70 ? "#10B981" : pct >= 40 ? "#F59E0B" : "#EF4444");

const levelLabel = (l: string | null) =>
  l ? l.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return "—";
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
  const eng = useResult(() => api.getDistrictEngagement(), []);
  const coh = useResult(() => api.getDistrictCohorts(), []);
  const mas = useResult(() => api.getDistrictMastery(), []);

  const e = eng.status === "success" ? eng.data : undefined;
  const c = coh.status === "success" ? coh.data : undefined;
  const m = mas.status === "success" ? mas.data : undefined;

  const kpis = e
    ? [
        { label: t("activeLearners"), value: `${fmt(e.activeLearners)} / ${fmt(e.totalLearners)}` },
        { label: t("completionRate"), value: `${e.completionRate}%` },
        { label: t("avgSession"), value: fmtDuration(e.avgSessionDuration) },
      ]
    : [];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("analyticsTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">
        {t("analyticsSub")} · {t("last30d")}
      </p>
      <Link
        href="/admin/district/measurement"
        className="mb-5 inline-flex min-h-11 items-center rounded-xl border border-default bg-card px-4 text-sm font-bold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {tm("districtTitle")}
      </Link>

      {/* engagement KPIs */}
      {eng.status === "loading" && <Loading label={tc("states.loading")} />}
      {eng.status === "error" && (
        <ErrorState
          onRetry={eng.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      )}
      {e && (
        <div className="mb-5 grid gap-3.5 sm:grid-cols-3">
          {kpis.map((k, i) => (
            <div key={k.label} className="rounded-[16px] border border-default bg-card p-[18px]">
              <div className="text-xs font-extrabold text-muted">{k.label}</div>
              <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{k.value}</div>
            </div>
          ))}
        </div>
      )}

      <EngagementOutcomesPanel />

      {/* functioning-level cohorts */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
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
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="font-bold text-ink">{levelLabel(row.level)}</span>
                      <span className="font-extrabold" style={{ color }}>
                        {fmt(row.count)} · {row.pct}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE2]">
                      <div className="h-full rounded-full" style={{ width: `${row.pct}%`, background: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
      </div>

      {/* mastery roll-up — real, by subject / grade / school */}
      <div className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="font-heading text-base font-bold text-ink">{t("masteryTitle")}</div>
        {m && <p className="mb-3.5 mt-0.5 text-[13px] text-muted">{t("masterySub", { days: m.windowDays })}</p>}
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
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{title}</div>
      {rows.length === 0 ? (
        <div className="text-[13px] text-muted-faint">—</div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => {
            const color = masteryColor(r.mastery);
            return (
              <div key={r.label}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="truncate font-bold text-ink">{r.label}</span>
                  <span className="shrink-0 font-extrabold" style={{ color }}>
                    {r.mastery}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE2]">
                  <div className="h-full rounded-full" style={{ width: `${r.mastery}%`, background: color }} />
                </div>
                <div className="mt-0.5 text-[11px] text-muted-faint">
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

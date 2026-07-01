"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictOverview as DistrictOverviewData, DistrictIepSummary } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AdminAccountMenu } from "./AdminAccountMenu";

const KPI_COLOR = ["text-teal-600", "text-teal-600", "text-amber-600", "text-sky-600"];

const fmt = (n: number) => n.toLocaleString();

function relTime(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

/**
 * District admin landing console. Every figure is REAL, fetched from the
 * tenant-scoped `GET /admin/districts/:id/overview` endpoint (admin-svc
 * district-overview) for the caller's own district id. No mock/i18n fixtures.
 */
export function DistrictOverview({ districtId }: { districtId: string | null }) {
  const t = useTranslations("admin.district");
  const tp = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const tcol = useTranslations("admin.cols");

  const overview = useResult<DistrictOverviewData>(
    () =>
      districtId
        ? api.getDistrictOverview(districtId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No district context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<DistrictOverviewData>),
    [districtId],
  );

  // IEP compliance posture for the at-a-glance card. Tenant-scoped by the
  // caller's token; independent of the overview fetch so a failure here never
  // blocks the landing page (the card simply collapses to its header + link).
  const iep = useResult<DistrictIepSummary>(
    () =>
      districtId
        ? api.getDistrictIepSummary()
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No district context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<DistrictIepSummary>),
    [districtId],
  );

  // The eyebrow + workspace menu show the caller's REAL district name, resolved
  // from the tenant-scoped overview payload. Until the payload resolves (or if it
  // errors) we fall back to a generic, non-identifying workspace label — never a
  // seeded demo district name.
  const districtName =
    overview.status === "success" && overview.data ? overview.data.districtName?.trim() || null : null;
  const scopeLabel = districtName ?? t("scopeName");

  const header = (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal-600">{scopeLabel}</div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <div className="text-sm text-muted-faint">{t("sub")}</div>
      </div>
      <AdminAccountMenu workspaceName={districtName ?? undefined} />
    </div>
  );

  if (overview.status === "loading") {
    return <div>{header}<Loading label={tc("states.loading")} /></div>;
  }
  if (overview.status === "error") {
    return (
      <div>
        {header}
        {districtId ? (
          <ErrorState
            onRetry={overview.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        ) : (
          <EmptyState title={t("title")} body={t("sub")} />
        )}
      </div>
    );
  }

  const d = overview.data;
  if (!d) {
    return (
      <div>
        {header}
        <ErrorState onRetry={overview.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }
  const ieps = iep.status === "success" ? iep.data : undefined;
  const stepLabels = (t.raw("steps") as Array<{ title: string; desc: string }>) ?? [];
  // Reuse the localized step copy, but bind done-state/detail to REAL signals.
  const setupReal = [
    { done: d.setupSignals.schoolsCount > 0, detail: fmt(d.setupSignals.schoolsCount) },
    { done: d.setupSignals.adminsCount > 0, detail: fmt(d.setupSignals.adminsCount) },
    { done: d.setupSignals.rosteringCount > 0, detail: fmt(d.setupSignals.rosteringCount) },
    { done: d.setupSignals.brandingDone, detail: d.setupSignals.brandingDone ? "✓" : "—" },
  ];
  const setupDone = setupReal.filter((s) => s.done).length;
  const setupPct = Math.round((setupDone / setupReal.length) * 100);

  // Every KPI card is a real click-through to the tenant-scoped page that
  // backs the figure (DoD §26): schools → schools list, learners → learners
  // list, pilots/entitlement → usage & limits, compliance → the IEP console.
  const kpis = [
    { label: t("kpi.schools"), value: fmt(d.schools.total), sub: d.schools.delta30d > 0 ? `+${fmt(d.schools.delta30d)}` : null, href: "/admin/district/schools" },
    { label: t("kpi.learners"), value: fmt(d.learners.total), sub: d.learners.delta30d > 0 ? `+${fmt(d.learners.delta30d)}` : null, href: "/admin/district/learners" },
    { label: t("kpi.pilots"), value: fmt(d.pilots.activeTotal), sub: d.pilots.delta30d > 0 ? `+${fmt(d.pilots.delta30d)}` : null, href: "/admin/district/usage" },
    { label: t("kpi.compliance"), value: `${d.compliance.score}%`, sub: d.compliance.band, href: "/admin/district/iep" },
  ];

  return (
    <div>
      {header}

      <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <Link
            key={k.label}
            href={k.href}
            aria-label={`${k.label}: ${k.value}`}
            className="rounded-[16px] border border-default bg-card p-[18px] transition-colors hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="text-xs font-extrabold text-muted">{k.label}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{k.value}</div>
            {k.sub && <div className="text-[11.5px] font-bold text-emerald-600">{k.sub}</div>}
          </Link>
        ))}
      </div>

      {/* IEP compliance — real posture, links to the full console */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="font-heading text-base font-bold text-ink">{t("iepCardTitle")}</div>
          <Link
            href="/admin/district/iep"
            className="shrink-0 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("iepCardLink")} →
          </Link>
        </div>
        {iep.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {ieps && (
          <div className="grid gap-3.5 sm:grid-cols-3">
            {[
              { label: tp("activeIeps"), value: ieps.active, tone: "text-ink" },
              { label: tp("dueIn30"), value: ieps.reviewsDueIn30Days, tone: "text-amber-600" },
              { label: tp("overdueReviews"), value: ieps.overdue, tone: "text-red-600" },
            ].map((s) => (
              <div key={s.label} className="rounded-[14px] border border-subtle bg-surface p-3.5">
                <div className="text-xs font-extrabold text-muted">{s.label}</div>
                <div className={cn("mt-0.5 font-heading text-[22px] font-bold", s.tone)}>{fmt(s.value)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* setup progress — real signals */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-heading text-base font-bold text-ink">{t("setupTitle")}</div>
            <span className="text-[13px] font-bold text-muted">{setupDone}/{setupReal.length}</span>
          </div>
          <p className="mb-3 text-[13px] text-muted">{t("setupSub")}</p>
          <div className="mb-4 h-2 overflow-hidden rounded-full bg-[#F1ECE2]">
            <div className="h-full rounded-full bg-teal-500" style={{ width: `${setupPct}%` }} />
          </div>
          <div className="flex flex-col gap-2.5">
            {stepLabels.map((s, i) => {
              const real = setupReal[i] ?? { done: false, detail: "" };
              return (
                <div key={s.title} className="flex items-center gap-3">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", real.done ? "bg-emerald-100" : "bg-slate-100")}>
                    {real.done ? <Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden /> : <span className="size-2 rounded-full bg-slate-300" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-extrabold text-ink">{s.title}</div>
                    <div className="text-xs text-muted-faint">{s.desc}</div>
                  </div>
                  <span className="text-xs font-bold text-muted-strong">{real.detail}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* recent activity — real */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("activityTitle")}</div>
          {d.recentActivity.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-faint">—</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {d.recentActivity.map((a) => (
                <div key={a.id} className="flex items-start gap-3 border-b border-subtle py-2.5 last:border-0">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-ink">{a.title}</div>
                    {a.subtitle && <div className="text-xs text-muted-faint">{a.subtitle}</div>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-faint">{relTime(a.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* District SPED roll-up (SCHOOL-SPED-002 / Inc 33). Real
          counts from the same tables that drive the school-level SPED
          workspace, aggregated across every school in the district.
          The "review window" matches the school workspace's 120-day
          early-warning so district admins see the same boundary their
          SPED leads see. Entirely-zero districts get a zero row — we
          don't hide the section because a district CAN legitimately
          have no SPED workload yet (newly provisioned). */}
      <div className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">
          {t("spedSummaryTitle")}
        </div>
        <p className="mb-3 text-xs text-muted-faint">
          {t("spedSummarySub", { days: d.spedSummary.reviewWindowDays })}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("spedSummaryIepGoals")}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {fmt(d.spedSummary.activeIepGoals)}
            </div>
          </div>
          <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("spedSummaryCaseload")}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {fmt(d.spedSummary.activeCaseloadAssignments)}
            </div>
          </div>
          <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("spedSummaryReviews")}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {fmt(d.spedSummary.upcomingIepReviews)}
            </div>
          </div>
          <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("spedSummaryInterventions")}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {fmt(d.spedSummary.activeInterventions)}
            </div>
          </div>
        </div>

        {/* Per-school SPED breakdown (Inc 34b). Schools with zero SPED
            workload across all four metrics are dropped server-side —
            the empty table reflects "no school in this district has
            recorded any SPED work yet". */}
        <div className="mt-5">
          <div className="mb-1 font-heading text-base font-bold text-ink">
            {t("spedSummaryBySchoolTitle")}
          </div>
          <p className="mb-3 text-xs text-muted-faint">
            {t("spedSummaryBySchoolSub")}
          </p>
          {d.spedSummary.bySchool.length === 0 ? (
            <EmptyState title={t("spedSummaryBySchoolEmpty")} />
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-subtle bg-surface">
              <div className="grid grid-cols-[2fr_repeat(4,1fr)] gap-2.5 border-b border-subtle px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("spedSummaryBySchoolColSchool")}</span>
                <span className="text-right">
                  {t("spedSummaryBySchoolColIepGoals")}
                </span>
                <span className="text-right">
                  {t("spedSummaryBySchoolColCaseload")}
                </span>
                <span className="text-right">
                  {t("spedSummaryBySchoolColReviews")}
                </span>
                <span className="text-right">
                  {t("spedSummaryBySchoolColInterventions")}
                </span>
              </div>
              {d.spedSummary.bySchool.map((row) => (
                <div
                  key={row.schoolId}
                  className="grid grid-cols-[2fr_repeat(4,1fr)] items-center gap-2.5 border-b border-subtle px-3.5 py-2.5 last:border-0"
                >
                  <span className="truncate text-[13.5px] font-extrabold text-ink">
                    {row.schoolName}
                  </span>
                  <span className="text-right tabular-nums text-[13px] text-ink">
                    {fmt(row.activeIepGoals)}
                  </span>
                  <span className="text-right tabular-nums text-[13px] text-ink">
                    {fmt(row.activeCaseloadAssignments)}
                  </span>
                  <span className="text-right tabular-nums text-[13px] text-ink">
                    {fmt(row.upcomingIepReviews)}
                  </span>
                  <span className="text-right tabular-nums text-[13px] text-ink">
                    {fmt(row.activeInterventions)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* learners by school — real */}
      <div className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("schoolsTitle")}</div>
        {d.learnersBySchool.slices.length === 0 ? (
          <EmptyState title={t("schoolsTitle")} body={t("schoolsSub")} />
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{tcol("school")}</span>
              <span>{tcol("learners")}</span>
            </div>
            {d.learnersBySchool.slices.map((s) => (
              <div key={s.schoolId} className="grid grid-cols-[2fr_1fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0">
                <span className="text-[13.5px] font-extrabold text-ink">{s.name}</span>
                <span className="text-[13px] font-bold text-ink">{fmt(s.learners)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

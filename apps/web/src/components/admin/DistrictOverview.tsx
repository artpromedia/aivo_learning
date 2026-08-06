"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictOverview as DistrictOverviewData } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AdminAccountMenu } from "./AdminAccountMenu";
import { AttentionSection, type AttentionItem } from "./dashboard/AttentionSection";
import { ActivityFeed } from "./dashboard/ActivityFeed";
import { Bars } from "./dashboard/Bars";
import { KpiCard } from "./dashboard/KpiCard";
import { MoreSignals } from "./dashboard/MoreSignals";
import { Panel } from "./dashboard/Panel";
import { ScopeHeader } from "./dashboard/ScopeHeader";
import { TrendChart } from "./dashboard/TrendChart";
import { WorkQueue } from "./dashboard/WorkQueue";
import { isReadable, snapshotOf, sourceOf, stateOf } from "./dashboard/read-state";

const fmt = (n: number) => n.toLocaleString();

/**
 * District / sponsor-org command center (enterprise-admin SPEC §8): scope
 * header → needs attention → ≤6 KPIs with provenance → decision panels →
 * SPED-by-school work queue → audited activity → collapsed signals. Every
 * figure is REAL, from the tenant-scoped overview read model, rendered under
 * the per-source read-state envelope — a failed source degrades its own
 * card to its state word, never to a zero (SPEC §3 honesty rules).
 */
export function DistrictOverview({ districtId }: { districtId: string | null }) {
  const t = useTranslations("admin.district");
  const td = useTranslations("admin.dashboard");
  const tc = useTranslations("common");
  const tcol = useTranslations("admin.cols");
  const tOrgKind = useTranslations("admin.orgKind");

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

  // The scope header shows the caller's REAL org name, resolved from the
  // tenant-scoped payload. Until it resolves (or if that source failed) we
  // fall back to a generic, localized workspace label — never a canned name.
  const d = overview.status === "success" ? overview.data : undefined;
  const districtName = d?.districtName?.trim() || null;
  const scopeLabel = districtName ?? t("scopeName");
  const unitsLabel = useTranslations("org.term")(`${d?.orgKind ?? "district"}.units`);

  if (overview.status === "loading") {
    return (
      <div>
        <HeaderFallback scopeLabel={scopeLabel} title={t("title")} sub={t("sub")} />
        <Loading label={tc("states.loading")} />
      </div>
    );
  }
  if (overview.status === "error" || !d) {
    return (
      <div>
        <HeaderFallback scopeLabel={scopeLabel} title={t("title")} sub={t("sub")} />
        {districtId ? (
          <ErrorState
            onRetry={overview.status === "error" ? overview.reload : undefined}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        ) : (
          <EmptyState title={t("title")} body={t("sub")} />
        )}
      </div>
    );
  }

  const env = d.readState;
  const snapshot = snapshotOf(env);
  const buckets = d.spedSummary.reviewBuckets;
  const spedState = stateOf(env, "sped");
  const rosterState = stateOf(env, "roster");
  const spedReadable = isReadable(spedState);

  // ── needs attention (real exceptions only; SPEC §10) ───────────────────
  const attention: AttentionItem[] = [];
  if (spedReadable && buckets.overdue > 0) {
    attention.push({
      id: "iep-overdue",
      severity: "critical",
      title: t("dash.attnOverdue"),
      count: buckets.overdue,
      detail: t("dash.attnOverdueDetail"),
      href: "/admin/district/iep",
      hrefLabel: t("dash.openIep"),
    });
  }
  if (spedReadable && buckets.due7 > 0) {
    attention.push({
      id: "iep-due7",
      severity: "warning",
      title: t("dash.attnDue7"),
      count: buckets.due7,
      href: "/admin/district/iep",
      hrefLabel: t("dash.openIep"),
    });
  }
  if (isReadable(stateOf(env, "rosterSync")) && isReadable(rosterState) && d.schoolsNotRostered > 0) {
    attention.push({
      id: "not-rostered",
      severity: "warning",
      title: t("dash.attnNotRostered", { units: unitsLabel }),
      count: d.schoolsNotRostered,
      href: "/admin/district/integrations",
      hrefLabel: t("dash.openIntegrations"),
    });
  }
  if (snapshot.unreadable.length > 0) {
    attention.push({
      id: "unreadable-sources",
      severity: "notice",
      title: td("attention.unreadableTitle", { count: snapshot.unreadable.length }),
      detail: td("attention.unreadableDetail"),
      action: (
        <button
          type="button"
          onClick={overview.reload}
          className="shrink-0 rounded-pill border border-default px-2.5 py-1 text-[12px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {td("retryNow")}
        </button>
      ),
    });
  }

  const srcAdmin = (name: string) => `admin-svc · ${name}`;
  const orgScopeChip = td("scope.organization");

  // ── trend points: unobserved days are gaps, never zeros (P0-3) ─────────
  const trendPoints = d.trend.map((p) => ({ day: p.day, value: p.observed ? p.mastery : null }));
  const lastObserved = [...d.trend].reverse().find((p) => p.observed);

  return (
    <div>
      <ScopeHeader
        scopeName={scopeLabel}
        orgKindLabel={tOrgKind(d.orgKind)}
        title={t("title")}
        sub={t("sub")}
        snapshot={snapshot}
        onRefresh={overview.reload}
        menu={<AdminAccountMenu workspaceName={districtName ?? undefined} />}
      />

      <AttentionSection items={attention} sourcesTotal={snapshot.total} readAt={snapshot.readAt} />

      {/* ≤6 KPIs with provenance (SPEC §8/§11) */}
      <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label={t("kpi.learners")}
          value={isReadable(rosterState) ? fmt(d.learners.total) : null}
          caption={d.learners.delta30d > 0 ? t("dash.addedIn30d", { count: d.learners.delta30d }) : null}
          scopeChip={orgScopeChip}
          state={rosterState}
          source={srcAdmin("roster")}
          readAt={sourceOf(env, "roster").readAt}
          href="/admin/district/learners"
          onRetry={overview.reload}
        />
        <KpiCard
          label={unitsLabel}
          value={isReadable(rosterState) ? fmt(d.schools.total) : null}
          caption={d.schools.delta30d > 0 ? t("dash.addedIn30d", { count: d.schools.delta30d }) : null}
          scopeChip={orgScopeChip}
          state={rosterState}
          source={srcAdmin("roster")}
          readAt={sourceOf(env, "roster").readAt}
          href="/admin/district/schools"
          onRetry={overview.reload}
        />
        <KpiCard
          label={t("kpi.pilots")}
          value={isReadable(stateOf(env, "pilots")) ? fmt(d.pilots.activeTotal) : null}
          caption={d.pilots.delta30d > 0 ? t("dash.addedIn30d", { count: d.pilots.delta30d }) : null}
          scopeChip={orgScopeChip}
          state={stateOf(env, "pilots")}
          source={srcAdmin("pilots")}
          readAt={sourceOf(env, "pilots").readAt}
          href="/admin/district/usage"
          onRetry={overview.reload}
        />
        <KpiCard
          label={t("dash.kpiIepReviews")}
          value={spedReadable ? fmt(buckets.overdue) : null}
          caption={spedReadable ? t("dash.dueSoonCaption", { count: buckets.due30 }) : null}
          scopeChip={orgScopeChip}
          state={spedState}
          source={srcAdmin("iep-reviews")}
          readAt={sourceOf(env, "sped").readAt}
          methodology={t("dash.reviewsMethodology", { days: d.spedSummary.reviewWindowDays })}
          href="/admin/district/iep"
          status={buckets.overdue > 0 ? "danger" : undefined}
          statusLabel={buckets.overdue > 0 ? td("attention.severity.critical") : undefined}
          onRetry={overview.reload}
        />
        <KpiCard
          label={t("dash.kpiRosterHealth")}
          value={
            isReadable(stateOf(env, "rosterSync")) && isReadable(rosterState)
              ? `${fmt(d.setupSignals.rosteringCount)}/${fmt(d.schools.total)}`
              : null
          }
          caption={t("dash.rosterHealthCaption", { units: unitsLabel })}
          scopeChip={orgScopeChip}
          state={stateOf(env, "rosterSync", "roster")}
          source={srcAdmin("integrations")}
          readAt={sourceOf(env, "rosterSync").readAt}
          methodology={t("dash.rosterHealthMethodology")}
          href="/admin/district/integrations"
          status={d.schoolsNotRostered > 0 ? "warn" : undefined}
          statusLabel={d.schoolsNotRostered > 0 ? td("attention.severity.warning") : undefined}
          onRetry={overview.reload}
        />
        {/* SPEC P0-1/§12: compliance is a GATED capability, not a score.
            No tenant-scoped evidence model exists, so this card renders its
            state word — never the platform SOC-2 register, and no dead
            "set up" control while no setup workflow exists. */}
        <KpiCard
          label={t("kpi.compliance")}
          value={null}
          scopeChip={orgScopeChip}
          state="not_configured"
          stateLabel={t("dash.complianceNotConfigured")}
          source={srcAdmin("compliance")}
          readAt={sourceOf(env, "compliance").readAt}
          methodology={t("dash.complianceMethodology")}
        />
      </div>

      {/* decision panels (SPEC §8) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={t("dash.trendTitle")}
          context={t("dash.trendContext", { days: d.windowDays })}
          state={stateOf(env, "trend")}
          source={srcAdmin("mastery-daily")}
          readAt={sourceOf(env, "trend").readAt}
          methodology={t("dash.trendMethodology")}
          emptyTitle={td("noObservations")}
          emptyBody={t("dash.trendEmptyBody")}
          onRetry={overview.reload}
        >
          <TrendChart
            points={trendPoints}
            unit="%"
            valueLabel={t("dash.trendValueLabel")}
            insight={
              lastObserved
                ? t("dash.trendInsight", { value: lastObserved.mastery })
                : undefined
            }
          />
        </Panel>
        <Panel
          title={t("dash.timelinessTitle")}
          context={t("dash.timelinessContext")}
          state={spedState}
          source={srcAdmin("iep-reviews")}
          readAt={sourceOf(env, "sped").readAt}
          methodology={t("dash.reviewsMethodology", { days: d.spedSummary.reviewWindowDays })}
          onRetry={overview.reload}
          actions={
            <Link
              href="/admin/district/iep"
              className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("dash.openIep")} →
            </Link>
          }
        >
          <Bars
            rows={[
              { key: "overdue", label: t("dash.bucketOverdue"), value: buckets.overdue },
              { key: "due7", label: t("dash.bucketDue7"), value: buckets.due7 },
              { key: "due30", label: t("dash.bucketDue30"), value: buckets.due30 },
              { key: "due120", label: t("dash.bucketDue120"), value: buckets.due120 },
            ]}
          />
        </Panel>
      </div>

      {/* work queue: SPED workload by school (real per-school counts) */}
      <Panel
        title={t("spedSummaryBySchoolTitle")}
        context={t("spedSummaryBySchoolSub")}
        state={spedState}
        source={srcAdmin("sped-rollup")}
        readAt={sourceOf(env, "sped").readAt}
        emptyTitle={t("spedSummaryBySchoolEmpty")}
        onRetry={overview.reload}
        className="mt-5"
      >
        {d.spedSummary.bySchool.length === 0 ? (
          <EmptyState title={t("spedSummaryBySchoolEmpty")} />
        ) : (
          <WorkQueue
            columns={[
              { key: "school", label: tcol("school") },
              { key: "goals", label: t("spedSummaryBySchoolColIepGoals"), align: "end" },
              { key: "caseload", label: t("spedSummaryBySchoolColCaseload"), align: "end" },
              { key: "reviews", label: t("spedSummaryBySchoolColReviews"), align: "end" },
              { key: "interventions", label: t("spedSummaryBySchoolColInterventions"), align: "end" },
            ]}
            rows={d.spedSummary.bySchool.map((row) => ({
              id: row.schoolId,
              href: `/admin/district/schools/${row.schoolId}`,
              cells: {
                school: row.schoolName ?? t("dash.unnamedSchool"),
                goals: <span className="tabular-nums">{fmt(row.activeIepGoals)}</span>,
                caseload: <span className="tabular-nums">{fmt(row.activeCaseloadAssignments)}</span>,
                reviews: <span className="tabular-nums">{fmt(row.upcomingIepReviews)}</span>,
                interventions: <span className="tabular-nums">{fmt(row.activeInterventions)}</span>,
              },
            }))}
          />
        )}
      </Panel>

      {/* audited activity */}
      <Panel
        title={t("activityTitle")}
        state={stateOf(env, "activity")}
        source={srcAdmin("activity-log")}
        readAt={sourceOf(env, "activity").readAt}
        emptyTitle={t("dash.activityEmpty")}
        onRetry={overview.reload}
        className="mt-5"
      >
        <ActivityFeed items={d.recentActivity} />
      </Panel>

      {/* collapsed secondary signals */}
      <MoreSignals summary={td("moreSignals")}>
        <SetupProgress d={d} />
        <LearnersBySchool d={d} unnamedLabel={t("dash.unnamedSchool")} />
      </MoreSignals>
    </div>
  );
}

function HeaderFallback({ scopeLabel, title, sub }: { scopeLabel: string; title: string; sub: string }) {
  return (
    <div className="mb-5">
      <div className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-primary">{scopeLabel}</div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{title}</h1>
      <div className="text-sm text-muted-faint">{sub}</div>
    </div>
  );
}

/** Setup progress — real signals, localized step copy (unchanged sources). */
function SetupProgress({ d }: { d: DistrictOverviewData }) {
  const t = useTranslations("admin.district");
  const stepLabels = (t.raw("steps") as Array<{ title: string; desc: string }>) ?? [];
  const setupReal = [
    { done: d.setupSignals.schoolsCount > 0, detail: fmt(d.setupSignals.schoolsCount) },
    { done: d.setupSignals.adminsCount > 0, detail: fmt(d.setupSignals.adminsCount) },
    { done: d.setupSignals.rosteringCount > 0, detail: fmt(d.setupSignals.rosteringCount) },
    { done: d.setupSignals.brandingDone, detail: d.setupSignals.brandingDone ? "✓" : "—" },
  ];
  const setupDone = setupReal.filter((s) => s.done).length;
  const setupPct = Math.round((setupDone / setupReal.length) * 100);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="font-heading text-[15px] font-bold text-ink">{t("setupTitle")}</h3>
        <span className="text-[13px] font-bold text-muted">{setupDone}/{setupReal.length}</span>
      </div>
      <p className="mb-3 text-[13px] text-muted">{t("setupSub")}</p>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-surface">
        <div className="h-full rounded-full bg-teal-500" style={{ width: `${setupPct}%` }} />
      </div>
      <div className="flex flex-col gap-2.5">
        {stepLabels.map((s, i) => {
          const real = setupReal[i] ?? { done: false, detail: "" };
          return (
            <div key={s.title} className="flex items-center gap-3">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", real.done ? "bg-emerald-100" : "bg-surface")}>
                {real.done ? <Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden /> : <span className="size-2 rounded-full bg-slate-300" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-extrabold text-ink">{s.title}</div>
                <div className="text-[12px] text-muted-faint">{s.desc}</div>
              </div>
              <span className="text-[12px] font-bold text-muted-strong">{real.detail}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Learners by school — top 5 named + localized "others" rollup (P2-2). */
function LearnersBySchool({ d, unnamedLabel }: { d: DistrictOverviewData; unnamedLabel: string }) {
  const t = useTranslations("admin.district");
  const tcol = useTranslations("admin.cols");
  if (d.learnersBySchool.slices.length === 0 && !d.learnersBySchool.others) {
    return <EmptyState title={t("schoolsTitle")} body={t("schoolsSub")} />;
  }
  return (
    <div>
      <h3 className="mb-2 font-heading text-[15px] font-bold text-ink">{t("schoolsTitle")}</h3>
      <div className="grid grid-cols-[2fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{tcol("school")}</span>
        <span>{tcol("learners")}</span>
      </div>
      {d.learnersBySchool.slices.map((s) => (
        <div key={s.schoolId} className="grid grid-cols-[2fr_1fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0">
          <span className="text-[13.5px] font-extrabold text-ink">{s.name ?? unnamedLabel}</span>
          <span className="tabular-nums text-[13px] font-bold text-ink">{fmt(s.learners)}</span>
        </div>
      ))}
      {d.learnersBySchool.others ? (
        <div className="grid grid-cols-[2fr_1fr] items-center gap-2.5 py-3">
          <span className="text-[13.5px] font-bold text-muted-strong">
            {t("dash.othersRow", { count: d.learnersBySchool.others.schools })}
          </span>
          <span className="tabular-nums text-[13px] font-bold text-ink">{fmt(d.learnersBySchool.others.learners)}</span>
        </div>
      ) : null}
    </div>
  );
}

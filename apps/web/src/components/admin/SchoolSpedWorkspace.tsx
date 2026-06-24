"use client";

import * as React from "react";
import { Activity, AlertTriangle, CalendarClock, ClipboardCheck, GraduationCap, Sparkles, TrendingUp, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import * as api from "@/lib/api";
import type { SchoolOverview as SchoolOverviewData } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * SPED workspace landing (SCHOOL-SPED-001).
 *
 * Reuses the real `/admin/schools/:schoolId/overview` admin-svc read model
 * (which the SCHOOL_ADMIN console already consumes — admin-svc admits
 * SPED_LEAD on this route too as of Inc 25) and frames it around the SPED
 * workload. No fabricated data: every figure is derived from real
 * aggregates, and roadmap-only sections are explicitly labelled and
 * empty rather than padded with placeholders.
 *
 * Visible to SCHOOL_ADMIN (principals) and SPED_LEAD (school-scoped
 * special-education administrators). The school layout already gates
 * `/admin/school/*`; backend re-checks role and tenant.
 */
export function SchoolSpedWorkspace({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tcommon = useTranslations("common");

  const overview = useResult<SchoolOverviewData>(
    () =>
      schoolId
        ? api.getSchoolOverview(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolOverviewData>),
    [schoolId],
  );

  if (overview.status === "loading") return <Loading label={tcommon("states.loading")} />;
  if (overview.status === "error") {
    return <ErrorState body={overview.error?.message} />;
  }
  if (!overview.data) return <EmptyState title={tcommon("states.empty")} />;

  const data = overview.data;
  const totalLearners = data.counts.learners;
  const learnersWithIeps = data.classes.reduce((acc, c) => acc + (c.iepLearners ?? 0), 0);
  const completionPct = Math.round(data.completionRate * 100);

  const classesWithIeps = data.classes
    .filter((c) => (c.iepLearners ?? 0) > 0)
    .sort((a, b) => (b.iepLearners ?? 0) - (a.iepLearners ?? 0));

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-6">
      <header className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">
          {t("spedScopeYour")}
        </p>
        <h1 className="flex items-center gap-3 text-3xl font-semibold text-foreground">
          <ClipboardCheck className="size-7 text-primary" aria-hidden />
          {t("spedTitle")}
        </h1>
        <p className="max-w-3xl text-sm text-muted">{t("spedSub")}</p>
      </header>

      {/* Real-data metric cards. Every value comes from the school-overview
          aggregate; nothing fabricated. */}
      <section
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        aria-label={t("spedTitle")}
      >
        <MetricCard
          icon={<Sparkles className="size-5 text-primary" aria-hidden />}
          label={t("metricActiveGoals")}
          value={data.activeIepGoals.toLocaleString()}
          desc={t("metricActiveGoalsDesc")}
        />
        <MetricCard
          icon={<GraduationCap className="size-5 text-teal-600" aria-hidden />}
          label={t("metricLearnersWithIeps")}
          value={learnersWithIeps.toLocaleString()}
          desc={t("metricLearnersWithIepsDesc", { total: totalLearners.toLocaleString() })}
        />
        <MetricCard
          icon={<TrendingUp className="size-5 text-sky-500" aria-hidden />}
          label={t("metricNewLearners30d")}
          value={data.newLearners30d.toLocaleString()}
          desc={t("metricNewLearners30dDesc")}
        />
        <MetricCard
          icon={<TrendingUp className="size-5 text-amber-600" aria-hidden />}
          label={t("metricCompletion")}
          value={`${completionPct}%`}
          desc={t("metricCompletionDesc")}
        />
      </section>

      {/* Classes-with-IEP distribution. Drives the SPED lead's per-class
          drill-down. Empty when no class records IEP learners. */}
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">{t("spedClassesTitle")}</h2>
          <p className="text-sm text-muted">{t("spedClassesSub")}</p>
        </div>
        {classesWithIeps.length === 0 ? (
          <EmptyState title={t("spedClassesEmpty")} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("classNameCol")}</th>
                  <th className="px-4 py-3 font-medium">{t("teacherCol")}</th>
                  <th className="px-4 py-3 text-right font-medium">{t("iepLearnerCol")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {classesWithIeps.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/10">
                    <td className="px-4 py-3 font-medium text-foreground">
                      <Link
                        href={`/admin/school/classes/${c.id}`}
                        className="hover:underline focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {c.name}
                      </Link>
                      {c.grade ? (
                        <span className="ml-2 text-xs text-muted">{c.grade}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted">{c.teacherName ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {(c.iepLearners ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Upcoming IEP reviews (SCHOOL-SPED-001 / Inc 26). Real data from
          iep_profiles.review_date joined to learner names; overdue rows
          surface visually so the SPED lead can triage. Empty state is
          honest — we don't render placeholder learners. */}
      <section className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <CalendarClock className="size-5 text-primary" aria-hidden />
            {t("spedReviewsTitle")}
          </h2>
          <p className="text-sm text-muted">{t("spedReviewsSub")}</p>
        </div>
        {data.upcomingIepReviews.length === 0 ? (
          <EmptyState title={t("spedReviewsEmpty")} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("spedReviewsLearnerCol")}</th>
                  <th className="px-4 py-3 font-medium">{t("spedReviewsDueCol")}</th>
                  <th className="px-4 py-3 font-medium">{t("spedReviewsStatusCol")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.upcomingIepReviews.map((r) => (
                  <tr key={r.learnerId} className="hover:bg-muted/10">
                    <td className="px-4 py-3 font-medium text-foreground">{r.learnerName}</td>
                    <td className="px-4 py-3 tabular-nums text-muted">
                      {formatReviewDate(r.reviewDate)}
                    </td>
                    <td className="px-4 py-3">
                      {r.overdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-error">
                          <AlertTriangle className="size-3.5" aria-hidden />
                          {t("spedReviewsOverdue", { days: Math.abs(r.daysUntilReview) })}
                        </span>
                      ) : r.daysUntilReview === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                          {t("spedReviewsDueToday")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                          {t("spedReviewsDueIn", { days: r.daysUntilReview })}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SPED caseload by therapist (SCHOOL-SPED-002 / Inc 31). Real
          rows from caseload_assignments grouped server-side; honestly
          empty when no active assignments exist. The top 10 therapists
          surface; per-therapist drill-down is tracked as a follow-up. */}
      <section className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Users className="size-5 text-primary" aria-hidden />
            {t("spedCaseloadTitle")}
          </h2>
          <p className="text-sm text-muted">
            {t("spedCaseloadSub", { limit: 10 })}
          </p>
        </div>
        {data.caseloadByTherapist.length === 0 ? (
          <EmptyState title={t("spedCaseloadEmpty")} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">
                    {t("spedCaseloadTherapistCol")}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t("spedCaseloadLearnersCol")}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t("spedCaseloadSampleCol")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.caseloadByTherapist.map((t1) => {
                  const overflow =
                    t1.activeLearnerCount - t1.sampleLearners.length;
                  return (
                    <tr key={t1.therapistUserId} className="hover:bg-muted/10">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {t1.therapistName ?? t1.therapistUserId}
                        </div>
                        {t1.therapistEmail && (
                          <div className="text-xs text-muted">
                            {t1.therapistEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-foreground">
                        {t1.activeLearnerCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        <span className="break-words">
                          {t1.sampleLearners.map((l) => l.name).join(", ")}
                          {overflow > 0 && (
                            <span className="ml-1 text-xs text-muted-faint">
                              {t("spedCaseloadSampleMore", { count: overflow })}
                            </span>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SPED intervention monitoring (SCHOOL-SPED-002 / Inc 32). Tier
          histogram + the most-recent N rows from a real
          `interventions` table query. Honest empty state when no
          active interventions exist for the school. */}
      <section className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Activity className="size-5 text-primary" aria-hidden />
            {t("spedInterventionsTitle")}
          </h2>
          <p className="text-sm text-muted">
            {t("spedInterventionsSub", { limit: 10 })}
          </p>
        </div>
        {data.interventionsSummary.activeTotal === 0 ? (
          <EmptyState title={t("spedInterventionsEmpty")} />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
              <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
                {t("spedInterventionsTotal", {
                  count: data.interventionsSummary.activeTotal,
                })}
              </span>
              {data.interventionsSummary.byTier.map((b) => (
                <span
                  key={b.tier}
                  className="rounded-full bg-card px-3 py-1 text-foreground"
                >
                  {t("spedInterventionsTierLabel", { tier: b.tier })}:{" "}
                  <span className="font-semibold tabular-nums">
                    {b.count.toLocaleString()}
                  </span>
                </span>
              ))}
            </div>
            {data.interventionsSummary.recent.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <h3 className="border-b border-border bg-muted/30 px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted">
                  {t("spedInterventionsRecentTitle")}
                </h3>
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/20 text-xs uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2 font-medium">
                        {t("spedInterventionsLearnerCol")}
                      </th>
                      <th className="px-4 py-2 font-medium">
                        {t("spedInterventionsTypeCol")}
                      </th>
                      <th className="px-4 py-2 font-medium">
                        {t("spedInterventionsTierCol")}
                      </th>
                      <th className="px-4 py-2 font-medium">
                        {t("spedInterventionsStartCol")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.interventionsSummary.recent.map((iv) => (
                      <tr key={iv.id} className="hover:bg-muted/10">
                        <td className="px-4 py-3 font-medium text-foreground">
                          {iv.learnerName}
                        </td>
                        <td className="px-4 py-3 text-muted">{iv.type}</td>
                        <td className="px-4 py-3 tabular-nums text-muted">
                          {t("spedInterventionsTierLabel", { tier: iv.tier })}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted">
                          {iv.startDate ? formatReviewDate(iv.startDate) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Support-category breakdown. Real aggregates from the school
          overview; suppressed when empty (don't render an empty list). */}
      {data.supportBreakdown.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {t("supportCategoriesTitle")}
            </h2>
            <p className="text-sm text-muted">{t("supportCategoriesSub")}</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.supportBreakdown.map((b) => (
              <li
                key={b.label}
                className="flex items-center justify-between rounded-md border border-border bg-card px-4 py-3"
              >
                <span className="text-sm text-foreground">{b.label}</span>
                <span className="tabular-nums text-sm font-medium text-foreground">
                  {b.count.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Roadmap section — explicit "not implemented yet" rather than fake
          counts or stub queues. Tracks SCHOOL-SPED-002 in the admin-review
          plan; remove items here as they ship. */}
      <section className="rounded-lg border border-dashed border-border bg-muted/10 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {t("spedRoadmapTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("spedRoadmapSub")}</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
          <li>{t("spedRoadmapParent")}</li>
        </ul>
      </section>
    </div>
  );
}

/**
 * Format an ISO review date as a short, locale-neutral string. The page
 * separately badges "overdue" / "due in N days", so the date itself just
 * needs to be readable at a glance.
 */
function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function MetricCard({
  icon,
  label,
  value,
  desc,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  desc: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{value}</div>
      <p className="mt-1 text-xs text-muted">{desc}</p>
    </div>
  );
}

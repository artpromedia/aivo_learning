"use client";

import * as React from "react";
import { Activity, AlertTriangle, CalendarClock, ClipboardCheck, GraduationCap, HeartHandshake, Sparkles, TrendingUp, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import * as api from "@/lib/api";
import type { SchoolOverview as SchoolOverviewData, SchoolTherapistCaseload } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import {
  ConsentGapPanel,
  EscalateIepButton,
  PolicyLocksCard,
  ReassignCaseloadButton,
} from "@/components/admin/SpedActions";

/**
 * The SPED workspace consoles (admin design docs 02/08). One component,
 * one data source — the school-overview aggregate — re-shelled into
 * dedicated routes instead of a single scroll:
 *
 *   "overview"      /admin/school/sped                metrics + classes with
 *                                                     IEPs + acknowledgments +
 *                                                     support categories
 *   "reviews"       /admin/school/sped/reviews        upcoming IEP reviews
 *   "caseload"      /admin/school/sped/caseload       caseload by therapist +
 *                                                     roster drilldown
 *   "interventions" /admin/school/sped/interventions  tier summary + recent
 *
 * Doc 08 consoles with no backing read model yet (therapist workload,
 * missing consent, team assignments, meetings) are absent — not stubbed.
 */
export type SpedWorkspaceSection = "overview" | "reviews" | "caseload" | "interventions";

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
export function SchoolSpedWorkspace({
  schoolId,
  section = "overview",
  viewerRole = "sped_lead",
}: {
  schoolId: string | null;
  section?: SpedWorkspaceSection;
  /**
   * Verified role from the SERVER session (the page passes it; never a
   * client claim). Caseload rebalancing renders for school_admin only —
   * family-svc refuses sped_lead, so the control would be vaporware there.
   */
  viewerRole?: "school_admin" | "sped_lead";
}) {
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

  // Caseload drilldown (Inc 34c). Setting `drilldownTherapistId` opens
  // a modal that fetches the full active learner roster for that
  // therapist via the new /admin/schools/:id/caseload/:therapistId
  // endpoint. The fetched roster is cached only as long as the modal
  // is open; closing it resets state so a re-open re-fetches fresh data.
  // Hooks stay unconditional (rules of hooks); outside the "caseload"
  // section the trigger UI never renders, so the drilldown stays idle.
  const [drilldownTherapist, setDrilldownTherapist] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  // Drilldown pagination (Inc 39c). Page resets to 1 whenever the
  // therapist changes — opening a different therapist should never
  // open mid-roster on page 3.
  const [drilldownPage, setDrilldownPage] = React.useState(1);
  React.useEffect(() => {
    setDrilldownPage(1);
  }, [drilldownTherapist?.id]);
  const drilldown = useResult<SchoolTherapistCaseload>(
    () =>
      schoolId && drilldownTherapist
        ? api.getSchoolTherapistCaseload(schoolId, drilldownTherapist.id, {
            page: drilldownPage,
            pageSize: 25,
          })
        : Promise.resolve({
            status: "error",
            error: { code: "IDLE", message: "Pick a therapist", ref: "AIVO-IDLE" },
          } satisfies Result<SchoolTherapistCaseload>),
    [schoolId, drilldownTherapist?.id, drilldownPage],
  );

  if (overview.status === "loading") return <Loading label={tcommon("states.loading")} />;
  if (overview.status === "error") {
    return <ErrorState body={overview.error?.message} />;
  }
  if (!overview.data) return <EmptyState title={tcommon("states.empty")} />;

  const data = overview.data;
  const totalLearners = data.counts.learners ?? 0;
  const classesRows = data.classes ?? [];
  const learnersWithIeps = classesRows.reduce((acc, c) => acc + (c.iepLearners ?? 0), 0);
  // completionRate is already a 0–100 percentage, and NULL when the school
  // had no lesson activity in the window (P0-3) — "no observations" renders
  // its own label, never 0%.
  const completionPct = data.completionRate;

  const classesWithIeps = classesRows
    .filter((c) => (c.iepLearners ?? 0) > 0)
    .sort((a, b) => (b.iepLearners ?? 0) - (a.iepLearners ?? 0));
  // Nullable sections (per-source read states, P0-2): a failed source is
  // rendered from its empty shape here — the dedicated dashboard renders
  // the richer state words; this workspace guards against crashes.
  const acknowledgments = data.parentAcknowledgmentsSummary ?? {
    activeTotal: 0,
    revokedTotal: 0,
    byType: [],
    recent: [],
  };
  const supportBreakdown = data.supportBreakdown ?? [];
  const upcomingReviews = data.upcomingIepReviews ?? [];
  const caseloadRows = data.caseloadByTherapist ?? [];
  const interventions = data.interventionsSummary ?? {
    activeTotal: 0,
    inHistogram: 0,
    truncated: false,
    byTier: [],
    recent: [],
  };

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

      {section === "overview" && (
        <>
          {/* Real-data metric cards. Every value comes from the school-overview
              aggregate; nothing fabricated. */}
          <section
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            aria-label={t("spedTitle")}
          >
            <MetricCard
              icon={<Sparkles className="size-5 text-primary" aria-hidden />}
              label={t("metricActiveGoals")}
              value={(data.activeIepGoals ?? 0).toLocaleString()}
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
              value={(data.newLearners30d ?? 0).toLocaleString()}
              desc={t("metricNewLearners30dDesc")}
            />
            <MetricCard
              icon={<TrendingUp className="size-5 text-amber-600" aria-hidden />}
              label={t("metricCompletion")}
              value={completionPct === null ? t("metricCompletionNoActivity") : `${completionPct}%`}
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

          {/* Parent acknowledgments / consent (SCHOOL-SPED-002 / Inc 34a).
              Real consent_records joined through learners.tenant_id.
              Active/revoked tally + per-type histogram + recent list.
              Empty state honest when no acknowledgments exist. Stays on
              the overview until the dedicated acknowledgements console
              (doc 08) gets its own read model. */}
          <section className="space-y-3">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
                <HeartHandshake className="size-5 text-primary" aria-hidden />
                {t("spedAcknowledgmentsTitle")}
              </h2>
              <p className="text-sm text-muted">
                {t("spedAcknowledgmentsSub", { limit: 200 })}
              </p>
            </div>
            {/* Consent GAPS first (Round 2): the real finalised-IEP-without-
                active-consent set, with the audited resend action. */}
            {schoolId && data.parentAcknowledgmentsSummary ? (
              <ConsentGapPanel
                schoolId={schoolId}
                summary={data.parentAcknowledgmentsSummary}
                onChanged={overview.reload}
              />
            ) : null}
            {acknowledgments.activeTotal === 0
            && acknowledgments.revokedTotal === 0 ? (
              <EmptyState title={t("spedAcknowledgmentsEmpty")} />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">
                    {t("spedAcknowledgmentsActive", {
                      count: acknowledgments.activeTotal,
                    })}
                  </span>
                  {acknowledgments.revokedTotal > 0 && (
                    <span className="rounded-full bg-red-50 px-3 py-1 font-semibold text-error">
                      {t("spedAcknowledgmentsRevoked", {
                        count: acknowledgments.revokedTotal,
                      })}
                    </span>
                  )}
                  {acknowledgments.byType.map((bt) => (
                    <span
                      key={bt.consentType}
                      className="rounded-full bg-card px-3 py-1 text-foreground"
                    >
                      {t("spedAcknowledgmentsTypeLabel", {
                        type: bt.consentType,
                        count: bt.count,
                      })}
                    </span>
                  ))}
                </div>
                {acknowledgments.recent.length > 0 && (
                  <div className="overflow-hidden rounded-lg border border-border bg-card">
                    <h3 className="border-b border-border bg-muted/30 px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted">
                      {t("spedAcknowledgmentsRecentTitle")}
                    </h3>
                    <table className="w-full text-left text-sm">
                      <thead className="bg-muted/20 text-xs uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-4 py-2 font-medium">
                            {t("spedAcknowledgmentsLearnerCol")}
                          </th>
                          <th className="px-4 py-2 font-medium">
                            {t("spedAcknowledgmentsTypeCol")}
                          </th>
                          <th className="px-4 py-2 font-medium">
                            {t("spedAcknowledgmentsParentCol")}
                          </th>
                          <th className="px-4 py-2 font-medium">
                            {t("spedAcknowledgmentsStatusCol")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {acknowledgments.recent.map((ack) => (
                          <tr key={ack.id} className="hover:bg-muted/10">
                            <td className="px-4 py-3 font-medium text-foreground">
                              {ack.learnerName}
                            </td>
                            <td className="px-4 py-3 text-muted">
                              {ack.consentType}
                            </td>
                            <td className="px-4 py-3 text-muted">
                              <div className="font-medium text-foreground">
                                {ack.parentName ?? ack.parentId}
                              </div>
                              {ack.parentEmail && (
                                <div className="text-xs">{ack.parentEmail}</div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {ack.revokedAt ? (
                                <span className="inline-flex items-center gap-1 text-xs text-error">
                                  <AlertTriangle
                                    className="size-3.5"
                                    aria-hidden
                                  />
                                  {t("spedAcknowledgmentsRevokedAt", {
                                    date: formatReviewDate(ack.revokedAt),
                                  })}
                                </span>
                              ) : (
                                <span className="text-xs text-emerald-700">
                                  {t("spedAcknowledgmentsGrantedAt", {
                                    date: formatReviewDate(ack.grantedAt),
                                  })}
                                </span>
                              )}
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
          {supportBreakdown.length > 0 ? (
            <section className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold text-foreground">
                  {t("supportCategoriesTitle")}
                </h2>
                <p className="text-sm text-muted">{t("supportCategoriesSub")}</p>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {supportBreakdown.map((b) => (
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

          {/* Org-mandated policy locks (Round 2): real stamped enforcement
              rows (waiver_allowed = false) + the exception-request flow.
              Renders nothing when the tenant has no locks; renders an
              explicit unavailable line when the read fails. */}
          <PolicyLocksCard />
        </>
      )}

      {section === "reviews" && (
        /* Upcoming IEP reviews (SCHOOL-SPED-001 / Inc 26). Real data from
           iep_profiles.review_date joined to learner names; overdue rows
           surface visually so the SPED lead can triage. Empty state is
           honest — we don't render placeholder learners. */
        <section className="space-y-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
              <CalendarClock className="size-5 text-primary" aria-hidden />
              {t("spedReviewsTitle")}
            </h2>
            <p className="text-sm text-muted">{t("spedReviewsSub")}</p>
          </div>
          {upcomingReviews.length === 0 ? (
            <EmptyState title={t("spedReviewsEmpty")} />
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t("spedReviewsLearnerCol")}</th>
                    <th className="px-4 py-3 font-medium">{t("spedReviewsDueCol")}</th>
                    <th className="px-4 py-3 font-medium">{t("spedReviewsStatusCol")}</th>
                    <th className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">{t("spedReviewsActionsCol")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {upcomingReviews.map((r) => (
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
                      <td className="px-4 py-3 text-right">
                        {/* Escalate to the school's admins (Round 2): durable
                            task-center rows + hash-chained audit; the server
                            verifies the deadline is real before anything. */}
                        {schoolId ? (
                          <EscalateIepButton schoolId={schoolId} learnerId={r.learnerId} />
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {section === "caseload" && (
        <>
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
              {data.caseloadTruncated === true && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                  <AlertTriangle className="size-3.5" aria-hidden />
                  {t("spedCaseloadTruncated", {
                    limit: 10,
                    total: data.caseloadTotalActive ?? 0,
                  })}
                </p>
              )}
            </div>
            {caseloadRows.length === 0 ? (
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
                      <th className="px-4 py-3 text-right font-medium" aria-hidden="true">
                        {" "}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {caseloadRows.map((t1) => {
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
                          <td className="px-4 py-3 text-right">
                            {/* Drilldown trigger (Inc 34c). The button is
                                disabled when the therapist has no learners
                                in the preview to avoid a "View full roster"
                                that returns nothing. */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setDrilldownTherapist({
                                  id: t1.therapistUserId,
                                  name: t1.therapistName ?? t1.therapistUserId,
                                })
                              }
                              disabled={t1.activeLearnerCount === 0}
                            >
                              {t("spedCaseloadViewAll")}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Per-therapist caseload drilldown (Inc 34c). Real fetch to
              /admin/schools/:id/caseload/:therapistId; the modal stays
              mounted with the previous data until a fresh fetch resolves
              so a re-open doesn't flash empty. */}
          <Modal
            open={drilldownTherapist !== null}
            onClose={() => setDrilldownTherapist(null)}
            title={
              drilldownTherapist
                ? t("spedCaseloadRosterTitle", { therapist: drilldownTherapist.name })
                : ""
            }
          >
            {drilldown.status === "loading" && (
              <Loading label={tcommon("states.loading")} />
            )}
            {drilldown.status === "error" && drilldown.error?.code !== "IDLE" && (
              <ErrorState body={drilldown.error?.message} />
            )}
            {drilldown.status === "success" && drilldown.data && (
              drilldown.data.learners.length === 0 ? (
                <EmptyState title={t("spedCaseloadRosterEmpty")} />
              ) : (
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">
                          {t("spedCaseloadRosterLearnerCol")}
                        </th>
                        <th className="px-4 py-3 font-medium">
                          {t("spedCaseloadRosterGradeCol")}
                        </th>
                        <th className="px-4 py-3 font-medium">
                          {t("spedCaseloadRosterAssignedCol")}
                        </th>
                        {viewerRole === "school_admin" ? (
                          <th className="px-4 py-3 text-right font-medium">
                            <span className="sr-only">{t("spedCaseloadRosterActionsCol")}</span>
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {drilldown.data.learners.map((l) => (
                        <tr key={l.assignmentId}>
                          <td className="px-4 py-3 font-medium text-foreground">
                            {l.learnerName}
                          </td>
                          <td className="px-4 py-3 text-muted">
                            {l.gradeLevel ?? "—"}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-muted">
                            {formatReviewDate(l.assignedAt)}
                          </td>
                          {viewerRole === "school_admin" && drilldownTherapist ? (
                            <td className="px-4 py-3 text-right">
                              {/* Rebalance (Round 2): atomic end+create in
                                  family-svc with a required reason; both
                                  reads below refresh from the server. */}
                              <ReassignCaseloadButton
                                assignmentId={l.assignmentId}
                                learnerName={l.learnerName}
                                currentTherapistId={drilldownTherapist.id}
                                therapistOptions={caseloadRows.map((c) => ({
                                  id: c.therapistUserId,
                                  name: c.therapistName ?? c.therapistUserId,
                                }))}
                                onDone={() => {
                                  drilldown.reload();
                                  overview.reload();
                                }}
                              />
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {/* Pagination footer (Inc 39c). "Showing N–M of T" plus
                      prev/next buttons. The buttons disable at the ends of
                      the range so a user can't request page 0 or beyond. */}
                  {drilldown.data.total > drilldown.data.pageSize && (
                    <div className="flex items-center justify-between border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted">
                      <span>
                        {t("spedCaseloadRosterShowing", {
                          from: (drilldown.data.page - 1) * drilldown.data.pageSize + 1,
                          to: Math.min(
                            drilldown.data.page * drilldown.data.pageSize,
                            drilldown.data.total,
                          ),
                          total: drilldown.data.total,
                        })}
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={drilldown.data.page <= 1}
                          onClick={() =>
                            setDrilldownPage((p) => Math.max(1, p - 1))
                          }
                        >
                          {t("spedCaseloadRosterPrev")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={
                            drilldown.data.page * drilldown.data.pageSize
                            >= drilldown.data.total
                          }
                          onClick={() => setDrilldownPage((p) => p + 1)}
                        >
                          {t("spedCaseloadRosterNext")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </Modal>
        </>
      )}

      {section === "interventions" && (
        /* SPED intervention monitoring (SCHOOL-SPED-002 / Inc 32). Tier
           histogram + the most-recent N rows from a real
           `interventions` table query. Honest empty state when no
           active interventions exist for the school. */
        <section className="space-y-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
              <Activity className="size-5 text-primary" aria-hidden />
              {t("spedInterventionsTitle")}
            </h2>
            <p className="text-sm text-muted">
              {t("spedInterventionsSub", { limit: 10 })}
            </p>
            {interventions.truncated && (
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                <AlertTriangle className="size-3.5" aria-hidden />
                {t("spedInterventionsTruncated", {
                  inHistogram: interventions.inHistogram,
                  total: interventions.activeTotal,
                })}
              </p>
            )}
          </div>
          {interventions.activeTotal === 0 ? (
            <EmptyState title={t("spedInterventionsEmpty")} />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
                  {t("spedInterventionsTotal", {
                    count: interventions.activeTotal,
                  })}
                </span>
                {interventions.byTier.map((b) => (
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
              {interventions.recent.length > 0 && (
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
                      {interventions.recent.map((iv) => (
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
      )}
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

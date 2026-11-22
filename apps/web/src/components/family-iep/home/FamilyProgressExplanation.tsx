"use client";

/**
 * W5 §6.3 — progress explanation at `/family/:learnerId/progress`, over the
 * REAL goal-progress list the family plane carries: `overview.goals[]` with
 * server-worded progress (`wordedProgressStatus` — the wording itself is
 * honest about insufficiency: "not enough data has been collected yet to
 * say", "no progress data has been recorded yet").
 *
 * Deliberately ABSENT (no family wire source): the §6.3 bar chart and any
 * numeric claim (observations / measurement values are staff-gated reads),
 * the "where this comes from / support used" tiles, and the confidence
 * strip. No chart is drawn from invented numbers — the worded record is the
 * whole truth this plane can show.
 */
import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { derivePlanStatus, formatFamilyDate, isNoPlanError } from "./familyHomeState";
import {
  BackPill,
  FamilyCanonicalErrorState,
  FamilyLoadingSkeleton,
  FamilyPageHeader,
  GoalFreshnessMeta,
  OfflineBanner,
  WarmCard,
} from "./FamilyChrome";

export function FamilyProgressExplanation({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) {
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("progressTitle")} description={t("progressSubtitle")} backHref={`/family/${learnerId}`} backLabel={t("backToPlanNoName")} />
          <section className="rounded-md border border-subtle bg-card p-5 sm:p-6"><NotEnabledState /></section>
        </div>
      );
    }
    if (isNoPlanError(overviewResult.error)) {
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
          <EmptyState variant="compact" title={t("progressEmptyNoVersionTitle")} body={t("progressEmptyNoVersionBody")} />
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <FamilyCanonicalErrorState
            error={overviewResult.error}
            fallbackTitle={t("errorTitle")}
            fallbackBody={t("errorBody")}
            onRetry={overviewResult.reload}
          />
        </section>
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const planStatus = derivePlanStatus(overview);
  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");
  const scheduled = overview.scheduledVersion ?? null;
  const scheduledStart = formatFamilyDate(scheduled?.effectiveStart ?? null, locale);
  const versionEnd = formatFamilyDate(overview.version?.effectiveEnd ?? null, locale);

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <OfflineBanner />
      <FamilyPageHeader title={t("progressTitle")} description={t("progressSubtitle")} backHref={`/family/${learnerId}`} backLabel={backLabel} />

      {planStatus === "lapsed" && overview.version && (
        <div
          role="status"
          data-plan-status="lapsed"
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
        >
          Plan lapsed / expired — Version {overview.version.versionNumber}
          {versionEnd ? ` (ended ${versionEnd})` : ""}. Recorded goal progress from that plan is shown below for reference.
        </div>
      )}

      {planStatus === "scheduled_only" && scheduled && (
        <div
          role="status"
          data-plan-status="scheduled_only"
          data-scheduled-version={scheduled.id}
          className="rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-950"
        >
          Upcoming agreed plan — Version {scheduled.versionNumber} is scheduled to begin{" "}
          {scheduledStart ? `on ${scheduledStart}` : "soon"} and is not yet in force.
        </div>
      )}

      {planStatus === "in_force" && scheduled && (
        <div
          role="status"
          data-scheduled-version={scheduled.id}
          className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-950"
        >
          Upcoming scheduled replacement: Version {scheduled.versionNumber}
          {scheduledStart ? ` (effective ${scheduledStart})` : ""} — not yet in force.
        </div>
      )}

      {!overview.version ? (
        <EmptyState variant="compact" title={t("progressEmptyNoVersionTitle")} body={t("progressEmptyNoVersionBody")} />
      ) : overview.goals.length === 0 ? (
        <EmptyState variant="compact" title={t("progressEmptyNoGoalsTitle")} body={t("progressEmptyNoGoalsBody")} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              {overview.goals.map((g) => (
                <WarmCard key={g.id} className="flex flex-col gap-2">
                  <div className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
                    {g.domain.replace(/_/g, " ")}
                  </div>
                  <div className="text-sm font-semibold leading-relaxed text-ink">
                    {g.statement}
                  </div>
                  <div className="self-start rounded-sm border border-success/30 bg-success/10 px-3 py-2 text-sm font-semibold text-emerald-800">
                    {t("goalProgressLabel")} {g.progress}
                  </div>
                  <GoalFreshnessMeta goal={g} locale={locale} />
                  <Link
                    href={`/family/${learnerId}/goals/${g.id}`}
                    className="inline-flex min-h-[44px] items-center self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
                  >
                    {t("progressGoalCta")}
                  </Link>
                </WarmCard>
              ))}
            </div>
            <aside className="lg:col-span-4">
              {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
            </aside>
          </div>
          <p className="text-xs font-semibold leading-relaxed text-muted">
            {t("progressSourceNote")}
          </p>
        </>
      )}

    </div>
  );
}

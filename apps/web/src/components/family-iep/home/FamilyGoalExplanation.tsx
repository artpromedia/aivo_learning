"use client";

/**
 * W5 §6.2 — goal explanation at `/family/:learnerId/goals/:goalId`, in the
 * §6.2 plain-language grammar but ONLY over fields the family plane really
 * carries. The family overview goal row is `{id, statement, domain,
 * progress}` with `progress` already worded server-side
 * (`wordedProgressStatus` — never a bare number).
 *
 * Deliberately ABSENT (no family wire source — `GET /api/iep/goals/:goalId`,
 * measurement plans and progress snapshots are all staff-gated
 * `requireStaffOnLearner` reads):
 *   - "Starting point" (baseline) and the target values
 *   - "How it's measured" (instrument / cadence)
 *   - "How often you'll hear" (report cadence)
 *   - "What the team does next" narrative and the glossary
 * Instead of faking those rows, the screen says honestly that this view
 * doesn't carry them yet and offers the REAL ask-the-team path
 * (FamilyAskAgent, mode parent_explanation, audience server-derived).
 */
import * as React from "react";
import Link from "next/link";
import { ChartNoAxesColumn, Target } from "lucide-react";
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

function GoalRow({
  icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  children: React.ReactNode;
}) {
  const Icon = icon;
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className="grid size-[34px] shrink-0 place-items-center rounded-md bg-canvas-cool text-action"
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
          {label}
        </div>
        <div className="mt-0.5 text-sm font-semibold leading-relaxed text-ink">
          {children}
        </div>
      </div>
    </div>
  );
}

export function FamilyGoalExplanation({ learnerId, goalId }: { learnerId: string; goalId: string }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  const notFound = (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
      <EmptyState
        variant="compact"
        title={t("goalNotFoundTitle")}
        body={t("goalNotFoundBody")}
        action={
          <Link
            href={`/family/${learnerId}`}
            className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
          >
            {t("goalNotFoundCta")}
          </Link>
        }
      />
    </div>
  );

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) {
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("goalTitle")} backHref={`/family/${learnerId}`} backLabel={t("backToPlanNoName")} />
          <section className="rounded-md border border-subtle bg-card p-5 sm:p-6"><NotEnabledState /></section>
        </div>
      );
    }
    if (isNoPlanError(overviewResult.error)) return notFound;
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

  const goal = overview.goals.find((g) => g.id === goalId) ?? null;
  if (!goal) return notFound;

  const planStatus = derivePlanStatus(overview);
  const versionEnd = formatFamilyDate(overview.version?.effectiveEnd ?? null, locale);
  const scheduled = overview.scheduledVersion ?? null;
  const scheduledStart = formatFamilyDate(scheduled?.effectiveStart ?? null, locale);

  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <OfflineBanner />
      <FamilyPageHeader eyebrow={goal.domain.replace(/_/g, " ")} title={t("goalTitle")} backHref={`/family/${learnerId}`} backLabel={backLabel} />

      {planStatus === "lapsed" && overview.version && (
        <div
          role="status"
          data-plan-status="lapsed"
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
        >
          Plan lapsed / expired — Version {overview.version.versionNumber}
          {versionEnd ? ` (ended ${versionEnd})` : ""}. This goal is shown from the lapsed plan record for reference.
        </div>
      )}

      {scheduled && (
        <div
          role="status"
          data-scheduled-version={scheduled.id}
          className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-950"
        >
          Upcoming scheduled replacement: Version {scheduled.versionNumber}
          {scheduledStart ? ` (effective ${scheduledStart})` : ""} — not yet in force.
        </div>
      )}

      <WarmCard className="flex flex-col gap-4">
        <GoalRow icon={Target} label={t("goalStatementLabel")}>
          {goal.statement}
        </GoalRow>
        <GoalRow icon={ChartNoAxesColumn} label={t("goalProgressRowLabel")}>
          <div>{goal.progress}</div>
          <GoalFreshnessMeta goal={goal} locale={locale} />
        </GoalRow>
      </WarmCard>

      <div
        className="rounded-md border border-subtle bg-canvas-cool px-4 py-3 text-sm leading-relaxed text-muted-strong"
      >
        <span className="font-extrabold">{t("goalHonestyTitle")}</span> {t("goalHonestyBody")}
      </div>

      {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
    </div>
  );
}

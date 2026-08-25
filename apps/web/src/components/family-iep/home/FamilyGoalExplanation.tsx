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
import { useTranslations } from "next-intl";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { WARM, isNoPlanError } from "./familyHomeState";
import { BackPill, FamilyLoadingSkeleton, OfflineBanner, WarmCard } from "./FamilyChrome";

function GoalRow({
  emoji,
  tileBg,
  label,
  children,
}: {
  emoji: string;
  tileBg: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className="grid size-[34px] shrink-0 place-items-center rounded-[11px] text-[16px]"
        style={{ background: tileBg }}
      >
        {emoji}
      </span>
      <div className="min-w-0">
        <div className="text-[12px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.04em" }}>
          {label}
        </div>
        <div className="mt-0.5 text-[14.5px] font-bold leading-relaxed" style={{ color: WARM.ink }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function FamilyGoalExplanation({ learnerId, goalId }: { learnerId: string; goalId: string }) {
  const t = useTranslations("familyIep.home");
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  const notFound = (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3.5 p-5 sm:p-6">
      <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
      <EmptyState
        variant="compact"
        title={t("goalNotFoundTitle")}
        body={t("goalNotFoundBody")}
        action={
          <Link
            href={`/family/${learnerId}`}
            className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[12.5px] font-extrabold"
            style={{ border: `1.5px solid ${WARM.purpleBorder}`, background: WARM.purpleTint, color: WARM.purpleText }}
          >
            {t("goalNotFoundCta")}
          </Link>
        }
      />
    </div>
  );

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState backHref={`/family/${learnerId}`} />;
    if (isNoPlanError(overviewResult.error)) return notFound;
    return (
      <div className="mx-auto max-w-[760px] p-5 sm:p-6">
        <ErrorState title={t("errorTitle")} body={t("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const goal = overview.goals.find((g) => g.id === goalId) ?? null;
  if (!goal) return notFound;

  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3.5 p-5 sm:p-6">
      <OfflineBanner />
      <BackPill href={`/family/${learnerId}`} label={backLabel} />

      <div>
        <div className="text-[12px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.05em" }}>
          {goal.domain.replace(/_/g, " ")}
        </div>
        <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
          {t("goalTitle")}
        </h1>
      </div>

      <WarmCard className="flex flex-col gap-4">
        <GoalRow emoji="🎯" tileBg={WARM.purpleTile} label={t("goalStatementLabel")}>
          {goal.statement}
        </GoalRow>
        <GoalRow emoji="📊" tileBg={WARM.greenBg} label={t("goalProgressRowLabel")}>
          {goal.progress}
        </GoalRow>
      </WarmCard>

      <div
        className="rounded-2xl px-4 py-3 text-[13px] font-semibold leading-relaxed"
        style={{ background: WARM.softBg, border: `1px solid ${WARM.softBorder}`, color: WARM.secondary }}
      >
        <span className="font-extrabold">{t("goalHonestyTitle")}</span> {t("goalHonestyBody")}
      </div>

      {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
    </div>
  );
}

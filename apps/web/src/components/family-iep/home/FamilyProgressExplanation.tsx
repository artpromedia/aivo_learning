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
import { useTranslations } from "next-intl";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { WARM, isNoPlanError } from "./familyHomeState";
import { BackPill, FamilyLoadingSkeleton, OfflineBanner, WarmCard } from "./FamilyChrome";

export function FamilyProgressExplanation({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState backHref={`/family/${learnerId}`} />;
    if (isNoPlanError(overviewResult.error)) {
      return (
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3.5 p-5 sm:p-6">
          <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
          <EmptyState variant="compact" title={t("progressEmptyNoVersionTitle")} body={t("progressEmptyNoVersionBody")} />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-[760px] p-5 sm:p-6">
        <ErrorState title={t("errorTitle")} body={t("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3.5 p-5 sm:p-6">
      <OfflineBanner />
      <BackPill href={`/family/${learnerId}`} label={backLabel} />

      <div>
        <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
          {t("progressTitle")}
        </h1>
        <p className="mt-1 text-[14px] font-semibold" style={{ color: WARM.tertiary }}>
          {t("progressSubtitle")}
        </p>
      </div>

      {!overview.version ? (
        <EmptyState variant="compact" title={t("progressEmptyNoVersionTitle")} body={t("progressEmptyNoVersionBody")} />
      ) : overview.goals.length === 0 ? (
        <EmptyState variant="compact" title={t("progressEmptyNoGoalsTitle")} body={t("progressEmptyNoGoalsBody")} />
      ) : (
        <>
          {overview.goals.map((g) => (
            <WarmCard key={g.id} className="flex flex-col gap-2">
              <div className="text-[11px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.04em" }}>
                {g.domain.replace(/_/g, " ")}
              </div>
              <div className="text-[14.5px] font-extrabold leading-relaxed" style={{ color: WARM.ink }}>
                {g.statement}
              </div>
              <div
                className="self-start rounded-[14px] px-3.5 py-2 text-[13px] font-bold"
                style={{ background: WARM.greenBg, border: `1px solid ${WARM.greenBorder}`, color: WARM.greenText }}
              >
                {t("goalProgressLabel")} {g.progress}
              </div>
              <Link
                href={`/family/${learnerId}/goals/${g.id}`}
                className="inline-flex min-h-[44px] items-center self-start rounded-full px-4 text-[12.5px] font-extrabold"
                style={{ border: `1.5px solid ${WARM.purpleBorder}`, background: WARM.purpleTint, color: WARM.purpleText }}
              >
                {t("progressGoalCta")}
              </Link>
            </WarmCard>
          ))}
          <p className="text-[12.5px] font-semibold leading-relaxed" style={{ color: WARM.tertiary }}>
            {t("progressSourceNote")}
          </p>
        </>
      )}

      {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
    </div>
  );
}

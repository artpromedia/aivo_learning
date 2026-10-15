"use client";

/**
 * Caregiver Main Brain view (design handoff MB-05 — board H2).
 *
 * Parent-approved scope only: the caregiver's assigned tasks and the
 * findings the server projects for the caregiver relationship (parent-level
 * plain-language summaries; therapist/teacher detail never travels on this
 * wire — the server strips it by relationship). Caregivers are never
 * presented as holding parent consent authority: decisions stay with the
 * parent unless the tenant's delegation policy says otherwise server-side.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { HandHeart } from "lucide-react";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CareTeamRecommendationList } from "@/components/brain/CareTeamRecommendationList";
import { RoleLensHeader, FieldCapabilityTable, AccessEndedGate, useBrainLens } from "@/components/brain/lens/RoleLens";
import { FindingsFeed } from "@/components/brain/FindingsFeed";
import { TaskCenterCard } from "@/components/brain/TaskCenterCard";
import { HonestState } from "@/components/brain/state-kit";

export default function CaregiverBrainPage() {
  const t = useTranslations("brain.caregiver");
  const scope = useCaregiverScope();
  const learnerId = scope.activeLearnerId;
  // D04: the server projection decides what this caregiver may see; a revoked
  // grant comes back 401 access_revoked and becomes the full ended gate.
  const lens = useBrainLens(learnerId);
  const lensDenied = lens.status === "error" ? (lens.error as { code?: string } | undefined)?.code : null;
  if (lensDenied === "access_revoked") {
    return <AccessEndedGate learnerId={learnerId!} learnerName={scope.nameFor(learnerId!) ?? ""} endedAt={null} />;
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      {learnerId ? <RoleLensHeader learnerId={learnerId} /> : null}
      <header className="flex items-center gap-2">
        <HandHeart className="h-5 w-5 text-primary" aria-hidden />
        <div>
          <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
          <p className="text-[12px] text-muted">{t("subtitle")}</p>
        </div>
      </header>
      <TaskCenterCard />
      {scope.status === "loading" ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden />
      ) : learnerId && !scope.suspended && !scope.revoked ? (
        <>
          {/* Read-only recommendations with caregiver copy + engagement
              receipts — decisions stay with the parent (or the school). */}
          <CareTeamRecommendationList learnerId={learnerId} audience="caregiver" />
          <FindingsFeed
            learnerId={learnerId}
            learnerName={scope.nameFor(learnerId) ?? undefined}
          />
          <FieldCapabilityTable learnerId={learnerId} />
        </>
      ) : (
        <HonestState kind="unavailable" />
      )}
    </div>
  );
}

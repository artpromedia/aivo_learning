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
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CareTeamRecommendationList } from "@/components/brain/CareTeamRecommendationList";
import { RoleLensHeader, FieldCapabilityTable, AccessEndedGate, useBrainLens } from "@/components/brain/lens/RoleLens";
import { endedAccessDecision } from "@/lib/ended-grants";
import { FindingsFeed } from "@/components/brain/FindingsFeed";
import { TaskCenterCard } from "@/components/brain/TaskCenterCard";
import { HonestState } from "@/components/brain/state-kit";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

export default function CaregiverBrainPage() {
  const t = useTranslations("brain.caregiver");
  const scope = useCaregiverScope();
  const learnerId = scope.activeLearnerId;
  // D04: the server projection decides what this caregiver may see; a revoked
  // grant comes back 401 access_revoked and becomes the full ended gate.
  const lens = useBrainLens(learnerId);
  const lensDenied = lens.status === "error" ? (lens.error as { code?: string } | undefined)?.code : null;
  if (lensDenied === "access_revoked") {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <AccessEndedGate learnerId={learnerId!} learnerName={scope.nameFor(learnerId!) ?? ""} endedAt={null} />
      </CarePage>
    );
  }
  // D04: the access-list itself proves access ended — the lens call never
  // runs without a learner, so the ended grant drives the gate here.
  const ended = endedAccessDecision({ learners: scope.learners, endedGrants: scope.endedGrants, selectedLearnerId: learnerId });
  if (ended.kind === "ended") {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <AccessEndedGate learnerId={ended.grant.learnerId} learnerName={scope.nameFor(ended.grant.learnerId) ?? ""} endedAt={ended.grant.endedAt} />
      </CarePage>
    );
  }
  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle")} />
      <CareSection title={t("title")}>
      {learnerId ? <RoleLensHeader learnerId={learnerId} /> : null}
      <TaskCenterCard />
      {scope.status === "loading" ? (
        <div className="h-24 animate-pulse rounded-md bg-slate-100" aria-hidden />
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
      </CareSection>
    </CarePage>
  );
}

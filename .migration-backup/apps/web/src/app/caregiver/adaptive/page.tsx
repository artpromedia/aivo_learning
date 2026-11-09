"use client";

/**
 * Caregiver — scoped adaptive overview + contribute evidence
 * (design_handoff_aivo_day_one_intelligence CARE-OVERVIEW-01 /
 * CARE-EVIDENCE-02; caregiver IA: Scoped Overview · Contribute Evidence).
 *
 * Relationship scope is enforced SERVER-SIDE by the existing seams
 * (assertCanReadLearner over guardianIds); this page only chooses which of
 * the caregiver's granted learners to show, via the shell's CaregiverScope.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CareAdaptiveOverviewCard } from "@/components/care-adaptive/CareAdaptiveOverviewCard";
import { ContributeEvidenceForm } from "@/components/care-adaptive/ContributeEvidenceForm";
import { RoleScopedPlacementSummary } from "@/components/care-team/RoleScopedPlacementSummary";
import { CarePage, CarePageHeader, CareSection, CareSkeleton, CareState } from "@/components/care-workspace/CarePage";

export default function CaregiverAdaptivePage() {
  const t = useTranslations("careAdaptive.page");
  const tc = useTranslations("common");
  const scope = useCaregiverScope();
  const learnerId = scope.activeLearnerId;
  const learnerName = (learnerId ? scope.nameFor(learnerId) : null) ?? tc("aLearner");

  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle", { learner: learnerName })} />
      {scope.status === "loading" ? (
        <CareSkeleton label={tc("states.loading")} />
      ) : learnerId && !scope.suspended && !scope.revoked ? (
        <>
          {/* Role-scoped subject placement summary (D01 1j; care-team-view).
              Caregiver is supports-only in v1: the server omits academic levels
              (a locked row), and this page never mounts it inside the shared
              CareAdaptiveOverviewCard (which the therapist adaptive-care page
              also renders). */}
          <CareSection title={t("placementSectionTitle")}>
            <RoleScopedPlacementSummary learnerId={learnerId} role="caregiver" />
          </CareSection>
          <CareSection title={t("overviewSectionTitle")}>
            <CareAdaptiveOverviewCard learnerId={learnerId} />
          </CareSection>
          <CareSection title={t("evidenceSectionTitle")}>
            <ContributeEvidenceForm learnerId={learnerId} />
          </CareSection>
        </>
      ) : (
        <CareState kind="empty" title={t("noLearnerTitle")} body={t("noLearnerBody")} />
      )}
    </CarePage>
  );
}

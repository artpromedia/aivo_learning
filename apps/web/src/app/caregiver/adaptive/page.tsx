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
import { Sparkles } from "lucide-react";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CareAdaptiveOverviewCard } from "@/components/care-adaptive/CareAdaptiveOverviewCard";
import { ContributeEvidenceForm } from "@/components/care-adaptive/ContributeEvidenceForm";
import { RoleScopedPlacementSummary } from "@/components/care-team/RoleScopedPlacementSummary";

export default function CaregiverAdaptivePage() {
  const t = useTranslations("careAdaptive.page");
  const tc = useTranslations("common");
  const scope = useCaregiverScope();
  const learnerId = scope.activeLearnerId;
  const learnerName = (learnerId ? scope.nameFor(learnerId) : null) ?? tc("aLearner");

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <header className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden />
        <div>
          <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
          <p className="text-[12px] text-muted">{t("subtitle", { learner: learnerName })}</p>
        </div>
      </header>
      {scope.status === "loading" ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden />
      ) : learnerId && !scope.suspended && !scope.revoked ? (
        <>
          {/* Role-scoped subject placement summary (D01 1j; care-team-view).
              Caregiver is supports-only in v1: the server omits academic levels
              (a locked row), and this page never mounts it inside the shared
              CareAdaptiveOverviewCard (which the therapist adaptive-care page
              also renders). */}
          <RoleScopedPlacementSummary learnerId={learnerId} role="caregiver" />
          <CareAdaptiveOverviewCard learnerId={learnerId} />
          <ContributeEvidenceForm learnerId={learnerId} />
        </>
      ) : (
        <div className="rounded-[18px] border border-dashed border-default bg-card p-5 text-center">
          <p className="font-heading text-[15px] font-bold text-ink">{t("noLearnerTitle")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("noLearnerBody")}</p>
        </div>
      )}
    </div>
  );
}

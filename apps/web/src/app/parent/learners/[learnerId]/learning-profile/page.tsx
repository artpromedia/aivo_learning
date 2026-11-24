"use client";

/**
 * Learning Profile tab (Station J) — the guardian's view of the canonical
 * adaptive learning profile revision that governs instruction, with the
 * revision-pinned guardian acknowledgement. Everything renders from the
 * assessment-svc family-view projection; see FamilyLearningProfileView.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";
import { useResult } from "@/lib/api/useResult";
import { FamilyLearningProfileView } from "@/components/parent/learning-profile/FamilyLearningProfileView";
import { CrossDomainControlsPanel } from "@/components/parent/cross-domain/CrossDomainControlsPanel";

export default function LearningProfilePage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learningProfile");
  const tc = useTranslations("common");
  const tt = useTranslations("parent.learnerProfile.tabs");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const name = learner.data?.firstName ?? tc("aLearner");

  return (
    <div>
      <ParentSectionHeader title={tt("learningProfile")} description={t("subtitle", { learner: name })} />
      <a className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/profile-review/${encodeURIComponent(learnerId)}`}>Review discovery results</a>
      <FamilyLearningProfileView learnerId={learnerId} learnerName={name} />
      <div className="mt-6">
        <CrossDomainControlsPanel learnerId={learnerId} learnerName={name} />
      </div>
    </div>
  );
}

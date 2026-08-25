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
import { useResult } from "@/lib/api/useResult";
import { FamilyLearningProfileView } from "@/components/parent/learning-profile/FamilyLearningProfileView";

export default function LearningProfilePage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learningProfile");
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const name = learner.data?.firstName ?? tc("aLearner");

  return (
    <div>
      <p className="mb-4 text-[14px] text-muted">{t("subtitle", { learner: name })}</p>
      <FamilyLearningProfileView learnerId={learnerId} learnerName={name} />
    </div>
  );
}

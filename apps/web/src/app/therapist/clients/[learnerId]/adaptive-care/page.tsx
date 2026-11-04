"use client";

/**
 * Therapist — per-client scoped adaptive overview + contribute evidence
 * (design_handoff_aivo_day_one_intelligence CARE-OVERVIEW-01 /
 * CARE-EVIDENCE-02; care-team IA: Scoped Overview · Contribute Evidence).
 *
 * Sibling of the existing clients/[learnerId]/adaptive brain panel — that
 * page stays untouched. The server enforces the therapist's IEP-service
 * caseload relationship (403 otherwise) and serves only aggregate,
 * learner-safe facts; contributions inform supports/access context and
 * never write academic mastery.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CareAdaptiveOverviewCard } from "@/components/care-adaptive/CareAdaptiveOverviewCard";
import { ContributeEvidenceForm } from "@/components/care-adaptive/ContributeEvidenceForm";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

export default function TherapistAdaptiveCarePage() {
  const t = useTranslations("careAdaptive.page");
  const { learnerId } = useParams<{ learnerId: string }>();
  if (!learnerId) return null;
  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("therapistSubtitle")} />
      <CareSection title={t("overviewSectionTitle")}>
        <CareAdaptiveOverviewCard learnerId={learnerId} />
      </CareSection>
      <CareSection title={t("evidenceSectionTitle")}>
        <ContributeEvidenceForm learnerId={learnerId} />
      </CareSection>
    </CarePage>
  );
}

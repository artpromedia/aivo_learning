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
import { Sparkles } from "lucide-react";
import { CareAdaptiveOverviewCard } from "@/components/care-adaptive/CareAdaptiveOverviewCard";
import { ContributeEvidenceForm } from "@/components/care-adaptive/ContributeEvidenceForm";

export default function TherapistAdaptiveCarePage() {
  const t = useTranslations("careAdaptive.page");
  const { learnerId } = useParams<{ learnerId: string }>();
  if (!learnerId) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <header className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden />
        <div>
          <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
          <p className="text-[12px] text-muted">{t("therapistSubtitle")}</p>
        </div>
      </header>
      <CareAdaptiveOverviewCard learnerId={learnerId} />
      <ContributeEvidenceForm learnerId={learnerId} />
    </div>
  );
}

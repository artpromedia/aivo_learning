"use client";
import { useTranslations } from "next-intl";
import type { FamilyLearningProfileViewV2 } from "@/lib/api/family-learning-profile.v2";
import { coverageFor, elaSubdomainRows, placementFor } from "@/lib/family/learning-profile-model.v2";
import { CommunicationProfileCard } from "./CommunicationProfileCard";
import { SELProfileCard } from "./SELProfileCard";
import { SubjectPlacementCard, type AcademicAreaKey } from "./SubjectPlacementCard";

export interface SubjectPlacementOverviewProps {
  view: FamilyLearningProfileViewV2;
  learnerName: string;
  onOpenEvidence?: (areaKey: AcademicAreaKey) => void;
  onResumeAac?: () => void;
}

/**
 * The 2×2 grid: Math · ELA · Speech & language · SEL — always these four, always this order.
 * Any other `academicPlacements` entries (science, social studies…) are simply not tiles here.
 */
export function SubjectPlacementOverview({ view, learnerName, onOpenEvidence, onResumeAac }: SubjectPlacementOverviewProps) {
  const t = useTranslations("parent.learningProfile.fourAreas");
  const elaArea = view.discovery?.areas.find((a) => a.key === "ela");
  return (
    <section aria-label={t("title")} data-testid="subject-placement-overview">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display text-[15px] font-bold text-ink">{t("title")}</h2>
        <span className="text-xs text-muted">{t("subtitle")}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SubjectPlacementCard areaKey="math" placement={placementFor(view, "math")} coverage={coverageFor(view.discovery, "math")} onOpenEvidence={onOpenEvidence} />
        <SubjectPlacementCard areaKey="ela" placement={placementFor(view, "ela")} coverage={coverageFor(view.discovery, "ela")} coverageLabel={elaArea?.detail} subdomains={elaSubdomainRows(view)} onOpenEvidence={onOpenEvidence} />
        <CommunicationProfileCard profile={view.communicationProfile ?? null} coverage={coverageFor(view.discovery, "speech")} learnerName={learnerName} onResumeAac={onResumeAac} />
        <SELProfileCard profile={view.selProfile ?? null} coverage={coverageFor(view.discovery, "sel")} />
      </div>
    </section>
  );
}

"use client";

/**
 * Therapist adaptive panel (design handoff MB-05 — board H1).
 *
 * Discipline-relevant scope only: access barriers, support/prompt
 * responsiveness, and regulation-adjacent findings. The server enforces
 * the therapist's caseload relationship (403 otherwise) and projects
 * therapist-facing explanation strings; instructional detail and parent-
 * private content never travel on these wires. The evidence table here is
 * the access-focused slice: outcomes, support levels, input modes.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { HeartHandshake } from "lucide-react";
import { CareTeamRecommendationList } from "@/components/brain/CareTeamRecommendationList";
import { FindingsFeed } from "@/components/brain/FindingsFeed";
import { SkillEvidenceTable } from "@/components/brain/SkillEvidenceTable";
import { TaskCenterCard } from "@/components/brain/TaskCenterCard";
import { TeamBrainSection } from "@/components/brain-clone/TeamBrainSection";
import { RoleScopedPlacementSummary } from "@/components/care-team/RoleScopedPlacementSummary";
import { RoleLensHeader, FieldCapabilityTable } from "@/components/brain/lens/RoleLens";

export default function TherapistAdaptivePage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("brain.therapist");
  if (!learnerId) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      {/* D04: the therapist lens — therapy + access fields per §18. */}
      <RoleLensHeader learnerId={learnerId} />
      <FieldCapabilityTable learnerId={learnerId} />
      <header className="flex items-center gap-2">
        <HeartHandshake className="h-5 w-5 text-primary" aria-hidden />
        <div>
          <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
          <p className="text-[12px] text-muted">{t("subtitle")}</p>
        </div>
      </header>
      {/* Role-scoped subject placement summary (D01 1i; care-team-view). The
          therapist projection leads with communication/SEL and shows academic
          ACCESS context; omitted groups render as locked rows. */}
      <RoleScopedPlacementSummary
        learnerId={learnerId}
        role="therapist"
        inputHref={`/assessment/${encodeURIComponent(learnerId)}`}
      />
      {/* R2 — discipline-relevant Learning Brain summary (design doc 04 §2; wire BC-08).
          "Add your input" routes to the existing therapist assessment instrument. */}
      <TeamBrainSection
        learnerId={learnerId}
        role="therapist"
        suggestHref={`/assessment/${encodeURIComponent(learnerId)}`}
      />
      <TaskCenterCard />
      {/* Read-only recommendations with therapist copy + engagement receipts —
          therapists are never a deciding role (recommendation-svc policy). */}
      <CareTeamRecommendationList learnerId={learnerId} audience="therapist" />
      <FindingsFeed learnerId={learnerId} />
      <SkillEvidenceTable learnerId={learnerId} limit={40} />
    </div>
  );
}

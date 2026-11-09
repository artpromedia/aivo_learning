"use client";

/**
 * Parent Main Brain workspace (design handoff MB-01 — boards P1/P2).
 *
 * The standing three-concept picture plus the closed loop's outputs:
 *   - progress + adaptation decisions (existing explainability card —
 *     target never lowered, presented level, six honest states);
 *   - monitor findings with parent-projected explanations (BD-01);
 *   - the immutable evidence behind them (BD-02);
 *   - pending recommendations (existing approvals card — parent decides);
 *   - the durable task center (BD-12).
 * Every value is server-derived; missing data renders honest states.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BrainCircuit } from "lucide-react";
import { AdaptationExplainabilityCard } from "@/components/parent/AdaptationExplainabilityCard";
import { RecommendationApprovalsCard } from "@/components/parent/RecommendationApprovalsCard";
import { FindingsFeed } from "@/components/brain/FindingsFeed";
import { SkillEvidenceTable } from "@/components/brain/SkillEvidenceTable";
import { TaskCenterCard } from "@/components/brain/TaskCenterCard";
import { RoleLensHeader, FieldCapabilityTable, AccessEndedGate, useBrainLens } from "@/components/brain/lens/RoleLens";

export default function ParentBrainPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("brain.parent");
  const lens = useBrainLens(learnerId ?? null);
  if (!learnerId) return null;
  const denied = lens.status === "error" ? (lens.error as { code?: string } | undefined)?.code : null;
  if (denied === "access_revoked") {
    return <AccessEndedGate learnerId={learnerId} learnerName={t("title")} endedAt={null} />;
  }
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="mb-1 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
          <BrainCircuit className="size-5 text-action" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">{t("subtitle")}</p>
        </div>
      </header>
      <RoleLensHeader learnerId={learnerId} />
      <FieldCapabilityTable learnerId={learnerId} />
      <TaskCenterCard />
      <RecommendationApprovalsCard learnerId={learnerId} />
      <FindingsFeed learnerId={learnerId} />
      <AdaptationExplainabilityCard learnerId={learnerId} />
      <SkillEvidenceTable learnerId={learnerId} />
    </div>
  );
}

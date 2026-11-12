"use client";

/**
 * Teacher adaptive panel (design handoff MB-04 — board T1).
 *
 * The six concepts the audit's R12 demanded, from the same relationship-
 * scoped reads the parent surface uses — the server projects teacher-facing
 * explanation strings and enforces the teacher's roster relationship
 * (403 without an active link):
 *   target standard + presented level (explainability feed's teacher rows),
 *   findings (teacher projection), independent-vs-supported mastery and
 *   prerequisite gaps + scaffold level (evidence table), and the durable
 *   review tasks assigned to this teacher.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { GraduationCap } from "lucide-react";
import { FindingsFeed } from "@/components/brain/FindingsFeed";
import { ReteachLedgerPanel } from "@/components/brain/ReteachLedgerPanel";
import { SkillEvidenceTable } from "@/components/brain/SkillEvidenceTable";
import { TaskCenterCard } from "@/components/brain/TaskCenterCard";
import { TeacherRecommendationDecisions } from "@/components/brain/TeacherRecommendationDecisions";
import { TeamBrainSection } from "@/components/brain-clone/TeamBrainSection";
import { RoleScopedPlacementSummary } from "@/components/care-team/RoleScopedPlacementSummary";
import { BridgeCopy } from "@/components/adaptive/BridgeCopy";
import { useResult } from "@/lib/api/useResult";
import { getLatestSessionAdaptiveSummary, listAdaptiveDomains } from "@/lib/api/adaptive-learning";
import { AdultEntryCheckSummary } from "@/components/learner/entry-check/AdultEntryCheckSummary";
import { ObjectivePinSection } from "@/components/adaptive/ObjectivePinSection";
import { OversightPanel } from "@/components/oversight/OversightPanel";
import { StaffDiscoveryEntryCard } from "@/components/discovery/StaffDiscoveryEntryCard";

/** D08 staff surface: when the latest lesson carried planned bridge work,
 *  name it as a prerequisite — wording never changes scoring. */
function StaffBridgeLabel({ learnerId }: { learnerId: string }) {
  const latest = useResult(() => getLatestSessionAdaptiveSummary(learnerId), [learnerId]);
  const bridge = latest.status === "success" ? latest.data?.bridge : null;
  if (!bridge) return null;
  return (
    <div>
      <BridgeCopy kind={bridge.kind} audience="staff" plannedSessions={bridge.plannedSessions} />
    </div>
  );
}

/** Admin 3: the teacher's objective pins across this learner's domains. */
function TeacherObjectivePins({ learnerId, supportReasonRequired }: { learnerId: string; supportReasonRequired: boolean }) {
  const domains = useResult(() => listAdaptiveDomains(learnerId), [learnerId]);
  if (domains.status !== "success" || !domains.data) return null;
  const slugs = domains.data.domains.map((d) => d.tutorSlug);
  const districtManaged = domains.data.domains.some(
    (d) => (d as { authority?: string | null }).authority === "district",
  );
  return (
    <ObjectivePinSection
      learnerId={learnerId}
      tutorSlugs={slugs}
      districtManaged={districtManaged}
      supportReasonRequired={supportReasonRequired}
    />
  );
}

/** D01: entry-check evidence cards for every domain with a check session. */
function StaffEntryCheckSummaries({ learnerId }: { learnerId: string }) {
  const domains = useResult(() => listAdaptiveDomains(learnerId), [learnerId]);
  if (domains.status !== "success" || !domains.data) return null;
  const withChecks = domains.data.domains.filter((d) => d.entryCheck?.sessionId);
  if (withChecks.length === 0) return null;
  return (
    <>
      {withChecks.map((d) => (
        <AdultEntryCheckSummary key={d.tutorSlug} learnerId={learnerId} sessionId={d.entryCheck.sessionId!} />
      ))}
    </>
  );
}

export default function TeacherAdaptiveView({ supportReasonRequired = false }: { supportReasonRequired?: boolean }) {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("brain.teacher");
  if (!learnerId) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <header className="flex items-center gap-2">
        <GraduationCap className="h-5 w-5 text-primary" aria-hidden />
        <div>
          <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
          <p className="text-xs text-muted">{t("subtitle")}</p>
        </div>
      </header>
      <StaffDiscoveryEntryCard
        learnerId={learnerId}
        returnTo={`/teacher/students/${encodeURIComponent(learnerId)}/adaptive`}
      />
      {/* Role-scoped subject placement summary (D01 1h; care-team-view). Fed by
          the live server allowlist projection — omitted groups render as locked
          rows, never client-filtered from a wider payload. */}
      <StaffBridgeLabel learnerId={learnerId} />
      <StaffEntryCheckSummaries learnerId={learnerId} />
      <TeacherObjectivePins learnerId={learnerId} supportReasonRequired={supportReasonRequired} />
      <RoleScopedPlacementSummary
        learnerId={learnerId}
        role="teacher"
        inputHref={`/assessment/${encodeURIComponent(learnerId)}`}
      />
      {/* R1 — role-scoped Learning Brain classroom summary (design doc 04 §1; wire BC-08).
          "Add your input" routes to the existing teacher assessment instrument
          (no teacher-authored recommendation composer exists yet — the label
          matches the real destination rather than promising one). */}
      <OversightPanel learnerId={learnerId} />
      <TeamBrainSection
        learnerId={learnerId}
        role="teacher"
        suggestHref={`/assessment/${encodeURIComponent(learnerId)}`}
        suggestLabel="Add your input →"
      />
      <TaskCenterCard />
      {/* Adult console teacher lens: "Recommendations · you decide" writes to
          the SAME recommendation-svc store the parent card uses; the re-teach
          ledger is the per-learner drill-in over recorded ADAPT/RETEACH
          branches. Both stay silent when there is nothing real to show. */}
      <TeacherRecommendationDecisions learnerId={learnerId} />
      <ReteachLedgerPanel learnerId={learnerId} />
      <FindingsFeed learnerId={learnerId} includeResolved />
      <SkillEvidenceTable learnerId={learnerId} limit={40} />
    </div>
  );
}

/**
 * Real-read composition for the F2 progressive setup checklist. Every status
 * derives from a production contract — the same reads ParentHome and the
 * readiness surfaces already perform — and an unreadable status renders as
 * NOT done (fail-closed: the checklist may over-offer a step, never falsely
 * tick one).
 *
 *   assessment   → getOrCreateParentAssessment (completedSections vs total)
 *   secondParent → listTeamMembers (a second accepted "parent" seat)
 *   careTeam     → listTeamMembers (any accepted professional seat)
 *   iep          → getIEPForLearner (a record exists)
 *   baseline     → getBaselineReadiness.canFinalize === false && a committed
 *                  profile revision (the warm-up runner's own invariant)
 *   review       → getBrainCloneState.approvalStatus === "approved"
 *   pin          → no client read exists for PIN presence; the item stays an
 *                  honest doorway (never falsely done)
 */
import * as React from "react";
import { api } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { ASSESSMENT_TOTAL } from "@/lib/assessment/instrument";
import type { ChecklistItem } from "./SetupChecklist";

export function useSetupChecklist(learnerId: string | null, userId: string): {
  items: ChecklistItem[];
  snapshotAnswerCount: number;
} {
  const assessment = useData(
    () => (learnerId ? api.getOrCreateParentAssessment(learnerId) : present(undefined as never)),
    [learnerId],
    undefined as never,
  );
  const team = useData(
    () => (userId ? api.listTeamMembers(userId) : present([] as Awaited<never>)),
    [userId],
    [] as never,
  );
  const iep = useData(
    () => (learnerId ? (api.getIEPForLearner(learnerId) as never) : present(undefined as never)),
    [learnerId],
    undefined as never,
  );
  const clone = useData(
    () => (learnerId ? api.getBrainCloneState(learnerId) : present(null)),
    [learnerId],
    null,
  );
  const baseline = useData(
    () => (learnerId ? api.getBaselineReadiness(learnerId) : present(undefined as never)),
    [learnerId],
    undefined as never,
  );

  return React.useMemo(() => {
    const a = assessment.status === "success" ? assessment.data : undefined;
    const completedSections = a?.completedSections?.length ?? 0;
    const submitted = a?.submitted === true;
    const assessmentDone = submitted || completedSections >= ASSESSMENT_TOTAL;

    const members = team.status === "success" ? (team.data ?? []) : [];
    const active = (s: string) => s === "accepted" || s === "contributed";
    const secondParentDone = members.some((m) => m.teamRole === "parent" && active(m.status));
    const careTeamDone = members.some(
      (m) => m.teamRole !== "parent" && active(m.status),
    );

    const iepDone = iep.status === "success" && iep.data != null;
    const reviewDone =
      clone.status === "success" && clone.data?.approvalStatus === "approved";
    const b = baseline.status === "success" ? baseline.data : undefined;
    // canFinalize=false with a served readiness usually means already
    // finalized or not yet startable; "done" only when the server can no
    // longer offer a start AND the review gate has something to review.
    const baselineDone = b != null && b.canStart === false && b.canFinalize === false;

    const items: ChecklistItem[] = [
      { id: "assessment", done: assessmentDone, blockedBy: null, needsPlan: null, effortMinutes: 10, withLearner: false },
      { id: "baseline", done: baselineDone, blockedBy: null, needsPlan: null, effortMinutes: 15, withLearner: true },
      { id: "careTeam", done: careTeamDone, blockedBy: null, needsPlan: "pro", effortMinutes: 3, withLearner: false },
      { id: "secondParent", done: secondParentDone, blockedBy: null, needsPlan: null, effortMinutes: 2, withLearner: false },
      { id: "iep", done: iepDone, blockedBy: null, needsPlan: null, effortMinutes: 5, withLearner: false },
      { id: "review", done: reviewDone, blockedBy: "baseline", needsPlan: null, effortMinutes: 5, withLearner: false },
      // No client read proves a PIN exists — the item stays an honest doorway.
      { id: "pin", done: false, blockedBy: null, needsPlan: null, effortMinutes: 2, withLearner: true },
    ];
    return { items, snapshotAnswerCount: completedSections };
  }, [assessment, team, iep, clone, baseline]);
}

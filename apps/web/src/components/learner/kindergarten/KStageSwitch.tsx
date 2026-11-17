"use client";

/**
 * The stage page's K switch (contract K2 "Stage mounting"). Asks tutor-svc's
 * eligibility route — the same canonical context / planning-band resolution
 * the open performs, creating nothing — and renders the kindergarten stage
 * when the learner's planning band is K; otherwise the lesson shell the page
 * passed as `fallback`, unchanged. While the answer is pending nothing
 * learner-facing is claimed. A failed eligibility read falls back to the
 * lesson shell (the K path is only ever taken on a positive server answer).
 */
import * as React from "react";
import { getKLessonEligibility } from "@/lib/api/k-lessons";

export interface KStageSwitchProps {
  learnerId: string;
  tutorKey: string;
  assignmentId?: string;
  assignmentVersion?: number;
  /** The kindergarten stage, rendered when eligible. */
  kStage: React.ReactNode;
  /** The lesson shell, rendered otherwise (and on a failed read). */
  fallback: React.ReactNode;
}

export function KStageSwitch({ learnerId, tutorKey, assignmentId, assignmentVersion, kStage, fallback }: KStageSwitchProps) {
  const [eligible, setEligible] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    let live = true;
    setEligible(null);
    const req = assignmentId
      ? getKLessonEligibility(learnerId, tutorKey, { assignmentId, assignmentVersion })
      : getKLessonEligibility(learnerId, tutorKey);
    void req.then((res) => {
      if (!live) return;
      setEligible(res.status === "success" && res.data?.eligible === true);
    });
    return () => {
      live = false;
    };
  }, [learnerId, tutorKey, assignmentId, assignmentVersion]);
  if (eligible === null) return <div aria-busy="true" data-testid="k-stage-switch-pending" />;
  return <>{eligible ? kStage : fallback}</>;
}

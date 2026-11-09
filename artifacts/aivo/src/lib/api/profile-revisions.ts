/**
 * Canonical learner-adaptive-profile revision history (assessment-svc,
 * BD-05 read path):
 *
 *   GET /api/assessments/learner/:learnerId/profile/revisions
 *
 * Reached through the BFF assessment proxy with the caller's own identity —
 * the route is relationship-scoped server-side (a parent reads only their
 * own learner). Rows are SUMMARIES (version, trigger, review state, dates);
 * profile contents never travel on this wire. The revision triggers are the
 * design's vocabulary: "baseline" (finalize), "evidence_synthesis"
 * (ledger synthesis), "recommendation_effect" (BD-15 — an applied
 * recommendation appended a governed revision).
 *
 * Quiet-surface contract: 404 (no profile yet) and the synthesis
 * feature-gate resolve to an empty list — a real "no history", never an
 * error card.
 */
import type { ID, Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

export interface ProfileRevisionSummary {
  id: string;
  profileVersion: number;
  revisionReason: string;
  reviewStatus: "pending_review" | "approved" | "rejected" | "superseded" | string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
}

export async function listProfileRevisions(
  learnerId: ID,
): Promise<Result<ProfileRevisionSummary[]>> {
  const res = await viaService<{ revisions?: ProfileRevisionSummary[] }, ProfileRevisionSummary[]>(
    "assessment",
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/revisions`,
    (w) => (Array.isArray(w?.revisions) ? w.revisions : []),
    () => Promise.resolve({ status: "success", data: [] }),
  );
  // No profile on file / synthesis gate off are real "no history" answers.
  if (res.status === "error" && (res.error?.code === "SVC_404" || res.error?.code === "SVC_403")) {
    return { status: "success", data: [] };
  }
  return res;
}

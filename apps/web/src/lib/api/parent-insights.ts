/**
 * Parent-assessment insight profile read (assessment-svc, audited route):
 *
 *   GET /api/assessments/parent/:learnerId/insights
 *
 * Reached through the BFF proxy (`/api/bff/assessment/...`) like the adaptive
 * baseline. The wire is the full `ParentAssessmentInsightProfile`; this client
 * carries only the REFERRAL-SAFE slice the Brain Clone watch §3 renders
 * (design_handoff_brain_clone doc 07 row 13: "groups, confidence,
 * referral-safe summaries") — strengths/interests with their evidence source
 * and the non-diagnostic boundary disclaimer. Clinical-adjacent domains,
 * contradictions and referral indicators deliberately do NOT travel through
 * this client; they belong to dedicated review surfaces.
 *
 * Quiet-surface contract: 404 (no completed parent assessment yet) resolves
 * to `null` — a real "nothing to show", never an error card.
 */
import type { ID, Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

export interface ParentInsightItem {
  domain: string;
  claim: string;
  /** parent | teacher | therapist informant attribution (server-provided). */
  evidenceSource: { kind?: string; label?: string } | string;
  confidence: number; // 0..1 (reported evidence is server-capped at moderate)
  alternativeInterpretation: string;
}

export interface ParentInsightSummary {
  strengths: ParentInsightItem[];
  interests: ParentInsightItem[];
  /** Non-diagnostic boundary language — rendered verbatim, never reworded. */
  disclaimer: string;
}

interface Wire {
  profile?: {
    strengths?: ParentInsightItem[];
    interests?: ParentInsightItem[];
    boundary?: { disclaimer?: string };
  };
}

export async function getParentInsightSummary(
  learnerId: ID,
): Promise<Result<ParentInsightSummary | null>> {
  const res = await viaService<Wire, ParentInsightSummary | null>(
    "assessment",
    `/api/assessments/parent/${encodeURIComponent(learnerId)}/insights`,
    (w) =>
      w?.profile
        ? {
            strengths: w.profile.strengths ?? [],
            interests: w.profile.interests ?? [],
            disclaimer: w.profile.boundary?.disclaimer ?? "",
          }
        : null,
    () => Promise.resolve({ status: "success", data: null }),
  );
  // No completed parent assessment yet is a REAL answer, not a failure.
  if (res.status === "error" && res.error?.code === "SVC_404") {
    return { status: "success", data: null };
  }
  return res;
}

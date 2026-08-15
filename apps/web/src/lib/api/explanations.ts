/**
 * Adaptation-explanation reads — the shared AdaptationExplanation contract
 * (@aivo/aivo-intelligence-contracts explanation.ts) served by learning-svc:
 *
 *   GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptation-explanation
 *
 * One record answers "Why this lesson?" for both registers: the
 * learner-safe sentence for the learner chip, and the adult explanation
 * (provenance, uncertainty, pins) for parent/teacher receipts. Reason codes
 * come from the closed 12-code library — copy is derived from the code, never
 * free-typed.
 *
 * Honesty: 404 from the service means no decision row exists for the session.
 * That is a real answer ("nothing to explain"), surfaced as status
 * "no_decision" — callers render nothing or an honest empty state, never a
 * fabricated explanation.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

const SVC = "learning";

/** Closed 12-code reason library (wire mirror of @aivo/aivo-intelligence-contracts explanation.ts — the service validates against the real contract; this app-side type follows it). */
export type ExplanationReasonCode =
  | "PREREQ_BRIDGE"
  | "CURRICULUM_ASSIGN"
  | "MASTERY_GAP"
  | "RETRIEVAL_PRACTICE"
  | "RECENT_DIFFICULTY"
  | "A11Y_PREFERENCE"
  | "ACCOM_APPROVED"
  | "INTEREST_APPLIED"
  | "INDEP_SUPPORT_GAP"
  | "EVIDENCE_STALE"
  | "EVIDENCE_LOW"
  | "SERVICE_FALLBACK";

export interface AdaptationExplanation {
  decisionId: string;
  learnerId: string;
  sessionId: string | null;
  decisionType:
    | "lesson_selection"
    | "tutor_selection"
    | "difficulty_adjustment"
    | "support_applied"
    | "mid_lesson_change"
    | "next_step"
    | "session_fallback";
  reasonCodes: ExplanationReasonCode[];
  learnerSafeExplanation: string;
  adultExplanation: string;
  evidenceRefs: string[];
  evidenceChannels: ("independent" | "supported")[];
  curriculumTarget: string | null;
  accessPlan: string | null;
  masteryOutcome: string | null;
  confidence: "high_confidence" | "early_signal" | "needs_more_evidence";
  uncertainty: string | null;
  freshness: "fresh" | "aging" | "insufficient";
  profileRevision: string | null;
  curriculumVersion: string | null;
  modelVersion: string | null;
  fallbackReason: string | null;
  createdAt: string;
}

export async function getAdaptationExplanation(
  learnerId: string,
  sessionId: string,
): Promise<Result<AdaptationExplanation | null>> {
  const res = await viaService<{ explanation?: AdaptationExplanation }, AdaptationExplanation | null>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/sessions/${encodeURIComponent(sessionId)}/adaptation-explanation`,
    (w) => w.explanation ?? null,
    // Fixture mode has no explanation fixtures: absence is the honest demo state.
    async () => ({ status: "success", data: null }),
  );
  // 404 = no decision row recorded for the session. That is a real answer
  // ("nothing to explain"), not an error — callers fall back to curriculum
  // provenance rather than rendering a failure.
  if (res.status === "error" && res.error?.code === "SVC_404") {
    return { status: "success", data: null };
  }
  return res;
}

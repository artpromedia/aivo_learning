/**
 * Adaptive-learning read APIs (learning-svc) — the explainability +
 * progress-to-grade-level surfaces the adult dashboards read.
 *
 * Wire shapes match services/learning-svc/src/routes/adaptive.ts exactly:
 *
 *   GET /api/learning/learners/:learnerId/adaptation-explainability
 *   GET /api/learning/learners/:learnerId/progress-to-grade-level
 *
 * Reads go through the BFF (`/api/bff/learning/...`); when LEARNING_SVC_URL
 * is unset the BFF answers 503 SERVICE_UNCONFIGURED and the caller
 * (AdaptationExplainabilityCard) renders nothing — a quiet surface, never a
 * parent-facing error.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";
import type { CurrentSkillEvidence } from "@aivo/scoring";

const SVC = "learning";

/** One persisted adaptation decision with its audience-facing summaries. */
export interface AdaptationExplainabilityEvent {
  id: string;
  decision: string;
  parentFacingSummary: string;
  teacherFacingSummary: string;
  learnerFacingSummary: string;
  confidence: number;
  createdAt: string | null;
  lessonSessionId: string | null;
}

/** Honest per-outcome skill counts (distinct skills by LATEST outcome). */
export interface MasteryOutcomeCounts {
  masteredIndependent: number;
  masteredWithSupport: number;
  emerging: number;
  prerequisiteGap: number;
  accessBarrier: number;
  notAssessed: number;
}

export interface SubjectProgress {
  subjectKey: string;
  /** Enrolled grade band — the curriculum target, never lowered by access. */
  gradeBand: string | null;
  /** Band the material is currently PRESENTED at. */
  deliveryLevel: string | null;
  /** gradeBand − deliveryLevel in bands (0 = presented at grade level). */
  gapBands: number | null;
  counts: MasteryOutcomeCounts;
  distinctSkills: number;
  latestTargetStandard: unknown;
  lastEvidenceAt: string | null;
}

export interface ProgressToGradeLevel {
  learnerId: string;
  gradeBand: string | null;
  subjects: Record<string, SubjectProgress>;
  evidencePolicy?: { evidenceVersion: string; qualification: string; ownerApprovalRef: string | null };
  currentSkillEvidence?: Array<CurrentSkillEvidence & { readiness: { sufficient: boolean; regression: boolean; approvedForPromotion: boolean; approvedForFade: boolean } }>;
}

function ok<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

/** Recent adaptation decisions for one learner, newest first. */
export function listAdaptationExplainability(
  learnerId: string,
  limit = 6,
): Promise<Result<AdaptationExplainabilityEvent[]>> {
  return viaService<{ events?: AdaptationExplainabilityEvent[] }, AdaptationExplainabilityEvent[]>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/adaptation-explainability?limit=${limit}`,
    (w) => (Array.isArray(w?.events) ? w.events : []),
    () => ok<AdaptationExplainabilityEvent[]>([]),
  );
}

/** Per-subject progress toward the enrolled grade. */
export function getProgressToGradeLevel(
  learnerId: string,
): Promise<Result<ProgressToGradeLevel | null>> {
  return viaService<ProgressToGradeLevel, ProgressToGradeLevel | null>(
    SVC,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/progress-to-grade-level`,
    (w) => (w && typeof w === "object" && w.subjects && w.evidencePolicy?.evidenceVersion === "current-skill-evidence/1" && Array.isArray(w.currentSkillEvidence) ? w : null),
    () => ok<ProgressToGradeLevel | null>(null),
  );
}

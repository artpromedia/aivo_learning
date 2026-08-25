/**
 * Family-facing canonical learning profile (assessment-svc WS5):
 *
 *   GET  /api/assessments/learner/:learnerId/profile/family-view
 *   POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge
 *
 * Wire twin of services/assessment-svc/src/routes/family-learning-profile.ts
 * (familyViewVersion "family-learning-profile/1.0"), reached through the BFF
 * assessment proxy with the caller's own identity. Three separations the
 * server enforces and this client never blurs:
 *   - the MEASURED placement is immutable here — no write on this wire can
 *     carry a level;
 *   - the guardian acknowledgement pins to ONE revision uuid (a superseded
 *     revision answers a typed 409, surfaced as a typed conflict below);
 *   - professional review is its own status, never conflated.
 */
import type { ID, Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export interface FamilyAcademicPlacement {
  subjectKey: string;
  targetGrade: string | null;
  currentIndependentLevel: string | null;
  currentSupportedLevel: string | null;
  currentInstructionalLevel: string | null;
  confidence: number | null;
  evidenceSources: string[];
  /** "point" ONLY when enough independent evidence calibrated an exact level;
   * otherwise "band" — and the band label is the ONLY level display allowed. */
  calibration: "point" | "band";
  bandLabel: string | null;
  /** Present ONLY on point-calibrated placements (server nulls it for bands). */
  exactGradeEquivalent: string | null;
  precisionReason: string | null;
  lastUpdatedAt: string | null;
}

export interface FamilyGuardianAcknowledgement {
  decision: string;
  actorUserId: string;
  actorRole: string;
  note: string | null;
  at: string;
}

export type FamilyProfessionalReviewStatus =
  | "not_required"
  | "pending"
  | "approved"
  | "rejected"
  | "superseded";

export interface FamilyLearningProfileView {
  familyViewVersion: string;
  learnerId: string;
  revisionId: string;
  profileVersion: number;
  revisionReason: string;
  exactEnrolledGrade: string | null;
  normalizedAssessmentBand: string | null;
  targetCurriculumGrade: string | null;
  curriculumFramework: string | null;
  assessmentMethod: string | null;
  calibrationVersion: string | null;
  academicPlacements: FamilyAcademicPlacement[];
  accessProfile: Record<string, unknown>;
  accommodations: unknown[];
  prerequisiteGaps: unknown[];
  communicationProfile: unknown;
  regulationSupports: unknown[];
  strengths: string[];
  interestsAndMotivators: string[];
  evidenceSufficiency: unknown;
  contradictions: unknown[];
  missingEvidence: unknown[];
  fieldProvenanceSummary: Record<
    string,
    { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }
  >;
  evidenceProvenance: unknown[];
  createdAt: string;
  effectiveAt: string;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
  guardianAcknowledgement: FamilyGuardianAcknowledgement | null;
  professionalReviewStatus: FamilyProfessionalReviewStatus;
  newerPendingRevision: { revisionId: string; profileVersion: number } | null;
  /** NOT served by family-view today — typed so an honest chip can render if
   * the server ever adds provenance here. Absent ⇒ NO source chip renders. */
  sourceMode?: string | null;
}

const SVC = "assessment";

function familyProfileUnavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "FAMILY_PROFILE_UNAVAILABLE",
      message: "The learning profile service is not available.",
      ref: "AIVO-FLP-503",
    },
  } as Result<T>);
}

/**
 * The governing revision's family view. Typed resolutions:
 *   - SVC_404 → success(null): no canonical revision exists YET (the server's
 *     no_profile_revision answer) — an honest empty state, not an error card.
 */
export async function getFamilyLearningProfile(
  learnerId: ID,
): Promise<Result<FamilyLearningProfileView | null>> {
  const res = await viaService<FamilyLearningProfileView, FamilyLearningProfileView | null>(
    SVC,
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/family-view`,
    (w) => w,
    () => familyProfileUnavailable<FamilyLearningProfileView | null>(),
  );
  if (res.status === "error" && res.error?.code === "SVC_404") {
    return { status: "success", data: null };
  }
  return res;
}

export type AcknowledgeDecision = "approved" | "changes_requested";

export interface AcknowledgeReceipt {
  acknowledged: boolean;
  replayed: boolean;
  revisionId: string;
  profileVersion: number;
  decision: string;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
}

/**
 * Pin the guardian's acknowledgement to EXACTLY this revision. The body
 * carries decision (+ optional note) and nothing else — placements are not
 * writable from the family surface by construction.
 */
export function acknowledgeProfileRevision(
  learnerId: ID,
  revisionId: ID,
  decision: AcknowledgeDecision,
  note?: string,
): Promise<Result<AcknowledgeReceipt | null>> {
  return viaServiceWrite<AcknowledgeReceipt, AcknowledgeReceipt | null>(
    SVC,
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/revisions/${encodeURIComponent(revisionId)}/acknowledge`,
    { method: "POST", body: note && note.trim() ? { decision, note: note.trim() } : { decision } },
    (w) => w ?? null,
    () => familyProfileUnavailable<AcknowledgeReceipt | null>(),
  );
}

/**
 * Typed acknowledge failures:
 *   - superseded → the server's 409 revision_superseded, carrying the CURRENT
 *     revision facts (the UI refetches and shows "a newer profile exists");
 *   - seat_denied → 403: the caller can read but holds no guardian seat
 *     (guardian_seat_required) or lacks access entirely.
 */
export type AcknowledgeFailure =
  | { kind: "superseded"; currentRevisionId: string | null; currentProfileVersion: number | null }
  | { kind: "seat_denied" }
  | null;

export function acknowledgeFailure(r: Result<AcknowledgeReceipt | null>): AcknowledgeFailure {
  if (r.status !== "error") return null;
  const code = r.error?.code ?? "";
  const details = (r.error?.details ?? {}) as Record<string, unknown>;
  if (code === "SVC_409" && details.error === "revision_superseded") {
    return {
      kind: "superseded",
      currentRevisionId: typeof details.currentRevisionId === "string" ? details.currentRevisionId : null,
      currentProfileVersion:
        typeof details.currentProfileVersion === "number" ? details.currentProfileVersion : null,
    };
  }
  if (code === "SVC_403" || code === "FORBIDDEN") return { kind: "seat_denied" };
  return null;
}

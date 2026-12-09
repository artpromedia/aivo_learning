import {
  CONTINUITY_DECISIONS, CONTINUITY_DECISION_PARTIES, CONTINUITY_RECEIPT_OUTCOMES,
  LEARNER_CONTINUITY_TRANSITION_KINDS, LEARNER_CONTINUITY_TRANSITION_STATUSES,
  type ContinuityEnvelope, type ContinuityPreview, type CreateContinuityTransitionInput,
} from "../contracts/continuity";
import type { Result } from "../contracts/types";

const text = (value: unknown) => typeof value === "string" && value.length > 0;
const strings = (value: unknown) => Array.isArray(value) && value.every(v => typeof v === "string");

export function matchesTransition(
  envelope: ContinuityEnvelope,
  scope: { learnerId?: string; transitionId?: string; draft?: CreateContinuityTransitionInput },
): boolean {
  const t = envelope?.transition;
  if (!t || !text(t.id) || !text(t.learnerId) || !Number.isSafeInteger(t.version) || t.version < 1 ||
      !Number.isSafeInteger(t.previewVersion) || t.previewVersion < 0 ||
      !LEARNER_CONTINUITY_TRANSITION_KINDS.includes(t.kind) || !LEARNER_CONTINUITY_TRANSITION_STATUSES.includes(t.status)) return false;
  if ((scope.transitionId && t.id !== scope.transitionId) || (scope.learnerId && t.learnerId !== scope.learnerId)) return false;
  const d = scope.draft;
  if (d && (t.learnerId !== d.learnerId || t.kind !== d.kind || t.idempotencyKey !== d.idempotencyKey ||
      (d.destinationTenantId !== undefined && t.destinationTenantId !== d.destinationTenantId) ||
      (d.destinationSchoolId !== undefined && t.destinationSchoolId !== d.destinationSchoolId))) return false;
  const { decisions, receipts } = envelope;
  return (decisions === undefined || (Array.isArray(decisions) && decisions.every(row => row?.transitionId === t.id &&
    text(row.id) && CONTINUITY_DECISIONS.includes(row.decision) && CONTINUITY_DECISION_PARTIES.includes(row.party)))) &&
    (receipts === undefined || (Array.isArray(receipts) && receipts.every(row => row?.transitionId === t.id &&
      text(row.id) && text(row.effectKey) && text(row.effectKind) && CONTINUITY_RECEIPT_OUTCOMES.includes(row.outcome))));
}

export function completePreview(p: ContinuityPreview | undefined): boolean {
  return !!p && [p.willLink, p.willTransfer, p.staysPrivate, p.requiresReview, p.unavailable, p.irreversibleExternal,
    p.evidence?.compatible, p.evidence?.incompatible, p.evidence?.stale].every(strings) && typeof p.reassessmentRouted === "boolean";
}

// A successful transport status alone cannot confirm a family-record action.
// Return a normal unavailable state, without exposing an unrelated payload.
export async function checkedContinuity<T>(request: Promise<Result<T>>, matches: (data: T) => boolean): Promise<Result<T>> {
  try {
    const result = await request;
    if (result.status !== "success" || (result.data != null && matches(result.data))) return result;
  } catch {
    // Includes empty 204 receipts passed to a wire adapter.
  }
  return { status: "error", error: { code: "SVC_PARSE", message: "Invalid continuity response", ref: "AIVO-SVC-PARSE" } };
}

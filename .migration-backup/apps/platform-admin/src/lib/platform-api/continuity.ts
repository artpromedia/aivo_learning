import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

export const CONTINUITY_TRANSITION_KINDS = [
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
  "duplicate_review",
  "account_manager_recovery",
] as const;
export type ContinuityTransitionKind = (typeof CONTINUITY_TRANSITION_KINDS)[number];

export const CONTINUITY_TRANSITION_STATUSES = [
  "drafted",
  "previewed",
  "awaiting_decisions",
  "authorized",
  "committing",
  "committed",
  "cancelled",
  "compensated",
  "failed",
] as const;
export type ContinuityTransitionStatus = (typeof CONTINUITY_TRANSITION_STATUSES)[number];

export const CONTINUITY_PARTIES = [
  "source_guardian",
  "source_admin",
  "destination_admin",
  "destination_guardian",
  "platform_reviewer",
  "second_guardian",
] as const;
export type ContinuityParty = (typeof CONTINUITY_PARTIES)[number];
export type ContinuityDecisionValue = "approve" | "reject";
export const CONTINUITY_VERIFICATION_METHODS = ["jwt", "step_up", "guardian_verification", "admin_review"] as const;
export type ContinuityVerificationMethod = (typeof CONTINUITY_VERIFICATION_METHODS)[number];

export const CONTINUITY_LINK_SCOPES = [
  "profile_basics",
  "progress_summary",
  "mastery_estimates",
  "accommodations_active",
  "assessment_history",
  "iep_documents",
  "conversations",
] as const;
export type ContinuityLinkScope = (typeof CONTINUITY_LINK_SCOPES)[number];
export const NEVER_SHARED_CONTINUITY_SCOPES = ["conversations"] as const;

export const CONTINUITY_ERROR_CODES = [
  "TRANSITION_IN_FLIGHT",
  "STALE_PREVIEW",
  "STALE_VERSION",
  "ILLEGAL_TRANSITION",
  "PARTY_NOT_REQUIRED",
  "DECISION_ALREADY_RECORDED",
  "VERIFICATION_REQUIRED",
  "SCOPE_NOT_ALLOWED",
  "CROSS_TENANT_DENIED",
  "NOT_COMPENSABLE",
  "AUTHORITY_REVOKED",
  "IDEMPOTENCY_KEY_REUSED",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN",
] as const;
export type ContinuityErrorCode = (typeof CONTINUITY_ERROR_CODES)[number];
export type ContinuityErrorKey = `errors.${ContinuityErrorCode}`;

export const CONTINUITY_RECEIPT_OUTCOMES = [
  "applied",
  "skipped_already_applied",
  "compensated",
  "not_compensable",
  "failed",
] as const;
export type ContinuityReceiptOutcome = (typeof CONTINUITY_RECEIPT_OUTCOMES)[number];

export interface ContinuityPreview {
  willLink: string[];
  willTransfer: string[];
  staysPrivate: string[];
  requiresReview: string[];
  unavailable: string[];
  evidence: { compatible: string[]; incompatible: string[]; stale: string[] };
  reassessmentRouted: boolean;
  irreversibleExternal: string[];
  willGrant?: Array<{ userId: string; relationship: string }>;
  willEnd?: string[];
  willRevoke?: string[];
  reasons?: Record<string, string>;
}

export interface ContinuityTransition {
  id: string;
  idempotencyKey?: string;
  kind: ContinuityTransitionKind;
  status: ContinuityTransitionStatus;
  learnerId: string;
  sourceTenantId?: string;
  destinationTenantId?: string | null;
  destinationSchoolId?: string | null;
  request?: Record<string, unknown>;
  preview?: ContinuityPreview;
  previewVersion: number;
  requiredDecisions: Array<{ party: ContinuityParty; satisfiedBy?: ContinuityParty; alternatives?: ContinuityParty[] }>;
  verification?: Record<string, { method: ContinuityVerificationMethod; ref: string | null }>;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  lastError?: string | null;
}

export interface ContinuityDecision {
  id: string;
  transitionId?: string;
  party: ContinuityParty;
  decision: ContinuityDecisionValue;
  previewVersion: number;
  verificationMethod?: ContinuityVerificationMethod;
  createdAt?: string;
}

export interface ContinuityReceipt {
  id: string;
  transitionId?: string;
  effectKey: string;
  effectKind: string;
  outcome: ContinuityReceiptOutcome;
  targetKind?: string | null;
  targetId?: string | null;
  detail: Record<string, unknown>;
  createdAt?: string;
}

export interface ContinuityEnvelope {
  source?: { service: "family-svc"; contract: "product-success/v1" };
  asOf?: string;
}
export interface ContinuityTransitionResponse extends ContinuityEnvelope {
  transition: ContinuityTransition | null;
  decisions: ContinuityDecision[];
  receipts: ContinuityReceipt[];
  replayed?: boolean;
}
export interface ContinuityTransitionsResponse extends ContinuityEnvelope {
  transitions: ContinuityTransitionResponse[];
}
export interface ContinuityDuplicateDiscoveryResponse extends ContinuityEnvelope {
  outcome: "none" | "ambiguous" | "candidate";
  candidateId?: string;
}
export interface ContinuityDuplicateResolutionResponse extends ContinuityEnvelope {
  candidate?: { id: string; status: string };
  transition?: ContinuityTransition;
}
export interface ContinuityCreateTransitionInput {
  idempotencyKey: string;
  kind: ContinuityTransitionKind;
  learnerId: string;
  request?: Record<string, unknown>;
  destinationTenantId?: string | null;
  destinationSchoolId?: string | null;
}

const BASE = "family/api/family/continuity";
const emptyDetail = (): ContinuityTransitionResponse => ({ transition: null, decisions: [], receipts: [] });

export const discoverContinuityDuplicates = (input: {
  learnerId: string;
  signals: { externalId?: string; guardianEmailHash?: string; dobHash?: string; nameHash?: string };
}) =>
  bffMutate<ContinuityDuplicateDiscoveryResponse>("POST", `${BASE}/duplicates/discover`, input);

export const resolveContinuityDuplicate = (
  candidateId: string,
  input: {
    resolution: "link" | "dismiss" | "escalate";
    reason: string;
    transitionId?: string;
    scope?: ContinuityLinkScope[];
  },
) =>
  bffMutate<ContinuityDuplicateResolutionResponse>(
    "POST",
    `${BASE}/duplicates/${encodeURIComponent(candidateId)}/resolve`,
    input,
  );

export const createContinuityTransition = (input: ContinuityCreateTransitionInput) =>
  bffMutate<ContinuityTransitionResponse>("POST", `${BASE}/transitions`, input);

export const getContinuityTransition = (transitionId: string): Promise<Result<ContinuityTransitionResponse>> =>
  bffGet(
    `${BASE}/transitions/${encodeURIComponent(transitionId)}`,
    emptyDetail,
  );

export const listContinuityTransitions = (learnerId: string) =>
  bffGet<ContinuityTransitionsResponse>(
    `${BASE}/transitions?learnerId=${encodeURIComponent(learnerId)}`,
    () => ({ transitions: [] }),
  );

export const previewContinuityTransition = (transitionId: string, expectedVersion: number) =>
  bffMutate<ContinuityTransitionResponse & { preview?: ContinuityPreview; previewVersion?: number }>(
    "POST",
    `${BASE}/transitions/${encodeURIComponent(transitionId)}/preview`,
    { expectedVersion },
  );

export const decideContinuityTransition = (
  transitionId: string,
  input: {
    expectedVersion: number;
    previewVersion: number;
    party: ContinuityParty;
    decision: ContinuityDecisionValue;
    verification?: { method: ContinuityVerificationMethod; ref?: string };
  },
) =>
  bffMutate<ContinuityTransitionResponse>(
    "POST",
    `${BASE}/transitions/${encodeURIComponent(transitionId)}/decisions`,
    input,
  );

export const commitContinuityTransition = (transitionId: string, expectedVersion: number) =>
  bffMutate<ContinuityTransitionResponse>(
    "POST",
    `${BASE}/transitions/${encodeURIComponent(transitionId)}/commit`,
    { expectedVersion },
  );

export const cancelContinuityTransition = (transitionId: string, expectedVersion: number, reason: string) =>
  bffMutate<ContinuityTransitionResponse>(
    "POST",
    `${BASE}/transitions/${encodeURIComponent(transitionId)}/cancel`,
    { expectedVersion, reason },
  );

export const compensateContinuityTransition = (transitionId: string, expectedVersion: number, reason: string) =>
  bffMutate<ContinuityTransitionResponse>(
    "POST",
    `${BASE}/transitions/${encodeURIComponent(transitionId)}/compensate`,
    { expectedVersion, reason },
  );

export function isContinuityUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
}

export function hasResolveReason(reason: string): boolean {
  return reason.trim().length > 0;
}

export function isValidRecoveryDraft(learnerId: string, managerUserId: string): boolean {
  return isContinuityUuid(learnerId) && isContinuityUuid(managerUserId);
}

export function isContinuityStaleError(code?: string): boolean {
  return code === "STALE_PREVIEW" || code === "STALE_VERSION";
}

export function stableIdempotencyKey(current: string | null, generate: () => string): string {
  return current ?? generate();
}

export function duplicateOutcomeMessageKey(outcome: ContinuityDuplicateDiscoveryResponse["outcome"]):
  | "duplicate.noCandidate"
  | "duplicate.candidate" {
  return outcome === "candidate" ? "duplicate.candidate" : "duplicate.noCandidate";
}

export function isWaitingForSecondGuardian(transition: ContinuityTransition): boolean {
  return transition.requiredDecisions.some(
    (decision) => decision.party === "second_guardian" && !decision.satisfiedBy,
  );
}

export function pollContinuityCommit(
  initial: ContinuityTransitionResponse,
  read: () => Promise<Result<ContinuityTransitionResponse>>,
  onUpdate: (detail: ContinuityTransitionResponse) => void,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
): Promise<void> {
  return (async () => {
    let detail = initial;
    while (detail.transition?.status === "committing") {
      await wait(1000);
      const result = await read();
      if (result.status !== "success") return;
      detail = result.data;
      onUpdate(detail);
    }
  })();
}

export function continuityErrorKey(code?: string): ContinuityErrorKey | null {
  return code && (CONTINUITY_ERROR_CODES as readonly string[]).includes(code)
    ? `errors.${code as ContinuityErrorCode}`
    : null;
}

export function isContinuityTerminal(status: ContinuityTransitionStatus): boolean {
  return ["committed", "cancelled", "compensated"].includes(status);
}

export const LEARNER_CONTINUITY_TRANSITION_KINDS = [
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
  "duplicate_review",
  "account_manager_recovery",
] as const;
export type LearnerContinuityTransitionKind = (typeof LEARNER_CONTINUITY_TRANSITION_KINDS)[number];

export const LEARNER_CONTINUITY_TRANSITION_STATUSES = [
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
export type LearnerContinuityTransitionStatus = (typeof LEARNER_CONTINUITY_TRANSITION_STATUSES)[number];

export const CONTINUITY_DECISION_PARTIES = [
  "source_guardian",
  "source_admin",
  "destination_admin",
  "destination_guardian",
  "platform_reviewer",
  "second_guardian",
] as const;
export type ContinuityParty = (typeof CONTINUITY_DECISION_PARTIES)[number];

export const CONTINUITY_DECISIONS = ["approve", "reject"] as const;
export type ContinuityDecisionValue = (typeof CONTINUITY_DECISIONS)[number];

export const CONTINUITY_VERIFICATION_METHODS = ["jwt", "step_up", "guardian_verification", "admin_review"] as const;
export type ContinuityVerificationMethod = (typeof CONTINUITY_VERIFICATION_METHODS)[number];

export const LEARNER_RECORD_LINK_SCOPES = [
  "profile_basics",
  "progress_summary",
  "mastery_estimates",
  "accommodations_active",
  "assessment_history",
  "iep_documents",
  "conversations",
] as const;
export type LearnerRecordLinkScope = (typeof LEARNER_RECORD_LINK_SCOPES)[number];
export const LEARNER_RECORD_LINK_NEVER_SHARED = ["conversations"] as const;
export const LINKABLE_CONTINUITY_SCOPES = LEARNER_RECORD_LINK_SCOPES.filter(
  (scope) => !(LEARNER_RECORD_LINK_NEVER_SHARED as readonly string[]).includes(scope),
);

export const CONTINUITY_RECEIPT_OUTCOMES = [
  "applied",
  "skipped_already_applied",
  "compensated",
  "not_compensable",
  "failed",
] as const;
export type ContinuityReceiptOutcome = (typeof CONTINUITY_RECEIPT_OUTCOMES)[number];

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
  framework?: { source: string | null; destination: string | null; known: boolean };
}

export interface ContinuityTransition {
  id: string;
  idempotencyKey?: string;
  kind: LearnerContinuityTransitionKind;
  status: LearnerContinuityTransitionStatus;
  learnerId: string;
  sourceTenantId: string;
  destinationTenantId: string | null;
  destinationSchoolId: string | null;
  request: Record<string, unknown>;
  preview: ContinuityPreview;
  previewVersion: number;
  requiredDecisions: Array<{ party: ContinuityParty; alternatives?: ContinuityParty[]; satisfiedBy?: ContinuityParty }>;
  version: number;
  requestedBy: string;
  requestedByRole: string;
  cancelledBy: string | null;
  cancelReason: string | null;
  committedAt: string | null;
  compensatedAt: string | null;
  compensationReason: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContinuityDecision {
  id: string;
  transitionId: string;
  party: ContinuityParty;
  decision: ContinuityDecisionValue;
  actorId: string;
  actorRole: string;
  actorTenantId: string | null;
  verificationMethod: ContinuityVerificationMethod;
  previewVersion: number;
  note: string | null;
  createdAt: string;
}

export interface ContinuityReceipt {
  id: string;
  transitionId: string;
  effectKey: string;
  effectKind: string;
  outcome: ContinuityReceiptOutcome;
  targetKind: string | null;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

export interface LearnerRecordLink {
  id: string;
  learnerId: string;
  tenantId: string;
  linkedTenantId: string;
  linkedSchoolId: string | null;
  scope: LearnerRecordLinkScope[];
  status: "active" | "ended" | string;
  sourceTransitionId: string | null;
  endedTransitionId: string | null;
  provenance: Record<string, unknown>;
  startedAt: string;
  endedAt: string | null;
}

export interface ContinuityEnvelope {
  transition: ContinuityTransition;
  decisions?: ContinuityDecision[];
  receipts?: ContinuityReceipt[];
  source?: { service: string; contract: string };
  asOf?: string;
}

export interface ContinuityTransitionsResponse {
  transitions: Array<ContinuityEnvelope>;
  source: { service: string; contract: string };
  asOf: string;
}

export interface ContinuityLinksResponse {
  links: LearnerRecordLink[];
  source: { service: string; contract: string };
  asOf: string;
}

export interface CreateContinuityTransitionInput {
  idempotencyKey: string;
  kind: LearnerContinuityTransitionKind;
  learnerId: string;
  destinationTenantId?: string;
  destinationSchoolId?: string;
  request: Record<string, unknown>;
}

export interface ContinuityDecisionInput {
  expectedVersion: number;
  party: ContinuityParty;
  decision: ContinuityDecisionValue;
  previewVersion: number;
  verification: { method: ContinuityVerificationMethod; ref?: string };
  note?: string;
}

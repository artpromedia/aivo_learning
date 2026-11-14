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

// ── B16: destination-school lookup ─────────────────────────────────────────
// GET /api/family/continuity/destinations?learnerId=&q=&kind=[&limit=&cursor=]
// (docs/backend-prek12-adaptive-2026-11-08/contracts-b16-continuity.md).
// Display fields only — the service never returns admin PII, enrolment counts
// or any learner data; `current` marks the learner's own tenant (school_change
// only), which then needs a `schoolId` for a same-tenant change.

export const DESTINATION_LOOKUP_KINDS = ["family_to_school_link", "school_change"] as const;
export type DestinationLookupKind = (typeof DESTINATION_LOOKUP_KINDS)[number];
export const DESTINATION_QUERY_MIN = 2;

export interface ContinuityDestinationSchool {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
}

export interface ContinuityDestination {
  tenantId: string;
  name: string;
  kind: "district" | "school";
  current: boolean;
  schools: ContinuityDestinationSchool[];
}

export interface ContinuityDestinationsResponse {
  destinations: ContinuityDestination[];
  kind: DestinationLookupKind;
  learnerId?: string;
  hasMore: boolean;
  nextCursor: string | null;
  source: { service: string; contract: string };
  asOf: string;
}

export interface ContinuityDestinationsQuery {
  learnerId: string;
  q: string;
  kind: DestinationLookupKind;
  cursor?: string | null;
  limit?: number;
}

/**
 * The typed states a destination search surface renders. `unavailable` is
 * reserved for the service genuinely refusing/being unreachable — never for
 * "no results" (`empty`) or a bad request (`error`) — so the honest
 * unavailable copy appears only when nothing could be asked.
 */
export type DestinationSearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "empty"; query: string }
  | { kind: "error"; code: string }
  | { kind: "forbidden"; code: string }
  | { kind: "unavailable"; code: string }
  | { kind: "success"; query: string; destinations: ContinuityDestination[]; hasMore: boolean; nextCursor: string | null };

const DESTINATION_UNAVAILABLE_CODES = new Set([
  "CONTINUITY_UNAVAILABLE",
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "TIMEOUT",
  "SVC_PARSE",
]);
const DESTINATION_FORBIDDEN_CODES = new Set(["SVC_401", "SVC_403", "SVC_404", "FORBIDDEN", "NOT_FOUND"]);

/** Map a lookup Result onto the closed search-state set (pure; shared by web and native). */
export function destinationSearchStateFromResult(
  query: string,
  result: { status: string; data?: ContinuityDestinationsResponse; error?: { code: string } },
): DestinationSearchState {
  if (result.status === "success" && result.data) {
    const destinations = Array.isArray(result.data.destinations) ? result.data.destinations : [];
    if (destinations.length === 0) return { kind: "empty", query };
    return {
      kind: "success",
      query,
      destinations,
      hasMore: result.data.hasMore === true,
      nextCursor: typeof result.data.nextCursor === "string" ? result.data.nextCursor : null,
    };
  }
  const code = result.error?.code ?? "CONTINUITY_UNAVAILABLE";
  if (DESTINATION_UNAVAILABLE_CODES.has(code) || /^SVC_5\d\d$/.test(code)) return { kind: "unavailable", code };
  if (DESTINATION_FORBIDDEN_CODES.has(code)) return { kind: "forbidden", code };
  return { kind: "error", code };
}

/** The guardian's choice, as sent on the draft: tenant plus an optional school inside it. */
export interface DestinationSelection {
  tenantId: string;
  tenantName: string;
  current: boolean;
  schoolId: string | null;
  schoolName: string | null;
}

/** A same-tenant school change needs a school; everything else may name the whole programme. */
export function destinationSelectionComplete(kind: DestinationLookupKind, selection: DestinationSelection | null): boolean {
  if (!selection) return false;
  if (kind === "school_change" && selection.current && !selection.schoolId) return false;
  return true;
}

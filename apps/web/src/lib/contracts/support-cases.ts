export const SUPPORT_CASE_CATEGORIES = [
  "access_failure",
  "instructional_plateau",
  "repeated_uncertainty",
  "unresolved_conflict",
  "nonclinical_support_need",
] as const;
export type SupportCaseCategory = (typeof SUPPORT_CASE_CATEGORIES)[number];

export const SUPPORT_CASE_STATUSES = [
  "open",
  "assigned",
  "acknowledged",
  "in_progress",
  "awaiting_outcome",
  "escalated",
  "reviewer_unavailable",
  "resolved",
  "closed",
] as const;
export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

export const SUPPORT_CASE_TRANSITIONS: Record<SupportCaseStatus, readonly SupportCaseStatus[]> = {
  open: ["assigned", "escalated", "reviewer_unavailable", "closed"],
  assigned: ["acknowledged", "assigned", "escalated", "reviewer_unavailable", "closed"],
  acknowledged: ["in_progress", "assigned", "escalated", "reviewer_unavailable", "closed"],
  in_progress: ["awaiting_outcome", "assigned", "escalated", "closed"],
  awaiting_outcome: ["resolved", "in_progress", "assigned", "escalated", "closed"],
  escalated: ["assigned", "reviewer_unavailable", "closed"],
  reviewer_unavailable: ["assigned", "escalated", "closed"],
  resolved: ["closed", "in_progress"],
  closed: ["open"],
};

export const SUPPORT_CASE_URGENCIES = ["routine", "elevated", "urgent"] as const;
export const SUPPORT_CASE_ACTION_KINDS = [
  "recommendation_applied",
  "accommodation_requested",
  "instructional_adjustment",
  "human_session",
  "access_fix",
  "referral_nonclinical",
] as const;
export type SupportCaseActionKind = (typeof SUPPORT_CASE_ACTION_KINDS)[number];

export const SUPPORT_CASE_OUTCOME_VERDICTS = [
  "improved",
  "unchanged",
  "worsened",
  "insufficient_evidence",
] as const;
export type SupportCaseOutcomeVerdict = (typeof SUPPORT_CASE_OUTCOME_VERDICTS)[number];

export const SUPPORT_CASE_CLOSURE_REASONS = [
  "resolved_with_evidence",
  "no_longer_applicable",
  "duplicate_of",
  "safeguarding_handoff",
  "learner_left",
] as const;
export type SupportCaseClosureReason = (typeof SUPPORT_CASE_CLOSURE_REASONS)[number];

export interface SupportCaseEvidenceRefs {
  findingIds: string[];
  observationIds: string[];
  recommendationIds: string[];
}

export interface SupportCaseRecord {
  id: string;
  tenantId: string;
  schoolId: string | null;
  learnerId: string;
  category: SupportCaseCategory;
  dedupKey: string;
  status: SupportCaseStatus;
  urgency: (typeof SUPPORT_CASE_URGENCIES)[number];
  safeguardingRef: string | null;
  subjectKey: string | null;
  skillId: string | null;
  evidenceRefs: SupportCaseEvidenceRefs;
  signalCount: number;
  lastSignalAt: string;
  ownerUserId: string | null;
  ownerRole: string | null;
  assignedAt: string | null;
  acknowledgedAt: string | null;
  nextAction: string | null;
  nextActionDueAt: string | null;
  reviewDeadlineAt: string | null;
  escalationRoute: Array<{ level: number; role: string; userId?: string | null }>;
  escalationLevel: number;
  closureCriteria: {
    requiresAppliedAction: boolean;
    requiresOutcomeCheck: boolean;
    outcomeWindowDays: number;
    acceptedReasons: string[];
  };
  safePolicyApplied: { policy: "authored_only+safe_unknown"; appliedAt: string; reason: string } | null;
  resolvedAt: string | null;
  closedAt: string | null;
  closedBy: string | null;
  closureReason: SupportCaseClosureReason | null;
  reopenCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportCaseEvent {
  id: string;
  caseId: string;
  kind: string;
  actorId: string;
  actorRole: string;
  detail: Record<string, unknown>;
  eventKey: string | null;
  createdAt: string;
}

export interface SupportCaseAction {
  id: string;
  caseId: string;
  kind: SupportCaseActionKind;
  receipt: Record<string, unknown>;
  appliedBy: string;
  appliedByRole: string;
  appliedAt: string;
  outcomeCheckDueAt: string;
  outcome: {
    observedAt: string;
    evidenceIds: string[];
    verdict: SupportCaseOutcomeVerdict;
  } | null;
  outcomeRecordedAt: string | null;
  createdAt: string;
}

export interface SupportCaseDetail {
  case: SupportCaseRecord;
  events: SupportCaseEvent[];
  actions: SupportCaseAction[];
}

export interface ReviewerAvailability {
  id: string;
  tenantId: string;
  userId: string;
  status: "available" | "on_leave";
  from: string | null;
  until: string | null;
  backupUserId: string | null;
  note: string | null;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportCaseFilters {
  tenantId: string;
  status?: SupportCaseStatus | "";
  ownerUserId?: string | "";
  learnerId?: string;
}

export type SupportCaseErrorCode =
  | "NOT_FOUND"
  | "STALE_VERSION"
  | "ILLEGAL_TRANSITION"
  | "CLOSURE_CRITERIA_UNMET"
  | "ASSIGNEE_HAS_NO_ACCESS"
  | "RECEIPT_REQUIRED"
  | "VALIDATION_FAILED"
  | "FORBIDDEN";

export interface SupportCaseWriteBody {
  expectedVersion: number;
  [key: string]: unknown;
}

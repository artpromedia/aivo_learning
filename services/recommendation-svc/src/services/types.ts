export type ProfileRecommendationType =
  | "accommodation_add"
  | "accommodation_remove"
  | "functioning_level_change"
  | "delivery_level_change"
  | "mastery_adjustment"
  | "preferred_surface_change"
  | "tutor_strategy_change"
  | "self_regulation_support_add"
  | "sensory_setting_change"
  | "language_support_change"
  | "rebaseline_request"
  | "teacher_review_request";

/** Every effect type the apply layer implements durably. A type outside this
 * list is rejected at creation — never accepted and silently "applied". */
export const IMPLEMENTED_RECOMMENDATION_TYPES: readonly ProfileRecommendationType[] = [
  "accommodation_add",
  "accommodation_remove",
  "functioning_level_change",
  "delivery_level_change",
  "mastery_adjustment",
  "preferred_surface_change",
  "tutor_strategy_change",
  "self_regulation_support_add",
  "sensory_setting_change",
  "language_support_change",
  "rebaseline_request",
  "teacher_review_request",
];

export type EvidenceSource =
  | "baseline"
  | "lesson"
  | "homework"
  | "problem_session"
  | "teacher_observation"
  | "parent_observation"
  | "caregiver_observation"
  | "therapist_observation"
  | "regression_check"
  | "monitor"
  | "tutor_session";

/** Who contributed an observation-derived piece of evidence. */
export type ContributorRole = "parent" | "teacher" | "therapist" | "caregiver";

export interface RecommendationEvidence {
  source: EvidenceSource;
  summary: string;
  occurredAt?: string;
  metric?: string;
  value?: number | string | boolean;
  /** Provenance for caregiver/teacher-derived evidence (G1/G2). */
  contributorRole?: ContributorRole;
  /** Relative confidence weight of this evidence (0–1). */
  weight?: number;
  /** Structured payload carried by the originating signal (e.g. skillId). */
  metadata?: Record<string, unknown>;
}

export interface RecommendationSafety {
  requiresParentApproval: true;
  affectsIEP: boolean;
  affectsInstructionalAccess: boolean;
  reversible: boolean;
}

/**
 * Canonical lifecycle (ADR 0011 §5). Matches the DB CHECK constraint in
 * migration 0176. Legal transitions live in LEGAL_STATUS_TRANSITIONS.
 */
export type RecommendationStatus =
  | "CORROBORATING"
  | "READY_FOR_REVIEW"
  | "PENDING"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "AMENDED"
  | "DECLINED"
  | "DEFERRED"
  | "EXPIRED"
  | "APPLYING"
  | "APPLIED"
  | "FAILED"
  | "SUPERSEDED"
  | "WITHDRAWN";

export const LEGAL_STATUS_TRANSITIONS: Readonly<
  Record<RecommendationStatus, readonly RecommendationStatus[]>
> = {
  CORROBORATING: ["READY_FOR_REVIEW", "PENDING", "EXPIRED", "WITHDRAWN", "SUPERSEDED"],
  READY_FOR_REVIEW: ["PENDING", "EXPIRED", "WITHDRAWN", "SUPERSEDED"],
  PENDING: [
    "APPROVED",
    "AMENDED",
    "DECLINED",
    "DEFERRED",
    "CHANGES_REQUESTED",
    "EXPIRED",
    "WITHDRAWN",
    "SUPERSEDED",
  ],
  CHANGES_REQUESTED: ["PENDING", "DECLINED", "EXPIRED", "WITHDRAWN", "SUPERSEDED"],
  DEFERRED: ["PENDING", "EXPIRED", "WITHDRAWN", "SUPERSEDED"],
  APPROVED: ["APPLYING", "FAILED"],
  AMENDED: ["APPLYING", "FAILED"],
  APPLYING: ["APPLIED", "FAILED"],
  APPLIED: [],
  DECLINED: [],
  EXPIRED: [],
  FAILED: ["PENDING"],
  SUPERSEDED: [],
  WITHDRAWN: [],
};

export function isLegalTransition(from: RecommendationStatus, to: RecommendationStatus): boolean {
  return (LEGAL_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export type EvidenceSufficiency = "insufficient" | "minimal" | "adequate" | "strong";
export type RecommendationSeverity = "info" | "notice" | "warning" | "critical";

export interface RequiredRecipient {
  role: string;
  userId?: string;
}

/**
 * Durable application receipt persisted on APPLIED rows. An APPLIED status
 * without a receipt is a contract violation (CI-gated).
 */
export interface AppliedReceipt {
  profileVersionCreated?: number;
  observedStateVersion?: number;
  rowsTouched: string[];
  outboxEventIds: string[];
  auditRef?: string;
  appliedBy: string;
  appliedRole: string;
  details?: Record<string, unknown>;
}

export interface ProfileRecommendation {
  id: string;
  learnerId: string;
  /** Populated by the store from the authoritative learner row — never from
   *  a request body. */
  tenantId: string;
  schoolId?: string | null;
  districtId?: string | null;
  type: ProfileRecommendationType;
  title: string;
  parentSummary: string;
  teacherSummary?: string | null;
  therapistSummary?: string | null;
  /** Privacy-safe category for district aggregate reporting. */
  districtCategory?: string | null;
  currentValue: unknown;
  proposedValue: unknown;
  amendedValue?: unknown;
  confidence: number;
  evidenceSufficiency: EvidenceSufficiency;
  severity: RecommendationSeverity;
  evidence: RecommendationEvidence[];
  /** Canonical finding that produced this recommendation, when any. */
  findingId?: string | null;
  baseProfileVersion?: number | null;
  baseObservedStateVersion?: number | null;
  safety: RecommendationSafety;
  status: RecommendationStatus;
  /** Stable duplicate-suppression key: `${type}:${subjectKey|skillId|scope}`. */
  dedupKey?: string | null;
  cooldownUntil?: string | null;
  expiresAt?: string | null;
  supersededBy?: string | null;
  decidedBy?: string | null;
  decidedRole?: string | null;
  decidedAt?: string | null;
  appliedReceipt?: AppliedReceipt | null;
  requiredRecipients: RequiredRecipient[];
  modelVersion?: string | null;
  policyVersion?: string | null;
  promptVersion?: string | null;
  createdAt: string;
  updatedAt: string;
  appliedAt?: string;
  declineReason?: string;
}

export interface BrainSnapshot {
  learnerId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  createdAt: string;
}

/** Stable dedup key for a candidate. */
export function dedupKeyFor(
  type: ProfileRecommendationType,
  scope?: string | null,
): string {
  return scope && scope.length > 0 ? `${type}:${scope}` : type;
}

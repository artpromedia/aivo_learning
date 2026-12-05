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
  | "teacher_review_request"
  | "class_objective_update"
  | "curriculum_setup_needed";

/** Informational curriculum cards have no profile mutation effect. */
export const INFORMATIONAL_RECOMMENDATION_TYPES: ReadonlySet<ProfileRecommendationType> = new Set([
  "class_objective_update",
  "curriculum_setup_needed",
]);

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
  | "tutor_session"
  | "curriculum";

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

/**
 * Who governs the decision (migration 0232): 'family_b2c' — the guardian(s)
 * decide (teacher/caregiver only by district delegation); 'school_governed'
 * — school-side roles decide per district policy and parents get a typed
 * refusal instead of a generic policy error. Candidate creators leave the
 * default 'family_b2c'.
 */
export type RecommendationDecisionScope = "family_b2c" | "school_governed";

export interface RequiredRecipient {
  role: string;
  userId?: string;
}

/**
 * The "Not now" suppression window: a decline whose reason starts with
 * "not_now" stamps `cooldownUntil = decidedAt + NOT_NOW_SUPPRESSION_DAYS`
 * on the row, which candidate dedup honours (dedupeAgainstPending). The web
 * client promises this exact window (apps/web recommendation-approvals
 * NOT_NOW_SUPPRESSION_DAYS) — the service-side stamp is what makes the
 * promise true.
 */
export const NOT_NOW_SUPPRESSION_DAYS = 14;

/**
 * Types whose effect is a regulation/communication SUPPORT change. For
 * these, the caregiver + therapist care team is added to
 * requiredRecipients as an INFORM audience (notification fan-out only —
 * decision rights are unchanged and stay with the approval policy).
 * Deliberately conservative: instructional-placement types
 * (delivery_level_change, mastery_adjustment, …) and rebaseline_request
 * stay parent-only; teacher_review_request keeps its teacher audience.
 */
export const CARE_TEAM_INFORM_TYPES: ReadonlySet<ProfileRecommendationType> = new Set([
  "self_regulation_support_add",
  "sensory_setting_change",
  "language_support_change",
]);

/** Default notification audiences for a candidate of the given type. */
export function defaultRequiredRecipients(type: ProfileRecommendationType): RequiredRecipient[] {
  const recipients: RequiredRecipient[] = [{ role: "parent" }];
  if (type === "teacher_review_request" || type === "class_objective_update") recipients.push({ role: "teacher" });
  if (CARE_TEAM_INFORM_TYPES.has(type)) {
    recipients.push({ role: "caregiver" }, { role: "therapist" });
  }
  return recipients;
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
  /** Caregiver projection (migration 0232) — acknowledge/observe audience. */
  caregiverSummary?: string | null;
  /** Age-appropriate learner explanation — NEVER a decision control, and
   *  never served: recommendation reads refuse learner-scoped callers. */
  learnerSummary?: string | null;
  /** Decision governance (migration 0232); absent = 'family_b2c'. */
  decisionScope?: RecommendationDecisionScope;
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

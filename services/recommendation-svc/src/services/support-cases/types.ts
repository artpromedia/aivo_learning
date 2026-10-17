/**
 * F5 — human case resolution: shared record types + typed errors
 * (docs/product-success/feature-contracts.md#f5).
 *
 * Records mirror the frozen `learning_support_cases` /
 * `learning_support_case_events` / `learning_support_case_actions` /
 * `support_reviewer_availability` tables (packages/db/src/schema/support-cases.ts)
 * so the Drizzle store and the in-memory store (dev + route tests) share
 * one shape. Nothing here carries child narrative: a case cites ids only.
 */
import type { SupportCaseCategory, SupportCaseStatus } from "@aivo/db";

export const CONTRACT = "product-success/v1";
export const SERVICE = "recommendation-svc";

/** The existing safe instructional policy F5 only RECORDS (never changes). */
export const SAFE_INSTRUCTIONAL_POLICY = "authored_only+safe_unknown" as const;

export interface EvidenceRefs {
  findingIds: string[];
  observationIds: string[];
  recommendationIds: string[];
}

export interface EscalationStep {
  level: number;
  role: string;
  userId?: string | null;
}

export interface ClosureCriteria {
  requiresAppliedAction: boolean;
  requiresOutcomeCheck: boolean;
  outcomeWindowDays: number;
  acceptedReasons: string[];
}

export interface SafePolicyApplied {
  policy: typeof SAFE_INSTRUCTIONAL_POLICY;
  appliedAt: string;
  reason: string;
}

export interface SupportCaseRecord {
  id: string;
  tenantId: string;
  schoolId: string | null;
  learnerId: string;
  category: SupportCaseCategory;
  dedupKey: string;
  status: SupportCaseStatus;
  urgency: string;
  safeguardingRef: string | null;
  subjectKey: string | null;
  skillId: string | null;
  evidenceRefs: EvidenceRefs;
  signalCount: number;
  lastSignalAt: Date;
  ownerUserId: string | null;
  ownerRole: string | null;
  assignedAt: Date | null;
  acknowledgedAt: Date | null;
  nextAction: string | null;
  nextActionDueAt: Date | null;
  reviewDeadlineAt: Date | null;
  escalationRoute: EscalationStep[];
  escalationLevel: number;
  closureCriteria: ClosureCriteria;
  safePolicyApplied: SafePolicyApplied | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  closedBy: string | null;
  closureReason: string | null;
  reopenCount: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupportCaseEventRecord {
  id: string;
  caseId: string;
  kind: string;
  actorId: string;
  actorRole: string;
  detail: Record<string, unknown>;
  eventKey: string | null;
  createdAt: Date;
}

export interface ActionOutcome {
  observedAt: string;
  evidenceIds: string[];
  verdict: "improved" | "unchanged" | "worsened" | "insufficient_evidence";
}

export interface SupportCaseActionRecord {
  id: string;
  caseId: string;
  kind: string;
  receipt: Record<string, unknown>;
  appliedBy: string;
  appliedByRole: string;
  appliedAt: Date;
  outcomeCheckDueAt: Date;
  outcome: ActionOutcome | null;
  outcomeRecordedAt: Date | null;
  createdAt: Date;
}

export interface ReviewerAvailabilityRecord {
  id: string;
  tenantId: string;
  userId: string;
  status: "available" | "on_leave";
  from: Date | null;
  until: Date | null;
  backupUserId: string | null;
  note: string | null;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Durable `notification_tasks` row the case fans out to (deduped by key). */
export interface CaseNotificationInput {
  tenantId: string;
  schoolId: string | null;
  learnerId: string;
  audienceUserId: string | null;
  audienceRole: string;
  kind: string;
  title: string;
  body: string;
  deepLink: Record<string, unknown>;
  priority: "normal" | "high";
  dedupeKey: string;
}

/** Verified actor recorded on every event. */
export interface CaseActor {
  actorId: string;
  actorRole: string;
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

const STATUS_BY_CODE: Record<SupportCaseErrorCode, number> = {
  NOT_FOUND: 404,
  STALE_VERSION: 409,
  ILLEGAL_TRANSITION: 409,
  CLOSURE_CRITERIA_UNMET: 409,
  ASSIGNEE_HAS_NO_ACCESS: 409,
  RECEIPT_REQUIRED: 400,
  VALIDATION_FAILED: 400,
  FORBIDDEN: 403,
};

export class SupportCaseError extends Error {
  readonly code: SupportCaseErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly fields: Array<{ field: string; code: string }> | undefined;

  constructor(
    code: SupportCaseErrorCode,
    message: string,
    opts: { fields?: Array<{ field: string; code: string }>; retryable?: boolean } = {},
  ) {
    super(message);
    this.name = "SupportCaseError";
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.retryable = opts.retryable ?? code === "STALE_VERSION";
    this.fields = opts.fields;
  }

  toBody(): { error: { code: string; message: string; retryable: boolean; fields?: unknown } } {
    return {
      error: {
        code: this.code,
        message: this.message,
        retryable: this.retryable,
        ...(this.fields ? { fields: this.fields } : {}),
      },
    };
  }
}

export const EMPTY_EVIDENCE: EvidenceRefs = {
  findingIds: [],
  observationIds: [],
  recommendationIds: [],
};

export function normalizeEvidence(input: unknown): EvidenceRefs {
  const obj = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const ids = (v: unknown): string[] =>
    Array.isArray(v)
      ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0))]
      : [];
  return {
    findingIds: ids(obj.findingIds),
    observationIds: ids(obj.observationIds),
    recommendationIds: ids(obj.recommendationIds),
  };
}

export function unionEvidence(a: EvidenceRefs, b: EvidenceRefs): EvidenceRefs {
  return {
    findingIds: [...new Set([...a.findingIds, ...b.findingIds])],
    observationIds: [...new Set([...a.observationIds, ...b.observationIds])],
    recommendationIds: [...new Set([...a.recommendationIds, ...b.recommendationIds])],
  };
}

/** Evidence ids the incoming signal cites that the case does not already hold. */
export function newEvidence(existing: EvidenceRefs, incoming: EvidenceRefs): EvidenceRefs {
  const diff = (have: string[], got: string[]) => got.filter((id) => !have.includes(id));
  return {
    findingIds: diff(existing.findingIds, incoming.findingIds),
    observationIds: diff(existing.observationIds, incoming.observationIds),
    recommendationIds: diff(existing.recommendationIds, incoming.recommendationIds),
  };
}

export function evidenceCount(e: EvidenceRefs): number {
  return e.findingIds.length + e.observationIds.length + e.recommendationIds.length;
}

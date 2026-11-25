/**
 * Browser and owner documents for governed platform configuration changes
 * (staff route API064, `POST /api/staff/v1/operations/config/changes`, owned by admin-svc).
 *
 * One route carries the whole lifecycle. A request without `approvalId` freezes the exact
 * terms and opens an independent `settings` approval. The same maker then repeats the
 * request with the `approvalId` and a step-up handle bound to `actionHash` to apply it.
 * Rollback is a change with `operation: "rollback"` that writes a NEW version restoring a
 * prior one; history is never rewritten.
 */
export const STAFF_CONFIG_CHANGE_PATH = "operations/config/changes" as const;
export const STAFF_CONFIG_RECEIPT_VERSION = "staff-config-change/v1" as const;

export interface StaffConfigApplyRequest {
  operation: "apply";
  domain: string;
  /** The version the change was drafted against. A newer version refuses the change. */
  baseVersion: number;
  /** Typed number/boolean registry fields only. Masked text fields are not editable here. */
  values: Record<string, string | number | boolean>;
  justification: string;
  changeRef: string;
  approvalId?: string;
}
export interface StaffConfigRollbackRequest {
  operation: "rollback";
  domain: string;
  baseVersion: number;
  toVersion: number;
  justification: string;
  /** Defaults to `rollback:v{toVersion}`. */
  changeRef?: string;
  approvalId?: string;
}
export type StaffConfigChangeRequest = StaffConfigApplyRequest | StaffConfigRollbackRequest;

export interface StaffConfigDiffEntry {
  field: string;
  /** Null when the field is a masked text field or did not exist. */
  before: string | null;
  after: string | null;
  masked: boolean;
}
export interface StaffConfigChangeReceipt {
  receiptVersion: typeof STAFF_CONFIG_RECEIPT_VERSION;
  operationId: string;
  approvalId: string;
  domain: string;
  operation: "apply" | "rollback";
  version: number;
  previousVersion: number;
  rolledBackTo: number | null;
  changeRef: string;
  diff: StaffConfigDiffEntry[];
  appliedAt: string;
  auditEventId: string;
  auditEventHash: string;
  auditSequence: string;
  policyVersion: string;
}
export interface StaffConfigPendingReview {
  state: "pending_review";
  approvalId: string;
  actionHash: string;
  expiresAt: string;
  domain: string;
  operation: "apply" | "rollback";
  baseVersion: number;
  requiredReviewerCount: 1;
  replayed?: boolean;
}
export interface StaffConfigApplied {
  state: "applied";
  receipt: StaffConfigChangeReceipt;
  replayed?: boolean;
}
export type StaffConfigChangeResponse = StaffConfigPendingReview | StaffConfigApplied;

/** Refusal codes the owner can return. Anything else is treated as an unavailable owner. */
export const STAFF_CONFIG_REFUSALS = Object.freeze([
  "workforce_session_required", "workforce_session_ended", "step_up_required", "outside_assignment",
  "authority_changed", "idempotency_key_required", "idempotency_key_reused", "invalid_config_change",
  "validation_failed", "unknown_domain", "version_not_found", "no_change", "version_changed",
  "version_conflict", "invalid_approval", "approval_unavailable", "approval_pending", "approval_denied",
  "approval_expired", "change_intent_changed", "approval_refused", "approval_not_executable",
  "action_verification_required", "workforce_identity_unavailable", "policy_owner_unavailable",
  "audit_unavailable",
] as const);
export type StaffConfigRefusal = (typeof STAFF_CONFIG_REFUSALS)[number];

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown, min = 0) => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const text = (v: unknown, max = 160) => typeof v === "string" && v.length > 0 && v.length <= max;
const iso = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v));

function diffEntry(v: unknown): v is StaffConfigDiffEntry {
  return isObject(v) && text(v.field, 64) && typeof v.masked === "boolean" &&
    (v.before === null || typeof v.before === "string") && (v.after === null || typeof v.after === "string") &&
    (!v.masked || (v.before === null && v.after === null));
}

export function isStaffConfigChangeReceipt(v: unknown): v is StaffConfigChangeReceipt {
  return isObject(v) && v.receiptVersion === STAFF_CONFIG_RECEIPT_VERSION && text(v.operationId) && uuid.test(String(v.approvalId)) &&
    text(v.domain, 64) && (v.operation === "apply" || v.operation === "rollback") && count(v.version, 1) &&
    count(v.previousVersion) && (v.rolledBackTo === null || count(v.rolledBackTo, 1)) &&
    (v.operation === "rollback") === (v.rolledBackTo !== null) && text(v.changeRef, 64) &&
    Array.isArray(v.diff) && v.diff.every(diffEntry) && iso(v.appliedAt) && text(v.auditEventId) &&
    typeof v.auditEventHash === "string" && /^[0-9a-f]{64}$/.test(v.auditEventHash) && text(v.auditSequence, 32) && text(v.policyVersion, 64);
}

/** Strict parse of the owner response. A malformed document is never shown as a success. */
export function parseStaffConfigChangeResponse(v: unknown): StaffConfigChangeResponse | null {
  if (!isObject(v) || (v.replayed !== undefined && typeof v.replayed !== "boolean")) return null;
  if (v.state === "pending_review")
    return uuid.test(String(v.approvalId)) && typeof v.actionHash === "string" && /^[0-9a-f]{64}$/.test(v.actionHash) &&
      iso(v.expiresAt) && text(v.domain, 64) && (v.operation === "apply" || v.operation === "rollback") &&
      count(v.baseVersion) && v.requiredReviewerCount === 1 ? v as unknown as StaffConfigPendingReview : null;
  if (v.state === "applied") return isStaffConfigChangeReceipt(v.receipt) ? v as unknown as StaffConfigApplied : null;
  return null;
}

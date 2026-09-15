/**
 * Governance receipt validation (GL-F02).
 *
 * The pre-fix dispatcher treated ANY 2xx with parseable JSON as a
 * confirmation: an explicit body-level `ok: false`, an empty `{}`, a reply
 * for a different subject, and a reply from a different owner all read as
 * success, so a DSAR could be marked fulfilled having erased nothing.
 *
 * A confirmation now requires a DELIBERATE, versioned receipt that echoes
 * the subject / tenant / job the orchestrator asked about. Anything else is
 * a failed owner — never a silent pass.
 */
import { GOVERNANCE_RECEIPT_VERSION } from "@aivo/enterprise-core";
import type { GovernanceOperation } from "@aivo/enterprise-core";

/** Receipt schema versions this orchestrator understands. */
export const SUPPORTED_RECEIPT_VERSIONS: readonly number[] = [GOVERNANCE_RECEIPT_VERSION];

export interface ReceiptExpectation {
  service: string;
  operation: GovernanceOperation;
  subjectId: string;
  subjectType: string;
  /** null when the request itself carried no tenant — then no echo is required. */
  tenantId: string | null;
  dsarId: string | null;
}

export interface ReceiptValidation {
  valid: boolean;
  errors: string[];
  counts: Record<string, number>;
  anonymizedCounts: Record<string, number>;
  bundle?: unknown;
}

function validateCounts(
  raw: unknown,
  field: string,
  errors: string[],
): Record<string, number> {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) {
    errors.push(`${field} must be an object`);
    return {};
  }
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
      errors.push(`${field}.${key} must be an integer`);
      continue;
    }
    if (value < 0) {
      errors.push(`${field}.${key} must be nonnegative`);
      continue;
    }
    out[key] = value;
  }
  return out;
}

/**
 * Validate one owner's reply against what was requested.
 *
 * Rejects: a non-object, an empty object, a missing/unsupported
 * `receiptVersion`, a missing or non-`true` `ok`, an owner/operation
 * mismatch, a subject/tenant/job mismatch, non-integer or negative counts,
 * and (for export) a missing bundle.
 */
export function validateReceipt(raw: unknown, expect: ReceiptExpectation): ReceiptValidation {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, errors: ["receipt is not an object"], counts: {}, anonymizedCounts: {} };
  }
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).length === 0) {
    return { valid: false, errors: ["receipt is empty"], counts: {}, anonymizedCounts: {} };
  }

  if (typeof r.receiptVersion !== "number") {
    errors.push("receiptVersion is required");
  } else if (!SUPPORTED_RECEIPT_VERSIONS.includes(r.receiptVersion)) {
    errors.push(
      `receiptVersion ${r.receiptVersion} unsupported (expected one of ${SUPPORTED_RECEIPT_VERSIONS.join(", ")})`,
    );
  }
  // An HTTP 200 carrying `ok: false` is a REFUSAL. Absent `ok` is not a
  // confirmation either — silence is not consent.
  if (r.ok !== true) {
    errors.push(
      r.ok === false ? "owner refused (ok:false)" : "receipt must carry an explicit ok:true",
    );
  }
  if (r.service !== expect.service) {
    errors.push(`service mismatch: got ${String(r.service)}, expected ${expect.service}`);
  }
  if (r.operation !== expect.operation) {
    errors.push(`operation mismatch: got ${String(r.operation)}, expected ${expect.operation}`);
  }
  if (r.subjectId !== expect.subjectId) {
    errors.push("subjectId mismatch");
  }
  if (r.subjectType !== undefined && r.subjectType !== expect.subjectType) {
    errors.push("subjectType mismatch");
  }
  // Only demand the echo when the orchestrator actually supplied the value:
  // a tenantless / jobless call cannot require the owner to invent one.
  if (expect.tenantId !== null && r.tenantId !== expect.tenantId) {
    errors.push("tenantId mismatch");
  }
  if (expect.dsarId !== null && r.dsarId !== expect.dsarId) {
    errors.push("dsarId mismatch");
  }
  if (r.counts === undefined || r.counts === null) {
    errors.push("counts is required");
  }
  const counts = validateCounts(r.counts, "counts", errors);
  const anonymizedCounts = validateCounts(r.anonymizedCounts, "anonymizedCounts", errors);
  if (expect.operation === "export" && r.bundle === undefined) {
    errors.push("export receipt must carry a bundle");
  }

  return {
    valid: errors.length === 0,
    errors,
    counts,
    anonymizedCounts,
    ...(expect.operation === "export" ? { bundle: r.bundle } : {}),
  };
}

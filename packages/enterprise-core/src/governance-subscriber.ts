/**
 * Governance subscriber contract (Sprint 5 — data governance / DSAR).
 *
 * Every data-owning service mounts `registerGovernanceSubscriber(app, …)`
 * to expose two internal endpoints the data-governance-svc orchestrator
 * fans out to:
 *
 *   POST /__governance/erase   — purge or anonymize all rows for a subject.
 *   POST /__governance/export  — return a structured JSON bundle for a subject.
 *
 * Both are internal-only (guarded by `x-internal-key`) and reply with the
 * affected record counts so the orchestrator can compute a reconciliation
 * checksum. See ADR 0034.
 */
import type { FastifyInstance } from "fastify";
import {
  SensitiveExportFieldError,
  assertNoSensitiveFields,
} from "./governance-export-dto.js";

export interface GovernanceSubjectRequest {
  subjectId: string;
  subjectType: string;
  tenantId: string | null;
  dsarId: string | null;
}

export interface EraseResult {
  /** table/collection -> rows deleted. */
  counts: Record<string, number>;
  /** table/collection -> rows anonymized (kept, but PII scrubbed). */
  anonymizedCounts?: Record<string, number>;
}

export interface ExportResult {
  /** table/collection -> rows included in the bundle. */
  counts: Record<string, number>;
  /** Structured, JSON-serializable payload for the subject. */
  bundle: unknown;
}

export interface GovernanceHandlers {
  /** Logical service name, echoed back to the orchestrator. */
  service: string;
  erase: (req: GovernanceSubjectRequest) => Promise<EraseResult> | EraseResult;
  export: (req: GovernanceSubjectRequest) => Promise<ExportResult> | ExportResult;
  /**
   * Optional internal-key override. Defaults to INTERNAL_SERVICE_KEY (or a
   * dev fallback outside production), matching the orchestrator dispatcher.
   */
  internalKey?: string;
}

function resolveInternalKey(explicit?: string): string {
  if (explicit) return explicit;
  return (
    process.env.INTERNAL_SERVICE_KEY ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-key")
  );
}

function normalizeSubject(body: unknown): GovernanceSubjectRequest | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.subjectId !== "string" || b.subjectId.length === 0) return null;
  return {
    subjectId: b.subjectId,
    subjectType: typeof b.subjectType === "string" ? b.subjectType : "learner",
    tenantId: typeof b.tenantId === "string" ? b.tenantId : null,
    dsarId: typeof b.dsarId === "string" ? b.dsarId : null,
  };
}

/**
 * Governance receipt schema version emitted by every subscriber.
 *
 * The orchestrator VALIDATES this: a reply that does not carry a supported
 * version, an explicit `ok: true`, and the echoed subject/tenant/job binding
 * is treated as a FAILED owner rather than a confirmation (GL-F02). Bumping
 * this version requires updating `SUPPORTED_RECEIPT_VERSIONS` in
 * services/data-governance-svc/src/orchestrator/receipt.ts.
 */
export const GOVERNANCE_RECEIPT_VERSION = 1;

export type GovernanceOperation = "erase" | "export";

/**
 * The deliberate, versioned receipt an owner returns. `ok` is explicit so an
 * HTTP 200 carrying a body-level refusal can never be read as success, and
 * the subject/tenant/job echo binds the receipt to the request that asked
 * for it — a stale or cross-subject reply cannot confirm this job.
 */
export interface GovernanceReceipt {
  receiptVersion: number;
  service: string;
  operation: GovernanceOperation;
  ok: boolean;
  subjectId: string;
  subjectType: string;
  tenantId: string | null;
  dsarId: string | null;
  /** table/collection -> affected rows. Nonnegative integers only. */
  counts: Record<string, number>;
  anonymizedCounts?: Record<string, number>;
  bundle?: unknown;
  error?: string;
  completedAt: string;
}

function receiptEnvelope(
  service: string,
  operation: GovernanceOperation,
  subject: GovernanceSubjectRequest,
): Omit<GovernanceReceipt, "ok" | "counts"> {
  return {
    receiptVersion: GOVERNANCE_RECEIPT_VERSION,
    service,
    operation,
    subjectId: subject.subjectId,
    subjectType: subject.subjectType,
    tenantId: subject.tenantId,
    dsarId: subject.dsarId,
    completedAt: new Date().toISOString(),
  };
}

/** Drop non-integer / negative counts rather than emitting an invalid receipt. */
function normalizeCounts(counts: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts ?? {})) {
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) out[k] = v;
  }
  return out;
}

/**
 * Machine-readable refusal codes (e.g. learning-svc's
 * `learner_lifecycle_owner_review_required:xp_events,badges`) are safe to
 * echo in the refusal receipt — the orchestrator surfaces them so a blocked
 * DSAR names the tables that need review. Free-form error text (which may
 * carry SQL fragments or identifiers) is never forwarded.
 */
function safeRefusalCode(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  return /^[a-z0-9_]+(?::[a-z0-9_,.-]+)?$/i.test(message) ? message : fallback;
}

export function registerGovernanceSubscriber(
  app: FastifyInstance,
  handlers: GovernanceHandlers,
): void {
  const internalKey = resolveInternalKey(handlers.internalKey);

  const guard = (request: { headers: Record<string, unknown> }): boolean => {
    // In production a key is mandatory; outside production the dev default
    // is accepted so local fan-out works without extra config.
    const provided = request.headers["x-internal-key"];
    if (!internalKey) return process.env.NODE_ENV !== "production";
    return provided === internalKey;
  };

  app.post("/__governance/erase", async (request, reply) => {
    if (!guard(request as any)) return reply.code(401).send({ error: "internal key required" });
    const subject = normalizeSubject(request.body);
    if (!subject) return reply.code(400).send({ error: "subjectId is required" });
    try {
      const result = await handlers.erase(subject);
      const receipt: GovernanceReceipt = {
        ...receiptEnvelope(handlers.service, "erase", subject),
        ok: true,
        counts: normalizeCounts(result.counts),
        anonymizedCounts: normalizeCounts(result.anonymizedCounts),
      };
      return receipt;
    } catch (err) {
      request.log?.error?.({ err }, "governance erase failed");
      // A refusal is a RECEIPT too: `ok: false` so the orchestrator records
      // a retryable owner failure instead of a silent confirmation.
      const receipt: GovernanceReceipt = {
        ...receiptEnvelope(handlers.service, "erase", subject),
        ok: false,
        counts: {},
        error: safeRefusalCode(err, "erase failed"),
      };
      return reply.code(500).send(receipt);
    }
  });

  app.post("/__governance/export", async (request, reply) => {
    if (!guard(request as any)) return reply.code(401).send({ error: "internal key required" });
    const subject = normalizeSubject(request.body);
    if (!subject) return reply.code(400).send({ error: "subjectId is required" });
    try {
      const result = await handlers.export(subject);
      // GL-F03 defense in depth: the owner's allowlisted DTOs are the real
      // fix, but a bundle that still carries a credential-shaped field is
      // refused HERE rather than shipped to the orchestrator. Only the
      // offending PATHS are logged — never the values.
      assertNoSensitiveFields(result.bundle);
      const receipt: GovernanceReceipt = {
        ...receiptEnvelope(handlers.service, "export", subject),
        ok: true,
        counts: normalizeCounts(result.counts),
        bundle: result.bundle ?? {},
      };
      return receipt;
    } catch (err) {
      const sensitive = err instanceof SensitiveExportFieldError;
      if (sensitive) {
        request.log?.error?.(
          { service: handlers.service, paths: err.findings.map((f) => f.path) },
          "governance export REFUSED — bundle carried credential-shaped fields",
        );
      } else {
        request.log?.error?.({ err }, "governance export failed");
      }
      const receipt: GovernanceReceipt = {
        ...receiptEnvelope(handlers.service, "export", subject),
        ok: false,
        counts: {},
        error: sensitive
          ? "export refused: sensitive fields in bundle"
          : safeRefusalCode(err, "export failed"),
      };
      return reply.code(500).send(receipt);
    }
  });
}

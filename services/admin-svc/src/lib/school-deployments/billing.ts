/**
 * F7 — billing-svc transport for school-deployment reviews.
 *
 * admin-svc never writes an entitlement itself. Two calls go to billing-svc
 * over the canonical internal service contract (`callInternalService`:
 * `x-service-token` + `x-internal-service` + audience):
 *
 *   preview  → POST /api/billing/admin/tenants/:tenantId/entitlement-preview
 *              (pure read; returns before/after/learnersAffected/digest)
 *   execute  → POST /api/billing/internal/pilots/provision — the EXISTING
 *              "renewal as re-provision" write shared by coupon redeem,
 *              pilot creation and admin provisioning
 *              (`provisionTenantEntitlement`). It is idempotent on
 *              (tenantId, couponCode); the coupon code is derived from the
 *              review id, and the request also carries
 *              `Idempotency-Key: review:<reviewId>` (+ the canonical
 *              `x-idempotency-key`), so a retried review can never provision
 *              twice.
 *
 * The transport is injectable so route tests stub billing instead of
 * standing a second service up.
 */
import { callInternalService, internalServiceHeaders } from "@aivo/security";

const IS_PROD = process.env.NODE_ENV === "production";

export function billingBaseUrl(): string {
  const v = process.env.BILLING_SVC_URL;
  if (v) return v;
  if (IS_PROD) throw new Error("admin-svc: BILLING_SVC_URL must be set in production");
  return "http://localhost:3009";
}

export interface EntitlementState {
  seatLimit: number | null;
  seatsUsed: number;
  periodEnd: string | null;
  status: string;
  planId: string | null;
}

export interface EntitlementPreviewPayload {
  tenantId: string;
  outcome: string;
  proposed: Record<string, unknown>;
  before: EntitlementState;
  after: EntitlementState;
  learnersAffected: number;
  accessLossAt: string | null;
  retentionRule: string;
  destructive: boolean;
  warnings: string[];
  digest: string;
  asOf: string;
}

export type TransportResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number | null; error: string; retryable: boolean };

export interface PreviewRequest {
  tenantId: string;
  outcome: string;
  proposed: Record<string, unknown>;
  correlationId?: string;
}

export interface ExecuteRequest {
  tenantId: string;
  reviewId: string;
  idempotencyKey: string;
  outcome: string;
  proposed: Record<string, unknown>;
  before: EntitlementState;
  after: EntitlementState;
  actorUserId: string;
  licensingTier: string | null;
  now: Date;
  correlationId?: string;
}

export interface ExecuteReceipt {
  receiptRef: string;
  provisioned: boolean;
  expiresAt: string | null;
  seatLimit: number | null;
}

export interface BillingTransport {
  preview(req: PreviewRequest): Promise<TransportResult<EntitlementPreviewPayload>>;
  execute(req: ExecuteRequest): Promise<TransportResult<ExecuteReceipt>>;
}

const DAY_MS = 86_400_000;

/** Deterministic coupon code for the idempotent re-provision: `REVIEW-<reviewId hex>`. */
export function reviewCouponCode(reviewId: string): string {
  return `REVIEW-${reviewId.replace(/-/g, "").toUpperCase()}`;
}

/** Days from `now` to the previewed `after.periodEnd` (the provision write sets `NOW() + days`). */
export function durationDaysFor(after: EntitlementState, now: Date): { days: number; derived: boolean } {
  const end = after.periodEnd ? new Date(after.periodEnd).getTime() : NaN;
  if (!Number.isFinite(end) || end <= now.getTime()) return { days: 365, derived: true };
  return { days: Math.min(3650, Math.max(1, Math.ceil((end - now.getTime()) / DAY_MS))), derived: false };
}

function parsePreview(json: unknown): EntitlementPreviewPayload {
  const j = json as Record<string, unknown>;
  if (!j || typeof j !== "object" || typeof j.digest !== "string" || !j.before || !j.after || typeof j.destructive !== "boolean") {
    throw new Error("entitlement preview payload malformed");
  }
  if (typeof j.learnersAffected !== "number") throw new Error("learnersAffected must be a count");
  return j as unknown as EntitlementPreviewPayload;
}

function parseExecute(reviewId: string) {
  return (json: unknown): ExecuteReceipt => {
    const j = (json ?? {}) as Record<string, unknown>;
    if (j.ok !== true) throw new Error("provision response not ok");
    return {
      receiptRef: typeof j.couponCode === "string" ? j.couponCode : reviewCouponCode(reviewId),
      provisioned: j.provisioned === true,
      expiresAt: j.expiresAt ? new Date(j.expiresAt as string).toISOString() : null,
      seatLimit: j.seatLimit == null ? null : Number(j.seatLimit),
    };
  };
}

export function defaultBillingTransport(opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {}): BillingTransport {
  const base = () => opts.baseUrl ?? billingBaseUrl();
  return {
    async preview(req) {
      return callInternalService<EntitlementPreviewPayload>({
        serviceName: "admin-svc",
        audience: "billing-svc",
        tenantId: req.tenantId,
        correlationId: req.correlationId,
        method: "POST",
        url: new URL(`/api/billing/admin/tenants/${encodeURIComponent(req.tenantId)}/entitlement-preview`, base()).toString(),
        body: { outcome: req.outcome, proposed: req.proposed },
        timeoutMs: 8000,
        retries: 1,
        parse: parsePreview,
        fetchImpl: opts.fetchImpl,
      });
    },
    async execute(req) {
      const { days } = durationDaysFor(req.after, req.now);
      const seatLimit = req.after.seatLimit != null && req.after.seatLimit >= 1 ? req.after.seatLimit : null;
      const plan = req.after.planId ?? req.before.planId ?? "enterprise";
      const baseFetch = opts.fetchImpl ?? fetch;
      // The canonical client sends x-idempotency-key; billing's provision
      // write is keyed on the coupon code, and the explicit Idempotency-Key
      // header names the review for the audit trail.
      const fetchImpl: typeof fetch = (url, init) =>
        baseFetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), "idempotency-key": req.idempotencyKey } });
      return callInternalService<ExecuteReceipt>({
        serviceName: "admin-svc",
        audience: "billing-svc",
        tenantId: req.tenantId,
        correlationId: req.correlationId,
        idempotencyKey: req.idempotencyKey,
        method: "POST",
        url: new URL("/api/billing/internal/pilots/provision", base()).toString(),
        body: {
          tenantId: req.tenantId,
          plan,
          tier: req.licensingTier ?? plan,
          seatLimit,
          durationDays: days,
          couponCode: reviewCouponCode(req.reviewId),
          actorUserId: req.actorUserId,
        },
        timeoutMs: 10000,
        retries: 0,
        parse: parseExecute(req.reviewId),
        fetchImpl,
      });
    },
  };
}

/** Headers a direct caller would send (exported for tests that assert the contract). */
export function previewHeadersFor(tenantId: string): Record<string, string> {
  return internalServiceHeaders({ serviceName: "admin-svc", audience: "billing-svc", tenantId });
}

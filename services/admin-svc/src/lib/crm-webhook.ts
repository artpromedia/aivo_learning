/**
 * Optional CRM webhook delivery for new leads.
 *
 * When CRM_WEBHOOK_URL is configured, every new lead is POSTed to the CRM with
 * an HMAC-SHA256 signature (header `x-aivo-signature`) over the exact JSON
 * body, so the receiver can verify authenticity. Delivery is fail-soft: it
 * never throws and never blocks lead persistence — a CRM outage must not lose
 * a real lead.
 */
import { createHmac } from "node:crypto";
import type { Logger } from "@aivo/observability";

export type NormalizedLead = {
  id: string;
  type: string;
  name: string;
  email: string;
  company: string | null;
  role: string | null;
  message: string | null;
  source: string;
  status: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  couponCode: string | null;
  createdAt: string;
};

/** HMAC-SHA256 hex signature of the exact JSON body. */
export function signCrmPayload(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export type CrmDeliveryOutcome = "delivered" | "skipped" | "failed";

/**
 * C12: the detailed outcome the durable handoff worker records on the lead.
 * `retryable` follows the outbox's contract: a CRM outage, timeout, 429 or
 * 5xx is worth another attempt with backoff; a 4xx (bad payload, revoked
 * signature, unknown endpoint) is a configuration defect that retries would
 * only repeat, so it dead-letters at once for an operator.
 */
export type CrmDeliveryResult =
  | { outcome: "delivered"; status: number }
  | { outcome: "skipped"; reason: "crm_not_configured" | "crm_secret_missing" }
  | { outcome: "failed"; error: string; retryable: boolean; status?: number };

/** Bounded upstream wait so a hung CRM never pins a worker or a lease. */
export const CRM_WEBHOOK_TIMEOUT_MS = 8000;

/**
 * Deliver a lead to the configured CRM webhook and say exactly what happened.
 * Never throws. The `x-aivo-delivery-key` / `idempotency-key` headers carry the
 * lead id so a receiver can de-duplicate an at-least-once redelivery.
 */
export async function deliverLeadToCrmDetailed(
  lead: NormalizedLead,
  log: Logger,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<CrmDeliveryResult> {
  const url = process.env.CRM_WEBHOOK_URL;
  if (!url) return { outcome: "skipped", reason: "crm_not_configured" };

  const secret = process.env.CRM_WEBHOOK_SECRET;
  if (!secret) {
    log.warn(
      { leadId: lead.id },
      "CRM_WEBHOOK_URL set but CRM_WEBHOOK_SECRET missing; skipping delivery",
    );
    return { outcome: "skipped", reason: "crm_secret_missing" };
  }

  const body = JSON.stringify({ event: "lead.created", lead });
  const signature = signCrmPayload(body, secret);
  const doFetch = options.fetchImpl ?? fetch;

  try {
    const res = await doFetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aivo-signature": signature,
        "x-aivo-delivery-key": lead.id,
        "idempotency-key": lead.id,
      },
      body,
      signal: AbortSignal.timeout(options.timeoutMs ?? CRM_WEBHOOK_TIMEOUT_MS),
    });
    if (!res.ok) {
      const retryable = res.status === 408 || res.status === 429 || res.status >= 500;
      log.warn(
        { leadId: lead.id, status: res.status, retryable },
        "CRM webhook delivery returned non-2xx",
      );
      return { outcome: "failed", error: `crm responded ${res.status}`, retryable, status: res.status };
    }
    log.info({ leadId: lead.id }, "CRM webhook delivered");
    return { outcome: "delivered", status: res.status };
  } catch (err) {
    log.warn({ leadId: lead.id, err: String(err) }, "CRM webhook delivery failed");
    return { outcome: "failed", error: String(err), retryable: true };
  }
}

/**
 * Deliver a new lead to the configured CRM webhook. Returns the outcome for
 * logging; never throws. (Coarse view of `deliverLeadToCrmDetailed`, kept for
 * the direct `POST /api/admin-svc/leads` receiver.)
 */
export async function deliverLeadToCrm(
  lead: NormalizedLead,
  log: Logger,
): Promise<CrmDeliveryOutcome> {
  const result = await deliverLeadToCrmDetailed(lead, log);
  return result.outcome;
}

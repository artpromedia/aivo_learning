/**
 * billing-svc owns MRR and licensed seats. The admin billing console reads
 * them from billing's internal report; when billing is unreachable or its
 * reply is malformed the figures stay unknown (null) — never a 0.
 */
import { callInternalService } from "@aivo/security";
import { billingBaseUrl } from "./school-deployments/billing.js";

export interface BillingFacts {
  tenantId: string;
  mrrCents: number | null;
  currency: string;
  interval: "month";
  seats: number | null;
  basis: string;
}

const nullableCount = (v: unknown): v is number | null => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0);

export function parseBillingFacts(json: unknown): BillingFacts[] {
  const list = (json as { accounts?: unknown } | null)?.accounts;
  if (!Array.isArray(list)) throw new Error("billing-accounts envelope missing `accounts`");
  return list.map((a) => {
    const r = (a ?? {}) as Record<string, unknown>;
    if (typeof r.tenantId !== "string" || !nullableCount(r.mrrCents) || !nullableCount(r.seats) || typeof r.currency !== "string") {
      throw new Error("billing-accounts row malformed");
    }
    return {
      tenantId: r.tenantId,
      mrrCents: r.mrrCents,
      currency: r.currency,
      interval: "month",
      seats: r.seats,
      basis: typeof r.basis === "string" ? r.basis : "unknown",
    };
  });
}

/** Map keyed by tenant, or null when billing could not be read. */
export async function readBillingFacts(
  opts: { fetchImpl?: typeof fetch; baseUrl?: string } = {},
): Promise<Map<string, BillingFacts> | null> {
  let url: string;
  try {
    url = new URL("/api/internal/reports/billing-accounts", opts.baseUrl ?? billingBaseUrl()).toString();
  } catch {
    return null;
  }
  const res = await callInternalService<BillingFacts[]>({
    serviceName: "admin-svc",
    audience: "billing-svc",
    method: "GET",
    url,
    timeoutMs: 5000,
    retries: 1,
    parse: parseBillingFacts,
    fetchImpl: opts.fetchImpl,
  });
  if (!res.ok) return null;
  return new Map(res.data.map((f) => [f.tenantId, f]));
}

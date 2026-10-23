import type { Result } from "@/lib/contracts/types";
import { viaService } from "../wire/transport";

/**
 * Authoritative post-checkout state (docs/commercial/frontend-consumer-contract.md
 * §B). The provider redirect alone proves nothing: the landing pages poll this
 * and only say "paid" / "ready" when billing does. Kept out of `../index` until
 * billing-svc ships the route; an unshipped route reads as `unknown`, never paid.
 */
export type CheckoutState =
  | "checkout_pending"
  | "payment_confirmed"
  | "access_ready"
  | "payment_failed"
  | "expired"
  | "unknown";

export interface CheckoutStatus {
  state: CheckoutState;
  learnerId: string | null;
  planId: string | null;
  updatedAt: string | null;
}

const KNOWN: readonly CheckoutState[] = ["checkout_pending", "payment_confirmed", "access_ready", "payment_failed", "expired"];

export function adaptCheckoutStatus(wire: unknown): CheckoutStatus {
  const w = (wire && typeof wire === "object" ? wire : {}) as Record<string, unknown>;
  return {
    state: KNOWN.includes(w.state as CheckoutState) ? (w.state as CheckoutState) : "unknown",
    learnerId: typeof w.learnerId === "string" ? w.learnerId : null,
    planId: typeof w.planId === "string" ? w.planId : null,
    updatedAt: typeof w.updatedAt === "string" ? w.updatedAt : null,
  };
}

/** Stripe substitutes this literal in success_url with the real session id. */
export const CHECKOUT_SESSION_PLACEHOLDER = "{CHECKOUT_SESSION_ID}";

export function isRealSessionId(id: string | null | undefined): id is string {
  return !!id && id !== CHECKOUT_SESSION_PLACEHOLDER && /^[A-Za-z0-9_-]{6,200}$/.test(id);
}

export const getCheckoutStatus = (sessionId: string): Promise<Result<CheckoutStatus>> =>
  viaService<unknown, CheckoutStatus>(
    "billing",
    `/api/billing/checkout/sessions/${encodeURIComponent(sessionId)}/status`,
    adaptCheckoutStatus,
    () =>
      Promise.resolve({
        status: "error",
        error: { code: "BILLING_SERVICE_UNCONFIGURED", message: "Checkout status is unavailable right now." },
      }),
    { contractErrors: true },
  );

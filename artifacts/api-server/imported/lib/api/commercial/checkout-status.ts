import type { Result } from "@/lib/contracts/types";
import { getHouseholdSummary } from "../index";

/**
 * Authoritative post-checkout state. The provider redirect alone proves
 * nothing: billing-svc's household summary is the only source, and it lists a
 * learner's subscription once the signed webhook has recorded it
 * (`pending_provider` → `trialing`/`active`). Anything else stays pending —
 * never "paid".
 */
export type CheckoutState = "checkout_pending" | "access_ready" | "unknown";

const READY = new Set(["active", "trialing"]);

export function checkoutStateFromSummary(r: Result<{ subscriptions?: { learnerId: string; status: string }[] }>, learnerId: string): CheckoutState {
  if (r.status !== "success" || !r.data) return "unknown";
  const row = (r.data.subscriptions ?? []).find((s) => s.learnerId === learnerId);
  if (!row) return "checkout_pending";
  return READY.has(row.status) ? "access_ready" : "checkout_pending";
}

export const getLearnerCheckoutState = async (learnerId: string): Promise<CheckoutState> =>
  checkoutStateFromSummary(await getHouseholdSummary(), learnerId);

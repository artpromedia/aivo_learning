/**
 * Pure helper (deliberately OUTSIDE lib/api/index.ts, which is reserved for
 * real network methods): extract the billing service's structured error code
 * (e.g. "QUOTE_STALE", "DUPLICATE_SUBSCRIPTION",
 * "PROVIDER_CANNOT_REPRESENT_DISCOUNT") from a Result. The write transport
 * carries the raw error body in `error.details`, with generic transport
 * codes at the top level.
 */
import type { Result } from "@/lib/contracts/types";

export function householdBillingErrorCode(r: Result<unknown>): string | undefined {
  if (r.status !== "error") return undefined;
  const detail = r.error?.details?.code;
  if (typeof detail === "string") return detail;
  return r.error?.code;
}

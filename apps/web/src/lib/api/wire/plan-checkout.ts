/** A reserved code may fail even though billing created a checkout session. */
export interface UnappliedDiscount {
  code: string;
  reason: string;
}

export interface PlanCheckout {
  checkoutUrl?: string;
  unappliedDiscount?: UnappliedDiscount;
}

/** Both checkout readers use the same projection. Never drop a non-null
 * warning just because its reason is new or the payload is incomplete. */
export function discountWarning(value: unknown): Pick<PlanCheckout, "unappliedDiscount"> {
  if (value == null) return {};
  const warning = typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    unappliedDiscount: {
      code: typeof warning.code === "string" ? warning.code : "",
      reason: typeof warning.reason === "string" ? warning.reason : "",
    },
  };
}

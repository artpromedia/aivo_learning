import { createHash } from "node:crypto";

export const REFUND_POLICY = "workforce.refund.1";
export const refundUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class RefundError extends Error {
  constructor(readonly statusCode: number, readonly code: string) { super(code); }
}
export function rejectRefund(code: string, status = 409): never { throw new RefundError(status, code); }

export interface RefundRequest {
  paymentId: string;
  amountMinor: number;
  currency: string;
  reason: string;
  expectedBalanceMinor: number;
}
export function validRequest(input: RefundRequest): boolean {
  return !!input && refundUuid.test(input.paymentId) && Number.isSafeInteger(input.amountMinor) &&
    input.amountMinor > 0 && typeof input.currency === "string" && /^[A-Z]{3}$/.test(input.currency) &&
    typeof input.reason === "string" && input.reason === input.reason.trim() && input.reason.length >= 1 &&
    input.reason.length <= 500 && !/[\u0000-\u001f\u007f]/.test(input.reason) &&
    Number.isSafeInteger(input.expectedBalanceMinor) && input.expectedBalanceMinor >= input.amountMinor;
}

// Arrays of typed scalars avoid ambiguous concatenation and serializer key ordering.
export function digest(values: readonly (string | number)[]): string {
  return createHash("sha256").update(JSON.stringify(values), "utf8").digest("hex");
}
export function requestHash(request: RefundRequest, key: string): string {
  return digest([REFUND_POLICY, "refunds.create", key, request.paymentId, request.amountMinor,
    request.currency, request.reason, request.expectedBalanceMinor]);
}
export function usdCents(amount: number, numerator: bigint, denominator: bigint): bigint {
  if (!Number.isSafeInteger(amount) || amount <= 0 || numerator <= 0n || denominator <= 0n)
    rejectRefund("verified_fx_unavailable", 503);
  const cents = (BigInt(amount) * numerator + denominator - 1n) / denominator;
  if (cents > 9223372036854775807n) rejectRefund("amount_out_of_range", 422);
  return cents;
}
export function approvalNeeded(cents: bigint, previousCents: bigint, disputed: boolean): boolean {
  return disputed || cents > 50000n || cents + previousCents >= 100000n;
}
export function providerState(status: string | null): "settled" | "providerPending" | "failed" {
  if (status === "succeeded") return "settled";
  if (status === "failed" || status === "canceled") return "failed";
  if (status === "pending" || status === "requires_action") return "providerPending";
  return rejectRefund("provider_state_unverified", 503);
}

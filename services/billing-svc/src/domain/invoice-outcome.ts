/**
 * What a Stripe invoice event means for money.
 *
 * The event NAME is not evidence of settlement. `invoice.finalized` says the
 * invoice left draft and can now be paid — treating it as a payment marked
 * subscriptions paid, restored add-ons out of billing retry and stamped a
 * `paid_at` for money that had not moved. The decision therefore reads the
 * invoice's own state as well as the event type:
 *
 *   paid            `invoice.paid` / `invoice.payment_succeeded` AND the
 *                   invoice is settled. Zero-total invoices are settled too.
 *   payment_failed  `invoice.payment_failed` AND the invoice is not settled
 *                   (a failure notice for an invoice that has since been
 *                   paid is not a failure any more).
 *   finalized       everything else: update the mirror, change no payment
 *                   or entitlement state.
 *
 * Pure: no I/O, so the webhook and the unit test read the same rule.
 */
export type InvoiceOutcome = "paid" | "payment_failed" | "finalized";

/** The fields of a Stripe invoice the settlement decision reads. */
export interface InvoiceSettlementView {
  status?: string | null;
  /**
   * Stripe's older settlement boolean. It was removed from the Invoice object
   * in API version 2025-03-31.basil, and a webhook payload follows the API
   * version of the ENDPOINT, not the one the SDK client is pinned to — so it
   * may be absent on an otherwise valid event.
   */
  paid?: boolean | null;
  status_transitions?: { paid_at?: number | null } | null;
}

/**
 * True when the invoice itself says it is settled. `status` exists in every
 * API version and is authoritative; when the `paid` boolean is present it has
 * to agree. A payload that says `status: "paid", paid: false` is refused
 * rather than believed.
 */
export function invoiceIsSettled(invoice: InvoiceSettlementView): boolean {
  return invoice.status === "paid" && invoice.paid !== false;
}

export function invoiceOutcome(eventType: string, invoice: InvoiceSettlementView): InvoiceOutcome {
  if (
    (eventType === "invoice.paid" || eventType === "invoice.payment_succeeded") &&
    invoiceIsSettled(invoice)
  ) {
    return "paid";
  }
  if (eventType === "invoice.payment_failed" && invoice.status !== "paid") return "payment_failed";
  return "finalized";
}

/**
 * When Stripe says the invoice was paid, or null. Never the receiver's
 * clock: an event can be delivered or replayed days later, and a `paid_at`
 * of "now" would book the revenue to the wrong period.
 */
export function actualPaidAt(invoice: InvoiceSettlementView): Date | null {
  const timestamp = invoice.status_transitions?.paid_at;
  return typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0
    ? new Date(timestamp * 1000)
    : null;
}

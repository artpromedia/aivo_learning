/** Event names alone are not evidence of settlement. Zero-total paid invoices are valid. */
export function invoiceOutcome(
  eventType: string,
  invoice: { status?: string | null; paid?: boolean; status_transitions?: { paid_at?: number | null } | null },
): "paid" | "payment_failed" | "finalized" {
  if ((eventType === "invoice.paid" || eventType === "invoice.payment_succeeded") &&
      invoice.status === "paid" && invoice.paid === true) return "paid";
  if (eventType === "invoice.payment_failed" && invoice.status !== "paid") return "payment_failed";
  return "finalized";
}

export function actualPaidAt(invoice: { status_transitions?: { paid_at?: number | null } | null }): Date | null {
  const timestamp = invoice.status_transitions?.paid_at;
  return typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0
    ? new Date(timestamp * 1000) : null;
}

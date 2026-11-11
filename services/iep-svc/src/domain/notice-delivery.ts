/**
 * Notice delivery states (pure core).
 *
 * Issuing a notice and the family receiving it are different facts:
 *   draft -> issued            the district committed to the content
 *   issued -> delivered        a channel confirmed it reached the recipient
 *   delivered -> viewed -> acknowledged
 *   issued -> delivery_failed  the channel reported it did NOT arrive
 *   delivery_failed -> delivered | viewed | acknowledged   (a retry or another channel succeeded)
 *
 * Two rules follow, and every caller reads them from here:
 *   1. the record only moves FORWARD — a notice the family has opened is
 *      never rewritten as "delivery failed", and a later, weaker report
 *      never erases a stronger one;
 *   2. a FAILED delivery is not notice. Anything that needs the family to
 *      have been notified treats `delivery_failed` as "not notified".
 */
export const NOTICE_DELIVERY_REPORT_STATES = ["delivered", "viewed", "acknowledged", "delivery_failed"] as const;
export type NoticeDeliveryReportState = (typeof NOTICE_DELIVERY_REPORT_STATES)[number];

const RANK: Record<string, number> = { draft: 0, delivery_failed: 1, issued: 1, delivered: 2, viewed: 3, acknowledged: 4 };

export type DeliveryTransition =
  | { ok: true; changes: boolean }
  | { ok: false; code: "not_issued" | "delivery_regression" };

/** Whether a reported delivery state may be recorded over the current one. */
export function validateDeliveryReport(current: string, reported: NoticeDeliveryReportState): DeliveryTransition {
  if (current === "draft") return { ok: false, code: "not_issued" };
  if (current === reported) return { ok: true, changes: false };
  if (reported === "delivery_failed") {
    // A failure report is only meaningful while nothing has confirmed arrival.
    return current === "issued" ? { ok: true, changes: true } : { ok: false, code: "delivery_regression" };
  }
  return (RANK[reported] ?? 0) > (RANK[current] ?? 0) ? { ok: true, changes: true } : { ok: false, code: "delivery_regression" };
}

/**
 * Whether a notice in `state` counts as the family having been sent notice:
 * issued and not known to have failed. (`issued` counts because issuance is
 * the district's act of giving notice; a channel that later reports failure
 * withdraws it until a delivery succeeds.)
 */
export function noticeCountsAsGiven(state: string): boolean {
  return state !== "draft" && state !== "delivery_failed";
}

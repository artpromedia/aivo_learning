/**
 * safety_notifications.status vocabulary shared by the drainer, the
 * acknowledge paths and the recipient notice page (C09).
 *
 *   queued        intent recorded, due at next_attempt_at (or now)
 *   claimed       a worker holds the lease and is talking to the provider
 *   accepted      the provider took it and returned a VERIFIABLE message id
 *   sent          legacy spelling of accepted (pre-C09 rows)
 *   delivered     the provider's delivery callback confirmed it
 *   acknowledged  the recipient confirmed on the authenticated notice page
 *   suppressed    cancelled before send: the recipient lost current authority
 *   failed        permanent provider rejection or attempts exhausted
 *   (overdue      DERIVED: unacknowledged past escalation_due_at; never stored)
 */

/**
 * Statuses an acknowledgement may advance. A `suppressed` row was never sent
 * to that adult — cancelled before send — so there is nothing for them to
 * acknowledge; flipping it would describe a delivery that did not happen. A
 * replay that revives the row (notify.ts) makes it `queued` again first. The
 * notice page offers its acknowledge control only when a row is
 * acknowledgeable (or already acknowledged), and the ack route answers a
 * non-success when nothing could be acknowledged — never `acknowledged: true`
 * with nothing acknowledged.
 */
export const ACKNOWLEDGEABLE_STATUSES = ["queued", "claimed", "sent", "accepted", "delivered", "failed"] as const;

export function isAcknowledgeableStatus(status: string): boolean {
  return (ACKNOWLEDGEABLE_STATUSES as readonly string[]).includes(status);
}

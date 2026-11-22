/**
 * Family release policy for notices: the ONE positive rule every
 * family-facing read applies (overview, parent-package export, and any later
 * family list that reuses notice data).
 *
 * A notice is created in `draft` and stays staff work until a human with
 * notice authority issues it (`routes/notices.ts` POST /issue stamps
 * `issued_at` and moves `delivery_state` to `issued`). Before this policy the
 * family overview and parent export selected notices by learner alone, so a
 * draft's type, state and dates reached the family channel, and a run of
 * newer drafts could push an issued notice out of the `LIMIT`.
 *
 * The rule is an allowlist, not a draft denylist: a state added to
 * DELIVERY_STATES later stays hidden from families until it is listed here.
 * `delivery_failed` is included because the notice WAS issued; the family is
 * entitled to the record even when an outbound channel failed. The filter is
 * part of the WHERE clause, so it runs before ORDER BY / LIMIT.
 */
import { and, eq, inArray, isNotNull, type SQL } from "drizzle-orm";
import { spedNotices } from "@aivo/db";

export const FAMILY_RELEASED_NOTICE_STATES = ["issued", "delivered", "viewed", "acknowledged", "delivery_failed"] as const;

export function isNoticeReleasedToFamily(row: { deliveryState: string; issuedAt: Date | string | null }): boolean {
  return (FAMILY_RELEASED_NOTICE_STATES as readonly string[]).includes(row.deliveryState) && row.issuedAt != null;
}

/** WHERE clause for family-facing notice reads: tenant + learner + released. */
export function familyReleasedNoticeWhere(tenantId: string, learnerId: string): SQL {
  return and(
    eq(spedNotices.tenantId, tenantId),
    eq(spedNotices.learnerId, learnerId),
    inArray(spedNotices.deliveryState, [...FAMILY_RELEASED_NOTICE_STATES]),
    isNotNull(spedNotices.issuedAt),
  )!;
}

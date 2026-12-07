import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { parseSafetyCategory, resolveSafetyAuthority, type RosterReadGate } from "@/server/services/safety/authority";
import { isAcknowledgeableStatus } from "@/server/services/safety/status";

/**
 * What the recipient notice page (./page.tsx) is allowed to know, read in the
 * order that keeps it honest: the caller's OWN safety_notifications rows
 * first (tenant = session tenant, review_id = the URL, recipient_id = the
 * session user). Those rows are provenance of the intent, not a grant: the
 * caller's CURRENT authority for the learner they name is then re-resolved
 * for THIS load (services/safety/authority.ts — a guardian now, per a
 * canonical roster requested for this decision, or an assigned provider on a
 * live service line now; no earlier answer is reused on any replica — P08).
 * With no rows, or with rows but no current authority, nothing else is read
 * — not the learner's name, not whether the review exists — so a
 * non-recipient, a revoked guardian and a former counselor all get the same
 * neutral answer as a bogus id. When the authority cannot be decided right
 * now (`canonical_unavailable`: family-svc did not answer) the answer is a
 * distinct `unavailable` state that is just as empty — no child, no review
 * time, no delivery facts — so a transient outage is never bridged by an
 * earlier positive answer and never mistaken for a revocation. A denial for
 * a caller who does hold rows is audited with the reason code only.
 *
 * Only lifecycle columns leave this module. The row's subject, body and
 * reason (the internal record of the crisis) are never part of the result.
 */
export interface NoticeDelivery {
  /** safety_notifications.channel */
  channel: string;
  /** safety_notifications.status — queued | claimed | accepted | delivered | failed | suppressed | acknowledged (sent = legacy accepted) */
  status: string;
  /** safety_notifications.acknowledged_at */
  acknowledgedAt: string | null;
  /**
   * The delivery FACTS the acknowledgement does not erase (D01 verify-3
   * F-2): acknowledging rewrites `status` on every acknowledgeable row, so
   * an `acknowledged` row can only say how the channel actually did through
   * these — `delivered_at` (the provider confirmed it), `sent_at` (the
   * provider accepted it), and whether an attempt failed. `hadFailure` is a
   * boolean on purpose: the diagnostic text itself never leaves the server.
   *
   * "An attempt failed" is decided from the drainer's own attempt accounting
   * (`attempts > 0` AND a recorded error), never from `last_error` alone
   * (D01 verify-4 F-3): the drainer also writes a non-empty `last_error`
   * when it merely HELD a row without handing anything to a provider —
   * `deferClaimedRow` ("authority deferred: …"), `releaseReclaimedRow`,
   * `finalizeNonAccepted` `no_channel` — and none of those charges an
   * attempt. `attempts` advances only on a real provider outcome (or a lease
   * takeover of a send that was genuinely started), so a row that was only
   * ever held reads as never sent, not as "we could not reach you".
   */
  deliveredAt: string | null;
  sentAt: string | null;
  hadFailure: boolean;
}

export interface SafetyNotice {
  reviewId: string;
  /** learners.first_name + last_name in the same tenant; null when the learner row is gone. */
  learnerName: string | null;
  /** guardrail_reviews.created_at for this review; null when the review row is gone. */
  openedAt: string | null;
  /** The caller's safety_notifications.recipient_role on this review. */
  recipientRole: "guardian" | "counselor";
  /** The caller's OWN people.email — the address the channel used. Never anyone else's. */
  contact: string | null;
  deliveries: NoticeDelivery[];
  /** Latest safety_notifications.acknowledged_at across the caller's rows, or null. */
  acknowledgedAt: string | null;
  /**
   * Whether the acknowledge action can succeed: some row of the caller's is
   * in an acknowledgeable status (services/safety/status.ts) or is already
   * acknowledged. False when their only rows were cancelled before send
   * (`suppressed`) — the page then offers no control the route would refuse.
   */
  acknowledgeable: boolean;
}

/**
 * The three things the notice page can be told (P08). Only `notice` carries
 * anything about the child or the review; `none` and `unavailable` carry
 * nothing but their own name.
 *   notice       — an authorized recipient: the notice itself
 *   none         — no rows for this caller, or a definitive denial (the
 *                  adult no longer holds a relationship to the learner)
 *   unavailable  — the caller holds rows but their current authority could
 *                  not be decided right now (fail closed; try again)
 */
export type SafetyNoticeView = { state: "notice"; notice: SafetyNotice } | { state: "none" } | { state: "unavailable" };

/** The notice for an authorized recipient, or null for everything else (`none` and `unavailable` alike). */
export async function loadSafetyNotice(
  db: Db,
  input: { tenantId: string; recipientId: string; reviewId: string },
): Promise<SafetyNotice | null> {
  const view = await loadSafetyNoticeView(db, input);
  return view.state === "notice" ? view.notice : null;
}

export async function loadSafetyNoticeView(
  db: Db,
  input: { tenantId: string; recipientId: string; reviewId: string },
  /**
   * The page's budget for the canonical roster read (h4). Asked only when
   * the guardian question needs family-svc — after this caller's own rows
   * are known and after any web-local counselor decision.
   */
  opts: { rosterGate?: RosterReadGate } = {},
): Promise<SafetyNoticeView> {
  const mine = await db
    .select({
      learnerId: s.safetyNotifications.learnerId,
      recipientRole: s.safetyNotifications.recipientRole,
      reason: s.safetyNotifications.reason,
      channel: s.safetyNotifications.channel,
      status: s.safetyNotifications.status,
      acknowledgedAt: s.safetyNotifications.acknowledgedAt,
      deliveredAt: s.safetyNotifications.deliveredAt,
      sentAt: s.safetyNotifications.sentAt,
      attempts: s.safetyNotifications.attempts,
      lastError: s.safetyNotifications.lastError,
    })
    .from(s.safetyNotifications)
    .where(
      and(
        eq(s.safetyNotifications.tenantId, input.tenantId),
        eq(s.safetyNotifications.reviewId, input.reviewId),
        eq(s.safetyNotifications.recipientId, input.recipientId),
      ),
    )
    .orderBy(asc(s.safetyNotifications.createdAt));
  if (mine.length === 0) return { state: "none" };

  const learnerId = mine[0].learnerId;
  const safetyCategory = parseSafetyCategory(mine[0].reason);
  const authority = await resolveSafetyAuthority(
    db,
    {
      tenantId: input.tenantId,
      learnerId,
      personId: input.recipientId,
      expectedRole: mine[0].recipientRole,
      ...(safetyCategory ? { safetyCategory } : {}),
    },
    { rosterGate: opts.rosterGate },
  );
  // Over budget: the roster was not read, so nothing was decided about this
  // adult — the same empty "right now" state, and no denial on the audit
  // chain (a flood of over-budget loads must not become a flood of rows).
  if (authority.throttled) return { state: "unavailable" };
  if (!authority.authorized) {
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: input.recipientId,
      actorRole: "recipient",
      action: "safety_notice_denied",
      resource: "safety/notification",
      subjectId: learnerId,
      outcome: "Blocked",
      details: { reviewId: input.reviewId, action: "view", reason: authority.reason },
    });
    return authority.transient === true ? { state: "unavailable" } : { state: "none" };
  }

  const [learner] = await db
    .select({ firstName: s.learners.firstName, lastName: s.learners.lastName })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, input.tenantId), eq(s.learners.id, learnerId)));
  const [review] = await db
    .select({ createdAt: s.guardrailReviews.createdAt })
    .from(s.guardrailReviews)
    .where(and(eq(s.guardrailReviews.tenantId, input.tenantId), eq(s.guardrailReviews.id, input.reviewId)));
  const [me] = await db
    .select({ email: s.people.email })
    .from(s.people)
    .where(and(eq(s.people.tenantId, input.tenantId), eq(s.people.id, input.recipientId)));

  const acknowledged = mine
    .map((r) => r.acknowledgedAt)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const notice: SafetyNotice = {
    reviewId: input.reviewId,
    learnerName: learner ? `${learner.firstName} ${learner.lastName}`.trim() || null : null,
    openedAt: review?.createdAt ? review.createdAt.toISOString() : null,
    recipientRole: mine[0].recipientRole === "counselor" ? "counselor" : "guardian",
    contact: me?.email ? me.email : null,
    deliveries: mine.map((r) => ({
      channel: r.channel,
      status: r.status,
      acknowledgedAt: r.acknowledgedAt ? r.acknowledgedAt.toISOString() : null,
      deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
      sentAt: r.sentAt ? r.sentAt.toISOString() : null,
      // A fact only — the drainer's diagnostic text stays here. A hold
      // (attempt budget uncharged) is not a failed attempt: see NoticeDelivery.
      hadFailure: r.attempts > 0 && r.lastError !== "",
    })),
    acknowledgedAt: acknowledged ? acknowledged.toISOString() : null,
    acknowledgeable: !!acknowledged || mine.some((r) => r.status === "acknowledged" || isAcknowledgeableStatus(r.status)),
  };
  return { state: "notice", notice };
}

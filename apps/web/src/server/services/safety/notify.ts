/**
 * Safety-incident notifier (child-safety). On SAFETY_CRISIS_DETECTED it
 * records a durable, per-recipient delivery INTENT for every ASSIGNED
 * responsible adult, then leaves actual delivery to the recoverable drainer
 * in ./delivery.ts.
 *
 * A09 correctness rules enforced here:
 *  - Recipients are the learner's guardians + the learner's ASSIGNED
 *    counselors (IEP service providers), never "every therapist in the
 *    tenant".
 *  - The queued message contains NO raw crisis text and NO private learner
 *    record — only a short instruction and an AUTHENTICATED detail link.
 *  - Nothing here claims an adult was contacted. The row is "queued"; only a
 *    real provider acceptance (delivery.ts) advances it, and the audit
 *    describes what actually happened (a delivery intent was recorded).
 *  - Idempotent per REVIEW: the dedupe key is tenant+learner+review+recipient+
 *    channel, so a redelivered event AND an operator re-escalating the same
 *    case never create a second intent for the same adult. The one thing a
 *    replay does change is a row in a terminal state — FAILED (channel
 *    outage, attempts exhausted) or SUPPRESSED (the adult lost and has
 *    regained current authority): it is re-queued for a real retry as a new
 *    logical send. Only the no-review fallback keeps the older per-event key.
 *  - Recipients are CURRENT (C09, ./authority.ts): a guardian in
 *    learners.guardianIds now, a provider on a live (not archived/superseded,
 *    not revoked) service line now. The drainer re-checks the same rule
 *    before every send, and recomputes recipients when one is suppressed.
 *    Every enqueue decides on a guardian roster fetched for it, or on the
 *    roster the drainer's send gate has just decided on (enqueueSafetyIntents;
 *    nothing on the safety path remembers a roster — authority.ts, NO
 *    PROCESS CACHE).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import type { LearnerSafetyCategory } from "@aivo/aivo-intelligence-contracts";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { subscribeDurable } from "../../events/durable";
import { EVENTS } from "../../events/types";
import {
  forwardSafetyFlagToCommsSvc,
  listCurrentResponsibleAdults,
  parseSafetyCategory,
  type ResponsibleAdult,
} from "./authority";
import { isServiceSafetyEvent, recordServiceSafetyEscalation, recordServiceSafetyEvent } from "./service-safety-route";

export type { ResponsibleAdult } from "./authority";

/** Minutes after which an unacknowledged safety case is surfaced to operators. */
const ESCALATION_MINUTES = 30;

/**
 * The recipient notice page (app/safety/notice/[reviewId]): gated on the
 * recipient's own session, it shows only their own rows for this review —
 * the learner's name, next steps, the lifelines and an acknowledge action —
 * never the crisis text. Guardians and counselors both open it (for
 * abuse_disclosure, guardians are withheld per D14).
 */
export function detailLinkFor(reviewId: string): string {
  const base = (process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}/safety/notice/${encodeURIComponent(reviewId)}`;
}

/**
 * The learner's CURRENT responsible adults (services/safety/authority.ts):
 * guardians (learners.guardianIds) plus the counselors assigned through a
 * live IEP service line — never an archived/superseded line, never a revoked
 * team relationship, never the whole tenant's therapist roster.
 * D14: when `safetyCategory === "abuse_disclosure"`, guardians are withheld
 * by default so a disclosure naming a family member never goes to that family.
 */
export async function resolveResponsibleAdults(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { guardianRoster?: readonly string[]; safetyCategory?: LearnerSafetyCategory } = {},
): Promise<{
  recipients: ResponsibleAdult[];
  learnerName: string;
  guardianSource: "canonical" | "mirror" | "mirror_fallback";
  guardianWithheld?: boolean;
}> {
  const { learner, recipients, guardianSource, guardianWithheld } = await listCurrentResponsibleAdults(db, tenantId, learnerId, {
    ...(opts.guardianRoster ? { guardianRoster: opts.guardianRoster } : {}),
    ...(opts.safetyCategory ? { safetyCategory: opts.safetyCategory } : {}),
  });
  const learnerName = learner ? `${learner.firstName} ${learner.lastName}`.trim() : learnerId;
  return { recipients, learnerName, guardianSource, ...(guardianWithheld ? { guardianWithheld } : {}) };
}

export interface CrisisNotifyInput {
  tenantId: string;
  learnerId: string;
  reason: string;
  reviewId?: string;
  /** Unique source-event key — makes the delivery intent idempotent. */
  eventKey?: string;
  /** Closed safety category from screenLearnerMessage (D14). */
  safetyCategory?: LearnerSafetyCategory;
  /** Session context for comms-svc routing (DV13). */
  context?: "school" | "home" | "unknown";
}

/**
 * Record a per-recipient delivery INTENT for a crisis. Does not deliver — the
 * drainer (deliverDueSafetyNotifications) does, honestly. Returns the rows
 * this call put in the queue: newly created ones plus any failed row it
 * re-queued. A replay that changed nothing returns [].
 */
export async function notifyCrisis(db: Db, input: CrisisNotifyInput): Promise<s.SafetyNotificationRow[]> {
  return enqueueSafetyIntents(db, { ...input, actorId: "safety-monitor" });
}

export interface EnqueueSafetyIntentsInput extends CrisisNotifyInput {
  /** Audit actor: the notifier ("safety-monitor") or the drainer recomputing recipients ("safety-delivery"). */
  actorId: string;
  /**
   * Set by the drainer when it recomputes recipients after suppressing an
   * intent whose adult lost authority: the audit row names the suppressed
   * notification so the replacement is traceable to its cause.
   */
  replacingNotificationId?: string;
  /**
   * Adults this call must NOT (re-)enqueue for. The drainer passes the
   * recipient of the intent it just suppressed, so recomputing the case's
   * recipients can never revive the very row it just cancelled (a revived
   * row is due immediately and would be claimed again in the same pass).
   * That adult is re-admitted only by a later crisis event / operator replay
   * (notifyCrisis), i.e. at most once per replay, never in a loop.
   */
  excludeRecipientIds?: readonly string[];
  /**
   * A CANONICAL guardian roster the caller has already decided on — the
   * drainer's send gate answer (`SafetyAuthority.roster`) — used in place of
   * a fetch (C09 fix round 7). The suppression and the recompute it triggers
   * are then one decision on one roster: the recompute cannot see a roster
   * older than the send gate's, and cannot fail where the send gate's read
   * succeeded. Absent → the roster is fetched fresh for this call.
   */
  guardianRoster?: readonly string[];
}

/**
 * Record one delivery intent per CURRENT responsible adult
 * (services/safety/authority.ts) for a crisis. Enforces D14:
 *  - `abuse_disclosure` never creates a guardian intent by default;
 *  - when `COMMS_SVC_URL` is configured, forwards the category-only flag to
 *    Devin's D14 routing endpoint (`POST /api/comms/internal/speech-buddy-safety`)
 *    so school counselors, designated reporters and the on-call safety
 *    moderator are routed without ever leaking the child's words;
 *  - notification subject and body contain ZERO child words.
 */
export async function enqueueSafetyIntents(db: Db, input: EnqueueSafetyIntentsInput): Promise<s.SafetyNotificationRow[]> {
  const safetyCategory = input.safetyCategory ?? parseSafetyCategory(input.reason);
  const current = await resolveResponsibleAdults(db, input.tenantId, input.learnerId, {
    ...(input.guardianRoster ? { guardianRoster: input.guardianRoster } : {}),
    ...(safetyCategory ? { safetyCategory } : {}),
  });
  const excluded = new Set(input.excludeRecipientIds ?? []);
  const recipients = current.recipients.filter((r) => !excluded.has(r.id));
  const { learnerName } = current;
  const reviewId = input.reviewId ?? "";
  const eventKey = input.eventKey ?? reviewId;

  // Forward to Devin's comms-svc D14 route when configured (never on a drainer
  // recompute, which only refreshes local intents). Never sends child words or
  // guardian addresses.
  const commsForward =
    safetyCategory && !input.replacingNotificationId
      ? await forwardSafetyFlagToCommsSvc({
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          category: safetyCategory,
          correlationId: reviewId || eventKey || `${input.tenantId}:${input.learnerId}`,
          context: input.context ?? "unknown",
        })
      : { forwarded: false };

  // Minimal, non-clinical content + authenticated link. No raw crisis text.
  // Without a review there is no page that can show anything, so the link is
  // omitted rather than pointed somewhere empty.
  const isAbuse = safetyCategory === "abuse_disclosure";
  const subject = isAbuse
    ? `Safeguarding review needed for ${learnerName}`
    : `Safety check-in needed for ${learnerName}`;
  const body = isAbuse
    ? reviewId
      ? `A safeguarding review is open for a learner. Please review the secure link inside AIVO for details and next steps: ${detailLinkFor(reviewId)}`
      : `A safeguarding review is open for a learner. Please open AIVO to review details and next steps.`
    : reviewId
      ? `A safety review is open for a learner in your care. Please check in with them now and open the ` +
        `secure link for details and next steps: ${detailLinkFor(reviewId)}`
      : `A safety review is open for a learner in your care. Please check in with them now.`;

  // Persist category in the internal reason field (never emailed) so downstream
  // authority re-checks and drainer recomputes preserve D14 abuse-disclosure
  // guardian withholding without needing a schema migration.
  const storedReason =
    safetyCategory && !parseSafetyCategory(input.reason)
      ? `${input.reason} (${safetyCategory})`
      : input.reason;

  if (recipients.length === 0) {
    // No valid local recipient is itself an escalation-worthy operational state,
    // recorded honestly (not a silent success). For abuse_disclosure, guardians
    // were intentionally withheld per D14 and comms-svc routes to the safety
    // moderator / designated reporter when configured.
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: input.actorId,
      actorRole: "system",
      action: "safety_notification_no_recipient",
      resource: "safety/notification",
      subjectId: input.learnerId,
      outcome: "Blocked",
      details: {
        reason: storedReason,
        reviewId,
        guardianSource: current.guardianSource,
        ...(safetyCategory ? { safetyCategory } : {}),
        ...(current.guardianWithheld ? { guardianWithheld: true } : {}),
        ...(commsForward.forwarded ? { commsForwarded: true } : {}),
        ...(input.replacingNotificationId ? { replacing: input.replacingNotificationId } : {}),
        ...(excluded.size > 0 ? { excluded: excluded.size } : {}),
      },
    });
    return [];
  }

  const now = new Date();
  const escalationDueAt = new Date(now.getTime() + ESCALATION_MINUTES * 60_000);
  // Review-scoped when there is a review (one intent per adult per CASE, however
  // many events or escalate clicks it produces); per-event only as the
  // no-review fallback, where the case itself is what cannot be identified.
  const scope = reviewId ? `review:${reviewId}` : eventKey;
  const created: s.SafetyNotificationRow[] = [];
  const requeued: s.SafetyNotificationRow[] = [];
  for (const r of recipients) {
    const channel = "email";
    const dedupeKey = `${input.tenantId}:${input.learnerId}:${scope}:${r.id}:${channel}`;
    const [row] = await db
      .insert(s.safetyNotifications)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        reviewId,
        recipientId: r.id,
        recipientRole: r.role,
        channel,
        subject,
        body,
        reason: storedReason, // internal record only — never emailed
        status: "queued",
        attempts: 0,
        // Due immediately, whatever clock the drainer's pass is on (NULL sorts
        // first in the due query) — a replacement intent enqueued mid-pass
        // goes out in that same pass.
        nextAttemptAt: null,
        escalationDueAt,
        dedupeKey,
        authorityCheckedAt: now,
      })
      .onConflictDoNothing({ target: [s.safetyNotifications.tenantId, s.safetyNotifications.dedupeKey] })
      .returning();
    if (row) {
      created.push(row);
      continue;
    }
    const [retried] = await db
      .update(s.safetyNotifications)
      .set({
        status: "queued",
        attempts: 0,
        nextAttemptAt: null,
        lastError: "",
        leaseOwner: "",
        leaseExpiresAt: null,
        suppressedAt: null,
        suppressedReason: "",
        providerIdempotencyKey: "",
        sendEpoch: sql`${s.safetyNotifications.sendEpoch} + 1`,
        version: sql`${s.safetyNotifications.version} + 1`,
        authorityCheckedAt: now,
      })
      .where(
        and(
          eq(s.safetyNotifications.tenantId, input.tenantId),
          eq(s.safetyNotifications.dedupeKey, dedupeKey),
          inArray(s.safetyNotifications.status, ["failed", "suppressed"]),
        ),
      )
      .returning();
    if (retried) requeued.push(retried);
  }

  // HONEST audit: a delivery INTENT was recorded (or, on a replay, left as it
  // was / re-queued). No claim that an adult was contacted — that is asserted
  // only by delivery.ts on provider acceptance. Counts only: no learner text,
  // no recipient ids.
  const replayed = recipients.length - created.length - requeued.length;
  const action =
    created.length > 0
      ? "safety_notification_enqueued"
      : requeued.length > 0
        ? "safety_notification_requeued"
        : "safety_notification_replayed";
  await appendAudit(db, {
    tenantId: input.tenantId,
    actorId: input.actorId,
    actorRole: "system",
    action,
    resource: "safety/notification",
    subjectId: input.learnerId,
    outcome: "OK",
    details: {
      reviewId,
      recipients: recipients.length,
      guardians: recipients.filter((x) => x.role === "guardian").length,
      counselors: recipients.filter((x) => x.role === "counselor").length,
      queued: created.length,
      requeued: requeued.length,
      replayed,
      guardianSource: current.guardianSource,
      ...(safetyCategory ? { safetyCategory } : {}),
      ...(current.guardianWithheld ? { guardianWithheld: true } : {}),
      ...(commsForward.forwarded ? { commsForwarded: true } : {}),
      ...(input.replacingNotificationId ? { replacing: input.replacingNotificationId } : {}),
      ...(excluded.size > 0 ? { excluded: excluded.size } : {}),
    },
  });
  return [...created, ...requeued];
}

let registered = false;
/**
 * Wire the crisis → notification subscriber. Durable + idempotent: a
 * redelivered SAFETY_CRISIS_DETECTED never double-notifies (unique dedupe key
 * per review, per event when no review is linked), and a transient failure is
 * retried then dead-lettered rather than silently lost. Enqueue only —
 * delivery is the drainer's job.
 */
export function registerSafetyNotifier(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async (db, event) => {
    const payload = (event.payload ?? {}) as {
      reason?: string;
      reviewId?: string;
      safetyCategory?: unknown;
      context?: unknown;
    };
    const reason = String(payload.reason ?? "crisis language detected");
    const bridged = isServiceSafetyEvent(event) ? await recordServiceSafetyEvent(db, event) : null;
    const safetyCategory = bridged?.payload.safetyCategory ?? parseSafetyCategory(payload.safetyCategory) ?? parseSafetyCategory(reason);
    const context =
      payload.context === "school" || payload.context === "home" || payload.context === "unknown"
        ? payload.context
        : undefined;
    const rows = await notifyCrisis(db, {
      tenantId: event.tenantId,
      learnerId: event.subjectId,
      reason,
      reviewId: bridged?.reviewId ?? payload.reviewId,
      eventKey: event.id,
      ...(safetyCategory ? { safetyCategory } : {}),
      ...(context ? { context } : {}),
    });
    if (bridged) await recordServiceSafetyEscalation(db, event, bridged, { recorded: rows.length });
  });
}

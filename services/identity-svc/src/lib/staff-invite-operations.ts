/**
 * Staff-invitation delivery lifecycle (admin-estate Prompt 4, finding 7).
 *
 * An invitation row existing proves NOTHING about the email. This module
 * carries the identity-svc half of that separation:
 *
 *   - the invite email rides the transactional outbox (enqueued in the same
 *     transaction as the invite row via runAdminOperation), delivered to
 *     comms-svc by the drain worker with bounded retry and a dead-letter
 *     terminal state that the receipt's manual retry can replay;
 *   - `inviteDeliverySnapshots` recomputes each invitation's delivery truth
 *     from those rows so the directory can say persisted / email_queued /
 *     email_delivered / email_failed instead of implying "sent"
 *     (@aivo/admin-contracts deriveInvitationState);
 *   - SECRET HANDLING: the outbox payload must carry the raw invite URL —
 *     the invite row stores only the token hash, so a durable retry has no
 *     other way to rebuild the email. The URL is scrubbed from DELIVERED
 *     rows right after each drain (purpose served); dead-lettered rows keep
 *     it so a manual retry still works — bounded by the invite's expiry and
 *     revocation, both of which void the token regardless. The URL never
 *     appears in receipts or audit rows.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  drainAdaptiveOutboxOnce,
  OWNER_COMMAND_EVENT_TYPE,
  requeueStaleDeliveries,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import type { InvitationDeliverySnapshot } from "@aivo/admin-contracts";
import { internalServiceHeaders, internalServiceToken } from "@aivo/security";

/** Round 2 / R guardian notice event (declared here, not imported from
 *  ./learner-release.ts, to keep this module free of an import cycle). */
const LEARNER_RELEASED_GUARDIAN_EVENT = "identity.learner.released.guardian_notice";
/** New-school-year notice: a guardian's child moved up a grade (or reached
 *  grade 12). Enqueued by scripts/school-year-rollover.ts; same comms route. */
export const GRADE_ROLLOVER_GUARDIAN_EVENT = "identity.learner.grade_rollover.guardian_notice";

/** Support view session: a support agent asked the subject (or a minor's
 *  guardian) for consent (routes/workforce-support.ts); same comms route. */
export const SUPPORT_CONSENT_REQUEST_EVENT = "identity.support.consent_requested";

/** Outbox source_service for every row identity-svc enqueues and drains. */
export const IDENTITY_SOURCE = "identity-svc";

/** The teacher/staff invite email delivery event. */
export const INVITE_EMAIL_EVENT = "identity.invite.email";

export interface InviteEmailPayload {
  inviteId: string;
  to: string;
  name: string;
  schoolName?: string;
  /** RAW secret — present until the row reaches "delivered", then scrubbed. */
  inviteUrl?: string;
  [key: string]: unknown;
}

/**
 * Delivery truth per invitation id, aggregated from the invite-email outbox
 * rows (matched on payload.inviteId — one invite can have several emails
 * across resends). Missing ids mean no delivery was ever enqueued.
 */
export async function inviteDeliverySnapshots(
  db: any,
  inviteIds: readonly string[],
): Promise<Map<string, InvitationDeliverySnapshot>> {
  const map = new Map<string, InvitationDeliverySnapshot>();
  if (inviteIds.length === 0) return map;
  const rows: Array<{ inviteId: string | null; status: string; count: number }> = await db
    .select({
      inviteId: sql<string | null>`${adaptiveEventOutbox.payload} ->> 'inviteId'`,
      status: adaptiveEventOutbox.status,
      count: sql<number>`count(*)::int`,
    })
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
        inArray(sql`${adaptiveEventOutbox.payload} ->> 'inviteId'`, [...inviteIds]),
      ),
    )
    .groupBy(sql`${adaptiveEventOutbox.payload} ->> 'inviteId'`, adaptiveEventOutbox.status);
  for (const row of rows) {
    if (!row.inviteId) continue;
    const snap = map.get(row.inviteId) ?? { queued: 0, accepted: 0, failed: 0, retryable: false };
    const n = Number(row.count);
    if (row.status === "delivered") snap.accepted += n;
    else if (row.status === "dead_letter") {
      snap.failed += n;
      snap.retryable = true;
    } else snap.queued += n; // pending | failed(retrying) | delivering
    map.set(row.inviteId, snap);
  }

  // Recency truth: a resend ROTATES the invite token, voiding every earlier
  // email — so the LATEST email's outcome is the invite's state. Without
  // this, one dead-lettered first send pinned "email_failed" forever, even
  // after a later resend delivered (caught by the release-certification
  // invitation journey).
  const latestRows: Array<{ inviteId: string | null; status: string }> = await db
    .selectDistinctOn([sql`${adaptiveEventOutbox.payload} ->> 'inviteId'`], {
      inviteId: sql<string | null>`${adaptiveEventOutbox.payload} ->> 'inviteId'`,
      status: adaptiveEventOutbox.status,
    })
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
        inArray(sql`${adaptiveEventOutbox.payload} ->> 'inviteId'`, [...inviteIds]),
      ),
    )
    .orderBy(
      sql`${adaptiveEventOutbox.payload} ->> 'inviteId'`,
      sql`${adaptiveEventOutbox.createdAt} DESC`,
      sql`${adaptiveEventOutbox.id} DESC`,
    );
  for (const row of latestRows) {
    if (!row.inviteId) continue;
    const snap = map.get(row.inviteId);
    if (!snap) continue;
    snap.latest =
      row.status === "delivered" ? "delivered" : row.status === "dead_letter" ? "failed" : "queued";
  }
  return map;
}

/**
 * Deliver one identity-svc outbox row. The invite email goes to comms-svc's
 * internal teacher-invite endpoint — the same call the old fire-and-forget
 * made, now with an honest outcome: non-2xx and network errors surface as
 * retryable failures instead of a swallowed warn.
 *
 * comms-svc's x-internal-key is the shared internal secret resolved the way
 * the rest of identity-svc resolves it (@aivo/security internalServiceToken:
 * INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY — comms-svc accepts either).
 * When no secret is configured the row is NOT sent with an empty header (a
 * guaranteed 401 that used to dead-letter the email as a permanent 4xx): the
 * delivery is skipped as a logged, retryable failure so the row waits for
 * the configuration instead.
 */
export function createIdentityOutboxDeliver(options: {
  commsBaseUrl: string;
  /** Override for the comms-svc internal key; defaults to internalServiceToken() per delivery. */
  internalKey?: string;
  /** billing-svc base URL (defaults to BILLING_SVC_URL). */
  billingBaseUrl?: string;
  fetchImpl?: typeof fetch;
  log: { warn: (o: object, m?: string) => void };
}): (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult> {
  const doFetch = options.fetchImpl ?? fetch;
  /** The comms-svc key, or a retryable refusal to send with an empty one. */
  const commsKey = (row: OutboxDeliveryRow): { key: string } | OutboxDeliveryResult => {
    const key = options.internalKey ?? internalServiceToken();
    if (key) return { key };
    options.log.warn(
      { event: "identity_outbox.internal_key_unset", eventType: row.eventType, outboxId: row.id },
      "[identity-svc outbox] INTERNAL_SERVICE_TOKEN / INTERNAL_SERVICE_KEY unset — comms delivery skipped (will retry)",
    );
    return { ok: false, error: "internal_service_key_unset", retryable: true };
  };
  return async (row) => {
    // Curriculum publication events (syllabus-sync WS9): district publishes
    // enqueue rows for brain-svc's pacing worker on this same drain, and a
    // twin row for learning-svc's reserve (CC9), which withdraws stored
    // lessons the new assignment makes wrong. Owner commands
    // (`owner.command`, e.g. brain.enrolled_grade.set) go to the brain inbox,
    // whose wire body IS the command envelope (row.payload); a 422 refusal is
    // non-retryable and dead-letters the row, visibly.
    if (row.audience === "brain-svc" || row.audience === "learning-svc") {
      const toLearning = row.audience === "learning-svc";
      const baseUrl = ((toLearning ? process.env.LEARNING_SVC_URL : process.env.BRAIN_SVC_URL) || "").trim();
      if (!baseUrl) return { ok: false, error: toLearning ? "learning_svc_url_unset" : "brain_svc_url_unset", retryable: true };
      if (!row.targetPath) return { ok: false, error: "missing_target_path", retryable: false };
      const token = process.env.INTERNAL_SERVICE_TOKEN;
      if (!token) return { ok: false, error: "internal_service_token_unset", retryable: true };
      let res: Response;
      try {
        res = await doFetch(`${baseUrl.replace(/\/$/, "")}${row.targetPath}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-service-token": token,
            "x-internal-service": "identity-svc",
            "x-idempotency-key": row.idempotencyKey,
          },
          body: JSON.stringify(
            !toLearning && row.eventType === OWNER_COMMAND_EVENT_TYPE
              ? row.payload
              : { eventType: row.eventType, payload: row.payload },
          ),
        });
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err), retryable: true };
      }
      if (!res.ok) {
        return {
          ok: false,
          error: `${row.audience} answered ${res.status}`,
          retryable: res.status >= 500 || res.status === 429,
        };
      }
      return { ok: true };
    }
    // Round 2 / R: a learner release ends the district's coverage in
    // billing-svc (seat + sponsored plan) through its internal route, with
    // the canonical service headers; the outbox idempotency key rides along
    // so a redelivery is a no-op there.
    if (row.audience === "billing-svc") {
      const baseUrl = (options.billingBaseUrl ?? process.env.BILLING_SVC_URL ?? "").trim();
      if (!baseUrl) return { ok: false, error: "billing_svc_url_unset", retryable: true };
      if (!row.targetPath) return { ok: false, error: "missing_target_path", retryable: false };
      let headers: Record<string, string>;
      try {
        headers = internalServiceHeaders({
          serviceName: IDENTITY_SOURCE,
          audience: "billing-svc",
          tenantId: row.tenantId ?? undefined,
          correlationId: row.correlationId ?? undefined,
          idempotencyKey: row.idempotencyKey,
        });
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err), retryable: true };
      }
      let res: Response;
      try {
        res = await doFetch(`${baseUrl.replace(/\/$/, "")}${row.targetPath}`, {
          method: "POST",
          headers,
          body: JSON.stringify(row.payload),
        });
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err), retryable: true };
      }
      if (!res.ok) {
        return {
          ok: false,
          error: `billing-svc answered ${res.status}`,
          retryable: res.status >= 500 || res.status === 429,
        };
      }
      return { ok: true };
    }
    switch (row.eventType) {
      case LEARNER_RELEASED_GUARDIAN_EVENT:
      case GRADE_ROLLOVER_GUARDIAN_EVENT:
      case SUPPORT_CONSENT_REQUEST_EVENT: {
        // comms-svc writes the guardian's in-app notification (+ push)
        // idempotently on payload.eventKey, so at-least-once delivery never
        // stacks duplicates.
        const auth = commsKey(row);
        if (!("key" in auth)) return auth;
        const res = await doFetch(`${options.commsBaseUrl}/api/comms/internal/in-app-notify`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": auth.key },
          body: JSON.stringify(row.payload),
        });
        if (!res.ok) {
          return {
            ok: false,
            error: `comms-svc answered ${res.status}`,
            retryable: res.status >= 500 || res.status === 429,
          };
        }
        return { ok: true };
      }
      case INVITE_EMAIL_EVENT: {
        const p = row.payload as InviteEmailPayload;
        if (!p.inviteUrl) {
          // Scrubbed already (delivered once) or malformed — either way a
          // resend must rotate the token; redelivering is impossible.
          return { ok: false, error: "invite url no longer available", retryable: false };
        }
        const auth = commsKey(row);
        if (!("key" in auth)) return auth;
        const res = await doFetch(`${options.commsBaseUrl}/api/comms/internal/teacher-invite`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": auth.key },
          body: JSON.stringify({
            to: p.to,
            name: p.name,
            schoolName: p.schoolName,
            inviteUrl: p.inviteUrl,
            ...(p.role === "INTERVENER" || p.role === "SCHOOL_NURSE" ? { role: p.role } : {}),
          }),
        });
        if (!res.ok) {
          return {
            ok: false,
            error: `comms-svc answered ${res.status}`,
            // 4xx means the request itself is wrong — retrying the same
            // payload cannot succeed; 5xx/429 are the pipeline's problem.
            retryable: res.status >= 500 || res.status === 429,
          };
        }
        return { ok: true };
      }
      default:
        options.log.warn(
          { event: "identity_outbox.unknown_event_type", eventType: row.eventType, outboxId: row.id },
          "[identity-svc outbox] no handler for event type",
        );
        return { ok: false, error: `no handler for ${row.eventType}`, retryable: false };
    }
  };
}

/** Strip the raw invite URL from DELIVERED email rows — the secret's
 *  purpose is served; the durable record keeps everything else. */
export async function scrubDeliveredInviteEmails(db: any): Promise<number> {
  const rows = await db
    .update(adaptiveEventOutbox)
    .set({ payload: sql`${adaptiveEventOutbox.payload} - 'inviteUrl'` })
    .where(
      and(
        eq(adaptiveEventOutbox.sourceService, IDENTITY_SOURCE),
        eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
        eq(adaptiveEventOutbox.status, "delivered"),
        sql`${adaptiveEventOutbox.payload} ? 'inviteUrl'`,
      ),
    )
    .returning({ id: adaptiveEventOutbox.id });
  return rows.length;
}

export interface InviteDrainSummary {
  requeued: number;
  claimed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
  scrubbed: number;
}

/** One worker tick: recover expired leases, deliver a batch, scrub the
 *  secrets out of what landed. */
export async function runIdentityOutboxTick(
  db: any,
  deliver: (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult>,
  log: {
    info: (o: object, m?: string) => void;
    warn: (o: object, m?: string) => void;
  },
): Promise<InviteDrainSummary> {
  const requeued = await requeueStaleDeliveries(db, IDENTITY_SOURCE, { log });
  const stats = await drainAdaptiveOutboxOnce(db, {
    sourceService: IDENTITY_SOURCE,
    claimLeaseMs: 5 * 60_000,
    deliver,
    log,
  });
  const scrubbed = await scrubDeliveredInviteEmails(db);
  return { requeued, ...stats, scrubbed };
}

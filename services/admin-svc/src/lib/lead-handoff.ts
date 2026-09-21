/**
 * C12 — durable CRM handoff for canonical sales leads.
 *
 * The public intake (comms-svc) and the backfill enqueue one
 * `lead.handoff.requested` row per lead in the SAME transaction as the lead
 * itself (@aivo/db recordIntakeLead). admin-svc's existing outbox drain
 * (`admin.outbox-drain`, src/index.ts) claims those rows with a visibility
 * lease and hands each one here. The handler is IDEMPOTENT — the outbox is
 * at-least-once, and a worker that dies after the CRM call but before the
 * outcome write redelivers on restart:
 *
 *   - lead already `delivered`          → ok, no second CRM call;
 *   - CRM not configured                → `skipped`, ok (the internal sales
 *                                         queue works without an external CRM);
 *   - CRM 2xx                           → `delivered`;
 *   - CRM 429 / 5xx / timeout / outage  → `failed`, retryable with backoff;
 *   - CRM 4xx (config defect)           → `dead_letter` at once;
 *   - retries exhausted                 → `dead_letter`.
 *
 * Every outcome lands on lead_submissions.handoff_* so the sales queue shows
 * the delivery state next to the lead, and `POST /api/admin-svc/leads/:id/
 * handoff/retry` replays a dead-lettered row. A CRM failure never blocks or
 * loses the lead: the receipt and the lead committed before any of this ran.
 *
 * The lead column is a MIRROR of the outbox row, so it must never be the
 * only place a failure is visible: a throw anywhere in here is recorded on
 * the lead (best effort) before the drain records it on the row, and rows
 * the drain fails without calling this handler at all — an admin-svc build
 * that does not know `lead.handoff.requested` yet (deploy admin-svc before
 * comms-svc as defence in depth; it is not the fix) — are healed by
 * `reconcileLeadHandoffMirrors` on every drain cycle (src/index.ts), while
 * the retry route and the queue views decide from the row itself.
 */
import { eq } from "drizzle-orm";
import {
  LEAD_HANDOFF_MAX_ATTEMPTS,
  leadSubmissions,
  markLeadHandoff,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import type { Logger } from "@aivo/observability";
import { deliverLeadToCrmDetailed, type NormalizedLead } from "./crm-webhook.js";

export interface LeadHandoffDeps {
  /** Injected for tests; defaults to the real signed webhook delivery. */
  deliver?: (lead: NormalizedLead, log: Logger) => ReturnType<typeof deliverLeadToCrmDetailed>;
  now?: () => Date;
}

function normalizeLeadRow(row: typeof leadSubmissions.$inferSelect): NormalizedLead {
  const s = (v: unknown): string | null => (v == null ? null : String(v));
  return {
    id: String(row.id),
    type: String(row.type),
    name: String(row.name),
    email: String(row.email),
    company: s(row.company),
    role: s(row.role),
    message: s(row.message),
    source: String(row.source ?? "website"),
    status: String(row.status ?? "new"),
    utmSource: s(row.utmSource),
    utmMedium: s(row.utmMedium),
    utmCampaign: s(row.utmCampaign),
    couponCode: s(row.couponCode),
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ""),
  };
}

/**
 * Deliver one `lead.handoff.requested` outbox row. Returns the outbox
 * contract result; the lead's own handoff_* columns are updated here so the
 * queue and the outbox never disagree about what happened.
 */
export async function deliverLeadHandoff(
  db: unknown,
  row: OutboxDeliveryRow,
  log: Logger,
  deps: LeadHandoffDeps = {},
): Promise<OutboxDeliveryResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = db as any;
  const now = deps.now ?? (() => new Date());
  const leadId = String(row.payload?.leadId ?? "");
  if (!leadId) {
    return { ok: false, error: "lead.handoff.requested without leadId", retryable: false };
  }
  const [lead] = await d
    .select()
    .from(leadSubmissions)
    .where(eq(leadSubmissions.id, leadId))
    .limit(1);
  if (!lead) {
    // The lead write committed with the outbox row, so a missing lead is a
    // deleted record — nothing to hand off, and retrying cannot bring it back.
    log.warn({ leadId, outboxId: row.id }, "[lead-handoff] lead missing; dead-lettering");
    return { ok: false, error: `lead ${leadId} not found`, retryable: false };
  }
  if (lead.handoffStatus === "delivered") {
    // Redelivery after a crash between the CRM call and the outcome write.
    log.info({ leadId, outboxId: row.id }, "[lead-handoff] already delivered; replay is a no-op");
    return { ok: true };
  }

  const attempt = row.attempts + 1;
  try {
    const deliver = deps.deliver ?? deliverLeadToCrmDetailed;
    const result = await deliver(normalizeLeadRow(lead), log);

    if (result.outcome === "delivered") {
      await markLeadHandoff(d, leadId, { status: "delivered" }, { now });
      return { ok: true };
    }
    if (result.outcome === "skipped") {
      await markLeadHandoff(d, leadId, { status: "skipped", reason: result.reason }, { now });
      return { ok: true };
    }
    // Mirror the outbox's own exhaustion rule so the lead shows dead_letter on
    // exactly the attempt the outbox row does.
    const exhausted = !result.retryable || attempt >= LEAD_HANDOFF_MAX_ATTEMPTS;
    await markLeadHandoff(
      d,
      leadId,
      { status: exhausted ? "dead_letter" : "failed", error: result.error },
      { now },
    );
    return { ok: false, error: result.error, retryable: result.retryable };
  } catch (err) {
    // A throw (delivery adapter bug, database blip after the CRM call, …)
    // is what the drain would turn into a retryable failure on the ROW; the
    // LEAD must show the same thing, or it reads `pending` forever. Same
    // exhaustion rule as the drain's catch (retryable: true). Best effort:
    // if even this write fails, the drain's row outcome still stands and
    // `reconcileLeadHandoffMirrors` heals the lead on the next cycle.
    const error = err instanceof Error ? err.message : String(err);
    const exhausted = attempt >= LEAD_HANDOFF_MAX_ATTEMPTS;
    try {
      await markLeadHandoff(d, leadId, { status: exhausted ? "dead_letter" : "failed", error }, { now });
    } catch (markErr) {
      log.warn(
        { leadId, outboxId: row.id, error, markError: markErr instanceof Error ? markErr.message : String(markErr) },
        "[lead-handoff] handler threw and the lead mirror could not be written; the drain cycle reconciles it",
      );
    }
    log.warn({ leadId, outboxId: row.id, attempt, error }, "[lead-handoff] handler threw; recorded on the lead");
    return { ok: false, error, retryable: true };
  }
}

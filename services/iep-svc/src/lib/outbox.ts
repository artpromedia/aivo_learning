/**
 * `sped_outbox` — the transactional outbox for the IEP legal record.
 *
 * `enqueueOutboxEvent` writes a row in the SAME transaction as the domain
 * write it announces (pass the tx handle), so an event exists iff the write
 * committed. `drainSpedOutboxOnce` is the fleet-safe publisher worker
 * (started under `@aivo/scheduling` `startSafeCron` + an advisory lock in
 * `src/index.ts`): it claims due rows with `FOR UPDATE SKIP LOCKED`,
 * publishes each onto the realtime bus at the canonical `@aivo/events`
 * subject, and applies bounded exponential backoff. `dead_lettered_at` is a
 * terminal state for poison rows (never silently dropped, never retried
 * forever); `replayDeadLetteredOutbox` clears it for operator-triggered
 * redelivery.
 *
 * Idempotency for CONSUMERS lives in `sped_event_consumers` (lib/consumers.ts)
 * keyed on the envelope's `id` — the same id this module assigns each event
 * at enqueue time, so a redelivered publish is a safe duplicate downstream.
 */
import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { spedOutbox, type Database } from "@aivo/db";
import { EVENTS, makeEnvelope, subjectFor, type AivoEventEnvelope, type EventName } from "@aivo/events";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { getRealtimeBus } from "../realtime/bus.js";

const SOURCE = "iep-svc";

/**
 * Event names this service enqueues that are not yet part of the shared
 * `@aivo/events` catalog. Promoting a name there is a separate package's
 * release, outside this service's ownership boundary — these local names
 * still flow through the exact same transactional outbox / drain /
 * dead-letter machinery as a catalog `EventName`; only the exported
 * TypeScript union is wider here so a wave-1 write path is never blocked on
 * a cross-package release. Follows the same `iep.<noun>.<verb>` shape the
 * catalog already uses.
 */
export type IepLocalEventName =
  | "iep.team_membership.created"
  | "iep.team_membership.revoked"
  | "iep.idea_event.recorded"
  // District-to-classroom journey (design handoff 2026-09): case-manager
  // bootstrap, the implementation-responsibility loop, blocker escalation,
  // and access supersession — ids/enums/timestamps only, never narrative.
  | "iep.case_manager.assigned"
  | "iep.case_manager.reassigned"
  | "iep.responsibility.assigned"
  | "iep.responsibility.acknowledged"
  | "iep.responsibility.reassigned"
  | "iep.responsibility.superseded"
  | "iep.blocker.raised"
  | "iep.blocker.responded"
  | "iep.access.superseded"
  // B06 family requests — ids/enums only, never the family's words.
  | "iep.family_request.submitted"
  | "iep.family_request.amended"
  | "iep.family_request.acknowledged"
  | "iep.family_request.review_started"
  | "iep.family_request.family_reply"
  | "iep.family_request.staff_response"
  | "iep.family_request.withdrawn"
  | "iep.family_request.closed"
  // Progress-report receipt by the family — ids and the content hash only.
  | "iep.progress_report.viewed"
  | "iep.progress_report.acknowledged"
  // Provider contributions — ids/enums only, never the provider's words.
  | "iep.provider_contribution.submitted";

export interface EnqueueOutboxInput {
  eventType: EventName | IepLocalEventName;
  tenantId: string;
  learnerId?: string;
  payload: Record<string, unknown>;
  correlationId?: string;
  causationId?: string;
  /** Override the envelope/idempotency id (defaults to a fresh uuid). */
  id?: string;
  occurredAt?: string;
}

/** Structural slice so both `Database` and a transaction handle qualify. */
export interface OutboxTxLike {
  insert: (...args: never[]) => unknown;
}

/**
 * Enqueue one outbox row. Callers pass the SAME transaction handle used for
 * the domain write (e.g. inside `db.transaction(async (tx) => { ...write...;
 * await enqueueOutboxEvent(tx, {...}); })`) so publication can never race
 * ahead of — or silently drop behind — the write it announces.
 *
 * NOT idempotent on repeated calls: callers that must not double-publish on
 * a retried request (e.g. observation ingestion) gate the enqueue on the
 * domain write actually inserting a new row (`ON CONFLICT DO NOTHING
 * .returning()` returning zero rows ⇒ skip the enqueue too).
 */
export async function enqueueOutboxEvent(
  tx: OutboxTxLike,
  input: EnqueueOutboxInput,
): Promise<{ id: string; envelope: AivoEventEnvelope }> {
  const id = input.id ?? crypto.randomUUID();
  const envelope = makeEnvelope({
    id,
    // `makeEnvelope` is `@aivo/events`' own (narrower) catalog type; the
    // cast bridges in an `IepLocalEventName` when the caller passed one —
    // see that type's doc comment above. The wire envelope's `type` field
    // is a plain string at runtime regardless.
    type: input.eventType as EventName,
    source: SOURCE,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    payload: input.payload,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    correlationId: input.correlationId,
    causationId: input.causationId,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = tx as any;
  await db.insert(spedOutbox).values({
    tenantId: input.tenantId,
    eventType: input.eventType,
    envelope,
    correlationId: input.correlationId ?? null,
    causationId: input.causationId ?? null,
  });
  return { id, envelope };
}

export interface DrainOptions {
  batchSize?: number;
  /** Base backoff in ms; attempt n retries after base * 2^n. */
  backoffBaseMs?: number;
  maxAttempts?: number;
  now?: () => Date;
  log?: { info: (o: object, m?: string) => void; warn: (o: object, m?: string) => void };
}

export interface DrainStats {
  claimed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
}

/**
 * Deliver one batch of due `sped_outbox` rows. The claim (`FOR UPDATE SKIP
 * LOCKED`) and the publish + terminal-state write happen in ONE short
 * transaction: bus publish is a local, non-blocking buffer write (never an
 * unbounded network round trip), so holding the row lock for its duration
 * is safe and avoids needing a separate "claimed" marker column.
 */
export async function drainSpedOutboxOnce(db: Database, options: DrainOptions = {}): Promise<DrainStats> {
  const now = options.now ?? (() => new Date());
  const batchSize = options.batchSize ?? 25;
  const backoffBase = options.backoffBaseMs ?? 30_000;
  const maxAttempts = options.maxAttempts ?? 8;
  const stats: DrainStats = { claimed: 0, delivered: 0, retried: 0, deadLettered: 0 };

  const bus = await getRealtimeBus();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;

  await dbAny.transaction(async (tx: any) => {
    const rows = await tx
      .select()
      .from(spedOutbox)
      .where(
        and(
          isNull(spedOutbox.publishedAt),
          isNull(spedOutbox.deadLetteredAt),
          or(isNull(spedOutbox.nextAttemptAt), lte(spedOutbox.nextAttemptAt, now())),
        ),
      )
      .orderBy(asc(spedOutbox.createdAt))
      .limit(batchSize)
      .for("update", { skipLocked: true });
    stats.claimed = rows.length;

    for (const row of rows) {
      try {
        await bus.publish(subjectFor(row.eventType as EventName), row.envelope);
        if (row.eventType === EVENTS.IEP_PLAN_ACCOMMODATIONS_CHANGED) {
          const assessmentUrl = process.env.ASSESSMENT_SVC_URL?.trim();
          if (assessmentUrl) {
            const secret = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
            const res = await fetch(`${assessmentUrl.replace(/\/+$/, "")}/api/assessment/internal/iep-accommodations`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-service-token": secret,
                "x-internal-service": SOURCE,
              },
              body: JSON.stringify(row.envelope),
              signal: AbortSignal.timeout(5_000),
            });
            if (!res.ok) {
              throw new Error(`assessment-svc returned ${res.status} for iep.plan.accommodations_changed`);
            }
          }
        }
        await tx.update(spedOutbox).set({ publishedAt: now() }).where(eq(spedOutbox.id, row.id));
        stats.delivered += 1;
      } catch (err) {
        const attempts = row.attempts + 1;
        const exhausted = attempts >= maxAttempts;
        if (exhausted) {
          await tx
            .update(spedOutbox)
            .set({ attempts, deadLetteredAt: now() })
            .where(eq(spedOutbox.id, row.id));
          stats.deadLettered += 1;
          options.log?.warn(
            {
              event: "sped_outbox.dead_letter",
              outboxId: row.id,
              eventType: row.eventType,
              attempts,
              err,
            },
            "[sped-outbox] row dead-lettered",
          );
        } else {
          await tx
            .update(spedOutbox)
            .set({
              attempts,
              nextAttemptAt: new Date(now().getTime() + backoffBase * 2 ** Math.min(attempts, 8)),
            })
            .where(eq(spedOutbox.id, row.id));
          stats.retried += 1;
        }
      }
    }
  });

  return stats;
}

/** Operator replay: clear dead_lettered_at + attempts so the next drain retries. */
export async function replayDeadLetteredOutbox(
  db: Database,
  opts: { ids?: string[]; limit?: number } = {},
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const limit = opts.limit ?? 100;
  const condition = opts.ids?.length
    ? and(sql`${spedOutbox.deadLetteredAt} IS NOT NULL`, sql`${spedOutbox.id} = ANY(${opts.ids})`)
    : sql`${spedOutbox.deadLetteredAt} IS NOT NULL`;
  const rows = await dbAny
    .update(spedOutbox)
    .set({ deadLetteredAt: null, attempts: 0, nextAttemptAt: null })
    .where(condition)
    .returning({ id: spedOutbox.id });
  return Math.min(rows.length, limit);
}

export interface OutboxBacklog {
  pending: number;
  deadLetter: number;
  oldestPendingSeconds: number | null;
}

/** Backlog snapshot for `/readyz` and operator dashboards. */
export async function spedOutboxBacklog(db: Database): Promise<OutboxBacklog> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const [row] = await dbAny
    .select({
      pending: sql<number>`COUNT(*) FILTER (WHERE ${spedOutbox.publishedAt} IS NULL AND ${spedOutbox.deadLetteredAt} IS NULL)`,
      deadLetter: sql<number>`COUNT(*) FILTER (WHERE ${spedOutbox.deadLetteredAt} IS NOT NULL)`,
      oldest: sql<string | null>`MIN(${spedOutbox.createdAt}) FILTER (WHERE ${spedOutbox.publishedAt} IS NULL AND ${spedOutbox.deadLetteredAt} IS NULL)`,
    })
    .from(spedOutbox);
  const oldest = row?.oldest ? new Date(row.oldest) : null;
  return {
    pending: Number(row?.pending ?? 0),
    deadLetter: Number(row?.deadLetter ?? 0),
    oldestPendingSeconds: oldest ? Math.max(0, Math.round((Date.now() - oldest.getTime()) / 1000)) : null,
  };
}

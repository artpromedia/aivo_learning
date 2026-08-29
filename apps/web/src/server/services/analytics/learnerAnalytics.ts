/**
 * First-party learner-safe analytics service: ingest (validated, deduplicated),
 * deletion propagation and retention.
 *
 * PRIVACY INVARIANTS this module owns:
 *  - only batches that pass the SHARED closed-vocabulary validation land, and
 *    rejection is TOTAL: one unknown name, one unknown prop key or one
 *    free-text-looking value refuses the whole batch, so a leaking client
 *    build fails loudly instead of landing its compliant half;
 *  - the learner subject is passed in by the CALLER from the resolved
 *    session and is the only thing ever written to `learner_id`. This
 *    function does not read identity from `input` at all, and the shared
 *    validator refuses a payload that carries an identity-shaped field, so
 *    "the client cannot name its own subject" is enforced twice;
 *  - dedup is by (learnerId, idempotencyKey) via the unique index, so a
 *    retried batch is a no-op rather than a double count, and one device can
 *    never squat another learner's key;
 *  - a child-record deletion DELETES these rows rather than de-linking them:
 *    unlike the anonymous adult funnel, every row here has a real learner
 *    subject, so there is no anonymous aggregate worth preserving;
 *  - retention is bounded and shorter than the adult funnel's.
 */
import { and, eq, lt } from "drizzle-orm";
import type { Db } from "../../db/client";
import { webLearnerEvents } from "../../db/schema";
import {
  validateLearnerEventBatch,
  type LearnerAnalyticsBatch,
} from "@/lib/learner-analytics";

/**
 * Learner-experience measurement answers "is this surface working for this
 * child right now", a question with a season-long horizon, not the 400-day
 * commercial-funnel horizon of the adult plane. Shorter window, less to hold.
 */
export const LEARNER_ANALYTICS_RETENTION_DAYS = 180;

/** The subject, resolved from the authenticated session by the caller. */
export interface LearnerAnalyticsIdentity {
  learnerId: string;
  tenantId: string;
}

export interface LearnerIngestResult {
  accepted: number;
  deduplicated: number;
  /** Validation problems; non-null means the WHOLE batch was refused. */
  rejected: string[] | null;
}

/**
 * Ingest one batch. `identity` comes from the RESOLVED learner session; no
 * field of `input` can influence which learner the rows belong to.
 */
export async function ingestLearnerBatch(
  db: Db,
  input: unknown,
  identity: LearnerAnalyticsIdentity,
): Promise<LearnerIngestResult> {
  const v = validateLearnerEventBatch(input);
  if (!v.ok) return { accepted: 0, deduplicated: 0, rejected: v.problems };
  const b = input as LearnerAnalyticsBatch;

  let accepted = 0;
  let deduplicated = 0;
  for (const e of v.events) {
    // onConflictDoNothing on the unique (learner_id, idempotency_key) index =
    // exactly-once per client key, however many times the client retries.
    const inserted = await db
      .insert(webLearnerEvents)
      .values({
        tenantId: identity.tenantId,
        learnerId: identity.learnerId,
        name: e.name,
        schemaVersion: String(b.schemaVersion),
        surface: b.surface,
        occurredAt: new Date(e.at),
        props: JSON.stringify(e.props ?? {}),
        idempotencyKey: e.idempotencyKey,
      })
      .onConflictDoNothing({
        target: [webLearnerEvents.learnerId, webLearnerEvents.idempotencyKey],
      })
      .returning({ id: webLearnerEvents.id });
    if (inserted.length > 0) accepted += 1;
    else deduplicated += 1;
  }
  return { accepted, deduplicated, rejected: null };
}

/**
 * Deletion propagation for a learner record. Every row here names a real
 * child, so the obligation is met by removal, not by anonymization.
 */
export async function purgeLearnerAnalytics(
  db: Db,
  learnerId: string,
  tenantId?: string,
): Promise<{ deleted: number }> {
  const where = tenantId
    ? and(eq(webLearnerEvents.learnerId, learnerId), eq(webLearnerEvents.tenantId, tenantId))
    : eq(webLearnerEvents.learnerId, learnerId);
  const rows = await db.delete(webLearnerEvents).where(where).returning({ id: webLearnerEvents.id });
  return { deleted: rows.length };
}

/** Retention sweep: delete rows past the bounded window. */
export async function sweepExpiredLearnerEvents(
  db: Db,
  now = new Date(),
): Promise<{ deleted: number }> {
  const cutoff = new Date(now.getTime() - LEARNER_ANALYTICS_RETENTION_DAYS * 86_400_000);
  const rows = await db
    .delete(webLearnerEvents)
    .where(lt(webLearnerEvents.occurredAt, cutoff))
    .returning({ id: webLearnerEvents.id });
  return { deleted: rows.length };
}

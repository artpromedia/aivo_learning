/**
 * WEB-DB-02 (CS2 / AG1): Reading mastery re-check tracking for learners whose
 * `brain_states` reading mastery was previously incremented by the legacy
 * Special Needs self-report path (`event_log` rows with
 * `type = 'brain.mastery.updated'` and `source = 'special-needs'`).
 *
 * Rules (D10, WEB-DB-02):
 *  - Nothing is ever silently subtracted from `brain_states`.
 *  - Old canned `ef_plans` rows are never deleted (RT-04 hides them on read).
 *  - Parents and teachers see that reading needs a re-check while `status === 'pending'`.
 *  - The next measured reading evidence (`source !== 'special-needs'` on a reading/ELA
 *    subject) clears the pending re-check automatically.
 */
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { subscribe } from "../../events/bus";
import { EVENTS, type AivoEvent } from "../../events/types";
import { appendAudit } from "../../core/audit";
import type { ReadingMasteryRecheck } from "@/lib/contracts/types";

const READING_SUBJECTS = new Set([
  "reading",
  "ela",
  "english",
  "literacy",
  "phonics",
  "reading_foundations",
  "structured_literacy",
  "reading_og",
]);

/** True iff `subject` belongs to the reading / ELA family whose measured evidence clears a reading re-check. */
export function isReadingSubject(subject: string | null | undefined): boolean {
  if (!subject) return false;
  const norm = subject.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return READING_SUBJECTS.has(norm);
}

function toSummary(row: s.SpecialNeedsMasteryRecheckRow): ReadingMasteryRecheck {
  return {
    subject: row.subject,
    status: row.status === "cleared" ? "cleared" : "pending",
    eventCount: row.eventCount,
    summedDeltaPct: Math.round(row.summedDelta * 100),
    lastEventAt: row.lastEventAt ? new Date(row.lastEventAt).toISOString() : null,
    clearedAt: row.clearedAt ? new Date(row.clearedAt).toISOString() : null,
    clearedBySource: row.clearedBySource ?? null,
  };
}

/**
 * Read the learner's reading mastery re-check status, if any legacy
 * `special-needs` mastery write existed for them. Caller must already have
 * verified adult scope (never shown to learners).
 */
export async function getReadingMasteryRecheck(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<ReadingMasteryRecheck | null> {
  const [row] = await db
    .select()
    .from(s.specialNeedsMasteryRechecks)
    .where(
      and(
        eq(s.specialNeedsMasteryRechecks.tenantId, tenantId),
        eq(s.specialNeedsMasteryRechecks.learnerId, learnerId),
        eq(s.specialNeedsMasteryRechecks.subject, "reading"),
      ),
    )
    .limit(1);
  return row ? toSummary(row) : null;
}

/**
 * Clear a pending reading mastery re-check when genuine measured reading
 * evidence arrives. Never clears on `source = 'special-needs'` or non-reading
 * subjects, and never subtracts from or mutates `brain_states`.
 */
export async function clearReadingMasteryRecheckOnMeasuredEvidence(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    subject: string | null | undefined;
    source: string | null | undefined;
    eventId?: string | null;
  },
): Promise<boolean> {
  const source = (opts.source ?? "").trim();
  if (!source || source === "special-needs") return false;
  if (!isReadingSubject(opts.subject)) return false;

  const now = new Date();
  const updated = await db
    .update(s.specialNeedsMasteryRechecks)
    .set({
      status: "cleared",
      clearedAt: now,
      clearedByEventId: opts.eventId ?? null,
      clearedBySource: source,
      updatedAt: now,
    })
    .where(
      and(
        eq(s.specialNeedsMasteryRechecks.tenantId, opts.tenantId),
        eq(s.specialNeedsMasteryRechecks.learnerId, opts.learnerId),
        eq(s.specialNeedsMasteryRechecks.subject, "reading"),
        eq(s.specialNeedsMasteryRechecks.status, "pending"),
      ),
    )
    .returning({ id: s.specialNeedsMasteryRechecks.id });

  if (updated.length === 0) return false;

  await appendAudit(db, {
    tenantId: opts.tenantId,
    actorId: "system",
    actorRole: "system",
    action: "special_needs_mastery_recheck_cleared",
    resource: "learn/special-needs/recheck",
    subjectId: opts.learnerId,
    details: {
      subject: "reading",
      clearedBySource: source,
      clearedByEventId: opts.eventId ?? null,
    },
  });
  return true;
}

/**
 * Idempotent backfill helper matching migration `0076_special_needs_mastery_recheck.sql`.
 * Aggregates legacy `event_log` rows (`type = 'brain.mastery.updated'` and
 * `source = 'special-needs'`) into `special_needs_mastery_rechecks` without
 * modifying `brain_states`.
 */
export async function backfillSpecialNeedsMasteryRechecks(db: Db): Promise<void> {
  await db.execute(sql`
    INSERT INTO "special_needs_mastery_rechecks" (
      "id",
      "tenant_id",
      "learner_id",
      "subject",
      "event_count",
      "summed_delta",
      "first_event_at",
      "last_event_at",
      "status"
    )
    SELECT
      'snmr_' || md5(agg."tenant_id" || ':' || agg."learner_id" || ':' || agg."subject") AS "id",
      agg."tenant_id",
      agg."learner_id",
      agg."subject",
      agg."event_count",
      agg."summed_delta",
      agg."first_event_at",
      agg."last_event_at",
      'pending' AS "status"
    FROM (
      SELECT
        e."tenant_id" AS "tenant_id",
        COALESCE(NULLIF(e."subject_id", ''), NULLIF(e."payload"->>'learnerId', '')) AS "learner_id",
        COALESCE(NULLIF(e."payload"->>'subject', ''), 'reading') AS "subject",
        COUNT(*)::integer AS "event_count",
        COALESCE(
          SUM(
            CASE
              WHEN (e."payload"->>'after') ~ '^-?[0-9]+(\.[0-9]+)?$'
               AND (e."payload"->>'before') ~ '^-?[0-9]+(\.[0-9]+)?$'
              THEN GREATEST(
                0::double precision,
                (e."payload"->>'after')::double precision - (e."payload"->>'before')::double precision
              )
              ELSE 0.04::double precision
            END
          ),
          0::double precision
        ) AS "summed_delta",
        MIN(e."occurred_at") AS "first_event_at",
        MAX(e."occurred_at") AS "last_event_at"
      FROM "event_log" e
      WHERE e."type" = 'brain.mastery.updated'
        AND e."source" = 'special-needs'
      GROUP BY
        e."tenant_id",
        COALESCE(NULLIF(e."subject_id", ''), NULLIF(e."payload"->>'learnerId', '')),
        COALESCE(NULLIF(e."payload"->>'subject', ''), 'reading')
    ) agg
    WHERE agg."learner_id" IS NOT NULL
      AND agg."learner_id" <> ''
    ON CONFLICT ("tenant_id", "learner_id", "subject") DO NOTHING
  `);
}

async function onMasteryUpdated(db: Db, event: AivoEvent): Promise<void> {
  const payload = (event.payload ?? {}) as { learnerId?: unknown; subject?: unknown; sourceEventId?: unknown };
  const learnerId = typeof payload.learnerId === "string" && payload.learnerId.trim()
    ? payload.learnerId.trim()
    : event.subjectId;
  const subject = typeof payload.subject === "string" ? payload.subject : null;
  if (!learnerId || !subject) return;
  await clearReadingMasteryRecheckOnMeasuredEvidence(db, {
    tenantId: event.tenantId,
    learnerId,
    subject,
    source: event.source,
    eventId: typeof payload.sourceEventId === "string" ? payload.sourceEventId : event.id,
  });
}

let registered = false;
/** Wire the measured reading-evidence → re-check clear subscriber. Idempotent; called from bootstrap. */
export function registerReadingMasteryRecheckListener(): void {
  if (registered) return;
  registered = true;
  subscribe(EVENTS.MASTERY_UPDATED, onMasteryUpdated);
}

/** Test-only: allow re-registration after _resetSubscribers() in isolated test suites. */
export function _resetReadingMasteryRecheckListenerForTests(): void {
  registered = false;
}

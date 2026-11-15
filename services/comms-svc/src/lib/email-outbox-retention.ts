/**
 * Daily email_outbox retention sweep, scheduled next to digest-cleanup.
 *
 *   1. Sensitive rows (codes, temp passwords, token links) in a terminal
 *      state are scrubbed. markSent / markFailure already do this for rows
 *      the comms worker finishes; this catches rows other services write
 *      straight into a terminal state (family-svc records `sent` itself) and
 *      rows superseded by policy.
 *   2. Every row sent more than BODY_RETENTION_DAYS ago loses its bodies and
 *      template model; the envelope (recipient, tag, status, provider id)
 *      stays for bounce reconciliation and the admin email log.
 *   3. Terminal rows older than ROW_RETENTION_DAYS are deleted.
 *
 * Rows that can still be delivered (pending, failed, sending) are never
 * touched, so the drain worker always has what it needs to send them.
 *
 * The run also writes the daily email-outbox report line (owner accepted
 * the recommended default on 2026-11-15, "comms dead letters"): a
 * dead-lettered email outside the safety categories pages nobody; instead
 * the number of such rows that dead-lettered in the 24 hours before the run
 * is counted (per tag) before the delete step and logged once a day at info
 * level as `comms.email_outbox.daily_report`. comms-svc has no ops digest;
 * this daily run is the nearest existing daily ops report. Safety-category
 * mail (safety-email-categories.ts) is not counted here: it already raises
 * a critical ops alert through comms.safety-queue-resend.
 */
import { sql } from "drizzle-orm";
import type { JobOutcome } from "@aivo/scheduling";
import { REDACTED_EMAIL_BODY, scrubSensitiveAssignments, sensitiveRowPredicate } from "./email-outbox.js";
import { MODERATOR_PAGE_DEDUPE_PREFIX, SAFETY_EMAIL_CATEGORIES } from "./safety-email-categories.js";
import { commsRouteLog } from "./route-log.js";

export const BODY_RETENTION_DAYS = 7;
export const ROW_RETENTION_DAYS = 90;

const TERMINAL_STATUSES = sql.raw(`('sent', 'bounced', 'complained', 'dead_letter', 'superseded')`);
const DELIVERED_STATUSES = sql.raw(`('sent', 'bounced', 'complained')`);

export interface EmailOutboxRetentionResult {
  scrubbed: number;
  bodiesCleared: number;
  deleted: number;
  /** Non-safety rows that moved to dead_letter in the 24 h before `now`. */
  nonSafetyDeadLettered24h: number;
  /** The same count per tag ("untagged" for a row with none). */
  nonSafetyDeadLetteredByTag: Record<string, number>;
}

const DAY_MS = 86_400_000;

/**
 * Rows outside the safety categories that dead-lettered (failed_at, set by
 * markFailure on the terminal move) in [now - 24 h, now), per tag. A row is
 * a safety row when its tag or template alias is a safety category or its
 * dedupe key is a moderator page's (the rule safetyEmailCategory applies).
 */
export async function countNonSafetyDeadLetters(
  db: { execute: (q: any) => Promise<unknown> },
  now: Date,
): Promise<{ total: number; byTag: Record<string, number> }> {
  const since = new Date(now.getTime() - DAY_MS);
  const categories = sql.join(
    SAFETY_EMAIL_CATEGORIES.map((c) => sql`${c}`),
    sql`, `,
  );
  const result = await db.execute(sql`
    SELECT COALESCE(tag, 'untagged') AS tag, count(*)::int AS n
      FROM email_outbox
     WHERE status = 'dead_letter'
       AND failed_at >= ${since.toISOString()}::timestamptz
       AND failed_at < ${now.toISOString()}::timestamptz
       AND COALESCE(tag, '') NOT IN (${categories})
       AND COALESCE(template_alias, '') NOT IN (${categories})
       AND COALESCE(dedupe_key, '') NOT LIKE ${MODERATOR_PAGE_DEDUPE_PREFIX + "%"}
     GROUP BY 1
     ORDER BY 1`);
  const rows: any[] = Array.isArray(result) ? result : ((result as any)?.rows ?? []);
  const byTag: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    const n = Number(r.n ?? 0);
    byTag[String(r.tag)] = n;
    total += n;
  }
  return { total, byTag };
}

function countRows(result: unknown): number {
  if (Array.isArray(result)) return result.length;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? rows.length : 0;
}

export async function runEmailOutboxRetention(
  db: { execute: (q: any) => Promise<unknown> },
  now: Date = new Date(),
): Promise<EmailOutboxRetentionResult> {
  // Counted first, so a row the delete step removes is still in the report.
  const deadLetters = await countNonSafetyDeadLetters(db, now);
  const bodyCutoff = new Date(now.getTime() - BODY_RETENTION_DAYS * 86_400_000);
  const rowCutoff = new Date(now.getTime() - ROW_RETENTION_DAYS * 86_400_000);

  const scrubbed = countRows(
    await db.execute(sql`
      UPDATE email_outbox
      SET ${scrubSensitiveAssignments()}, updated_at = now()
      WHERE status IN ${TERMINAL_STATUSES}
        AND ${sensitiveRowPredicate()}
        AND (template_model IS NOT NULL
             OR html_body IS DISTINCT FROM ${REDACTED_EMAIL_BODY}
             OR text_body IS DISTINCT FROM ${REDACTED_EMAIL_BODY})
      RETURNING id
    `),
  );

  const bodiesCleared = countRows(
    await db.execute(sql`
      UPDATE email_outbox
      SET html_body = NULL, text_body = NULL, template_model = NULL, updated_at = now()
      WHERE status IN ${DELIVERED_STATUSES}
        AND COALESCE(sent_at, created_at) < ${bodyCutoff.toISOString()}::timestamptz
        AND (html_body IS NOT NULL OR text_body IS NOT NULL OR template_model IS NOT NULL)
      RETURNING id
    `),
  );

  const deleted = countRows(
    await db.execute(sql`
      DELETE FROM email_outbox
      WHERE status IN ${TERMINAL_STATUSES}
        AND created_at < ${rowCutoff.toISOString()}::timestamptz
      RETURNING id
    `),
  );

  return {
    scrubbed,
    bodiesCleared,
    deleted,
    nonSafetyDeadLettered24h: deadLetters.total,
    nonSafetyDeadLetteredByTag: deadLetters.byTag,
  };
}

export async function runEmailOutboxRetentionOnce(db: any, now: () => Date = () => new Date()): Promise<JobOutcome> {
  const at = now();
  const r = await runEmailOutboxRetention(db, at);
  // The daily report line (see the header). Counts and tags only.
  commsRouteLog.logger.info(
    {
      report: "comms.email_outbox.daily_report",
      windowStart: new Date(at.getTime() - DAY_MS).toISOString(),
      windowEnd: at.toISOString(),
      nonSafetyDeadLettered24h: r.nonSafetyDeadLettered24h,
      nonSafetyDeadLetteredByTag: r.nonSafetyDeadLetteredByTag,
      scrubbed: r.scrubbed,
      bodiesCleared: r.bodiesCleared,
      deleted: r.deleted,
    },
    "comms.email_outbox.daily_report",
  );
  return { status: "ok", sent: r.scrubbed + r.bodiesCleared + r.deleted, failed: 0 };
}

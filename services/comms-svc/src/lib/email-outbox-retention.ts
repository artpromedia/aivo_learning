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
 */
import { sql } from "drizzle-orm";
import type { JobOutcome } from "@aivo/scheduling";
import { REDACTED_EMAIL_BODY, scrubSensitiveAssignments, sensitiveRowPredicate } from "./email-outbox.js";

export const BODY_RETENTION_DAYS = 7;
export const ROW_RETENTION_DAYS = 90;

const TERMINAL_STATUSES = sql.raw(`('sent', 'bounced', 'complained', 'dead_letter', 'superseded')`);
const DELIVERED_STATUSES = sql.raw(`('sent', 'bounced', 'complained')`);

export interface EmailOutboxRetentionResult {
  scrubbed: number;
  bodiesCleared: number;
  deleted: number;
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

  return { scrubbed, bodiesCleared, deleted };
}

export async function runEmailOutboxRetentionOnce(db: any): Promise<JobOutcome> {
  const r = await runEmailOutboxRetention(db);
  return { status: "ok", sent: r.scrubbed + r.bodiesCleared + r.deleted, failed: 0 };
}

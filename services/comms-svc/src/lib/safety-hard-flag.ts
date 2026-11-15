/**
 * Speech Buddy hard flags: the moderator page body, and the reader the
 * durable queue never had (X13).
 *
 * `runSafetyQueueResendOnce` is the `comms.safety-queue-resend` job
 * (src/index.ts, @aivo/scheduling startSafeCron, every minute and once
 * shortly after boot). Each run:
 *
 *   1. when SAFETY_MODERATOR_EMAIL is a deliverable address (the boot
 *      contract's own validator; a placeholder or local address is never
 *      paged), claims the due unsent rows under a lease and pages the
 *      moderator for each. A page that fails is retried with backoff; a page
 *      that lands marks the row sent. The send carries a per-flag dedupe key,
 *      so a replica that dies between the send and the mark cannot page the
 *      moderator twice for one flag when the row comes due again;
 *   2. raises a critical ops alert (@aivo/ops-alerts) while any row has stayed
 *      unsent longer than SAFETY_QUEUE_OPS_ALERT_AFTER_MS (default 15
 *      minutes, the hard-flag SLA), re-alerting each row at most every
 *      SAFETY_QUEUE_OPS_REALERT_MS (default 1 hour). The alert names queue
 *      row ids and counts only — no correlation id, learner hash or address.
 *
 *   3. raises a critical ops alert for every moderator page that the durable
 *      email outbox dead-lettered (dedupe key `speech-buddy-safety:moderator:*`,
 *      status still `dead_letter`). A queue row is marked sent once its page
 *      is in the outbox, and the route's own pages never reach the queue; a
 *      page the provider then refused for good would otherwise be lost
 *      silently. Each dead-lettered page re-alerts every
 *      SAFETY_QUEUE_OPS_REALERT_MS until an operator retries it (admin-svc's
 *      email retry marks the row `superseded`). Outbox row ids only. Since
 *      the P1 review the same alert covers every safety category of mail
 *      (safety-email-categories.ts): the admin safety alerts (`safety_alert`)
 *      too, one alert per category.
 *
 * A queue that cannot be read raises the same ops alert (throttled) and
 * fails the run, so the job ledger shows it too.
 */
import { sql } from "drizzle-orm";
import {
  MODERATOR_PAGE_DEDUPE_PREFIX,
  SAFETY_EMAIL_CATEGORIES,
  safetyEmailCategory,
  type SafetyEmailCategory,
} from "./safety-email-categories.js";
import { createLogger } from "@aivo/observability";
import type { JobOutcome } from "@aivo/scheduling";
import { safetyModeratorEmail, validateSafetyModeratorEmail } from "./safety-moderator.js";
import { safetyQueueStore, type QueuedHardFlag, type SafetyQueueStore } from "./safety-queue.js";
import { sendEmail } from "./postmark.js";

const logger = createLogger("comms-svc:safety-hard-flag");

export interface SpeechBuddyFlagFields {
  severity?: unknown;
  category: unknown;
  ageBand?: unknown;
  learnerIdHash?: unknown;
  correlationId: unknown;
  raisedAt?: unknown;
}

/** The moderator/guardian page for one flag. Deliberately no transcript text. */
export function speechBuddySafetyMessage(f: SpeechBuddyFlagFields): { subject: string; text: string; html: string } {
  const subject = `[AIVO Speech Buddy] ${String(f.severity || "hard").toUpperCase()} flag: ${f.category}`;
  const lines = [
    `Severity: ${f.severity || "hard"}`,
    `Category: ${f.category}`,
    `Age band: ${f.ageBand || "unknown"}`,
    `Learner (anonymised): ${(f.learnerIdHash || "").toString().slice(0, 16)}…`,
    `Correlation id: ${f.correlationId}`,
    `Raised at: ${f.raisedAt || new Date().toISOString()}`,
    ``,
    `This notification deliberately contains NO transcript text.`,
    `A reviewer-role JWT can fetch the redacted transcript on demand using the correlation id.`,
  ];
  const text = lines.join("\n");
  const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/[<>&]/g, (c) => (({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }) as any)[c])}</pre>`;
  return { subject, text, html };
}

/** The outbox dedupe key of the queued moderator page for one flag. */
export function moderatorPageDedupeKey(correlationId: string): string {
  return `${MODERATOR_PAGE_DEDUPE_PREFIX}${correlationId}`;
}

/** The deliverable moderator address, or null (unset, malformed or a placeholder). */
export function deliverableModeratorEmail(env: Record<string, string | undefined> = process.env): string | null {
  const addr = safetyModeratorEmail(env);
  if (!addr) return null;
  return validateSafetyModeratorEmail(addr) === null ? addr : null;
}

export type OpsPage = (input: {
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  context?: Record<string, unknown>;
}) => Promise<unknown>;

export interface SafetyQueueResendOptions {
  store?: SafetyQueueStore;
  send?: (options: {
    to: string;
    subject: string;
    htmlBody: string;
    textBody: string;
    tag: string;
    dedupeKey: string;
  }) => Promise<{ messageId?: string; status?: string }>;
  /** Ops pager (OpsAlertClient.page). Without one, an overdue flag is logged at error level only. */
  page?: OpsPage | null;
  env?: Record<string, string | undefined>;
  now?: () => Date;
  batchSize?: number;
  leaseMs?: number;
  /**
   * Safety-category emails (moderator pages and admin safety alerts,
   * safety-email-categories.ts) the email outbox dead-lettered and nobody
   * has retried. Defaults to the email_outbox query over `db`; with no `db`
   * (the in-memory tests) there is nothing to read unless one is passed.
   */
  deadLetteredModeratorPages?: () => Promise<DeadLetteredPage[]>;
}

export interface DeadLetteredPage {
  id: string;
  failedAt: Date;
  /** The row's safety category; a moderator page when omitted. */
  category?: SafetyEmailCategory;
}

/**
 * Outbox rows in a safety category (a moderator page by dedupe key or tag,
 * or an admin safety alert) that reached dead_letter and were not retried.
 */
export async function deadLetteredSafetyEmailsPg(db: any): Promise<DeadLetteredPage[]> {
  const categories = sql.join(
    SAFETY_EMAIL_CATEGORIES.map((c) => sql`${c}`),
    sql`, `,
  );
  const r = await db.execute(sql`
    SELECT id, updated_at, tag, template_alias, dedupe_key FROM email_outbox
     WHERE status = 'dead_letter'
       AND (dedupe_key LIKE ${MODERATOR_PAGE_DEDUPE_PREFIX + "%"}
            OR tag IN (${categories})
            OR template_alias IN (${categories}))
     ORDER BY updated_at
     LIMIT 100`);
  const rows: any[] = Array.isArray(r) ? r : (r?.rows ?? []);
  return rows.map((row) => ({
    id: String(row.id),
    failedAt: row.updated_at instanceof Date ? row.updated_at : new Date(String(row.updated_at)),
    category: safetyEmailCategory(row) ?? "speech_buddy_safety",
  }));
}

/** The X13 name of the same read (it now covers every safety category). */
export const deadLetteredModeratorPagesPg = deadLetteredSafetyEmailsPg;

const DEFAULT_ALERT_AFTER_MS = 15 * 60 * 1000;
const DEFAULT_REALERT_MS = 60 * 60 * 1000;
const DEFAULT_LEASE_MS = 2 * 60 * 1000;
const MAX_BACKOFF_MS = 15 * 60 * 1000;

function positiveMs(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Retry delay after the n-th failed attempt: 1, 2, 4 … minutes, at most 15. */
export function resendBackoffMs(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, 60_000 * 2 ** Math.max(0, attempts - 1));
}

let lastUnreadableAlertAt = 0;
/** Dead-lettered outbox row id -> when its ops alert was last raised (ms). */
const deadLetterAlertedAt = new Map<string, number>();

/** Tests only. */
export function resetSafetyQueueResendStateForTest(): void {
  lastUnreadableAlertAt = 0;
  deadLetterAlertedAt.clear();
}

export async function runSafetyQueueResendOnce(db: any, opts: SafetyQueueResendOptions = {}): Promise<JobOutcome> {
  const store = opts.store ?? safetyQueueStore(db);
  const env = opts.env ?? process.env;
  const now = opts.now ?? (() => new Date());
  const send = opts.send ?? sendEmail;
  const page = opts.page ?? null;
  const alertAfterMs = positiveMs(env.SAFETY_QUEUE_OPS_ALERT_AFTER_MS, DEFAULT_ALERT_AFTER_MS);
  const realertMs = positiveMs(env.SAFETY_QUEUE_OPS_REALERT_MS, DEFAULT_REALERT_MS);

  const moderator = deliverableModeratorEmail(env);
  let sent = 0;
  let failed = 0;
  try {
    if (moderator) {
      const due = await store.claimDue(opts.batchSize ?? 50, opts.leaseMs ?? DEFAULT_LEASE_MS);
      for (const flag of due) {
        const { subject, text, html } = speechBuddySafetyMessage(flag);
        try {
          const r = await send({
            to: moderator,
            subject,
            htmlBody: html,
            textBody: text,
            tag: "speech_buddy_safety",
            dedupeKey: moderatorPageDedupeKey(flag.correlationId),
          });
          await store.markSent(flag.id, r?.messageId ?? null);
          sent++;
          logger.info({ queueId: flag.id, attempts: flag.attempts }, "queued Speech Buddy hard flag re-sent to the moderator");
        } catch (err: any) {
          failed++;
          const retryAt = new Date(now().getTime() + resendBackoffMs(flag.attempts));
          await store.markFailed(flag.id, String(err?.message ?? err), retryAt);
          logger.error({ queueId: flag.id, attempts: flag.attempts }, "re-sending a queued Speech Buddy hard flag failed");
        }
      }
    }

    const at = now();
    const overdue = await store.overdue(new Date(at.getTime() - alertAfterMs), new Date(at.getTime() - realertMs), 100);
    if (overdue.length > 0) await alertOverdue(store, overdue, at, page, !!moderator);

    const readDeadLetters =
      opts.deadLetteredModeratorPages ?? (db ? () => deadLetteredSafetyEmailsPg(db) : null);
    if (readDeadLetters) await alertDeadLettered(await readDeadLetters(), at, realertMs, page);
  } catch (err: any) {
    // The queue itself could not be read or updated: nothing can say whether
    // a flag is waiting, which is an incident in its own right.
    logger.error({ err: err?.message ?? String(err) }, "the Speech Buddy safety queue could not be read");
    const at = now().getTime();
    if (page && at - lastUnreadableAlertAt >= realertMs) {
      try {
        await page({
          severity: "critical",
          title: "Speech Buddy safety queue unreadable",
          message:
            "comms-svc could not read or update safety_hard_flag_queue, so unsent child-safety hard flags cannot be re-sent or counted. Check the comms-svc database connection.",
          context: { job: "comms.safety-queue-resend" },
        });
        lastUnreadableAlertAt = at;
      } catch {
        /* the pager's own outbox keeps it; nothing more to do here */
      }
    }
    throw err;
  }
  return { status: failed > 0 ? "partial" : "ok", sent, failed };
}

async function alertOverdue(
  store: SafetyQueueStore,
  overdue: QueuedHardFlag[],
  at: Date,
  page: OpsPage | null,
  moderatorConfigured: boolean,
): Promise<void> {
  const oldest = overdue.reduce((a, b) => (a.queuedAt.getTime() <= b.queuedAt.getTime() ? a : b));
  const context = {
    unsentPastBound: overdue.length,
    oldestQueuedAt: oldest.queuedAt.toISOString(),
    moderatorConfigured,
    queueIds: overdue.slice(0, 20).map((f) => f.id),
    reasons: [...new Set(overdue.map((f) => f.reason))],
  };
  logger.error(context, "Speech Buddy hard flags unsent past the alert bound");
  if (!page) return;
  try {
    await page({
      severity: "critical",
      title: "Speech Buddy hard flags not delivered to the safety moderator",
      message: moderatorConfigured
        ? `${overdue.length} child-safety hard flag(s) are still unsent to the on-call moderator; re-sends are failing. See safety_hard_flag_queue (ids in context).`
        : `${overdue.length} child-safety hard flag(s) are queued and SAFETY_MODERATOR_EMAIL is not a deliverable address, so none can be re-sent. Configure it, or page the moderator by hand. See safety_hard_flag_queue (ids in context).`,
      context,
    });
  } catch (err: any) {
    // Not marked: the next run alerts again.
    logger.error({ err: err?.message ?? String(err) }, "ops alert for unsent Speech Buddy hard flags failed");
    return;
  }
  await store.markOpsAlerted(
    overdue.map((f) => f.id),
    at,
  );
}

/** What the ops alert says for each safety category (P1 review: not only moderator pages). */
const DEAD_LETTER_ALERT: Record<SafetyEmailCategory, { title: string; message: (n: number) => string; log: string }> = {
  speech_buddy_safety: {
    title: "Speech Buddy moderator page dead-lettered",
    message: (n) =>
      `${n} child-safety moderator page(s) were refused for good by the email provider and the on-call moderator has not been reached. Page the moderator by hand, then retry the email (admin settings, emails; ids in context).`,
    log: "Speech Buddy moderator pages dead-lettered by the email outbox",
  },
  safety_alert: {
    title: "Admin safety alert email dead-lettered",
    message: (n) =>
      `${n} tutor safety alert email(s) to the safety admins were refused for good by the email provider, so a flagged learner conversation has not reached a reviewer. Review the flag by hand (moderation queue), then retry the email (admin settings, emails; ids in context).`,
    log: "admin safety alert emails dead-lettered by the email outbox",
  },
};

async function alertDeadLettered(
  dead: DeadLetteredPage[],
  at: Date,
  realertMs: number,
  page: OpsPage | null,
): Promise<void> {
  const current = new Set(dead.map((d) => d.id));
  for (const id of [...deadLetterAlertedAt.keys()]) if (!current.has(id)) deadLetterAlertedAt.delete(id);
  // One alert per category, so each names the human it failed to reach.
  for (const category of SAFETY_EMAIL_CATEGORIES) {
    const inCategory = dead.filter((d) => (d.category ?? "speech_buddy_safety") === category);
    const due = inCategory.filter((d) => {
      const last = deadLetterAlertedAt.get(d.id);
      return last === undefined || at.getTime() - last >= realertMs;
    });
    if (due.length === 0) continue;
    const text = DEAD_LETTER_ALERT[category];
    const context = {
      category,
      deadLetteredPages: inCategory.length,
      oldestFailedAt: inCategory
        .reduce((a, b) => (a.failedAt.getTime() <= b.failedAt.getTime() ? a : b))
        .failedAt.toISOString(),
      outboxIds: due.slice(0, 20).map((d) => d.id),
    };
    logger.error(context, text.log);
    if (!page) continue;
    try {
      await page({ severity: "critical", title: text.title, message: text.message(inCategory.length), context });
    } catch (err: any) {
      // Not recorded: the next run alerts again.
      logger.error({ err: err?.message ?? String(err), category }, "ops alert for dead-lettered safety emails failed");
      continue;
    }
    for (const d of due) deadLetterAlertedAt.set(d.id, at.getTime());
  }
}

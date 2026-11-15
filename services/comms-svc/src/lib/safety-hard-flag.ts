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
 * A queue that cannot be read raises the same ops alert (throttled) and
 * fails the run, so the job ledger shows it too.
 */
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
  return `speech-buddy-safety:moderator:${correlationId}`;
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
}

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

/** Tests only. */
export function resetSafetyQueueResendStateForTest(): void {
  lastUnreadableAlertAt = 0;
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

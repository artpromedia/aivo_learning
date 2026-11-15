/**
 * Email-outbox drain worker. Runs inside every comms-svc replica on a short
 * interval.
 *
 * Concurrency is coordinated by the outbox reservation itself:
 * `reservePendingBatch()` selects due rows with `FOR UPDATE SKIP LOCKED` and
 * flips them to `sending` in the same statement. Multiple replicas can therefore
 * drain safely and concurrently without a process-wide or session-level leader
 * lock.
 *
 * The previous implementation wrapped the drain in `pg_try_advisory_lock` /
 * `pg_advisory_unlock` calls issued through a pooled postgres-js client. PostgreSQL
 * advisory locks are session-scoped, while two pool queries are not guaranteed to
 * use the same session; the unlock could run on another connection and leave the
 * original lock stranded. Once stranded, every replica could keep reporting
 * `notLeader` and transactional mail would remain queued indefinitely.
 *
 * Each tick:
 *   1. Recover rows stuck in `sending` after a crashed worker.
 *   2. Atomically reserve a batch of due rows with SKIP LOCKED.
 *   3. Deliver each row through the configured provider chain
 *      (email-dispatch.js: primary provider first, automatic failover to the
 *      other configured provider on non-permanent errors).
 *   4. Stamp the provider message id — bare ids are Postmark, "sendgrid:"-
 *      prefixed ids are SendGrid — or schedule retry/dead-letter on failure.
 *
 * Provider errors that indicate the message itself is the problem
 * (bad address, blocked recipient, etc.) are treated as permanent — no
 * point retrying a malformed envelope, on this provider or any other.
 */
import { deliverEmailWithPolicy } from "./email-delivery-policy.js";
import { sql } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import {
  reservePendingBatch,
  markSent,
  markFailure,
  recoverStuckSending,
  isSensitiveEmailTemplate,
  REDACTED_EMAIL_BODY,
  type ReservedEmailRow,
} from "./email-outbox.js";
import { hashAddress } from "./address-hash.js";
import { safetyEmailCategory } from "./safety-email-categories.js";
import { _sendEmailDirect, _sendTemplateEmailDirect, type SendResult } from "./postmark.js";
import { isEmailConfigured, isPermanentError, sendRawWithFailover } from "./email-dispatch.js";
import { renderKnownTemplate } from "./templates.js";
import { withUnsubscribeLink } from "./unsubscribe.js";

const logger = createLogger("comms-svc:email-worker");

export interface EmailWorkerOptions {
  batchSize?: number;
  tickIntervalMs?: number;
  stuckSendingThresholdMs?: number;
  /** Override for tests; replaces the live drain step with a stub. */
  drainOnce?: (db: any) => Promise<DrainOutcome>;
}

export interface DrainOutcome {
  reserved: number;
  sent: number;
  failed: number;
  deadLettered: number;
  recovered: number;
  notConfigured?: boolean;
}

interface DbLike {
  execute: (q: any) => Promise<unknown>;
}

/**
 * Defensive contract at the queue/provider boundary. The direct Postmark
 * adapters throw on provider ErrorCode failures, but an injected adapter or a
 * future provider implementation could still resolve with `failed`/`queued`.
 * Only an explicit `sent` result may transition an outbox row to sent.
 */
function acceptedMessageId(result: SendResult): string {
  if (result.status !== "sent" || !result.messageId) {
    throw new Error(`Email provider did not accept the message (status=${result.status})`);
  }
  return result.messageId;
}

/** Injectable senders so tests can exercise the delivery routing without a
 * loader-level ESM mock (the same reason the worker accepts `drainOnce`). */
export interface DeliverSenders {
  sendRaw?: typeof _sendEmailDirect;
  sendTemplate?: typeof _sendTemplateEmailDirect;
}

export async function deliverOne(
  row: ReservedEmailRow,
  senders: DeliverSenders = {},
): Promise<{ messageId: string }> {
  const sendRaw = senders.sendRaw ?? ((options: Parameters<typeof _sendEmailDirect>[0]) => sendRawWithFailover(options));
  const sendTemplate = senders.sendTemplate ?? _sendTemplateEmailDirect;
  if (row.send_kind === "template") {
    // Local-first: the platform's transactional templates live in this repo
    // (renderKnownTemplate), not as Postmark server templates. Template rows
    // queued by alias — e.g. identity-svc's durable verify_email fallback —
    // used to go to Postmark's template API, which dead-letters with
    // 501 Template Not Found on accounts that never defined the alias, so a
    // signup whose live dispatch failed silently never got its verification
    // email. Only aliases this repo can't render fall through to Postmark.
    const alias = row.template_alias ?? "";
    const model = (row.template_model ?? {}) as Record<string, unknown>;
    const rendered = renderKnownTemplate(alias, withUnsubscribeLink(alias, row.to_email, model));
    if (rendered) {
      const result = await sendRaw({
        to: row.to_email,
        subject: rendered.subject,
        htmlBody: rendered.html,
        textBody: rendered.text,
        tag: row.tag ?? undefined,
        replyTo: row.reply_to ?? undefined,
        metadata: (row.metadata ?? undefined) as Record<string, string> | undefined,
      });
      return { messageId: acceptedMessageId(result) };
    }
    const result = await sendTemplate({
      to: row.to_email,
      templateAlias: alias,
      templateModel: model,
      tag: row.tag ?? undefined,
    });
    return { messageId: acceptedMessageId(result) };
  }
  const result = await sendRaw({
    to: row.to_email,
    subject: row.subject ?? "",
    htmlBody: row.html_body ?? undefined,
    textBody: row.text_body ?? undefined,
    tag: row.tag ?? undefined,
    replyTo: row.reply_to ?? undefined,
    metadata: (row.metadata ?? undefined) as Record<string, string> | undefined,
  });
  return { messageId: acceptedMessageId(result) };
}

export async function runEmailOutboxDrainOnce(
  db: DbLike,
  opts: { batchSize?: number; stuckSendingThresholdMs?: number; senders?: DeliverSenders } = {},
): Promise<DrainOutcome> {
  const out: DrainOutcome = {
    reserved: 0,
    sent: 0,
    failed: 0,
    deadLettered: 0,
    recovered: 0,
  };

  if (!isEmailConfigured()) {
    out.notConfigured = true;
    return out;
  }

  // No advisory leader lock here. reservePendingBatch() is the concurrency
  // primitive and guarantees that two replicas never receive the same row.
  out.recovered = await recoverStuckSending(db, opts.stuckSendingThresholdMs);
  const batch = await reservePendingBatch(db, opts.batchSize ?? 50);
  out.reserved = batch.length;

  for (const row of batch) {
    // A scrubbed sensitive row has lost the secret it existed to carry;
    // sending it would deliver a placeholder (or a default code) instead.
    if (
      isSensitiveEmailTemplate(row.template_alias, row.tag) &&
      (row.text_body === REDACTED_EMAIL_BODY || row.html_body === REDACTED_EMAIL_BODY)
    ) {
      await db.execute(sql`UPDATE email_outbox SET status='superseded', last_error='policy:redacted_before_delivery', updated_at=now() WHERE id=${row.id}::uuid`);
      continue;
    }
    try {
      const delivery = await deliverEmailWithPolicy(db, row, () => deliverOne(row, opts.senders));
      if (delivery.status !== "provider_accepted") {
        await db.execute(sql`UPDATE email_outbox SET status=${delivery.status === "deferred" ? "pending" : "superseded"}, next_retry_at=${delivery.nextAttemptAt ?? new Date()}, last_error=${"policy:" + delivery.reason}, updated_at=now() WHERE id=${row.id}::uuid`);
        continue;
      }
      const { messageId } = delivery.result;
      await markSent(db, row.id, messageId);
      out.sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const permanent = isPermanentError(err);
      const { terminal } = await markFailure(db, {
        id: row.id,
        attempt: row.attempt,
        maxAttempts: row.max_attempts,
        error: message,
        permanent,
      });
      if (terminal) {
        out.deadLettered++;
        // A safety-category email (a moderator page, an admin safety alert)
        // is also paged by comms.safety-queue-resend until an operator
        // retries it (safety-hard-flag.ts); the category on this line lets
        // the log stream say which.
        const safetyCategory = safetyEmailCategory(row);
        logger.error(
          { id: row.id, toHash: hashAddress(row.to_email), error: message, permanent, safetyCategory },
          safetyCategory ? "safety email moved to dead_letter" : "email moved to dead_letter",
        );
      } else {
        out.failed++;
        logger.warn(
          { id: row.id, toHash: hashAddress(row.to_email), attempt: row.attempt + 1, error: message },
          "email send failed, will retry",
        );
      }
    }
  }

  return out;
}

export interface EmailWorkerHandle {
  stop(): Promise<void>;
  triggerOnce(): Promise<DrainOutcome>;
}

export function startEmailOutboxWorker(
  db: DbLike,
  opts: EmailWorkerOptions = {},
): EmailWorkerHandle {
  const tickIntervalMs = opts.tickIntervalMs ?? 15_000;
  const batchSize = opts.batchSize ?? 50;
  const stuckSendingThresholdMs = opts.stuckSendingThresholdMs ?? 5 * 60_000;
  const drainOnce =
    opts.drainOnce ?? ((d) => runEmailOutboxDrainOnce(d, { batchSize, stuckSendingThresholdMs }));

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight: Promise<unknown> | null = null;

  async function tick(): Promise<DrainOutcome> {
    if (stopped) return { reserved: 0, sent: 0, failed: 0, deadLettered: 0, recovered: 0 };
    try {
      const outcome = await drainOnce(db);
      if (outcome.reserved > 0 || outcome.recovered > 0) {
        logger.info(
          {
            reserved: outcome.reserved,
            sent: outcome.sent,
            failed: outcome.failed,
            deadLettered: outcome.deadLettered,
            recovered: outcome.recovered,
          },
          "email-outbox drain tick",
        );
      }
      return outcome;
    } catch (err) {
      logger.error({ err: (err as Error).message }, "email-outbox drain tick crashed");
      return { reserved: 0, sent: 0, failed: 0, deadLettered: 0, recovered: 0 };
    }
  }

  function scheduleNext() {
    if (stopped) return;
    timer = setTimeout(async () => {
      inflight = tick().finally(() => {
        inflight = null;
        scheduleNext();
      });
    }, tickIntervalMs);
    if (typeof (timer as { unref?: () => void }).unref === "function") {
      (timer as unknown as { unref: () => void }).unref();
    }
  }

  // Kick off the first tick a few seconds after boot so dev iterations see
  // queued mail flow quickly.
  timer = setTimeout(
    () => {
      inflight = tick().finally(() => {
        inflight = null;
        scheduleNext();
      });
    },
    Math.min(2_000, tickIntervalMs),
  );
  if (typeof (timer as { unref?: () => void }).unref === "function") {
    (timer as unknown as { unref: () => void }).unref();
  }

  return {
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      if (inflight) {
        try {
          await inflight;
        } catch {
          /* already logged */
        }
      }
    },
    async triggerOnce() {
      return tick();
    },
  };
}

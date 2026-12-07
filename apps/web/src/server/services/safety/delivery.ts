/**
 * Recoverable, concurrent delivery drainer for safety notifications (A09 + C09).
 *
 * The notifier (./notify.ts) records a per-recipient "queued" row. This module
 * actually delivers, with the same recoverable posture as the assessment
 * outbox (attempts + exponential backoff + honest terminal states), and NEVER
 * claims a send that did not happen.
 *
 * Row status vocabulary (safety_notifications.status):
 *   queued        intent recorded, due at next_attempt_at (or now)
 *   claimed       a worker holds the lease (lease_owner / lease_expires_at) and
 *                 is talking to the provider — in flight, not yet accepted
 *   accepted      the provider took it and returned a VERIFIABLE message id
 *   delivered     the provider's delivery callback confirmed it
 *   acknowledged  the recipient confirmed on the authenticated notice page
 *   suppressed    cancelled before send: the recipient lost current authority
 *                 for the learner (suppressed_reason = authority reason code)
 *   failed        permanent provider rejection or attempts exhausted
 *   (overdue      DERIVED: unacknowledged past escalation_due_at; never stored)
 *
 * Concurrency contract (C09):
 *   1. CLAIM BEFORE I/O. A worker claims ONE due row atomically
 *      (UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED) AND status = 'queued'),
 *      stamping lease_owner, lease_expires_at, version+1 and the stable
 *      provider idempotency key — all committed before any network call.
 *      Two processes cannot both claim the same row; the loser sees no row.
 *   2. STABLE IDEMPOTENCY KEY. sn:<id>:<send_epoch>, fixed at the first
 *      claim and reused by every transient retry and every abandoned-lease
 *      takeover, so a provider that honours idempotency keys sends once.
 *   3. MONOTONIC STATE. accepted → delivered → acknowledged are FACTS. Every
 *      finalize is conditional on (lease_owner = me AND status = 'claimed'
 *      AND version = the version I claimed). A recipient acknowledging
 *      mid-send bumps the version, so the worker's "accepted" transition
 *      misses and only the provider facts (message id, sent_at) are added —
 *      the row stays acknowledged. A stale worker whose lease was taken over
 *      matches nothing and its late failure is dropped, never written.
 *   4. BOUNDED I/O. Every provider call has a request timeout; a hung
 *      channel costs one row one timeout, and a small pool keeps the other
 *      due rows moving. The lease outlives the timeout.
 *   5. RECEIPT VALIDATION. A 2xx with no verifiable message identity (empty,
 *      or an echo of our own idempotency key) is `unverified`: the row is
 *      re-queued with the same key, never described as accepted. The same
 *      rule applies to a takeover's `lookup` answer: `found: true` without a
 *      verifiable id is treated as unknown (re-send under the same key).
 *   6. RECONCILIATION. A row left `claimed` past its lease (worker died
 *      between provider acceptance and the DB commit) is taken over by the
 *      next pass: the channel's `lookup(idempotencyKey)` — when the provider
 *      offers one — resolves it to accepted WITHOUT a second send; otherwise
 *      it is re-sent under the SAME key, which the provider de-duplicates.
 *      A DB write that fails right after provider acceptance is retried
 *      in-process and, if still failing, logged with the key and left to
 *      the same recovery. A `claimed` row whose lease deadline is NULL —
 *      the shape a rollback of migration 0064 followed by a roll-forward
 *      leaves for a row that was in flight — is abandoned by definition
 *      (no drainer path leaves `claimed` without a deadline) and is taken
 *      over first (`NULLS FIRST`), under the same lookup-first rule.
 *   7. CURRENT AUTHORITY. After the claim and before the send the recipient's
 *      current responsibility for the learner is re-resolved
 *      (./authority.ts). Lost authority → `suppressed` with a reason code,
 *      audited, and the case's recipients are recomputed so the current
 *      responsible adult receives one notice — no duplicate case. An answer
 *      of "unknown right now" (`canonical_unavailable`: family-svc is the
 *      guardian authority and could not be read) is a DEFERRAL, never a
 *      suppression and never a send: the row goes back to `queued` with a
 *      backoff and the attempt budget is not charged (result.authorityDeferred).
 *      The send is decided on a roster fetched for it (authority.ts, NO
 *      PROCESS CACHE — nothing on the safety path remembers one). The
 *      recipient RECOMPUTE that follows a suppression (or a reconciled
 *      takeover for an adult not confirmed authorized) is ONE DECISION WITH
 *      IT ON ONE ROSTER: the send gate's answer carries the canonical
 *      roster it consulted (authority.ts SafetyAuthority.roster) and the
 *      recompute enqueues on that very roster (notify.ts
 *      enqueueSafetyIntents { guardianRoster }) — no second network call,
 *      so it can neither see a roster older than the send gate's (a second
 *      request, even one started later, may be read by family-svc BEFORE the
 *      custody change) nor fail where the send gate's
 *      read succeeded. When the send gate had no canonical roster (the
 *      self-contained topology; a takeover whose re-check was transient)
 *      the recompute fetches fresh for itself. A definitive denial reached
 *      while the roster was UNREADABLE (a counselor whose line is gone,
 *      decided web-locally) is deferred like a transient one — the
 *      suppression is certain but its recompute is not decidable yet, and
 *      the two are not split.
 *   8. LEASE CLOCK. Every claim stamps lease_expires_at from the wall clock
 *      AT THAT CLAIM (`clock()`), never from the moment the pass started: a
 *      row claimed late in a long pass still holds a live lease for its
 *      whole provider call, so no other worker can take it over mid-flight.
 *      sent_at / suppressed_at / authority_checked_at are stamped the same
 *      way. An explicit `opts.now` (tests simulating time) pins the clock.
 *   9. TAKEOVER ORDER. A takeover asks the provider's `lookup` BEFORE it
 *      re-resolves authority: a message the provider already accepted is a
 *      fact and is recorded as such even when the adult has since lost
 *      authority (notice and ack are still refused by the authority check,
 *      and the current adults are recomputed). "Suppressed — cancelled
 *      before send" is only ever written for a message that was not sent.
 *      The lookup also runs BEFORE the attempt-budget check: a row abandoned
 *      past its budget whose last attempt the provider accepted is recorded
 *      as accepted, never relabelled `failed` (a replay of a `failed` row is
 *      a NEW logical send under a new key — a second real message).
 *  10. NO INTRA-PASS LOOP. Recomputing a case's recipients after a
 *      suppression EXCLUDES the adult just suppressed (notify.ts
 *      excludeRecipientIds), so it can never revive the row it cancelled.
 *      Defence in depth: a pass remembers the row ids it processed; a claim
 *      that returns one of them again (something re-queued it as due while
 *      the pass ran) is released back to `queued` with a backoff — not
 *      processed again this pass, counted in result.looped — so no future
 *      disagreement can cost more than one claim per pass and other
 *      learners' due rows are never starved.
 *
 * A channel that is not configured leaves the row "queued" with a recorded
 * lastError and a backoff — visible in the backlog, honestly undelivered —
 * rather than a false "sent".
 */
import os from "node:os";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { people } from "../../db/schema";
import { appendAudit } from "../../core/audit";
import {
  parseSafetyCategory,
  resolveSafetyAuthority,
  type RosterReadGate,
  type SafetyAuthority,
  type SafetyAuthorityReason,
} from "./authority";
import { enqueueSafetyIntents } from "./notify";
import { ACKNOWLEDGEABLE_STATUSES } from "./status";

export { ACKNOWLEDGEABLE_STATUSES, isAcknowledgeableStatus } from "./status";

export const MAX_SAFETY_ATTEMPTS = 8;

/**
 * `lastError` prefix a DEFERRED row carries (deferClaimedRow): the recipient's
 * authority could not be decided, so the row went back to queued with the
 * budget uncharged. The operator wire (services/trust/service.ts) reads the
 * authority reason code after this prefix, so it is defined once here.
 */
export const SAFETY_AUTHORITY_DEFERRED_PREFIX = "authority deferred: ";

/**
 * The two other `lastError` texts a row carries when the drainer BOUNCED it
 * back to `queued` without charging an attempt (finalizeNonAccepted
 * `no_channel`; releaseReclaimedRow). The operator wire maps them to a hold
 * reason code (`SafetyDelivery.holdReason`) instead of parsing prose, so
 * they are defined once here (D01 verify-3 F-1).
 */
export const SAFETY_NO_CHANNEL_ERROR = "no safety delivery channel configured";
export const SAFETY_REQUEUED_ERROR = "re-queued during the pass that processed it; deferred to the next pass";

/** Exponential backoff: 30s, 60s, 2m … capped at 15m (safety alerts retry fast). */
export function safetyBackoffMs(attempt: number): number {
  return Math.min(15 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
}

/** Default bounded request timeout for one provider call (SAFETY_DELIVERY_TIMEOUT_MS). */
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
/** The lease must outlive the request timeout plus the DB finalize; margin is generous. */
export const LEASE_MARGIN_MS = 20_000;
/** How many provider calls one pass runs at once (a hung channel must not serialize the rest). */
export const DEFAULT_CONCURRENCY = 4;

/**
 * A positive integer from the environment, or the default. A malformed value
 * ("abc", "", "-1") must never become NaN downstream — a NaN lease made every
 * claim throw and a NaN interval made the scheduler tick every millisecond.
 */
export function positiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export type ChannelOutcome =
  | { outcome: "accepted"; providerMessageId: string }
  | { outcome: "transient"; error: string }
  | { outcome: "permanent"; error: string }
  | { outcome: "no_channel"; error: string }
  /** Provider answered success with no verifiable message identity — not evidence of a send. */
  | { outcome: "unverified"; error: string };

/** What a provider can tell us about a key it may already have processed. */
export type ChannelLookupOutcome =
  | { found: true; providerMessageId: string; delivered?: boolean }
  | { found: false }
  | { found: "unknown"; error: string };

export interface SafetyChannelMessage {
  channel: string;
  toContact: string; // resolved email/phone — never a learner record
  subject: string;
  body: string; // already minimal + link only
  /** Provider idempotency key: sn:<row id>:<send epoch> — opaque, stable per logical send. */
  idempotencyKey: string;
  /** Optional abort signal honouring the request timeout. */
  signal?: AbortSignal;
}

export type SafetyChannelSend = (msg: SafetyChannelMessage) => Promise<ChannelOutcome>;

/**
 * A channel is a send function, optionally with a `lookup` that asks the
 * provider whether an idempotency key was already accepted (used to reconcile
 * an abandoned lease without a second send).
 */
export interface SafetyChannelAdapter {
  send: SafetyChannelSend;
  lookup?: (idempotencyKey: string) => Promise<ChannelLookupOutcome>;
}

export type SafetyChannel = SafetyChannelSend | SafetyChannelAdapter;

function asAdapter(channel: SafetyChannel): SafetyChannelAdapter {
  return typeof channel === "function" ? { send: channel } : channel;
}

/**
 * A provider receipt is verifiable only when it is a non-empty message id of
 * the provider's own — an echo of the key WE sent proves nothing about a send.
 */
export function isVerifiableReceipt(providerMessageId: unknown, idempotencyKey: string): providerMessageId is string {
  if (typeof providerMessageId !== "string") return false;
  const id = providerMessageId.trim();
  return id.length > 0 && id.length <= 512 && id !== idempotencyKey;
}

/**
 * Default channel. Real email/push/SMS is delivered by comms-svc; when a
 * delivery webhook is configured we POST the MINIMAL message (no crisis text,
 * no learner record) and honour its response. With nothing configured we
 * return `no_channel` — honest, never a fabricated success. A 2xx that does
 * not carry the provider's own message id is `unverified`, not accepted.
 */
export const defaultSafetyChannel: SafetyChannelAdapter = {
  send: async (msg) => {
    const url = process.env.SAFETY_DELIVERY_WEBHOOK_URL;
    if (!url) return { outcome: "no_channel", error: SAFETY_NO_CHANNEL_ERROR };
    try {
      const res = await fetch(url, {
        method: "POST",
        signal: msg.signal,
        headers: {
          "content-type": "application/json",
          "idempotency-key": msg.idempotencyKey,
          ...(process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN
            ? { authorization: `Bearer ${process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({
          channel: msg.channel,
          to: msg.toContact,
          subject: msg.subject,
          body: msg.body,
          idempotencyKey: msg.idempotencyKey,
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { messageId?: unknown; id?: unknown };
        const id = data.messageId ?? data.id;
        if (isVerifiableReceipt(id, msg.idempotencyKey)) return { outcome: "accepted", providerMessageId: id };
        return { outcome: "unverified", error: `channel returned ${res.status} without a provider message id` };
      }
      // 4xx (except 429) = permanent; 429/5xx = transient.
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        return { outcome: "permanent", error: `channel rejected: ${res.status}` };
      }
      return { outcome: "transient", error: `channel error: ${res.status}` };
    } catch (err) {
      return { outcome: "transient", error: err instanceof Error ? err.message : "channel exception" };
    }
  },
  // Reconciliation is only possible when the provider exposes a lookup
  // (SAFETY_DELIVERY_LOOKUP_URL?idempotencyKey=…). Without it an abandoned
  // lease is re-sent under the same idempotency key.
  lookup: async (idempotencyKey) => {
    const url = process.env.SAFETY_DELIVERY_LOOKUP_URL;
    if (!url) return { found: "unknown", error: "no provider lookup configured" };
    try {
      const target = new URL(url);
      target.searchParams.set("idempotencyKey", idempotencyKey);
      const res = await fetch(target, {
        headers: process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN ? { authorization: `Bearer ${process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN}` } : {},
        signal: AbortSignal.timeout(DEFAULT_REQUEST_TIMEOUT_MS),
      });
      if (res.status === 404) return { found: false };
      if (!res.ok) return { found: "unknown", error: `lookup error: ${res.status}` };
      const data = (await res.json().catch(() => ({}))) as { messageId?: unknown; id?: unknown; delivered?: unknown };
      const id = data.messageId ?? data.id;
      if (!isVerifiableReceipt(id, idempotencyKey)) return { found: "unknown", error: "lookup answered without a provider message id" };
      return { found: true, providerMessageId: id, delivered: data.delivered === true };
    } catch (err) {
      return { found: "unknown", error: err instanceof Error ? err.message : "lookup exception" };
    }
  },
};

async function resolveContact(db: Db, tenantId: string, recipientId: string): Promise<string | null> {
  const [p] = await db
    .select({ email: people.email })
    .from(people)
    .where(and(eq(people.tenantId, tenantId), eq(people.id, recipientId)));
  return p?.email && p.email.length > 0 ? p.email : null;
}

/** Stable per-process worker identity (lease owner). Tests override it. */
export const PROCESS_WORKER_ID = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;

export interface DrainFaults {
  /**
   * Test-only fault injection: called after the provider accepted and before
   * the accepting row is written. Throwing here models a worker dying (or a
   * lost connection) between provider acceptance and the DB commit. Never
   * set in production code paths.
   */
  beforeAcceptWrite?: (row: s.SafetyNotificationRow) => Promise<void>;
}

export interface DrainOptions {
  channel?: SafetyChannel;
  now?: Date;
  limit?: number;
  /** Lease owner id; defaults to the process identity. */
  workerId?: string;
  /** Per provider call. Default SAFETY_DELIVERY_TIMEOUT_MS or 10s. */
  requestTimeoutMs?: number;
  /** Lease length; default requestTimeoutMs + LEASE_MARGIN_MS. */
  leaseMs?: number;
  /** Parallel provider calls within one pass. Default 4. */
  concurrency?: number;
  /** Whether to take over abandoned leases (default true). */
  recoverAbandoned?: boolean;
  faults?: DrainFaults;
}

export interface DrainResult {
  /** Rows this worker claimed (due + abandoned takeovers). */
  processed: number;
  accepted: number;
  failed: number;
  requeued: number;
  noChannel: number;
  /** Cancelled before send: the recipient no longer holds current authority. */
  suppressed: number;
  /** Abandoned leases this pass took over. */
  recovered: number;
  /** Takeovers resolved through the provider lookup, with no second send. */
  reconciled: number;
  /** Provider 2xx without a verifiable message id — re-queued, never accepted. */
  unverified: number;
  /** Outcomes dropped because the lease was lost (another worker took over). */
  stale: number;
  /** Provider accepted but the DB write kept failing; left for lease recovery. */
  unrecorded: number;
  /** Replacement intents enqueued for recomputed current recipients. */
  replacementsQueued: number;
  /**
   * Deferred, not sent and not suppressed: the canonical guardian roster
   * (family-svc) could not be read, so the recipient's current authority is
   * unknown. Re-queued with a backoff; the attempt budget is not charged.
   */
  authorityDeferred: number;
  /**
   * Rows this pass claimed a SECOND time (something re-queued them as due
   * while the pass ran): released back to queued with a backoff instead of
   * being processed again — the intra-pass loop guard (contract item 10).
   */
  looped: number;
}

const emptyResult = (): DrainResult => ({
  processed: 0,
  accepted: 0,
  failed: 0,
  requeued: 0,
  noChannel: 0,
  suppressed: 0,
  recovered: 0,
  reconciled: 0,
  unverified: 0,
  stale: 0,
  unrecorded: 0,
  replacementsQueued: 0,
  authorityDeferred: 0,
  looped: 0,
});

const T = s.safetyNotifications;

/** sn:<id>:<send_epoch> — set once per logical send, at the first claim. */
const idempotencyKeyExpr = sql<string>`CASE WHEN ${T.providerIdempotencyKey} = '' THEN 'sn:' || ${T.id} || ':' || ${T.sendEpoch}::text ELSE ${T.providerIdempotencyKey} END`;

/**
 * Claim ONE due row atomically across processes. The inner SELECT locks the
 * row with SKIP LOCKED so two connections cannot pick the same one, and the
 * outer conditional UPDATE re-checks the status so a row that changed between
 * the pick and the write is not taken. Returns the claimed row as written
 * (status = claimed, lease stamped, version bumped, idempotency key fixed).
 */
export async function claimDueSafetyNotification(
  db: Db,
  input: { workerId: string; now: Date; leaseMs: number },
): Promise<s.SafetyNotificationRow | null> {
  const leaseUntil = new Date(input.now.getTime() + input.leaseMs);
  const [row] = await db
    .update(T)
    .set({
      status: "claimed",
      leaseOwner: input.workerId,
      leaseExpiresAt: leaseUntil,
      version: sql`${T.version} + 1`,
      providerIdempotencyKey: idempotencyKeyExpr,
    })
    .where(
      and(
        eq(
          T.id,
          sql`(SELECT "id" FROM "safety_notifications" WHERE "status" = 'queued' AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${input.now.toISOString()}::timestamptz) ORDER BY "next_attempt_at" ASC NULLS FIRST, "created_at" ASC LIMIT 1 FOR UPDATE SKIP LOCKED)`,
        ),
        eq(T.status, "queued"),
      ),
    )
    .returning();
  return row ?? null;
}

/**
 * Take over ONE abandoned claim (status = claimed, lease expired — or lease
 * deadline NULL, the shape migration 0064's down → up leaves for a row that
 * was in flight at rollback time; nothing else ever writes that shape). The
 * attempt counter advances — an abandoned send attempt is still an attempt —
 * so a row that keeps being abandoned ends `failed`, honestly, rather than
 * looping forever. The idempotency key is unchanged: the takeover reconciles
 * or re-sends the SAME logical send.
 */
export async function claimAbandonedSafetyNotification(
  db: Db,
  input: { workerId: string; now: Date; leaseMs: number },
): Promise<s.SafetyNotificationRow | null> {
  const leaseUntil = new Date(input.now.getTime() + input.leaseMs);
  const [row] = await db
    .update(T)
    .set({
      leaseOwner: input.workerId,
      leaseExpiresAt: leaseUntil,
      version: sql`${T.version} + 1`,
      attempts: sql`${T.attempts} + 1`,
      providerIdempotencyKey: idempotencyKeyExpr,
      lastError: sql`CASE WHEN ${T.lastError} = '' THEN 'lease abandoned' ELSE ${T.lastError} END`,
    })
    .where(
      and(
        eq(
          T.id,
          sql`(SELECT "id" FROM "safety_notifications" WHERE "status" = 'claimed' AND ("lease_expires_at" IS NULL OR "lease_expires_at" < ${input.now.toISOString()}::timestamptz) ORDER BY "lease_expires_at" ASC NULLS FIRST LIMIT 1 FOR UPDATE SKIP LOCKED)`,
        ),
        eq(T.status, "claimed"),
        // A `claimed` row with NO deadline is abandoned too (contract item 6):
        // every drainer path that leaves a row `claimed` stamps a deadline, so
        // a NULL one can only be the rollback / roll-forward shape.
        or(isNull(T.leaseExpiresAt), lt(T.leaseExpiresAt, input.now)),
      ),
    )
    .returning();
  return row ?? null;
}

/** Race a provider call against the bounded request timeout. */
async function callWithTimeout(
  send: SafetyChannelSend,
  msg: Omit<SafetyChannelMessage, "signal">,
  timeoutMs: number,
): Promise<ChannelOutcome> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ChannelOutcome>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ outcome: "transient", error: `channel timeout after ${timeoutMs}ms` });
    }, timeoutMs);
  });
  try {
    const call = send({ ...msg, signal: controller.signal }).catch(
      (err): ChannelOutcome => ({ outcome: "transient", error: err instanceof Error ? err.message : "channel exception" }),
    );
    return await Promise.race([call, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The conditional "still mine, still in flight, still the version I claimed" predicate. */
const stillMine = (row: s.SafetyNotificationRow, workerId: string) =>
  and(eq(T.id, row.id), eq(T.leaseOwner, workerId), eq(T.status, "claimed"), eq(T.version, row.version));

async function retryWrite<R>(fn: () => Promise<R>, attempts = 3): Promise<R> {
  let last: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 25 * (i + 1)));
    }
  }
  throw last;
}

/**
 * Record provider acceptance. First the full transition (claimed → accepted,
 * conditional on lease + version); if the row moved meanwhile (a recipient
 * acknowledged during the send), add ONLY the provider facts to whatever
 * state it is in now, still conditional on the lease being ours. Returns how
 * the fact landed.
 */
async function recordAccepted(
  db: Db,
  row: s.SafetyNotificationRow,
  workerId: string,
  providerMessageId: string,
  now: Date,
): Promise<"accepted" | "facts_only" | "stale"> {
  const moved = await db
    .update(T)
    .set({
      status: "accepted",
      providerMessageId,
      sentAt: now,
      lastError: "",
      nextAttemptAt: null,
      leaseOwner: "",
      leaseExpiresAt: null,
      version: sql`${T.version} + 1`,
    })
    .where(stillMine(row, workerId))
    .returning({ id: T.id });
  if (moved.length > 0) return "accepted";
  // Monotonic: the row advanced (acknowledged/delivered) while we were in
  // flight — keep that state, add the provider facts, release the lease.
  const facts = await db
    .update(T)
    .set({
      providerMessageId: sql`CASE WHEN ${T.providerMessageId} = '' THEN ${providerMessageId} ELSE ${T.providerMessageId} END`,
      sentAt: sql`COALESCE(${T.sentAt}, ${now.toISOString()}::timestamptz)`,
      lastError: "",
      nextAttemptAt: null,
      leaseOwner: "",
      leaseExpiresAt: null,
      version: sql`${T.version} + 1`,
    })
    .where(and(eq(T.id, row.id), eq(T.leaseOwner, workerId), inArray(T.status, ["acknowledged", "delivered", "accepted"])))
    .returning({ id: T.id });
  return facts.length > 0 ? "facts_only" : "stale";
}

interface PassContext {
  db: Db;
  adapter: SafetyChannelAdapter;
  /** The wall clock at the moment of use (pinned by opts.now in tests) — never a pass-start snapshot. */
  clock: () => Date;
  workerId: string;
  requestTimeoutMs: number;
  faults?: DrainFaults;
  result: DrainResult;
}

/**
 * Recompute the case's CURRENT recipients after one intent proved stale
 * (suppressed, or sent to a since-removed adult — or, after a reconciled
 * takeover, to an adult whose authority could not be confirmed).
 */
async function recomputeRecipients(
  ctx: PassContext,
  row: s.SafetyNotificationRow,
  opts: {
    /**
     * Exclude the adult this row names (a suppression: the recompute must
     * never revive the row it was triggered by, contract item 10 — their
     * re-admission is a later replay's decision). False after a reconciled
     * takeover whose authority answer was transient: nothing was decided
     * about that adult, their row is `accepted` (which the enqueue never
     * revives), so admitting them costs at most a benign replay audit.
     */
    excludeRecipient: boolean;
    /**
     * The canonical roster the send gate decided on (`SafetyAuthority.
     * roster`): the recompute decides on the SAME roster — no second fetch
     * (contract item 7). Absent (self-contained topology, or the roster was
     * unreadable when a takeover re-checked) → fetched fresh for this call.
     */
    guardianRoster?: readonly string[];
  },
): Promise<void> {
  // The dedupe key guarantees one intent per adult per review, so an adult
  // who already holds a live row is untouched and no second case is opened.
  // The original row keeps its evidence. The recompute decides on the send
  // gate's own roster when it has one (contract item 7), never on a second
  // read that family-svc may have served EARLIER than the send gate's —
  // that would exclude the suppressed adult from a pre-change roster and
  // enqueue nobody.
  if (!row.reviewId) return;
  const safetyCategory = parseSafetyCategory(row.reason);
  const replacements = await enqueueSafetyIntents(ctx.db, {
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    reason: row.reason,
    reviewId: row.reviewId,
    actorId: "safety-delivery",
    replacingNotificationId: row.id,
    ...(safetyCategory ? { safetyCategory } : {}),
    ...(opts.excludeRecipient ? { excludeRecipientIds: [row.recipientId] } : {}),
    ...(opts.guardianRoster ? { guardianRoster: opts.guardianRoster } : {}),
  });
  ctx.result.replacementsQueued += replacements.length;
}

/** The canonical roster an authority answer was decided on, when it had one (else the recompute fetches for itself). */
const canonicalRosterOf = (authority: SafetyAuthority): readonly string[] | undefined =>
  authority.roster?.source === "canonical" ? authority.roster.guardianIds : undefined;

/**
 * Defer a claimed row whose recipient's authority is UNKNOWN right now
 * (the canonical guardian roster could not be read): back to queued with a
 * backoff, attempt budget untouched, lastError says why. Not a suppression —
 * nothing was decided about the adult — and not a send.
 */
async function deferClaimedRow(ctx: PassContext, row: s.SafetyNotificationRow, reason: SafetyAuthorityReason): Promise<void> {
  const { db, workerId, result } = ctx;
  const now = ctx.clock();
  const done = await db
    .update(T)
    .set({
      status: "queued",
      lastError: `${SAFETY_AUTHORITY_DEFERRED_PREFIX}${reason}`,
      nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(row.attempts + 1)),
      leaseOwner: "",
      leaseExpiresAt: null,
      version: sql`${T.version} + 1`,
    })
    .where(stillMine(row, workerId))
    .returning({ id: T.id });
  if (done.length === 0) result.stale += 1;
  else result.authorityDeferred += 1;
}

/**
 * Release a row this pass already processed once and has just claimed AGAIN
 * (it was re-queued as due while the pass ran): back to queued with a
 * backoff, attempt budget untouched, nothing sent. The next pass decides it
 * afresh — one claim per row per pass is the ceiling (contract item 10).
 */
async function releaseReclaimedRow(ctx: PassContext, row: s.SafetyNotificationRow): Promise<void> {
  const { db, workerId, result } = ctx;
  const now = ctx.clock();
  const done = await db
    .update(T)
    .set({
      status: "queued",
      lastError: SAFETY_REQUEUED_ERROR,
      nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(row.attempts + 1)),
      leaseOwner: "",
      leaseExpiresAt: null,
      version: sql`${T.version} + 1`,
    })
    .where(stillMine(row, workerId))
    .returning({ id: T.id });
  if (done.length === 0) result.stale += 1;
  else result.looped += 1;
}

/**
 * Suppress a claimed row whose recipient lost authority, then recompute the
 * case's recipients ON THE SAME ROSTER the suppression was decided on
 * (`guardianRoster`, when the send gate had a canonical one): one decision,
 * one roster, no second network call between the two.
 */
async function suppressClaimedRow(
  ctx: PassContext,
  row: s.SafetyNotificationRow,
  reason: SafetyAuthorityReason,
  guardianRoster: readonly string[] | undefined,
): Promise<void> {
  const { db, workerId, result } = ctx;
  const now = ctx.clock();
  const done = await db
    .update(T)
    .set({
      status: "suppressed",
      suppressedAt: now,
      suppressedReason: reason,
      lastError: `suppressed: ${reason}`,
      nextAttemptAt: null,
      leaseOwner: "",
      leaseExpiresAt: null,
      authorityCheckedAt: now,
      version: sql`${T.version} + 1`,
    })
    .where(stillMine(row, workerId))
    .returning({ id: T.id });
  if (done.length === 0) {
    result.stale += 1;
    return;
  }
  result.suppressed += 1;
  await appendAudit(db, {
    tenantId: row.tenantId,
    actorId: "safety-delivery",
    actorRole: "system",
    action: "safety_notification_suppressed",
    resource: "safety/notification",
    subjectId: row.learnerId,
    outcome: "Blocked",
    details: { notificationId: row.id, recipientRole: row.recipientRole, reason, reviewId: row.reviewId },
  });
  await recomputeRecipients(ctx, row, { excludeRecipient: true, guardianRoster });
}

async function finalizeNonAccepted(ctx: PassContext, row: s.SafetyNotificationRow, outcome: Exclude<ChannelOutcome, { outcome: "accepted" }>): Promise<void> {
  const { db, workerId, result } = ctx;
  const now = ctx.clock();
  if (outcome.outcome === "no_channel") {
    // Honest: not delivered, not failed. Back to queued + visible with a
    // backoff so it delivers once a channel is configured. The attempt budget
    // is not charged for our own missing configuration.
    const done = await db
      .update(T)
      .set({
        status: "queued",
        lastError: outcome.error,
        nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(row.attempts + 1)),
        leaseOwner: "",
        leaseExpiresAt: null,
        version: sql`${T.version} + 1`,
      })
      .where(stillMine(row, workerId))
      .returning({ id: T.id });
    if (done.length === 0) result.stale += 1;
    else result.noChannel += 1;
    return;
  }

  const attempts = row.attempts + 1;
  const permanent = outcome.outcome === "permanent" || attempts >= MAX_SAFETY_ATTEMPTS;
  if (permanent) {
    const done = await db
      .update(T)
      .set({ status: "failed", attempts, lastError: outcome.error, nextAttemptAt: null, leaseOwner: "", leaseExpiresAt: null, version: sql`${T.version} + 1` })
      .where(stillMine(row, workerId))
      .returning({ id: T.id });
    if (done.length === 0) {
      // The lease was lost or the row advanced (accepted by a takeover,
      // acknowledged by the recipient). A failure may never erase that.
      result.stale += 1;
      return;
    }
    result.failed += 1;
    await appendAudit(db, {
      tenantId: row.tenantId,
      actorId: "safety-delivery",
      actorRole: "system",
      action: "safety_notification_failed",
      resource: "safety/notification",
      subjectId: row.learnerId,
      outcome: "Blocked",
      details: { notificationId: row.id, recipientRole: row.recipientRole, attempts, error: outcome.error },
    });
    return;
  }

  const done = await db
    .update(T)
    .set({
      status: "queued",
      attempts,
      lastError: outcome.error,
      nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(attempts)),
      leaseOwner: "",
      leaseExpiresAt: null,
      version: sql`${T.version} + 1`,
    })
    .where(stillMine(row, workerId))
    .returning({ id: T.id });
  if (done.length === 0) result.stale += 1;
  else if (outcome.outcome === "unverified") result.unverified += 1;
  else result.requeued += 1;
}

async function finalizeAccepted(ctx: PassContext, row: s.SafetyNotificationRow, providerMessageId: string, via: "send" | "lookup"): Promise<void> {
  const { db, workerId, result } = ctx;
  let landed: "accepted" | "facts_only" | "stale";
  try {
    if (ctx.faults?.beforeAcceptWrite) await ctx.faults.beforeAcceptWrite(row);
    landed = await retryWrite(() => recordAccepted(db, row, workerId, providerMessageId, ctx.clock()));
  } catch (err) {
    // The provider has the message; the database does not know. Say so with
    // the key an operator can reconcile against (no learner data), and leave
    // the lease to expire: the next pass reconciles or re-sends under the
    // same idempotency key.
    result.unrecorded += 1;
    console.error(
      `[safety-delivery] provider accepted notification ${row.id} (idempotency key ${row.providerIdempotencyKey}, provider message ${providerMessageId}) but the acceptance could not be recorded:`,
      err,
    );
    return;
  }
  if (landed === "stale") {
    result.stale += 1;
    return;
  }
  result.accepted += 1;
  if (via === "lookup") result.reconciled += 1;
  await appendAudit(db, {
    tenantId: row.tenantId,
    actorId: "safety-delivery",
    actorRole: "system",
    action: via === "lookup" ? "safety_notification_reconciled" : "safety_notification_accepted",
    resource: "safety/notification",
    subjectId: row.learnerId,
    outcome: "OK",
    details: {
      notificationId: row.id,
      recipientRole: row.recipientRole,
      providerMessageId,
      idempotencyKey: row.providerIdempotencyKey,
      ...(landed === "facts_only" ? { statePreserved: true } : {}),
    },
  });
}

/** One claimed row, end to end: (lookup on takeover) → authority → contact → send → finalize. */
async function processClaimedRow(ctx: PassContext, row: s.SafetyNotificationRow, takeover: boolean): Promise<void> {
  const { db, adapter, requestTimeoutMs, result } = ctx;
  result.processed += 1;

  // The external send is decided on a roster fetched for this decision
  // (authority.ts, NO PROCESS CACHE).
  const safetyCategory = parseSafetyCategory(row.reason);
  const resolveAuthority = () =>
    resolveSafetyAuthority(db, {
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      personId: row.recipientId,
      expectedRole: row.recipientRole,
      ...(safetyCategory ? { safetyCategory } : {}),
    });

  // A takeover may already have been accepted by the provider: ask BEFORE
  // deciding anything else. A message the provider has is a fact — it is
  // recorded whatever the adult's authority is now; if that authority is
  // gone, the current adults are recomputed (notice/ack stay refused for the
  // removed adult by the authority check at those surfaces).
  // This runs BEFORE the attempt-budget check (contract item 9): an
  // acceptance the provider holds is a fact whatever the attempt count, and
  // relabelling it `failed` would invite a replay under a new key.
  // A lookup answer is held to the SAME receipt rule as a send (contract
  // item 5): `found: true` with no verifiable provider message id (empty, or
  // an echo of our own key) proves nothing and is treated as "unknown" — the
  // row falls through to the normal takeover path and is re-sent under the
  // same key, never recorded as accepted without a provider identity.
  if (takeover && adapter.lookup) {
    const known = await adapter.lookup(row.providerIdempotencyKey);
    if (known.found === true && isVerifiableReceipt(known.providerMessageId, row.providerIdempotencyKey)) {
      await finalizeAccepted(ctx, row, known.providerMessageId, "lookup");
      // The current adults are recomputed whenever this adult is NOT confirmed
      // authorized — a definitive "no" AND a transient "unknown" (C09 fix
      // round 7): the row is `accepted`, so there is no later pass to retry
      // a skipped recompute in, and a transient answer must not cost the
      // current guardian their notice. On a definitive answer the recompute
      // reuses the roster this answer was decided on and excludes the adult;
      // on a transient one it fetches for itself and excludes nobody (nothing
      // was decided about them; their `accepted` row is never revived).
      const authority = await resolveAuthority();
      if (!authority.authorized) {
        await recomputeRecipients(ctx, row, { excludeRecipient: !authority.transient, guardianRoster: canonicalRosterOf(authority) });
      }
      return;
    }
  }

  // Only a takeover the provider does NOT know about may exhaust the budget.
  if (row.attempts >= MAX_SAFETY_ATTEMPTS && takeover) {
    await finalizeNonAccepted(ctx, row, { outcome: "transient", error: `lease abandoned ${row.attempts} times` });
    return;
  }

  // Current authority, re-resolved after the claim and before any network I/O.
  const authority = await resolveAuthority();
  if (!authority.authorized) {
    if (authority.transient) {
      await deferClaimedRow(ctx, row, authority.reason);
    } else if (authority.roster?.source === "unavailable") {
      // A definitive "no" for THIS adult (a counselor whose line is gone,
      // decided web-locally) while the guardian roster could not be read: the
      // suppression is certain, but the recipient recompute it triggers is
      // not decidable now (it would fall back to the additive web mirror,
      // which cannot know a guardian who has not signed in yet). Suppression
      // and recompute are one decision on one roster (contract item 7), so
      // the row is deferred as a whole — queued with a backoff, budget
      // uncharged, nothing sent — and the next pass decides both together.
      await deferClaimedRow(ctx, row, "canonical_unavailable");
    } else {
      await suppressClaimedRow(ctx, row, authority.reason, canonicalRosterOf(authority));
    }
    return;
  }
  await db.update(T).set({ authorityCheckedAt: ctx.clock() }).where(stillMine(row, ctx.workerId));

  const contact = await resolveContact(db, row.tenantId, row.recipientId);
  if (!contact) {
    await finalizeNonAccepted(ctx, row, { outcome: "permanent", error: "recipient has no deliverable contact" });
    return;
  }

  const outcome = await callWithTimeout(
    adapter.send,
    { channel: row.channel, toContact: contact, subject: row.subject, body: row.body, idempotencyKey: row.providerIdempotencyKey },
    requestTimeoutMs,
  );

  if (outcome.outcome === "accepted") {
    if (!isVerifiableReceipt(outcome.providerMessageId, row.providerIdempotencyKey)) {
      await finalizeNonAccepted(ctx, row, { outcome: "unverified", error: "provider accepted without a verifiable message id" });
      return;
    }
    await finalizeAccepted(ctx, row, outcome.providerMessageId, "send");
    return;
  }
  await finalizeNonAccepted(ctx, row, outcome);
}

/**
 * Deliver due safety notifications. Safe to run concurrently across
 * processes: every row is claimed atomically before any I/O, every finalize
 * is conditional on the claim, and accepted/delivered/acknowledged facts are
 * never regressed. Within the process a small pool bounds parallel provider
 * calls so one hung channel cannot starve the other due rows.
 */
export async function deliverDueSafetyNotifications(db: Db, opts: DrainOptions = {}): Promise<DrainResult> {
  const adapter = asAdapter(opts.channel ?? defaultSafetyChannel);
  // The clock is read at EVERY claim and stamp (a lease measured from the
  // pass start would be born expired for rows claimed late in a long pass);
  // an explicit opts.now pins it so tests can simulate time.
  const clock = (): Date => opts.now ?? new Date();
  const limit = Math.max(1, opts.limit ?? 100);
  const requestTimeoutMs = Math.max(
    100,
    Number.isFinite(opts.requestTimeoutMs) && (opts.requestTimeoutMs as number) > 0
      ? (opts.requestTimeoutMs as number)
      : positiveIntEnv("SAFETY_DELIVERY_TIMEOUT_MS", DEFAULT_REQUEST_TIMEOUT_MS),
  );
  const leaseMs = Math.max(
    requestTimeoutMs + 1_000,
    Number.isFinite(opts.leaseMs) && (opts.leaseMs as number) > 0 ? (opts.leaseMs as number) : requestTimeoutMs + LEASE_MARGIN_MS,
  );
  const concurrency = Math.max(1, Math.min(opts.concurrency ?? DEFAULT_CONCURRENCY, limit));
  const workerId = opts.workerId ?? PROCESS_WORKER_ID;
  const result = emptyResult();
  const ctx: PassContext = { db, adapter, clock, workerId, requestTimeoutMs, faults: opts.faults, result };

  let budget = limit;
  const takeBudget = () => (budget > 0 ? (budget -= 1, true) : false);
  // Row ids this pass has already processed (contract item 10): a second
  // claim of the same row is released, never processed twice in one pass.
  const processedIds = new Set<string>();
  const once = async (row: s.SafetyNotificationRow, takeover: boolean) => {
    if (processedIds.has(row.id)) {
      await releaseReclaimedRow(ctx, row);
      return;
    }
    processedIds.add(row.id);
    await processClaimedRow(ctx, row, takeover);
  };

  // Phase 1: abandoned leases (a worker died mid-send) — reconcile or re-send
  // under the same idempotency key. One at a time per runner, claimed first.
  const recover = async () => {
    if (opts.recoverAbandoned === false) return;
    while (takeBudget()) {
      const row = await claimAbandonedSafetyNotification(db, { workerId, now: clock(), leaseMs });
      if (!row) {
        budget += 1;
        return;
      }
      result.recovered += 1;
      await once(row, true);
    }
  };
  // Phase 2: due queued rows.
  const drain = async () => {
    while (takeBudget()) {
      const row = await claimDueSafetyNotification(db, { workerId, now: clock(), leaseMs });
      if (!row) {
        budget += 1;
        return;
      }
      await once(row, false);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => recover()));
  await Promise.all(Array.from({ length: concurrency }, () => drain()));
  return result;
}

export interface SafetyBacklog {
  queued: number;
  /** Lease held, a worker is talking to the provider (in flight, not yet accepted). */
  claimed: number;
  accepted: number;
  delivered: number;
  failed: number;
  /** Cancelled before send after the adult lost current authority — never attempted, not a channel failure. */
  suppressed: number;
  acknowledged: number;
  /** Unacknowledged past their escalation deadline — operators must act. */
  overdue: number;
}

/**
 * Operator-visible backlog + overdue escalations. `tenantId` scopes the counts
 * to one tenant — the admin console must never count another district's cases;
 * omitting it keeps the fleet-wide view the drainer's own reporting uses.
 * `claimed` (in flight) and `suppressed` (cancelled before send: that adult did
 * not and will not receive it, its replacement is its own row, and it carries
 * no escalation duty) are counted as themselves (D01 §4), so the strip agrees
 * with the per-row states beneath it; legacy `sent` still counts as queued.
 */
export async function safetyDeliveryBacklog(db: Db, now: Date = new Date(), tenantId?: string): Promise<SafetyBacklog> {
  const cols = { status: T.status, escalationDueAt: T.escalationDueAt, acknowledgedAt: T.acknowledgedAt };
  const rows = tenantId ? await db.select(cols).from(T).where(eq(T.tenantId, tenantId)) : await db.select(cols).from(T);
  const backlog: SafetyBacklog = { queued: 0, claimed: 0, accepted: 0, delivered: 0, failed: 0, suppressed: 0, acknowledged: 0, overdue: 0 };
  for (const r of rows) {
    if (r.status === "queued" || r.status === "sent") backlog.queued += 1;
    else if (r.status === "claimed") backlog.claimed += 1;
    else if (r.status === "accepted") backlog.accepted += 1;
    else if (r.status === "delivered") backlog.delivered += 1;
    else if (r.status === "failed") backlog.failed += 1;
    else if (r.status === "suppressed") backlog.suppressed += 1;
    else if (r.status === "acknowledged") backlog.acknowledged += 1;
    const resolved = r.status === "acknowledged" || r.status === "suppressed" || !!r.acknowledgedAt;
    if (!resolved && r.escalationDueAt && r.escalationDueAt.getTime() < now.getTime()) backlog.overdue += 1;
  }
  return backlog;
}

/**
 * Record a delivery-provider callback (accepted → delivered). Correlates on
 * the providerMessageId the provider returned. Monotonic: a row the recipient
 * already acknowledged keeps that state and only gains delivered_at.
 */
export async function markSafetyDelivered(db: Db, tenantId: string, providerMessageId: string): Promise<void> {
  if (!providerMessageId) return;
  const now = new Date();
  await db
    .update(T)
    .set({ status: "delivered", deliveredAt: now, version: sql`${T.version} + 1` })
    .where(and(eq(T.tenantId, tenantId), eq(T.providerMessageId, providerMessageId), inArray(T.status, ["accepted", "sent"])));
  await db
    .update(T)
    .set({ deliveredAt: sql`COALESCE(${T.deliveredAt}, ${now.toISOString()}::timestamptz)`, version: sql`${T.version} + 1` })
    .where(and(eq(T.tenantId, tenantId), eq(T.providerMessageId, providerMessageId), eq(T.status, "acknowledged")));
}

// Statuses an acknowledgement may advance: ./status.ts ACKNOWLEDGEABLE_STATUSES
// (a `suppressed` row was never sent to that adult and cannot be acknowledged).
//
// There is exactly ONE way a safety_notifications row becomes `acknowledged`:
// acknowledgeSafetyNoticeForRecipient below, the recipient's own
// acknowledgement, gated on a current-authority decision made for that
// request (P08). The former system-side `acknowledgeSafetyNotification(db,
// tenantId, id)` — an exported, never-called primitive that set
// `acknowledged` by row id with no authority check at all — was removed: an
// acknowledgement is the recipient's statement, and a path that could write
// it without deciding who is speaking is a revocation bypass waiting for a
// caller.

/**
 * The recipient notice page's acknowledge (app/api/safety/notice/[reviewId]/ack):
 * a signed-in adult confirms they have seen the notice and are checking in.
 * Scoped to the caller's OWN rows for that review — tenant, review_id AND
 * recipient_id, all taken by the route from the verified session, never from
 * the request — AND gated on the caller's CURRENT authority for the learner
 * those rows name (./authority.ts), decided for THIS call: the stored rows
 * are provenance, not a grant, and no earlier answer is reused (authority.ts,
 * NO PROCESS CACHE). A caller who is not a recipient, or who was one and lost
 * the relationship since, matches nothing, mutates nothing and learns nothing
 * (the route answers the same 404 either way); the denial is audited with
 * the reason code only. Idempotent: rows already acknowledged keep their
 * original acknowledgedAt; the version bump makes an in-flight send preserve
 * the acknowledgement. Returns the caller's rows for the review after the
 * update (empty = not an authorized recipient). Audited once per call that
 * actually changed a row, with counts only.
 */
export async function acknowledgeSafetyNotificationsForRecipient(
  db: Db,
  input: { tenantId: string; reviewId: string; recipientId: string },
): Promise<s.SafetyNotificationRow[]> {
  return (await acknowledgeSafetyNoticeForRecipient(db, input)).rows;
}

export interface AcknowledgeSafetyNoticeResult {
  /** The caller's rows for the review after the update; empty = not an authorized recipient (or none). */
  rows: s.SafetyNotificationRow[];
  /** Rows this call advanced to `acknowledged`. */
  changed: number;
  /**
   * The acknowledgement the caller's rows now carry (latest acknowledged_at
   * across them — this call's, or an earlier idempotent one), or null when
   * NOTHING is or could be acknowledged (e.g. only a suppressed row): the
   * route must then not describe a success.
   */
  acknowledgedAt: Date | null;
  /**
   * True when the caller holds rows for the review but their current
   * authority could not be decided right now (`canonical_unavailable`: the
   * guardian authority, family-svc, did not answer). Nothing was changed and
   * nothing is disclosed; the route answers a retryable 503 — never a
   * success, and never the definitive "nothing here" of a denial. Always
   * false together with a non-empty `rows`.
   */
  unavailable: boolean;
  /**
   * True (with `unavailable`) when the roster read was declined by the
   * caller's budget (`opts.rosterGate`, h4): load shedding, not a decision —
   * nothing changed, and no denial is audited. A route answers it like its
   * own over-budget answer (retryable 429).
   */
  throttled?: boolean;
}

/**
 * The same acknowledge, reporting what actually happened so the route can
 * answer truthfully: `acknowledgedAt` null with rows present means the
 * caller is an authorized recipient whose rows are not acknowledgeable
 * (never sent to them) — nothing changed, nothing to confirm; `unavailable`
 * means the authority decision could not be made now (fail closed).
 *
 * `opts.rosterGate` (h4) is the caller's budget for the canonical roster
 * read — asked only when the guardian question needs family-svc, never for a
 * counselor — the same seam the notice page spends its budget through
 * (services/safety/notice-budget.ts), so a limiter outage need not refuse a
 * decidable acknowledge.
 */
export async function acknowledgeSafetyNoticeForRecipient(
  db: Db,
  input: { tenantId: string; reviewId: string; recipientId: string },
  opts: { rosterGate?: RosterReadGate } = {},
): Promise<AcknowledgeSafetyNoticeResult> {
  const own = and(eq(T.tenantId, input.tenantId), eq(T.reviewId, input.reviewId), eq(T.recipientId, input.recipientId));
  const mine = await db.select({ learnerId: T.learnerId, recipientRole: T.recipientRole, reason: T.reason }).from(T).where(own).limit(1);
  if (mine.length === 0) return { rows: [], changed: 0, acknowledgedAt: null, unavailable: false };

  const safetyCategory = parseSafetyCategory(mine[0].reason);
  const authority = await resolveSafetyAuthority(
    db,
    {
      tenantId: input.tenantId,
      learnerId: mine[0].learnerId,
      personId: input.recipientId,
      expectedRole: mine[0].recipientRole,
      ...(safetyCategory ? { safetyCategory } : {}),
    },
    { rosterGate: opts.rosterGate },
  );
  if (authority.throttled) return { rows: [], changed: 0, acknowledgedAt: null, unavailable: true, throttled: true };
  if (!authority.authorized) {
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: input.recipientId,
      actorRole: "recipient",
      action: "safety_notice_denied",
      resource: "safety/notification",
      subjectId: mine[0].learnerId,
      outcome: "Blocked",
      details: { reviewId: input.reviewId, action: "acknowledge", reason: authority.reason },
    });
    return { rows: [], changed: 0, acknowledgedAt: null, unavailable: authority.transient === true };
  }

  const changed = await db
    .update(T)
    .set({ status: "acknowledged", acknowledgedAt: new Date(), version: sql`${T.version} + 1` })
    .where(and(own, inArray(T.status, [...ACKNOWLEDGEABLE_STATUSES])))
    .returning({ id: T.id, learnerId: T.learnerId });
  if (changed.length > 0) {
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: input.recipientId,
      actorRole: "recipient",
      action: "safety_notification_acknowledged",
      resource: "safety/notification",
      subjectId: changed[0].learnerId,
      outcome: "OK",
      details: { reviewId: input.reviewId, acknowledged: changed.length },
    });
  }
  const rows = await db.select().from(T).where(own).orderBy(asc(T.createdAt));
  const acknowledgedAt = rows
    .map((r) => r.acknowledgedAt)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  return { rows, changed: changed.length, acknowledgedAt: acknowledgedAt ?? null, unavailable: false };
}

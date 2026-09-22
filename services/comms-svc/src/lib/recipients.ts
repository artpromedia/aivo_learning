/**
 * Server-side resolution of who may take part in a learner-scoped message
 * thread, and of what a member may still SEE once their authority over the
 * learner has ended (A03 / C02).
 *
 * Thread creation must ESTABLISH care-team authority for the learner and the
 * supplied recipients — a client-chosen participant list is never trusted.
 * Every later route re-establishes it: the relationships that granted a seat
 * end (revoked by a person, expired, or gone), and from that moment the seat
 * is FROZEN. Membership resolves cross-tenant (a caregiver's tenant is not
 * always the learner's), so the policy reads the relationship tables directly
 * rather than keying on tenant equality; it runs inside the LEARNER's tenant
 * context (recorded on the thread at creation, 0291) with the caller as
 * `app.user_id`. That is the one context in which the `learners` row is
 * visible under its RLS policies to every legitimate member — the learner's
 * own parent and a cross-tenant caregiver alike, before and after their link
 * ends — so the verdict never depends on which tenant opened the thread or
 * on the database role (`app_runtime` or the owner).
 *
 * The policy itself — canonical relationship precedence, `expiresAt`,
 * tombstones, the allowed action — lives in `messaging-authority.ts`. This
 * module binds it to a thread seat:
 *
 *   current     the member's relationship is live; nothing is withheld
 *   suspended   the relationship is paused (SUSPENDED / paused caseload):
 *               no sends, and nothing created after the pause began is
 *               shown while it lasts — a pause is not an end, so nothing is
 *               recorded and a restore shows everything again
 *   pending     the ledger holds an unanswered invitation for the member's
 *               relationship kind (a re-invite beside a legacy link, say):
 *               no sends, nothing created after the invitation is shown
 *               while it is open — transient like a pause, never recorded;
 *               acceptance restores everything, a tombstone freezes the seat
 *   ended       the relationship ended. When the end is PROVEN by the
 *               member's own tombstone row (revoked / expired) the seat's
 *               `access_ended_at`, `access_ended_reason` and
 *               `visibility_cutoff_at` are written ONCE (a database trigger
 *               refuses any later change) and every read is bounded by that
 *               cutoff for good; a cutoff the ledger cannot vouch for is null,
 *               and the history is WITHHELD. When only an ABSENCE is known
 *               (no relationship row of any status, or no learner row) the
 *               verdict is the same on the wire — `ended/access_absent`,
 *               history withheld, no sends — but NOTHING is written: the
 *               service cannot distinguish a hard delete from rows it may
 *               not see, and no ledger timestamp exists to freeze. The
 *               absence is re-evaluated on every request until the ledger
 *               holds a row again.
 */
import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { isTenantContextId, messageThreadParticipants, withTenantContext } from "@aivo/db";
import { getRealtimeBus, subjects } from "../realtime/bus.js";
import {
  messagingActionAllowed,
  resolveMessagingAuthority,
  type AccessEndedReason,
  type MessagingAuthority,
  type MessagingRelationship,
  type RecordedAccessEndReason,
} from "./messaging-authority.js";

export type { AccessEndedReason, MessagingAuthority, MessagingRelationship, RecordedAccessEndReason };
export { isTenantContextId, messagingActionAllowed, resolveMessagingAuthority };

export type ThreadAccess =
  | {
      state: "current";
      /** Null for a learner-less (household) thread — membership alone decides. */
      authority: Extract<MessagingAuthority, { state: "current" }> | null;
    }
  | {
      state: "suspended";
      /** Messages created after this instant are hidden while the pause lasts; null = all withheld. */
      visibleThrough: Date | null;
    }
  | {
      state: "pending";
      /** Messages created after the invitation are hidden while it is open; null = all withheld. */
      visibleThrough: Date | null;
    }
  | {
      state: "ended";
      reason: AccessEndedReason;
      /**
       * When the end was RECORDED on the seat (`access_ended_at`: the
       * observation instant, kept for the audit and for the co-member
       * boundary comparison in messages.ts); null for an absence, which is a
       * dynamic verdict never written to the seat. Never put on the wire —
       * when the observer was a co-member's send it is the instant a
       * post-cutoff message landed (see `accessWire`).
       */
      endedAt: Date | null;
      /** The immutable cutoff; null = no trustworthy cutoff, history withheld. */
      visibleThrough: Date | null;
      /** True when THIS call wrote the seat (audit the fact once). */
      recorded: boolean;
    };

/** The seat row fields the access decision reads. */
export interface ParticipantSeat {
  id: string;
  threadId: string;
  userId: string;
  accessEndedAt: Date | null;
  /**
   * The recorded reason. A database CHECK (0284 / 0290) allows only the
   * proven reasons; `access_absent` is tolerated on read for a seat frozen
   * before 0290 reconciled it (still fail-closed).
   */
  accessEndedReason: AccessEndedReason | null;
  visibilityCutoffAt: Date | null;
}

export interface ThreadRef {
  id: string;
  tenantId: string;
  learnerId: string | null;
  /**
   * The learner's tenant as recorded at creation (0291) — the context the
   * policy runs in. Null for a learner-less thread, or for a pre-0291 thread
   * whose learner row was gone at backfill time (then the thread's own
   * tenant is used and the learner resolves as absent, exactly as before).
   */
  learnerTenantId: string | null;
}

/** The tenant context a thread's authority checks run in (see the module note). */
export function policyTenantOf(thread: ThreadRef): string {
  return thread.learnerTenantId ?? thread.tenantId;
}

/**
 * Per-request memo so a list of twenty threads about one learner resolves
 * that learner's policy once. Keyed by learner + user.
 */
export type AuthorityCache = Map<string, MessagingAuthority>;
export const newAuthorityCache = (): AuthorityCache => new Map();

/**
 * Run `fn` inside `tenantId`'s context with `userId` as the acting user.
 * `userId` is threaded only when it is an id the context helper accepts (its
 * own strict UUID rule, `isTenantContextId`) — a service principal's `sub`
 * is not one, and a well-formed-but-foreign `sub` must not surface as a
 * thrown 500: without `app.user_id` the collaboration policies simply do not
 * apply, and the caller resolves as a non-member or an absence.
 */
export function inThreadContext<T>(
  db: any,
  tenantId: string,
  userId: string,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  return withTenantContext(db, tenantId, fn, isTenantContextId(userId) ? { userId } : {});
}

/**
 * Run `fn` in the context the thread's AUTHORITY checks use: the learner's
 * tenant (`policyTenantOf`), with the caller as `app.user_id`.
 */
export function inPolicyContext<T>(
  db: any,
  thread: ThreadRef,
  userId: string,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  return inThreadContext(db, policyTenantOf(thread), userId, fn);
}

/**
 * Resolve `userId`'s authority over `learnerId`, memoized per request.
 * `tx` runs the policy on an existing transaction (the send path); otherwise
 * a fresh tenant-context transaction is opened.
 */
export async function authorityFor(
  db: any,
  thread: ThreadRef,
  learnerId: string,
  userId: string,
  opts: { cache?: AuthorityCache; tx?: any; lock?: boolean; now?: Date } = {},
): Promise<MessagingAuthority> {
  const key = `${learnerId}:${userId}`;
  const cached = opts.cache?.get(key);
  if (cached && !opts.lock) return cached;
  const run = (tx: any) => resolveMessagingAuthority(tx, learnerId, userId, { now: opts.now, lock: opts.lock });
  const verdict = opts.tx ? await run(opts.tx) : await inPolicyContext(db, thread, userId, run);
  opts.cache?.set(key, verdict);
  return verdict;
}

/**
 * Record the end of a seat's authority — once. Returns the seat as stored,
 * which is authoritative even when a concurrent request recorded it first
 * (the WHERE guard and the trigger make the first writer win). Publishes the
 * cross-replica access event so every open stream for the member terminates.
 *
 * Both instants are stamped by the DATABASE clock, in SQL: `access_ended_at`
 * is `now()`, and the cutoff is `LEAST(<the ledger's stamp>, now())` — the
 * ledger's `revoked_at` / `expires_at` come from family-svc's application
 * clock, `messages.created_at` from Postgres, so a writer clock ahead of the
 * database must not push the cutoff past messages the database created
 * after the end. `withinSendTransaction` caps it strictly below `now()`:
 * inside the send transaction `now()` IS the `created_at` the message about
 * to be inserted will carry, and that message is after the end by
 * definition. The cap is one millisecond (not one microsecond) so the
 * boundary is strict at the precision the wire and the clients carry, too;
 * the millisecond it gives up can only hide, never expose.
 */
export async function recordAccessEnd(
  conn: any,
  seat: ParticipantSeat,
  reason: RecordedAccessEndReason,
  visibleThrough: Date | null,
  opts: { withinSendTransaction?: boolean } = {},
): Promise<{ seat: ParticipantSeat; recorded: boolean }> {
  const cap: SQL = opts.withinSendTransaction ? sql`now() - interval '1 millisecond'` : sql`now()`;
  // The stamp travels as an ISO string: a raw `sql` template does not map a
  // Date through the column's driver mapping.
  const cutoff: SQL | null = visibleThrough ? sql`LEAST(${visibleThrough.toISOString()}::timestamptz, ${cap})` : null;
  const updated: ParticipantSeat[] = await conn
    .update(messageThreadParticipants)
    .set({ accessEndedAt: sql`now()`, accessEndedReason: reason, visibilityCutoffAt: cutoff })
    .where(and(eq(messageThreadParticipants.id, seat.id), isNull(messageThreadParticipants.accessEndedAt)))
    .returning(seatColumns());
  let stored = updated[0];
  const recorded = Boolean(stored);
  if (!stored) {
    [stored] = await conn
      .select(seatColumns())
      .from(messageThreadParticipants)
      .where(eq(messageThreadParticipants.id, seat.id))
      .limit(1);
  }
  if (recorded) {
    void (async () => {
      try {
        const bus = await getRealtimeBus();
        await bus.publish(subjects.inboxAccess(seat.threadId), {
          type: "access.ended",
          threadId: seat.threadId,
          userId: seat.userId,
          reason: stored.accessEndedReason,
          visibleThrough: stored.visibilityCutoffAt ? stored.visibilityCutoffAt.toISOString() : null,
        });
      } catch {
        /* best-effort: streams re-check the seat on every delivery and heartbeat */
      }
    })();
  }
  return { seat: stored ?? seat, recorded };
}

export function seatColumns() {
  return {
    id: messageThreadParticipants.id,
    threadId: messageThreadParticipants.threadId,
    userId: messageThreadParticipants.userId,
    accessEndedAt: messageThreadParticipants.accessEndedAt,
    accessEndedReason: messageThreadParticipants.accessEndedReason,
    visibilityCutoffAt: messageThreadParticipants.visibilityCutoffAt,
  };
}

function endedFromSeat(seat: ParticipantSeat, recorded: boolean): ThreadAccess {
  return {
    state: "ended",
    reason: seat.accessEndedReason ?? "access_absent",
    endedAt: seat.accessEndedAt as Date,
    visibleThrough: seat.visibilityCutoffAt ?? null,
    recorded,
  };
}

/**
 * What a member may currently do with, and see of, a thread. Requires an
 * existing seat — this is never anonymous inbox access. A frozen seat answers
 * from its own columns without consulting the policy again (the end is
 * immutable); a live seat runs the policy and freezes itself the first time
 * the policy says the relationship ended.
 */
export async function resolveThreadAccess(
  db: any,
  thread: ThreadRef,
  seat: ParticipantSeat,
  opts: { cache?: AuthorityCache; tx?: any; lock?: boolean; now?: Date } = {},
): Promise<ThreadAccess> {
  if (seat.accessEndedAt) return endedFromSeat(seat, false);
  if (!thread.learnerId) return { state: "current", authority: null };
  const now = opts.now ?? new Date();
  const verdict = await authorityFor(db, thread, thread.learnerId, seat.userId, { ...opts, now });
  if (verdict.state === "current") return { state: "current", authority: verdict };
  if (verdict.state === "suspended") return { state: "suspended", visibleThrough: verdict.since };
  if (verdict.state === "pending") return { state: "pending", visibleThrough: verdict.since };
  if (verdict.state === "absent") {
    // No relationship row of any status (or no learner row): fail closed for
    // this request — refused, history withheld — but never written to the
    // seat. An absence is not a proven end: the rows may be hidden from this
    // connection, or restored; a tombstone appearing later freezes the seat
    // with the ledger's own cutoff.
    return { state: "ended", reason: "access_absent", endedAt: null, visibleThrough: null, recorded: false };
  }
  // A PROVEN end. On the send path the seat freezes on the SAME transaction
  // as the message insert, so a co-member's end and the message it precedes
  // commit together — with the cutoff capped strictly below that message.
  const { seat: stored, recorded } = await recordAccessEnd(opts.tx ?? db, seat, verdict.reason, verdict.endedAt, {
    withinSendTransaction: Boolean(opts.tx),
  });
  return endedFromSeat(stored, recorded);
}

/** The instant after which nothing is shown, or `undefined` when unbounded; `null` = everything withheld. */
export function visibleThrough(access: ThreadAccess): Date | null | undefined {
  if (access.state === "current") return undefined;
  return access.visibleThrough;
}

/** SQL predicate bounding `messages.created_at` for this access, or null when the history is withheld. */
export function visibleMessagesCondition(access: ThreadAccess, createdAtColumn: any) {
  const through = visibleThrough(access);
  if (through === undefined) return sql`true`;
  if (through === null) return null;
  return sql`${createdAtColumn} <= ${through}`;
}

/**
 * The typed refusal for a send from a seat that may not post: the reason the
 * server proved, never one the request suggested.
 */
export function sendRefusalReason(access: ThreadAccess): string | null {
  if (access.state === "current") return null;
  if (access.state === "suspended") return "access_suspended";
  if (access.state === "pending") return "access_pending";
  return access.reason;
}

/**
 * The instant a bounded reader's view stops — what the thread looked like to
 * them for good (ended) or for now (suspended / pending). `undefined` for a
 * current reader, `null` when everything is withheld. Co-member seat
 * metadata is presented as it stood at this instant (see messages.ts).
 */
export function viewBoundary(access: ThreadAccess): Date | null | undefined {
  return visibleThrough(access);
}

/** The `access` object every thread-scoped response carries (see schemas.ts). */
export interface ThreadAccessWire {
  state: "current" | "suspended" | "pending" | "ended";
  reason: AccessEndedReason | "access_suspended" | "access_pending" | null;
  /**
   * When the reader's AUTHORITY ended — the immutable cutoff the ledger
   * proved (`revoked_at` / `expires_at` / the pause it ended in), never the
   * instant the service happened to record it: that instant is whichever
   * request observed the end first, and when that was a co-member's send
   * it is the moment a post-cutoff message landed — metadata created after
   * the reader's authority ended. Null while current / paused / pending, for
   * an absence, and when no trustworthy cutoff exists (`historyWithheld`).
   */
  endedAt: string | null;
  visibleThrough: string | null;
  historyWithheld: boolean;
}

export function accessWire(access: ThreadAccess): ThreadAccessWire {
  if (access.state === "current") {
    return { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false };
  }
  if (access.state === "suspended" || access.state === "pending") {
    return {
      state: access.state,
      reason: access.state === "suspended" ? "access_suspended" : "access_pending",
      endedAt: null,
      visibleThrough: access.visibleThrough ? access.visibleThrough.toISOString() : null,
      historyWithheld: access.visibleThrough === null,
    };
  }
  // A recorded end is presented at the AUTHORITY end (the cutoff), never
  // at the observation instant — see `ThreadAccessWire.endedAt`.
  const endedAt = access.endedAt && access.visibleThrough ? access.visibleThrough.toISOString() : null;
  return {
    state: "ended",
    reason: access.reason,
    endedAt,
    visibleThrough: access.visibleThrough ? access.visibleThrough.toISOString() : null,
    historyWithheld: access.visibleThrough === null,
  };
}

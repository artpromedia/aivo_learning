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
 * rather than keying on tenant equality; it runs inside the thread's tenant
 * context with the caller as `app.user_id`, which is what the learners RLS
 * policies key on when the service runs as `app_runtime`.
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
 *   ended       the relationship ended. The seat's `access_ended_at`,
 *               `access_ended_reason` and `visibility_cutoff_at` are written
 *               ONCE (a database trigger refuses any later change) and every
 *               read is bounded by that cutoff for good. A cutoff the ledger
 *               cannot vouch for is null, and the history is WITHHELD.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { messageThreadParticipants, withTenantContext } from "@aivo/db";
import { getRealtimeBus, subjects } from "../realtime/bus.js";
import {
  messagingActionAllowed,
  resolveMessagingAuthority,
  type AccessEndedReason,
  type MessagingAuthority,
  type MessagingRelationship,
} from "./messaging-authority.js";

export type { AccessEndedReason, MessagingAuthority, MessagingRelationship };
export { messagingActionAllowed, resolveMessagingAuthority };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      state: "ended";
      reason: AccessEndedReason;
      /** When the end was recorded on the seat. */
      endedAt: Date;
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
  accessEndedReason: AccessEndedReason | null;
  visibilityCutoffAt: Date | null;
}

export interface ThreadRef {
  id: string;
  tenantId: string;
  learnerId: string | null;
}

/**
 * Per-request memo so a list of twenty threads about one learner resolves
 * that learner's policy once. Keyed by learner + user.
 */
export type AuthorityCache = Map<string, MessagingAuthority>;
export const newAuthorityCache = (): AuthorityCache => new Map();

/**
 * Run `fn` inside the thread's tenant context with `userId` as the acting
 * user (see the module note). `userId` is threaded only when it is a UUID —
 * a service principal's `sub` is not one, and the context helper refuses it.
 */
export function inThreadContext<T>(
  db: any,
  tenantId: string,
  userId: string,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  return withTenantContext(db, tenantId, fn, UUID_RE.test(userId) ? { userId } : {});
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
  const verdict = opts.tx ? await run(opts.tx) : await inThreadContext(db, thread.tenantId, userId, run);
  opts.cache?.set(key, verdict);
  return verdict;
}

/**
 * Record the end of a seat's authority — once. Returns the seat as stored,
 * which is authoritative even when a concurrent request recorded it first
 * (the WHERE guard and the trigger make the first writer win). Publishes the
 * cross-replica access event so every open stream for the member terminates.
 */
export async function recordAccessEnd(
  conn: any,
  seat: ParticipantSeat,
  reason: AccessEndedReason,
  visibleThrough: Date | null,
  now: Date,
): Promise<{ seat: ParticipantSeat; recorded: boolean }> {
  const endedAt = now;
  const cutoff = visibleThrough && visibleThrough.getTime() > endedAt.getTime() ? endedAt : visibleThrough;
  const updated: ParticipantSeat[] = await conn
    .update(messageThreadParticipants)
    .set({ accessEndedAt: endedAt, accessEndedReason: reason, visibilityCutoffAt: cutoff })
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
  if (verdict.learnerMissing) {
    // A thread about a learner that no longer exists: fail closed for every
    // member, but do not freeze seats on the strength of a missing row.
    return { state: "ended", reason: "access_absent", endedAt: now, visibleThrough: null, recorded: false };
  }
  // On the send path the seat freezes on the SAME transaction as the message
  // insert, so a co-member's end and the message it precedes commit together.
  const { seat: stored, recorded } = await recordAccessEnd(opts.tx ?? db, seat, verdict.reason, verdict.endedAt, now);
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
  return access.reason;
}

/** The `access` object every thread-scoped response carries (see schemas.ts). */
export interface ThreadAccessWire {
  state: "current" | "suspended" | "ended";
  reason: AccessEndedReason | "access_suspended" | null;
  endedAt: string | null;
  visibleThrough: string | null;
  historyWithheld: boolean;
}

export function accessWire(access: ThreadAccess): ThreadAccessWire {
  if (access.state === "current") {
    return { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false };
  }
  if (access.state === "suspended") {
    return {
      state: "suspended",
      reason: "access_suspended",
      endedAt: null,
      visibleThrough: access.visibleThrough ? access.visibleThrough.toISOString() : null,
      historyWithheld: access.visibleThrough === null,
    };
  }
  return {
    state: "ended",
    reason: access.reason,
    endedAt: access.endedAt.toISOString(),
    visibleThrough: access.visibleThrough ? access.visibleThrough.toISOString() : null,
    historyWithheld: access.visibleThrough === null,
  };
}

/**
 * Threaded messaging — the unified inbox backend for the `/messages` surface.
 *
 *   GET  /api/comms/threads                         → my threads + unread
 *   POST /api/comms/threads                         → start a thread
 *   GET  /api/comms/threads/:threadId/messages      → messages in a thread
 *   POST /api/comms/threads/:threadId/messages      → send a message
 *   POST /api/comms/threads/:threadId/read          → mark read
 *
 * All endpoints are JWT-authenticated, tenant-scoped, and participant-checked
 * (you only ever see threads you belong to). The `x-aivo-active-role` header
 * is enforced as a hint, never a grant (ADR 0020).
 *
 * Authority over a learner-scoped thread is CURRENT authority (C02): every
 * route resolves the caller's relationship with the thread's learner through
 * the canonical policy (`lib/messaging-authority.ts`) — expiry, tombstone
 * precedence and the allowed action included — not membership or ACCEPTED
 * status alone. A member whose authority ended keeps the history they were
 * part of, bounded by an IMMUTABLE visibility cutoff recorded once on their
 * seat (`lib/recipients.ts`): nothing created after it — no body, preview,
 * unread count or member change — is ever returned to them, by any route.
 *
 * A refusal names a reason the server can prove (D03 §1 / A03-A04 / C02):
 *   403 { error: "not_participant" }           the caller is not a member
 *   403 { error: "access_revoked", access }    a member whose relationship with
 *                                              the learner was ended by a person
 *   403 { error: "access_expired", access }    …ran out
 *   403 { error: "access_absent", access }     …no longer exists at all (an
 *                                              absence is not called a revocation,
 *                                              and is never recorded as an end)
 *   403 { error: "access_suspended", access }  …is paused
 *   403 { error: "access_pending", access }    …is an unanswered invitation
 *   403 { error: "messaging_not_permitted" }   a current member whose seat
 *                                              carries no messaging action
 * Reads answer 200 with the cutoff-bound history and the same `access` object,
 * so a client can render the read-only state without a refused send.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, desc, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import { caseloadAssignments, idempotencyKeys, learnerAccessGrants, learnerCaregivers, learnerParents,
  learners, learnerTeachers, learnerTherapists, messageThreads, messageThreadParticipants, messages, users } from "@aivo/db";
import { createHash } from "node:crypto";
import {
  verifyJWT,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import { getRealtimeBus, subjects } from "../realtime/bus.js";
import { emitCommsAudit } from "../lib/audit.js";
import {
  accessWire,
  inPolicyContext,
  inThreadContext,
  isTenantContextId,
  messagingActionAllowed,
  newAuthorityCache,
  resolveMessagingAuthority,
  resolveThreadAccess,
  seatColumns,
  sendRefusalReason,
  viewBoundary,
  visibleThrough,
  type AuthorityCache,
  type MessagingAuthority,
  type MessagingRelationship,
  type ParticipantSeat,
  type ThreadAccess,
  type ThreadRef,
} from "../lib/recipients.js";
import {
  listThreadsSchema,
  parentRecipientsSchema,
  startParentThreadSchema,
  createThreadSchema,
  listThreadMessagesSchema,
  sendThreadMessageSchema,
  markThreadReadSchema,
} from "./schemas.js";
import { commsRouteLog } from "../lib/route-log.js";

/**
 * C02 — `messages.created_at` is the send/revocation/delivery boundary, so a
 * message is stamped at the instant it is INSERTED (`clock_timestamp()`),
 * after every lock the writing transaction waited on — not at the
 * transaction's BEGIN, which is what the column's `DEFAULT now()`
 * (`transaction_timestamp()`) would record. A send that opened its
 * transaction, then waited on a relationship row while a revocation
 * committed and another request froze the revoked member's seat at the
 * ledger's stamp, would otherwise land a message OLDER than that cutoff:
 * committed after the end, yet inside the frozen history for good.
 */
const MESSAGE_STAMP = sql`clock_timestamp()`;

/**
 * One member of a thread as the list/read routes return it. `displayName` is
 * `users.name` and `role` is `users.role`, both resolved inside the thread's
 * tenant; a member whose user row is outside it resolves to null rather than
 * to an invented name. `self` marks the caller (JWT `sub`), like `mine` on a
 * message, so a client can list "the others" without knowing its own id.
 * `accessState` / `accessEndedAt` / `accessEndedReason` are the member's
 * FROZEN seat as stored (C02) — "ended" once the service recorded that their
 * authority over the learner ended, with the proved reason — presented AS IT
 * STOOD at the reader's own view boundary when the reader's access is not
 * current (a co-member's end recorded after that instant is metadata created
 * after the reader's authority ended, and reads as "current").
 * `accessEndedAt` is when the member's AUTHORITY ended (their immutable
 * cutoff; null when no trustworthy one exists), never the instant the
 * service recorded it — for the reader's own seat that instant is whichever
 * request observed the end first, and a co-member's send would disclose when
 * a post-cutoff message landed.
 * No email or phone is part of this shape.
 */
interface ThreadParticipant {
  id: string;
  displayName: string | null;
  role: string | null;
  self: boolean;
  accessState: "current" | "ended";
  accessEndedAt: string | null;
  accessEndedReason: string | null;
}

interface ThreadRow extends ThreadRef {
  subject: string;
  createdAt: Date;
  lastMessageAt: Date;
}

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.code(401).send({ error: "Unauthorized" });
  }
  let user;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.code(401).send({ error: "Invalid token" });
  }
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER]);
  if (!activeRole.ok) {
    commsRouteLog.logger.warn(
      {
        event: ACTIVE_ROLE_SPOOFING_EVENT,
        userId: user.sub,
        tenantId: user.tenantId,
        requested: activeRole.requested,
        granted: activeRole.granted,
      },
      "rejected x-aivo-active-role header (token does not grant the requested role)",
    );
    return reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
  }
  (req as any).user = user;
}

export function registerMessageRoutes(app: FastifyInstance, db: any): void {
  async function mySeat(threadId: string, userId: string): Promise<ParticipantSeat | null> {
    const [p] = await db
      .select(seatColumns())
      .from(messageThreadParticipants)
      .where(
        and(
          eq(messageThreadParticipants.threadId, threadId),
          eq(messageThreadParticipants.userId, userId),
        ),
      )
      .limit(1);
    return p ?? null;
  }

  async function threadRow(threadId: string): Promise<ThreadRow | null> {
    const [t] = await db
      .select({
        id: messageThreads.id,
        tenantId: messageThreads.tenantId,
        learnerId: messageThreads.learnerId,
        learnerTenantId: messageThreads.learnerTenantId,
        subject: messageThreads.subject,
        createdAt: messageThreads.createdAt,
        lastMessageAt: messageThreads.lastMessageAt,
      })
      .from(messageThreads)
      .where(eq(messageThreads.id, threadId))
      .limit(1);
    return t ? { ...t, learnerId: t.learnerId ?? null, learnerTenantId: t.learnerTenantId ?? null } : null;
  }

  async function seatsOf(threadIds: string[]): Promise<ParticipantSeat[]> {
    if (threadIds.length === 0) return [];
    return db
      .select(seatColumns())
      .from(messageThreadParticipants)
      .where(inArray(messageThreadParticipants.threadId, threadIds));
  }

  /**
   * The members of each thread with their names (see `ThreadParticipant`).
   * Every route that returns this is membership-gated first: a member may see
   * who else is in the thread, and nobody else can read the thread at all.
   * Names come from `users` scoped to `tenantId` — the thread's tenant, which
   * the list route already equates with the caller's. Membership is fixed at
   * creation, so what a frozen member sees here is what they saw then, plus
   * the seat ends recorded UP TO their own view boundary (`boundaries`, per
   * thread: `undefined` = unbounded, `null` = everything withheld, a Date =
   * ends recorded at or before it). A co-member's end recorded after the
   * reader's boundary is not disclosed — the seat reads as "current", the
   * way it stood when the reader's view stopped.
   */
  async function participantsByThread(
    threadIds: string[],
    tenantId: string,
    callerId: string,
    boundaries: Map<string, Date | null | undefined>,
    seats?: ParticipantSeat[],
  ): Promise<Map<string, ThreadParticipant[]>> {
    const out = new Map<string, ThreadParticipant[]>();
    if (threadIds.length === 0) return out;
    const rows = seats ?? (await seatsOf(threadIds));
    const userIds: string[] = Array.from(new Set(rows.map((r) => r.userId)));
    // Names resolve inside the thread's tenant context (the `users` RLS
    // policy keys on it when the service runs as `app_runtime`).
    const people: Array<{ id: string; name: string | null; role: string | null }> =
      userIds.length === 0
        ? []
        : await inThreadContext(db, tenantId, callerId, (tx) =>
            tx
              .select({ id: users.id, name: users.name, role: users.role })
              .from(users)
              .where(and(inArray(users.id, userIds), eq(users.tenantId, tenantId))),
          );
    const byId = new Map<string, { name: string | null; role: string | null }>(
      people.map((p: any) => [p.id, { name: p.name ?? null, role: p.role ?? null }]),
    );
    for (const r of rows) {
      const person = byId.get(r.userId);
      const list = out.get(r.threadId) ?? [];
      const boundary = boundaries.get(r.threadId);
      const disclosed =
        r.accessEndedAt != null &&
        (r.userId === callerId ||
          boundary === undefined ||
          (boundary !== null && r.accessEndedAt.getTime() <= boundary.getTime()));
      list.push({
        id: r.userId,
        displayName: person?.name ?? null,
        role: person?.role ?? null,
        self: r.userId === callerId,
        accessState: disclosed ? "ended" : "current",
        // The authority end (the cutoff), never the observation instant.
        accessEndedAt: disclosed && r.visibilityCutoffAt ? r.visibilityCutoffAt.toISOString() : null,
        accessEndedReason: disclosed ? (r.accessEndedReason ?? "access_absent") : null,
      });
      out.set(r.threadId, list);
    }
    return out;
  }

  /** The durable trace of a seat freezing — written by whichever request observed it. */
  async function auditAccessEnd(req: FastifyRequest, thread: ThreadRef, seat: ParticipantSeat, access: ThreadAccess) {
    if (access.state !== "ended" || !access.recorded) return;
    await emitCommsAudit({
      db,
      request: req,
      eventType: "MESSAGE_ACCESS_ENDED",
      tenantId: thread.tenantId,
      userId: seat.userId,
      learnerId: thread.learnerId,
      resourceId: seat.id,
      details: {
        threadId: thread.id,
        reason: access.reason,
        visibleThrough: access.visibleThrough ? access.visibleThrough.toISOString() : null,
        historyWithheld: access.visibleThrough === null,
        observedBy: (req as any).user?.sub ?? null,
      },
    });
  }

  /**
   * The relationships of the thread's OTHER current members — what the
   * caller's messaging action is checked against. Seats whose authority has
   * ended are frozen on the way (so a revoked co-member's streams end before
   * the next message lands) and excluded. On the send path (`tx` + `lock`)
   * the co-members' relationship rows are SHARE-locked too, so a co-member's
   * revocation that is in flight commits strictly before this send — which
   * then sees the tombstone and freezes their seat below the message — or
   * strictly after it.
   */
  async function currentCounterparts(
    req: FastifyRequest,
    thread: ThreadRef,
    callerId: string,
    opts: { cache?: AuthorityCache; tx?: any; lock?: boolean } = {},
  ): Promise<MessagingRelationship[]> {
    const out: MessagingRelationship[] = [];
    if (!thread.learnerId) return out;
    const seats = (await seatsOf([thread.id])).filter((s) => s.userId !== callerId);
    for (const seat of seats) {
      const access = await resolveThreadAccess(db, thread, seat, opts);
      await auditAccessEnd(req, thread, seat, access);
      if (access.state === "current" && access.authority) out.push(...access.authority.relationships);
    }
    return out;
  }

  // --- list my threads ---------------------------------------------------
  /**
   * The caller's threads, newest first.
   *
   * GL-F07: `?learnerId=` narrows to the threads about ONE learner. Without
   * it, callers that needed "the thread for this learner" took
   * `threads[0]` — the most recently active thread, whoever it was about —
   * and then reported success naming the learner they had selected. The
   * filter is applied SERVER-side so the answer cannot depend on client
   * ordering.
   *
   * C02: every row is bounded by the caller's access to that thread. An
   * ended seat's preview, unread count and `lastMessageAt` come from the
   * messages at or before its cutoff only; a withheld seat shows none — and
   * the ORDER of the list follows the bounded `lastMessageAt` the response
   * carries, never the thread's real `last_message_at`: a thread's position
   * must not tell a former member that it saw activity after their cutoff.
   */
  app.get("/api/comms/threads", { schema: listThreadsSchema, preHandler: requireAuth }, async (req) => {
    const user = (req as any).user;
    const learnerFilter = (req.query as { learnerId?: string } | undefined)?.learnerId ?? null;
    const myParts: Array<ParticipantSeat & { lastReadAt: Date | null }> = await db
      .select({ ...seatColumns(), lastReadAt: messageThreadParticipants.lastReadAt })
      .from(messageThreadParticipants)
      .where(eq(messageThreadParticipants.userId, user.sub));
    const threadIds = myParts.map((p) => p.threadId);
    if (threadIds.length === 0) return { threads: [] };

    const threadConds = [
      inArray(messageThreads.id, threadIds),
      eq(messageThreads.tenantId, user.tenantId),
    ];
    if (learnerFilter) threadConds.push(eq(messageThreads.learnerId, learnerFilter));
    const threads: ThreadRow[] = await db
      .select()
      .from(messageThreads)
      .where(and(...threadConds))
      .orderBy(desc(messageThreads.lastMessageAt));

    const seatByThread = new Map(myParts.map((p) => [p.threadId, p]));
    const cache = newAuthorityCache();
    const accessByThread = new Map<string, ThreadAccess>();
    const boundaries = new Map<string, Date | null | undefined>();
    for (const th of threads) {
      const seat = seatByThread.get(th.id)!;
      const access = await resolveThreadAccess(db, th, seat, { cache });
      await auditAccessEnd(req, th, seat, access);
      accessByThread.set(th.id, access);
      boundaries.set(th.id, viewBoundary(access));
    }
    // Every thread here is in the caller's tenant (filtered above), so that is
    // the tenant the members' names resolve in.
    const participants = await participantsByThread(
      threads.map((th) => th.id),
      user.tenantId,
      user.sub,
      boundaries,
    );

    const out: Array<{ id: string; lastMessageAt: Date; createdAt: Date; [k: string]: unknown }> = [];
    for (const th of threads) {
      const seat = seatByThread.get(th.id)!;
      const access = accessByThread.get(th.id)!;
      const through = visibleThrough(access);

      let last: { body: string; senderUserId: string; createdAt: Date } | null = null;
      let unread = 0;
      let lastMessageAt: Date = th.lastMessageAt;
      if (through === null) {
        // History withheld: the thread is known to exist (they were a member
        // when it was opened) and nothing more.
        lastMessageAt = th.createdAt;
      } else {
        const window = [eq(messages.threadId, th.id)];
        if (through !== undefined) window.push(lte(messages.createdAt, through));
        [last] = await db
          .select({ body: messages.body, senderUserId: messages.senderUserId, createdAt: messages.createdAt })
          .from(messages)
          .where(and(...window))
          .orderBy(desc(messages.createdAt))
          .limit(1);
        const unreadConds = [...window, ne(messages.senderUserId, user.sub)];
        if (seat.lastReadAt) unreadConds.push(gt(messages.createdAt, seat.lastReadAt));
        const unreadRows = await db.select({ id: messages.id }).from(messages).where(and(...unreadConds));
        unread = unreadRows.length;
        if (through !== undefined) lastMessageAt = last ? last.createdAt : th.createdAt;
      }

      const members = participants.get(th.id) ?? [];
      out.push({
        id: th.id,
        subject: th.subject,
        learnerId: th.learnerId ?? null,
        lastMessageAt,
        createdAt: th.createdAt,
        unread,
        participantUserIds: members.map((m) => m.id),
        participants: members,
        lastMessage: last
          ? { body: last.body, senderUserId: last.senderUserId, createdAt: last.createdAt }
          : null,
        access: accessWire(access),
      });
    }
    // Newest first BY WHAT THE CALLER MAY SEE: the bounded `lastMessageAt`
    // (a withheld thread sorts by its creation), then creation, then id so
    // the order is total and stable.
    out.sort(
      (a, b) =>
        b.lastMessageAt.getTime() - a.lastMessageAt.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    return { threads: out.map(({ createdAt: _createdAt, ...row }) => row) };
  });

  // --- start a thread ----------------------------------------------------
  // A parent can select another adult only after both seats permit messaging
  // about this learner. Use linked users rather than scanning a tenant directory.
  app.get("/api/comms/learners/:learnerId/recipients", { schema: parentRecipientsSchema, preHandler: requireAuth }, async (req, reply) => {
    const actor = (req as any).user;
    const { learnerId } = req.params as { learnerId: string };
    if (!isTenantContextId(actor.sub) || !isTenantContextId(actor.tenantId)) return reply.code(403).send({ error: "guardian_required" });
    const recipients = await inThreadContext(db, actor.tenantId, actor.sub, async (tx) => {
      const guardian = await resolveMessagingAuthority(tx, learnerId, actor.sub);
      if (guardian.state !== "current" || !guardian.relationships.includes("guardian")) return null;
      const candidates = await tx.select({ userId: users.id, name: users.name }).from(users)
        .where(and(eq(users.tenantId, actor.tenantId), ne(users.id, actor.sub), inArray(users.id, sql`(
          select ${learners.parentId} from ${learners} where ${learners.id} = ${learnerId}
          union select ${learnerParents.userId} from ${learnerParents} where ${learnerParents.learnerId} = ${learnerId}
          union select ${learnerAccessGrants.userId} from ${learnerAccessGrants} where ${learnerAccessGrants.learnerId} = ${learnerId}
          union select ${learnerTeachers.teacherUserId} from ${learnerTeachers} where ${learnerTeachers.learnerId} = ${learnerId}
          union select ${learnerTherapists.therapistUserId} from ${learnerTherapists} where ${learnerTherapists.learnerId} = ${learnerId}
          union select ${learnerCaregivers.caregiverUserId} from ${learnerCaregivers} where ${learnerCaregivers.learnerId} = ${learnerId}
          union select ${caseloadAssignments.therapistUserId} from ${caseloadAssignments} where ${caseloadAssignments.learnerId} = ${learnerId}
        )`))).orderBy(asc(users.name), asc(users.id));
      const allowed: Array<{ userId: string; name: string; role: MessagingRelationship }> = [];
      for (const person of candidates) {
        const authority = await resolveMessagingAuthority(tx, learnerId, person.userId);
        if (authority.state !== "current" || !messagingActionAllowed(authority, guardian.relationships)) continue;
        const role = authority.relationships.find((relationship) => relationship !== "self");
        if (role && person.name?.trim()) allowed.push({ userId: person.userId, name: person.name, role });
      }
      return allowed;
    });
    if (!recipients) return reply.code(403).send({ error: "guardian_required" });
    return { recipients };
  });

  async function createThread(req: FastifyRequest, reply: FastifyReply) {
    const user = (req as any).user;
    const body = (req.body as any) || {};
    const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 200) : "";
    const participants: string[] = Array.isArray(body.participantUserIds)
      ? body.participantUserIds.filter((x: unknown) => typeof x === "string")
      : [];
    const firstBody = typeof body.body === "string" ? body.body.trim() : "";
    const parentLearnerId = (req.params as { learnerId?: string }).learnerId;
    const learnerId = parentLearnerId ?? (typeof body.learnerId === "string" ? body.learnerId : null);
    if (!subject || participants.length === 0) {
      return reply.code(400).send({ error: "subject and participantUserIds are required" });
    }

    const members = Array.from(new Set([user.sub, ...participants]));

    /**
     * Thread + participants + first message are written atomically: a partial
     * thread (created but unmembered, or membered without its opening message)
     * can never be observed. For a learner-scoped thread this runs on the
     * SAME transaction as the authority decision (below).
     */
    const insertThread = async (tx: any, learnerTenantId: string | null) => {
      const [t] = await tx
        .insert(messageThreads)
        .values({ tenantId: user.tenantId, subject, createdByUserId: user.sub, learnerId, learnerTenantId })
        .returning();
      await tx
        .insert(messageThreadParticipants)
        .values(members.map((userId) => ({ threadId: t.id, userId })));
      let fm = null;
      if (firstBody) {
        // Stamped at INSERT time (see the send path): after every lock this
        // transaction waited on, never at its BEGIN.
        [fm] = await tx
          .insert(messages)
          .values({ threadId: t.id, senderUserId: user.sub, body: firstBody, createdAt: MESSAGE_STAMP })
          .returning();
        await tx.update(messageThreads).set({ lastMessageAt: fm.createdAt }).where(eq(messageThreads.id, t.id));
        await tx
          .update(messageThreadParticipants)
          .set({ lastReadAt: new Date() })
          .where(
            and(
              eq(messageThreadParticipants.threadId, t.id),
              eq(messageThreadParticipants.userId, user.sub),
            ),
          );
      }
      return { thread: t, firstMessage: fm };
    };

    /**
     * A03 / C02 — ESTABLISH care-team authority before creating the thread. A
     * client-supplied participant/learner list is never trusted:
     *  - a learner-scoped thread requires the CREATOR to hold CURRENT messaging
     *    authority over that learner (relationship live, action allowed
     *    towards every recipient), and every recipient to hold current
     *    authority of their own, resolved server-side from the canonical
     *    policy — an unknown, missing or ended relationship fails closed;
     *  - a learner-less thread restricts recipients to real users in the
     *    creator's tenant (no cross-tenant participant injection).
     * Retained membership on a thread is not authority to add someone new.
     *
     * Creation with an opening message is a send, and shares the send path's
     * boundary: the creator's and every recipient's relationship rows are
     * SHARE-locked in the SAME transaction that inserts the thread, the seats
     * and the opening message, so a revocation that is in flight commits
     * strictly before (the creation is refused, nothing is written) or
     * strictly after (the thread and its opening message precede the end).
     */
    let created: { thread: any; firstMessage: any };
    if (learnerId) {
      // The creator's own tenant and subject must be ids the tenant context
      // accepts: a token that carries anything else has no learner authority
      // (a typed refusal, never a thrown 500).
      if (!isTenantContextId(user.tenantId) || !isTenantContextId(user.sub)) {
        return reply.code(403).send({ error: "not_authorized_for_learner", reason: "access_absent" });
      }
      const recipients = members.filter((id) => id !== user.sub);
      const decision = await inThreadContext(db, user.tenantId, user.sub, async (tx) => {
        const creator = await resolveMessagingAuthority(tx, learnerId, user.sub, { lock: true });
        if (creator.state !== "current") {
          return {
            status: 403,
            body: {
              error: "not_authorized_for_learner",
              reason:
                creator.state === "suspended"
                  ? "access_suspended"
                  : creator.state === "pending"
                    ? "access_pending"
                    : creator.state === "absent"
                      ? "access_absent"
                      : creator.reason,
            },
          };
        }
        if (parentLearnerId) {
          if (!creator.relationships.includes("guardian") || recipients.length !== 1) {
            return { status: 403, body: { error: "guardian_and_adult_recipient_required" } };
          }
          // A recipient must be able to see the created thread in their own inbox.
          const [person] = await tx.select({ id: users.id }).from(users)
            .where(and(eq(users.id, recipients[0]!), eq(users.tenantId, user.tenantId))).limit(1);
          if (!person) return { status: 403, body: { error: "recipient_not_on_care_team" } };
        }
        const authorities = new Map<string, Extract<MessagingAuthority, { state: "current" }>>();
        for (const id of recipients) {
          const r = await resolveMessagingAuthority(tx, learnerId, id, { lock: true });
          if (r.state !== "current" || (parentLearnerId && !r.relationships.some((rel) => rel !== "self"))) {
            return {
              status: 403,
              body: {
                error: "recipient_not_on_care_team",
                detail: "one or more recipients are not on this learner's current care team",
              },
            };
          }
          authorities.set(id, r);
        }
        const relationshipsOf = (ids: string[]) =>
          ids.flatMap((id) => (id === user.sub ? creator : authorities.get(id)!).relationships);
        if (!messagingActionAllowed(creator, relationshipsOf(recipients))) {
          return {
            status: 403,
            body: {
              error: "messaging_not_permitted",
              detail: "your seat on this learner's care team does not permit messaging these recipients",
            },
          };
        }
        for (const id of recipients) {
          const others = members.filter((m) => m !== id);
          if (!messagingActionAllowed(authorities.get(id)!, relationshipsOf(others))) {
            return {
              status: 403,
              body: {
                error: "recipient_messaging_not_permitted",
                detail: "one or more recipients' seats on this learner's care team do not permit messaging",
              },
            };
          }
        }
        // The creator holds current authority, so the learner row is visible
        // in this context (tenant isolation or the collaboration policy).
        const [row] = await tx
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, learnerId))
          .limit(1);
        if (!row) {
          return { status: 403, body: { error: "not_authorized_for_learner", reason: "access_absent" } };
        }
        // The learner's tenant, recorded on the thread so every later
        // authority check runs in that context (0291; see lib/recipients.ts).
        if (parentLearnerId) {
          const operationKey = body.operationKey as string;
          const route = `parent-thread:${user.sub}`;
          const digest = createHash("sha256").update(JSON.stringify([learnerId, recipients, subject, firstBody])).digest("hex");
          // Identical retries serialize after seat validation. Only the receipt id
          // is cached, never the message text. The first write and receipt commit together.
          await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${[user.tenantId, route, operationKey].join("|")}, 0))`);
          const keyWhere = and(eq(idempotencyKeys.tenantId, user.tenantId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, operationKey));
          const [prior] = await tx.select().from(idempotencyKeys).where(keyWhere);
          if (prior && new Date(prior.expiresAt).getTime() > Date.now()) {
            return prior.responseBody?.digest === digest
              ? { status: 201, receipt: { threadId: prior.responseBody.threadId } }
              : { status: 409, body: { error: "idempotency_key_reused" } };
          }
          if (prior) await tx.delete(idempotencyKeys).where(keyWhere);
          const created = await insertThread(tx, row.tenantId as string);
          await tx.insert(idempotencyKeys).values({ tenantId: user.tenantId, route, idempotencyKey: operationKey,
            responseBody: { digest, threadId: created.thread.id }, responseStatus: 201,
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS) });
          return { status: 201, created };
        }
        return { status: 201, created: await insertThread(tx, row.tenantId as string) };
      });
      if (decision.receipt) return reply.code(201).send(decision.receipt);
      if (decision.status !== 201 || !decision.created) {
        return reply.code(decision.status as 403).send(decision.body);
      }
      created = decision.created;
    } else {
      const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(and(inArray(users.id, participants), eq(users.tenantId, user.tenantId)));
      const inTenant = new Set<string>(rows.map((r: any) => r.id));
      const invalid = participants.filter((id) => !inTenant.has(id));
      if (invalid.length > 0) {
        return reply.code(403).send({
          error: "recipient_out_of_tenant",
          detail: "recipients must be members of your organization",
        });
      }
      created = await db.transaction((tx: any) => insertThread(tx, null));
    }
    const { thread, firstMessage } = created;

    await emitCommsAudit({
      db,
      request: req,
      eventType: "MESSAGE_THREAD_CREATED",
      tenantId: user.tenantId ?? null,
      userId: user.sub,
      learnerId,
      resourceId: thread.id,
      details: {
        participantCount: members.length,
        hasFirstMessage: Boolean(firstMessage),
      },
    });
    if (parentLearnerId) return reply.code(201).send({ threadId: thread.id });
    return reply.code(201).send({
      thread: {
        id: thread.id,
        subject: thread.subject,
        learnerId: thread.learnerId ?? null,
        participantUserIds: members,
      },
      message: firstMessage,
    });
  }
  app.post("/api/comms/threads", { schema: createThreadSchema, preHandler: requireAuth }, createThread);
  app.post(
    "/api/comms/learners/:learnerId/threads",
    { schema: startParentThreadSchema, preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      if (!user?.tenantId || !user?.sub) {
        return reply.code(403).send({ error: "not_authorized_for_learner", reason: "access_absent" });
      }
      return createThread(req, reply);
    },
  );

  // --- messages in a thread ---------------------------------------------
  app.get(
    "/api/comms/threads/:threadId/messages",
    { schema: listThreadMessagesSchema, preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      // Membership first: a non-member learns nothing, not even that the
      // thread exists.
      const seat = await mySeat(threadId, user.sub);
      if (!seat) return reply.code(403).send({ error: "not_participant" });
      const thread = await threadRow(threadId);
      if (!thread) return reply.code(404).send({ error: "thread_not_found" });

      // C02: a member whose relationship with the learner has since ended
      // keeps the history they were part of — up to the immutable cutoff.
      const cache = newAuthorityCache();
      const access = await resolveThreadAccess(db, thread, seat, { cache });
      await auditAccessEnd(req, thread, seat, access);
      // Co-members whose authority ended are frozen on the way, so the
      // membership metadata below is truthful.
      await currentCounterparts(req, thread, user.sub, { cache });

      const through = visibleThrough(access);
      let rows: any[] = [];
      if (through !== null) {
        const window = [eq(messages.threadId, threadId)];
        if (through !== undefined) window.push(lte(messages.createdAt, through));
        rows = await db.select().from(messages).where(and(...window)).orderBy(asc(messages.createdAt));
      }
      const participants = await participantsByThread(
        [threadId],
        thread.tenantId,
        user.sub,
        new Map([[threadId, viewBoundary(access)]]),
      );
      const members = participants.get(threadId) ?? [];
      return {
        threadId,
        participantUserIds: members.map((m) => m.id),
        participants: members,
        messages: rows.map((m: any) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          body: m.body,
          createdAt: m.createdAt,
          mine: m.senderUserId === user.sub,
        })),
        access: accessWire(access),
      };
    },
  );

  /**
   * The 201 body of a send. `delivery` (additive, C8) states what the server
   * knows: `status: "sent"` means the message is committed to the thread and
   * every member whose access is current receives it on their next read or
   * stream event; `sentAt` is its commit stamp. Per-recipient read state is
   * not tracked per message, so none is claimed.
   */
  function sentBody(message: { id: string; senderUserId: string; body: string; createdAt: Date | string }) {
    return {
      message: {
        id: message.id,
        senderUserId: message.senderUserId,
        body: message.body,
        createdAt: message.createdAt,
        mine: true,
      },
      delivery: {
        status: "sent" as const,
        sentAt: new Date(message.createdAt).toISOString(),
      },
    };
  }

  // --- send idempotency (C8 Messages offline outbox) ----------------------
  /**
   * An offline outbox re-sends a queued message when it cannot tell whether
   * the first attempt landed. With an `Idempotency-Key` header the send is
   * exactly-once per (tenant, sender, key) for 24 h:
   *   - same key + same thread/body/forLearnerId → the ORIGINAL 201 body is
   *     replayed (`idempotent-replay: true`), no second message;
   *   - same key + anything different → 409 `idempotency_key_reused`, nothing
   *     written;
   *   - a body `operationId`/`requestId` that differs from the header → 400
   *     `idempotency_key_mismatch`.
   * The snapshot row commits in the SAME transaction as the message, so only
   * a committed send replays. Without the header the route behaves as before.
   */
  const SEND_ROUTE = "POST /api/comms/threads/:threadId/messages";
  const IDEMPOTENCY_TTL_MS = 24 * 3_600_000;
  const sendDigest = (facts: { threadId: string; body: string; forLearnerId: string | null }) =>
    createHash("sha256").update(JSON.stringify([facts.threadId, facts.body, facts.forLearnerId])).digest("hex");
  function isIdempotencyRace(err: unknown): boolean {
    let cursor: unknown = err;
    for (let depth = 0; cursor && depth < 5; depth += 1) {
      const e = cursor as { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };
      if (e.code === "23505" && (e.constraint_name ?? e.constraint) === "idempotency_keys_tenant_route_key_uq") return true;
      cursor = e.cause;
    }
    return false;
  }
  async function storedSend(tenantKey: string, route: string, key: string) {
    const [row] = await db
      .select({ body: idempotencyKeys.responseBody, status: idempotencyKeys.responseStatus, expiresAt: idempotencyKeys.expiresAt })
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.tenantId, tenantKey), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, key)))
      .limit(1);
    if (!row || new Date(row.expiresAt).getTime() <= Date.now()) return null;
    return row as { body: { requestDigest?: string; response?: unknown }; status: number };
  }

  // --- send a message ----------------------------------------------------
  app.post(
    "/api/comms/threads/:threadId/messages",
    { schema: sendThreadMessageSchema, preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      const text = typeof (req.body as any)?.body === "string" ? (req.body as any).body.trim() : "";
      if (!text) return reply.code(400).send({ error: "body is required" });

      const rawKey = req.headers["idempotency-key"];
      const idemKey = typeof rawKey === "string" && rawKey.trim() ? rawKey.trim() : null;
      if (idemKey && idemKey.length > 255) {
        return reply.code(400).send({ error: "invalid_idempotency_key", code: "invalid_idempotency_key" });
      }
      if (idemKey) {
        for (const field of ["operationId", "requestId"] as const) {
          const v = (req.body as any)?.[field];
          if (v !== undefined && v !== null && v !== idemKey) {
            return reply.code(400).send({ error: "idempotency_key_mismatch", code: "idempotency_key_mismatch", field });
          }
        }
      }

      const seat = await mySeat(threadId, user.sub);
      if (!seat) return reply.code(403).send({ error: "not_participant" });
      const thread = await threadRow(threadId);
      if (!thread) return reply.code(404).send({ error: "thread_not_found" });

      const forLearnerId =
        typeof (req.body as any)?.forLearnerId === "string"
          ? (req.body as any).forLearnerId
          : null;

      const idemTenant = String(user.tenantId ?? "none");
      const idemRoute = `${SEND_ROUTE}|actor:${user.sub}`;
      const digest = sendDigest({ threadId, body: text, forLearnerId });
      const replayOrConflict = async (): Promise<boolean> => {
        if (!idemKey) return false;
        const stored = await storedSend(idemTenant, idemRoute, idemKey);
        if (!stored) return false;
        if (stored.body?.requestDigest !== digest) {
          reply.code(409).send({
            error: "idempotency_key_reused",
            code: "idempotency_key_reused",
            retryable: false,
            detail: "this Idempotency-Key was already used for a different message; nothing was sent",
          });
          return true;
        }
        reply.header("idempotent-replay", "true");
        reply.code(stored.status as 201).send(stored.body.response);
        return true;
      };
      if (await replayOrConflict()) return reply;

      /**
       * A03/D03 §1/C02 — a member posts about a learner only while their
       * authority over that learner is CURRENT. The refusal names what the
       * member's own relationship rows show (revoked by a person, expired,
       * absent, suspended) so the client can say which — a bare 403 made the
       * inbox describe a revocation as an expiry. Derived server-side;
       * nothing in the request is consulted.
       *
       * The check, the co-members' freeze and the insert share ONE
       * transaction — in the LEARNER's tenant context, so the policy's
       * learner read is visible whichever tenant opened the thread — with
       * SHARE locks on the caller's AND every co-member's relationship rows:
       * a revocation commits strictly before this send (the caller's refuses
       * it; a co-member's freezes their seat with a cutoff strictly below
       * this message's `created_at`, so neither polling nor the stream ever
       * hands it to them) or strictly after (and the message precedes the
       * end, so the frozen seat still shows it). That is the defined
       * boundary between send, revocation and delivery.
       *
       * The message is stamped at INSERT time — `clock_timestamp()`, after
       * every lock above has been granted — never at the transaction's
       * BEGIN (`now()`, the column default). A send that began before a
       * revocation and then WAITED on a lock while the revocation committed
       * and another request (a poll, a heartbeat, an access event) froze
       * the co-member's seat at the ledger's stamp must land its message
       * strictly after that cutoff: it was committed after the end, so it
       * is not part of the frozen history. `created_at` > the revocation's
       * commit ≥ the ledger's stamp ≥ the first writer's cutoff; and this
       * send's own cap (`now() - 1 ms`, lib/recipients.ts) stays strictly
       * below it, since `now()` ≤ `clock_timestamp()`.
       */
      const runSend = () => inPolicyContext(db, thread, user.sub, async (tx) => {
        const access = await resolveThreadAccess(db, thread, seat, { tx, lock: true });
        if (access.state !== "current") {
          return { status: 403 as const, body: { error: sendRefusalReason(access), access: accessWire(access) }, access };
        }
        const counterparts = await currentCounterparts(req, thread, user.sub, { tx, lock: true });
        if (thread.learnerId && access.authority && !messagingActionAllowed(access.authority, counterparts)) {
          return {
            status: 403 as const,
            body: { error: "messaging_not_permitted", access: accessWire(access) },
            access,
          };
        }

        /**
         * GL-F07 — SERVER-VALIDATED DESTINATION.
         *
         * A caller that believes it is messaging about a particular learner
         * sends `forLearnerId`. The thread's own learner must match, or the
         * send is refused. Membership authorization alone is not enough here:
         * a caregiver with several learners is a legitimate member of all
         * their threads, so "you may post here" never established "this is
         * the thread you meant". The UI that reported "cheer sent to <name>"
         * after posting into `threads[0]` was the case this closes.
         */
        if (forLearnerId && (thread.learnerId ?? null) !== forLearnerId) {
          return {
            status: 409 as const,
            body: {
              error: "learner_mismatch",
              detail: "this thread is not about the learner the message was composed for",
              threadLearnerId: thread.learnerId ?? null,
            },
            access,
          };
        }

        const [message] = await tx
          .insert(messages)
          .values({ threadId, senderUserId: user.sub, body: text, createdAt: MESSAGE_STAMP })
          .returning();
        await tx
          .update(messageThreads)
          .set({ lastMessageAt: message.createdAt })
          .where(eq(messageThreads.id, threadId));
        await tx
          .update(messageThreadParticipants)
          .set({ lastReadAt: new Date() })
          .where(
            and(
              eq(messageThreadParticipants.threadId, threadId),
              eq(messageThreadParticipants.userId, user.sub),
            ),
          );
        const responseBody = sentBody(message);
        if (idemKey) {
          const now = new Date();
          await tx
            .delete(idempotencyKeys)
            .where(
              and(
                eq(idempotencyKeys.tenantId, idemTenant),
                eq(idempotencyKeys.route, idemRoute),
                eq(idempotencyKeys.idempotencyKey, idemKey),
                lte(idempotencyKeys.expiresAt, now),
              ),
            );
          await tx.insert(idempotencyKeys).values({
            tenantId: idemTenant,
            route: idemRoute,
            idempotencyKey: idemKey,
            responseBody: { requestDigest: digest, response: JSON.parse(JSON.stringify(responseBody)) },
            responseStatus: 201,
            expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
          });
        }
        return { status: 201 as const, message, access, responseBody };
      });
      let outcome: Awaited<ReturnType<typeof runSend>>;
      try {
        outcome = await runSend();
      } catch (err) {
        // A concurrent twin with the same key committed first: its snapshot
        // is the answer (this transaction, message included, rolled back).
        if (idemKey && isIdempotencyRace(err) && (await replayOrConflict())) return reply;
        throw err;
      }
      await auditAccessEnd(req, thread, seat, outcome.access);
      if (outcome.status !== 201) return reply.code(outcome.status).send(outcome.body);
      const { message } = outcome;

      // Fan-out to every SSE subscriber on this thread (cross-replica via
      // NATS when configured; in-process EventEmitter otherwise). Every
      // subscriber re-checks its own seat before writing the payload, so a
      // member whose authority ended receives nothing. Polling remains the
      // documented fallback for clients that can't hold a stream.
      void (async () => {
        try {
          const bus = await getRealtimeBus();
          await bus.publish(subjects.inboxThread(threadId), {
            type: "message.created",
            threadId,
            message: {
              id: message.id,
              senderUserId: message.senderUserId,
              body: message.body,
              createdAt: message.createdAt,
            },
          });
        } catch {
          /* best-effort; subscribers retry via polling fallback */
        }
      })();
      await emitCommsAudit({
        db,
        request: req,
        eventType: "MESSAGE_SENT",
        tenantId: user.tenantId ?? null,
        userId: user.sub,
        ...(forLearnerId ? { learnerId: forLearnerId } : {}),
        resourceId: message.id,
        details: { threadId, verifiedLearner: Boolean(forLearnerId) },
      });
      return reply.code(201).send(outcome.responseBody);
    },
  );

  // --- mark read ---------------------------------------------------------
  /**
   * C02: an ended seat can only ever have read what its cutoff allows, so the
   * marker never advances past it (and never moves at all while the history
   * is withheld) — an unread count derived from it cannot leak later
   * activity.
   */
  app.post("/api/comms/threads/:threadId/read", { schema: markThreadReadSchema, preHandler: requireAuth }, async (req, reply) => {
    const user = (req as any).user;
    const { threadId } = req.params as { threadId: string };
    const seat = await mySeat(threadId, user.sub);
    if (!seat) return reply.code(403).send({ error: "not_participant" });
    const thread = await threadRow(threadId);
    if (!thread) return reply.code(404).send({ error: "thread_not_found" });
    const access = await resolveThreadAccess(db, thread, seat);
    await auditAccessEnd(req, thread, seat, access);
    const through = visibleThrough(access);
    if (through !== null) {
      const now = new Date();
      const marker = through !== undefined && through.getTime() < now.getTime() ? through : now;
      await db
        .update(messageThreadParticipants)
        .set({ lastReadAt: marker })
        .where(
          and(
            eq(messageThreadParticipants.threadId, threadId),
            eq(messageThreadParticipants.userId, user.sub),
          ),
        );
    }
    return { ok: true, access: accessWire(access) };
  });
}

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
 * A refusal names a reason the server can prove (D03 §1 / A03-A04):
 *   403 { error: "not_participant" }  the caller is not a member of the thread
 *   403 { error: "access_revoked" }   a member whose relationship with the
 *                                     thread's learner was ended by a person
 *   403 { error: "access_expired" }   a member whose relationship expired
 * Only sends are refused for an ended relationship — history stays readable.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, desc, eq, gt, inArray, ne } from "drizzle-orm";
import { messageThreads, messageThreadParticipants, messages } from "@aivo/db";
import {
  verifyJWT,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import { users } from "@aivo/db";
import { getRealtimeBus, subjects } from "../realtime/bus.js";
import { emitCommsAudit } from "../lib/audit.js";
import { allowedThreadParticipants, endedThreadAccessReason } from "../lib/recipients.js";
import {
  listThreadsSchema,
  createThreadSchema,
  listThreadMessagesSchema,
  sendThreadMessageSchema,
  markThreadReadSchema,
} from "./schemas.js";

/**
 * One member of a thread as the list/read routes return it. `displayName` is
 * `users.name` and `role` is `users.role`, both resolved inside the thread's
 * tenant; a member whose user row is outside it resolves to null rather than
 * to an invented name. `self` marks the caller (JWT `sub`), like `mine` on a
 * message, so a client can list "the others" without knowing its own id.
 * No email or phone is part of this shape.
 */
interface ThreadParticipant {
  id: string;
  displayName: string | null;
  role: string | null;
  self: boolean;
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
    req.log?.warn?.(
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
  async function myParticipation(threadId: string, userId: string) {
    const [p] = await db
      .select()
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

  async function participantUserIds(threadId: string): Promise<string[]> {
    const rows = await db
      .select({ userId: messageThreadParticipants.userId })
      .from(messageThreadParticipants)
      .where(eq(messageThreadParticipants.threadId, threadId));
    return rows.map((r: any) => r.userId);
  }

  /**
   * The members of each thread with their names (see `ThreadParticipant`).
   * Every route that returns this is membership-gated first: a member may see
   * who else is in the thread, and nobody else can read the thread at all.
   * Names come from `users` scoped to `tenantId` — the thread's tenant, which
   * the list route already equates with the caller's.
   */
  async function participantsByThread(
    threadIds: string[],
    tenantId: string,
    callerId: string,
  ): Promise<Map<string, ThreadParticipant[]>> {
    const out = new Map<string, ThreadParticipant[]>();
    if (threadIds.length === 0) return out;
    const rows = await db
      .select({ threadId: messageThreadParticipants.threadId, userId: messageThreadParticipants.userId })
      .from(messageThreadParticipants)
      .where(inArray(messageThreadParticipants.threadId, threadIds));
    const userIds: string[] = Array.from(new Set(rows.map((r: any) => r.userId as string)));
    const people =
      userIds.length === 0
        ? []
        : await db
            .select({ id: users.id, name: users.name, role: users.role })
            .from(users)
            .where(and(inArray(users.id, userIds), eq(users.tenantId, tenantId)));
    const byId = new Map<string, { name: string | null; role: string | null }>(
      people.map((p: any) => [p.id, { name: p.name ?? null, role: p.role ?? null }]),
    );
    for (const r of rows) {
      const person = byId.get(r.userId);
      const list = out.get(r.threadId) ?? [];
      list.push({
        id: r.userId,
        displayName: person?.name ?? null,
        role: person?.role ?? null,
        self: r.userId === callerId,
      });
      out.set(r.threadId, list);
    }
    return out;
  }

  /**
   * Whether `userId` — already known to be a member — may still POST to a
   * thread about `learnerId`. Membership was established from the learner's
   * relationships when the thread was created (A03); it is re-checked on every
   * send because those relationships end. The answer is a reason the server
   * can prove from the member's own relationship rows, or null to allow:
   * a member with a live relationship posts; one whose rows show the
   * relationship was ended or expired is refused with that fact; membership
   * whose rows prove nothing (the seat was hard-deleted, or there never was a
   * row) is not refused on the strength of an absence — see
   * `endedThreadAccessReason`.
   */
  async function sendRefusal(learnerId: string | null, userId: string) {
    if (!learnerId) return null;
    const allowed = await allowedThreadParticipants(db, learnerId);
    if (allowed.has(userId)) return null;
    return endedThreadAccessReason(db, learnerId, userId);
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
   */
  app.get("/api/comms/threads", { schema: listThreadsSchema, preHandler: requireAuth }, async (req) => {
    const user = (req as any).user;
    const learnerFilter = (req.query as { learnerId?: string } | undefined)?.learnerId ?? null;
    const myParts = await db
      .select()
      .from(messageThreadParticipants)
      .where(eq(messageThreadParticipants.userId, user.sub));
    const threadIds = myParts.map((p: any) => p.threadId);
    if (threadIds.length === 0) return { threads: [] };

    const threadConds = [
      inArray(messageThreads.id, threadIds),
      eq(messageThreads.tenantId, user.tenantId),
    ];
    if (learnerFilter) threadConds.push(eq(messageThreads.learnerId, learnerFilter));
    const threads = await db
      .select()
      .from(messageThreads)
      .where(and(...threadConds))
      .orderBy(desc(messageThreads.lastMessageAt));

    const lastReadByThread = new Map<string, Date | null>(
      myParts.map((p: any) => [p.threadId, p.lastReadAt ?? null]),
    );
    // Every thread here is in the caller's tenant (filtered above), so that is
    // the tenant the members' names resolve in.
    const participants = await participantsByThread(
      threads.map((th: any) => th.id),
      user.tenantId,
      user.sub,
    );

    const out = [];
    for (const th of threads) {
      const [last] = await db
        .select()
        .from(messages)
        .where(eq(messages.threadId, th.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const lastRead = lastReadByThread.get(th.id) ?? null;
      const unreadConds = [eq(messages.threadId, th.id), ne(messages.senderUserId, user.sub)];
      if (lastRead) unreadConds.push(gt(messages.createdAt, lastRead));
      const unreadRows = await db
        .select({ id: messages.id })
        .from(messages)
        .where(and(...unreadConds));

      out.push({
        id: th.id,
        subject: th.subject,
        learnerId: th.learnerId ?? null,
        lastMessageAt: th.lastMessageAt,
        unread: unreadRows.length,
        participantUserIds: await participantUserIds(th.id),
        participants: participants.get(th.id) ?? [],
        lastMessage: last
          ? { body: last.body, senderUserId: last.senderUserId, createdAt: last.createdAt }
          : null,
      });
    }
    return { threads: out };
  });

  // --- start a thread ----------------------------------------------------
  app.post("/api/comms/threads", { schema: createThreadSchema, preHandler: requireAuth }, async (req, reply) => {
    const user = (req as any).user;
    const body = (req.body as any) || {};
    const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 200) : "";
    const participants: string[] = Array.isArray(body.participantUserIds)
      ? body.participantUserIds.filter((x: unknown) => typeof x === "string")
      : [];
    const firstBody = typeof body.body === "string" ? body.body.trim() : "";
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : null;
    if (!subject || participants.length === 0) {
      return reply.code(400).send({ error: "subject and participantUserIds are required" });
    }

    const members = Array.from(new Set([user.sub, ...participants]));

    /**
     * A03 — ESTABLISH care-team authority before creating the thread. A
     * client-supplied participant/learner list is never trusted:
     *  - a learner-scoped thread requires the CREATOR to be on that learner's
     *    care team, and every recipient to be an allowed contact resolved
     *    server-side from the learner's CURRENT relationships;
     *  - a learner-less thread restricts recipients to real users in the
     *    creator's tenant (no cross-tenant participant injection).
     * Retained membership on a thread is not authority to add someone new.
     */
    if (learnerId) {
      const allowed = await allowedThreadParticipants(db, learnerId);
      if (!allowed.has(user.sub)) {
        return reply.code(403).send({ error: "not_authorized_for_learner" });
      }
      const invalid = members.filter((id) => !allowed.has(id));
      if (invalid.length > 0) {
        return reply.code(403).send({
          error: "recipient_not_on_care_team",
          detail: "one or more recipients are not on this learner's current care team",
        });
      }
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
    }

    // Thread + participants + first message are written atomically: a partial
    // thread (created but unmembered, or membered without its opening message)
    // can never be observed.
    const { thread, firstMessage } = await db.transaction(async (tx: any) => {
      const [t] = await tx
        .insert(messageThreads)
        .values({ tenantId: user.tenantId, subject, createdByUserId: user.sub, learnerId })
        .returning();
      await tx
        .insert(messageThreadParticipants)
        .values(members.map((userId) => ({ threadId: t.id, userId })));
      let fm = null;
      if (firstBody) {
        [fm] = await tx
          .insert(messages)
          .values({ threadId: t.id, senderUserId: user.sub, body: firstBody })
          .returning();
        await tx.update(messageThreads).set({ lastMessageAt: new Date() }).where(eq(messageThreads.id, t.id));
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
    });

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
    return reply.code(201).send({
      thread: {
        id: thread.id,
        subject: thread.subject,
        learnerId: thread.learnerId ?? null,
        participantUserIds: members,
      },
      message: firstMessage,
    });
  });

  // --- messages in a thread ---------------------------------------------
  app.get(
    "/api/comms/threads/:threadId/messages",
    { schema: listThreadMessagesSchema, preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      // Reads are gated on membership alone: a member whose relationship with
      // the learner has since ended keeps the history they were part of.
      if (!(await myParticipation(threadId, user.sub))) {
        return reply.code(403).send({ error: "not_participant" });
      }
      const [thread] = await db
        .select({ tenantId: messageThreads.tenantId })
        .from(messageThreads)
        .where(eq(messageThreads.id, threadId))
        .limit(1);
      if (!thread) return reply.code(404).send({ error: "thread_not_found" });
      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.threadId, threadId))
        .orderBy(asc(messages.createdAt));
      const participants = await participantsByThread([threadId], thread.tenantId, user.sub);
      return {
        threadId,
        participantUserIds: await participantUserIds(threadId),
        participants: participants.get(threadId) ?? [],
        messages: rows.map((m: any) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          body: m.body,
          createdAt: m.createdAt,
          mine: m.senderUserId === user.sub,
        })),
      };
    },
  );

  // --- send a message ----------------------------------------------------
  app.post(
    "/api/comms/threads/:threadId/messages",
    { schema: sendThreadMessageSchema, preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      const text = typeof (req.body as any)?.body === "string" ? (req.body as any).body.trim() : "";
      if (!text) return reply.code(400).send({ error: "body is required" });
      if (!(await myParticipation(threadId, user.sub))) {
        return reply.code(403).send({ error: "not_participant" });
      }
      const [thread] = await db
        .select({ learnerId: messageThreads.learnerId })
        .from(messageThreads)
        .where(eq(messageThreads.id, threadId))
        .limit(1);
      if (!thread) return reply.code(404).send({ error: "thread_not_found" });

      /**
       * A03/D03 §1 — a member posts about a learner only while their
       * relationship with that learner is current. The refusal names what the
       * member's own relationship rows show (revoked by a person, or expired)
       * so the client can say which — a bare 403 made the inbox describe a
       * revocation as an expiry. Derived server-side; nothing in the request
       * is consulted.
       */
      const refusal = await sendRefusal(thread.learnerId ?? null, user.sub);
      if (refusal) return reply.code(403).send({ error: refusal });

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
      const forLearnerId =
        typeof (req.body as any)?.forLearnerId === "string"
          ? (req.body as any).forLearnerId
          : null;
      if (forLearnerId) {
        if ((thread.learnerId ?? null) !== forLearnerId) {
          return reply.code(409).send({
            error: "learner_mismatch",
            detail:
              "this thread is not about the learner the message was composed for",
            threadLearnerId: thread.learnerId ?? null,
          });
        }
      }

      const [message] = await db
        .insert(messages)
        .values({ threadId, senderUserId: user.sub, body: text })
        .returning();
      await db
        .update(messageThreads)
        .set({ lastMessageAt: new Date() })
        .where(eq(messageThreads.id, threadId));
      await db
        .update(messageThreadParticipants)
        .set({ lastReadAt: new Date() })
        .where(
          and(
            eq(messageThreadParticipants.threadId, threadId),
            eq(messageThreadParticipants.userId, user.sub),
          ),
        );
      // Fan-out to every SSE subscriber on this thread (cross-replica via
      // NATS when configured; in-process EventEmitter otherwise). Polling
      // remains the documented fallback for clients that can't hold a stream.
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
      return reply.code(201).send({
        message: {
          id: message.id,
          senderUserId: message.senderUserId,
          body: message.body,
          createdAt: message.createdAt,
          mine: true,
        },
      });
    },
  );

  // --- mark read ---------------------------------------------------------
  app.post("/api/comms/threads/:threadId/read", { schema: markThreadReadSchema, preHandler: requireAuth }, async (req, reply) => {
    const user = (req as any).user;
    const { threadId } = req.params as { threadId: string };
    if (!(await myParticipation(threadId, user.sub))) {
      return reply.code(403).send({ error: "not_participant" });
    }
    await db
      .update(messageThreadParticipants)
      .set({ lastReadAt: new Date() })
      .where(
        and(
          eq(messageThreadParticipants.threadId, threadId),
          eq(messageThreadParticipants.userId, user.sub),
        ),
      );
    return { ok: true };
  });
}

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
import { allowedThreadParticipants } from "../lib/recipients.js";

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
  app.get("/api/comms/threads", { preHandler: requireAuth }, async (req) => {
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
        lastMessage: last
          ? { body: last.body, senderUserId: last.senderUserId, createdAt: last.createdAt }
          : null,
      });
    }
    return { threads: out };
  });

  // --- start a thread ----------------------------------------------------
  app.post("/api/comms/threads", { preHandler: requireAuth }, async (req, reply) => {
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
    { preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      if (!(await myParticipation(threadId, user.sub))) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.threadId, threadId))
        .orderBy(asc(messages.createdAt));
      return {
        threadId,
        participantUserIds: await participantUserIds(threadId),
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
    { preHandler: requireAuth },
    async (req, reply) => {
      const user = (req as any).user;
      const { threadId } = req.params as { threadId: string };
      const text = typeof (req.body as any)?.body === "string" ? (req.body as any).body.trim() : "";
      if (!text) return reply.code(400).send({ error: "body is required" });
      if (!(await myParticipation(threadId, user.sub))) {
        return reply.code(403).send({ error: "Forbidden" });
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
      const forLearnerId =
        typeof (req.body as any)?.forLearnerId === "string"
          ? (req.body as any).forLearnerId
          : null;
      if (forLearnerId) {
        const [thread] = await db
          .select({ learnerId: messageThreads.learnerId })
          .from(messageThreads)
          .where(eq(messageThreads.id, threadId))
          .limit(1);
        if (!thread) return reply.code(404).send({ error: "thread_not_found" });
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
  app.post("/api/comms/threads/:threadId/read", { preHandler: requireAuth }, async (req, reply) => {
    const user = (req as any).user;
    const { threadId } = req.params as { threadId: string };
    if (!(await myParticipation(threadId, user.sub))) {
      return reply.code(403).send({ error: "Forbidden" });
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

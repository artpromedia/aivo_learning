/**
 * GET /api/comms/threads/:threadId/stream — Server-Sent Events for the
 * messaging inbox. The browser opens this once per active thread and gets
 * push-fan-out of every new message landing on the thread, across replicas
 * (via the NATS-backed bus when `NATS_URL` is configured; in-process
 * EventEmitter otherwise).
 *
 * Security mirrors the JSON POST/GET routes on the same thread:
 *   - JWT bearer required
 *   - x-aivo-active-role enforced (ADR 0020, hint never grant)
 *   - participant check against `message_thread_participants`
 *   - CURRENT authority over the thread's learner (C02), resolved through the
 *     same policy the JSON routes use — at subscribe time AND again before
 *     every payload is written and on every heartbeat. A stream authorizes
 *     once and never re-checks was how a revoked member kept receiving full
 *     message bodies; now the entitlement is re-established against the
 *     database on every delivery, so it holds across replicas, across a
 *     queue replay, and across a reconnect (which is refused outright).
 *   - tenant scoping comes for free via the participant check
 *
 * Termination: when the member's seat freezes (this replica observed it, or
 * another replica published `inbox.access.<threadId>`, or the heartbeat
 * re-check found it), the stream writes ONE `access_ended` event carrying the
 * typed reason and the `access` object, then ends. No message body follows.
 *
 * Polling on `/api/comms/threads/:id/messages` remains the documented
 * fallback when the client cannot hold an SSE connection open (corporate
 * proxies, flaky mobile networks) — and is bounded by the same cutoff.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { messageThreadParticipants, messageThreads } from "@aivo/db";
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
  resolveThreadAccess,
  seatColumns,
  sendRefusalReason,
  type ParticipantSeat,
  type ThreadAccess,
  type ThreadRef,
} from "../lib/recipients.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

interface AuthedUser {
  sub: string;
  tenantId: string;
  role: string;
}

export interface InboxStreamOptions {
  /**
   * Heartbeat period. Each beat re-establishes the subscriber's entitlement
   * before pinging, so this is also the longest a revoked member's stream
   * can outlive the revocation when no message and no access event reaches
   * this replica. Default 25s (`COMMS_SSE_HEARTBEAT_MS` overrides).
   */
  heartbeatMs?: number;
}

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<AuthedUser | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Unauthorized" });
    return null;
  }
  let user: AuthedUser;
  try {
    user = (await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE })) as AuthedUser;
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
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
    reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

export function registerInboxStreamRoutes(app: FastifyInstance, db: any, opts: InboxStreamOptions = {}): void {
  const envBeat = Number(process.env.COMMS_SSE_HEARTBEAT_MS);
  const heartbeatMs = opts.heartbeatMs ?? (Number.isFinite(envBeat) && envBeat > 0 ? envBeat : 25_000);

  async function loadSeat(threadId: string, userId: string): Promise<ParticipantSeat | null> {
    const [seat] = await db
      .select(seatColumns())
      .from(messageThreadParticipants)
      .where(
        and(
          eq(messageThreadParticipants.threadId, threadId),
          eq(messageThreadParticipants.userId, userId),
        ),
      )
      .limit(1);
    return seat ?? null;
  }

  async function loadThread(threadId: string): Promise<ThreadRef | null> {
    const [t] = await db
      .select({
        id: messageThreads.id,
        tenantId: messageThreads.tenantId,
        learnerId: messageThreads.learnerId,
        learnerTenantId: messageThreads.learnerTenantId,
      })
      .from(messageThreads)
      .where(eq(messageThreads.id, threadId))
      .limit(1);
    return t ? { ...t, learnerId: t.learnerId ?? null, learnerTenantId: t.learnerTenantId ?? null } : null;
  }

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
        observedBy: seat.userId,
        surface: "sse",
      },
    });
  }

  app.get<{ Params: { threadId: string } }>(
    "/api/comms/threads/:threadId/stream",
    async (req, reply) => {
      const user = await requireAuth(req, reply);
      if (!user) return;
      const { threadId } = req.params;

      // Participant check — only thread members may subscribe. Doubles as
      // tenant scoping because participants are inserted with the thread's
      // tenant on creation.
      const seat = await loadSeat(threadId, user.sub);
      if (!seat) return reply.code(403).send({ error: "not_participant" });
      const thread = await loadThread(threadId);
      if (!thread) return reply.code(404).send({ error: "thread_not_found" });

      // C02 — current authority, not membership alone. A reconnect after the
      // seat froze lands here and is refused with the typed reason.
      const access = await resolveThreadAccess(db, thread, seat);
      await auditAccessEnd(req, thread, seat, access);
      if (access.state !== "current") {
        return reply.code(403).send({ error: sendRefusalReason(access), access: accessWire(access) });
      }

      // Switch to a raw text/event-stream response. Once we touch
      // reply.raw, Fastify steps out of the way.
      reply.raw.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        // Disable proxy buffering (nginx, etc.) so events flush immediately.
        "x-accel-buffering": "no",
      });
      // Initial comment line keeps some intermediaries from buffering.
      reply.raw.write(": ok\n\n");

      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          reply.raw.write(chunk);
        } catch {
          /* connection closed mid-write — cleanup handler below will run */
        }
      };

      // Deliveries, access events and heartbeats are serialized so two
      // re-checks can never interleave and let a payload slip past a freeze.
      let chain: Promise<void> = Promise.resolve();
      const serial = (fn: () => Promise<void>) => {
        chain = chain.then(fn).catch(() => {});
        return chain;
      };

      const bus = await getRealtimeBus();
      let heartbeat: NodeJS.Timeout | null = null;
      let unsubscribeMessages: (() => void) | null = null;
      let unsubscribeAccess: (() => void) | null = null;

      const cleanup = () => {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        try {
          unsubscribeMessages?.();
        } catch {
          /* ignore */
        }
        try {
          unsubscribeAccess?.();
        } catch {
          /* ignore */
        }
        unsubscribeMessages = null;
        unsubscribeAccess = null;
        closed = true;
        try {
          reply.raw.end();
        } catch {
          /* already ended */
        }
      };

      /** End the stream with the one event that says why — never a body. */
      const terminate = (reason: string, wire: ReturnType<typeof accessWire> | null) => {
        if (closed) return;
        write(`event: access_ended\ndata: ${JSON.stringify({ type: "access.ended", threadId, reason, access: wire })}\n\n`);
        cleanup();
      };

      /**
       * Re-establish this subscriber's entitlement against the database.
       * Returns true when a payload may still be written.
       */
      const revalidate = async (): Promise<boolean> => {
        if (closed) return false;
        const fresh = await loadSeat(threadId, user.sub);
        if (!fresh) {
          terminate("not_participant", null);
          return false;
        }
        const now = await resolveThreadAccess(db, thread, fresh);
        await auditAccessEnd(req, thread, fresh, now);
        if (now.state !== "current") {
          terminate(sendRefusalReason(now) ?? "access_absent", accessWire(now));
          return false;
        }
        return true;
      };

      unsubscribeMessages = await bus.subscribe(subjects.inboxThread(threadId), (payload) => {
        void serial(async () => {
          if (!(await revalidate())) return;
          write(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
        });
      });
      unsubscribeAccess = await bus.subscribe(subjects.inboxAccess(threadId), (payload) => {
        const p = payload as { userId?: string } | null;
        if (!p || p.userId !== user.sub) return;
        // Another replica (or this one) froze this seat: confirm against the
        // database — the bus is a prompt, the ledger is the truth.
        void serial(async () => {
          await revalidate();
        });
      });

      // Heartbeat — keeps idle proxies happy, gives the client a signal to
      // detect a half-open socket, AND bounds how long a revoked member's
      // stream can survive without any event reaching this replica.
      heartbeat = setInterval(() => {
        void serial(async () => {
          if (!(await revalidate())) return;
          write(`event: ping\ndata: ${Date.now()}\n\n`);
        });
      }, heartbeatMs);

      req.raw.on("close", cleanup);
      req.raw.on("error", cleanup);
    },
  );
}

/**
 * Subscribers: email / webhook / RSS (Sprint 8).
 *   GET    /api/statuspage/subscribers
 *   POST   /api/statuspage/subscribers            (any admin or self-serve)
 *   DELETE /api/statuspage/subscribers/:id
 *   GET    /api/statuspage/rss                     public RSS feed of incidents
 *
 * Rows live in Postgres via the StatusPageRepository. Subscribing is
 * idempotent on (channel, target, tenant): re-POSTing the same target
 * returns the existing subscriber instead of duplicating it.
 */
import type { FastifyInstance } from "fastify";
import { getStatusRepo, spId } from "../statuspage/repository.js";
import type { Subscriber, SubscriberChannel } from "../statuspage/types.js";
import { requirePlatformAdmin } from "../statuspage/rbac.js";
import { emitStatusAudit } from "../statuspage/audit.js";
import { statusPublicUrl } from "../statuspage/notifier.js";

const CHANNELS: SubscriberChannel[] = ["email", "webhook", "rss"];

function escapeXml(s: string): string {
  return s.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );
}

export function registerSubscriberRoutes(app: FastifyInstance): void {
  const base = "/api/statuspage/subscribers";

  // Subscription targets can contain email addresses and webhook credentials.
  // A status dashboard reads operational counts elsewhere. No approved workforce job
  // needs this bulk contact directory, so do not fetch rows, including for administrators.
  app.get(base, async (_request, reply) =>
    reply.code(403).send({ error: "forbidden", code: "subscriber_directory_restricted" }));

  app.post<{ Body: Partial<Subscriber> }>(base, async (request, reply) => {
    const b = request.body ?? {};
    if (!b.channel || !CHANNELS.includes(b.channel)) {
      return reply.code(400).send({ error: `channel must be one of ${CHANNELS.join(", ")}` });
    }
    if (!b.target) return reply.code(400).send({ error: "target is required" });
    const subscriber = await getStatusRepo().upsertSubscriber({
      id: spId("sub"),
      channel: b.channel,
      target: b.target,
      componentIds: b.componentIds ?? [],
      tenantId: b.tenantId ?? null,
      createdAt: new Date().toISOString(),
    });
    return reply.code(201).send({ subscriber });
  });

  app.delete<{ Params: { id: string } }>(
    `${base}/:id`,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      if (!(await getStatusRepo().deleteSubscriber(request.params.id))) {
        return reply.code(404).send({ error: "Subscriber not found" });
      }
      await emitStatusAudit(request, "STATUS_SUBSCRIBER_REMOVED", request.params.id, {
        op: "delete",
      });
      return { removed: true };
    },
  );

  // Public RSS feed (no auth) of recent incidents.
  app.get("/api/statuspage/rss", async (_request, reply) => {
    const incidents = (await getStatusRepo().listIncidents())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);
    const items = incidents
      .map(
        (i) =>
          `<item><title>${escapeXml(i.title)}</title>` +
          `<description>${escapeXml(i.lifecycle)} — impact ${escapeXml(i.impact)}</description>` +
          `<pubDate>${new Date(i.createdAt).toUTCString()}</pubDate>` +
          `<guid isPermaLink="false">${i.id}</guid></item>`,
      )
      .join("");
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>` +
      `<title>AIVO Status</title><link>${escapeXml(statusPublicUrl())}</link>` +
      `<description>AIVO platform incident feed</description>${items}</channel></rss>`;
    reply.header("content-type", "application/rss+xml; charset=utf-8");
    return xml;
  });
}

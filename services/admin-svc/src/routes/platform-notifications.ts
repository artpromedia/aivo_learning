import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  platformNotificationFeedFor,
  platformNotificationQuerySchema,
  type PlatformNotificationFeed,
  type PlatformNotificationQuery,
} from "@aivo/admin-contracts";
import { controlActor, signCursor, verifyCursor } from "../lib/control-plane.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import {
  actorQuota,
  beforeDeadline,
  eligibleNotices,
  readNoticeSource,
  type NoticeActor,
} from "../lib/notice-scope.js";
import { noticePage, type NoticeDb, type NoticePosition } from "../lib/scoped-notices.js";
import { logAuditEvent } from "./audit.js";

const action = "platform.notifications.read";
const cursorAgeMs = 15 * 60_000;

function parsePosition(token: string, binding: string, now: number): NoticePosition | null {
  let parsed: Record<string, unknown> | null;
  try {
    parsed = verifyCursor(token) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (
    !parsed ||
    parsed.binding !== binding ||
    typeof parsed.snapshot !== "string" ||
    typeof parsed.at !== "string" ||
    typeof parsed.ref !== "string" ||
    !/^(inc|aud)_[\da-f-]{36}$/.test(parsed.ref)
  )
    return null;
  const start = Date.parse(parsed.snapshot),
    at = Date.parse(parsed.at);
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(at) ||
    at > start ||
    start > now ||
    now - start > cursorAgeMs
  )
    return null;
  return { snapshot: parsed.snapshot, after: { at: parsed.at, ref: parsed.ref } };
}

export async function scopedFeed(
  db: NoticeDb,
  actor: NoticeActor,
  query: PlatformNotificationQuery,
  until: number,
  bearer: string,
) {
  const allowed = eligibleNotices(actor);
  const binding = createHash("sha256")
    .update(
      JSON.stringify([
        action,
        actor.sub,
        actor.role,
        actor.permissions && [...actor.permissions].sort(),
        allowed,
        query.filter,
        query.tone,
        query.limit,
        process.env.AIVO_DEPLOYMENT_ENV ?? process.env.NODE_ENV,
        bearer,
      ]),
    )
    .digest("base64url");
  const position = query.cursor
    ? parsePosition(query.cursor, binding, Date.now())
    : { snapshot: new Date().toISOString() };
  if (!position) return null;
  const reads = await Promise.all(
    allowed.map(async (key) => ({
      key,
      result: await readNoticeSource(
        "admin-svc." + key,
        () => noticePage(db, key, actor.sub, query, position),
        (rows) => !rows.length,
        until,
      ),
    })),
  );
  const ordered = reads
    .flatMap(({ result }) => result.data ?? [])
    .sort((a, b) => (a.at === b.at ? (a.ref > b.ref ? -1 : 1) : a.at > b.at ? -1 : 1));
  const page = ordered.slice(0, query.limit);
  const visible = new Set(page.map((row) => row.ref));
  const body: PlatformNotificationFeed = { nextCursor: null };
  for (const { key, result } of reads) {
    const data = result.data?.filter((row) => visible.has(row.ref)) ?? null;
    // A source whose rows fall entirely after the page boundary is not empty.
    if (result.data?.length && !data?.length) continue;
    body[key] = { ...result, data };
  }
  const last = page.at(-1);
  // After a failed source, restart from the first page to avoid skipping
  // any of its newer events. Never issue an incomplete cursor.
  if (last && ordered.length > query.limit && reads.every((r) => r.result.data !== null)) {
    body.nextCursor = signCursor({ binding, snapshot: position.snapshot, at: last.at, ref: last.ref });
  }
  return platformNotificationFeedFor(query, allowed).parse(body);
}

export function registerPlatformNotifications(app: FastifyInstance, db: NoticeDb) {
  const quota = actorQuota(20);
  app.get(
    "/api/admin-svc/platform/notifications",
    { preHandler: requirePlatformPermissionPolicy },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const actor = controlActor(req);
      if (!actor) return reply.code(403).send({ error: "forbidden" });
      if (!req.headers.authorization) return reply.code(401).send({ error: "unauthorized" });
      const until = Date.now() + 800;
      const wait = quota(actor.sub);
      if (wait) return reply.header("Retry-After", String(wait)).code(429).send({ error: "rate_limited" });
      const query = platformNotificationQuerySchema.safeParse(req.query);
      if (!query.success || req.body !== undefined) return reply.code(400).send({ error: "invalid_request" });
      try {
        const body = await scopedFeed(db, actor, query.data, until - 100, req.headers.authorization);
        if (!body) return reply.code(400).send({ error: "invalid_cursor" });
        const sources = eligibleNotices(actor);
        const outcome = sources.some((source) => body[source]?.state === "unavailable")
          ? "partial"
          : "success";
        await beforeDeadline(
          logAuditEvent(db, {
            action,
            actorId: actor.sub,
            actorRole: actor.role,
            actorEmail: "",
            resourceType: "platform_notifications",
            details: {
              requestId: req.id,
              environment: process.env.AIVO_DEPLOYMENT_ENV ?? process.env.NODE_ENV,
              sources,
              outcome,
            },
          }),
          until,
        );
        return body;
      } catch {
        return reply.code(503).send({ error: "read_unavailable" });
      }
    },
  );
}

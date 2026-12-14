import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { Permission } from "@aivo/security";
import {
  platformBadgeQuerySchema,
  platformBadgeResponseFor,
  type PlatformBadgeResponse,
} from "@aivo/admin-contracts";
import { controlActor } from "../lib/control-plane.js";
import {
  actorQuota,
  beforeDeadline,
  eligibleNotices,
  readNoticeSource,
  type NoticeActor,
} from "../lib/notice-scope.js";
import { exactCount, unreadNotices, type NoticeDb } from "../lib/scoped-notices.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { logAuditEvent } from "./audit.js";

type Badge = keyof PlatformBadgeResponse;

export async function workspaceBadges(
  db: NoticeDb,
  actor: NoticeActor,
  until: number,
): Promise<PlatformBadgeResponse> {
  const read: Partial<Record<Badge, () => Promise<number>>> = {};
  if (!actor.has(Permission.PlatformRead)) return {};
  const sources = eligibleNotices(actor);
  const snapshot = new Date().toISOString();
  if (sources.length)
    read.notificationsUnread = async () => {
      // The count is only exact if every allowed source and the personal state
      // join succeeded. Never substitute a partial total for the bell.
      const counts = await Promise.all(sources.map((key) => unreadNotices(db, key, actor.sub, snapshot)));
      return counts.reduce((sum, n) => sum + n, 0);
    };
  if (sources.includes("incidents"))
    read.securityOpen = () =>
      exactCount(
        db,
        sql`
    SELECT count(*)::int AS count FROM security_incidents
    WHERE status NOT IN ('resolved','post_mortem')`,
      );
  if (
    !actor.tenantId &&
    ["PLATFORM_ADMIN", "DEVOPS", "ENGINEERING"].includes(actor.role) &&
    actor.has(Permission.JobsRead)
  ) {
    // The Jobs Failed tab tests freshness.failed (last_status = 'failed')
    // or a case-insensitive 'fail' substring. Each ledger job is unique.
    read.jobsFailed = () =>
      exactCount(
        db,
        sql`
      SELECT count(*)::int AS count FROM daily_job_runs WHERE lower(last_status) LIKE '%fail%'`,
      );
  }
  if (
    ["PLATFORM_ADMIN", "SUPPORT", "CUSTOMER_CARE"].includes(actor.role) &&
    actor.has(Permission.SupportRead)
  ) {
    read.supportEscalated = () =>
      exactCount(
        db,
        sql`
      SELECT count(*)::int AS count FROM support_tickets WHERE status='escalated'
      ${actor.tenantId ? sql`AND tenant_id=${actor.tenantId}::uuid` : sql``}`,
      );
  }
  const keys = Object.keys(read) as Badge[];
  const entries = await Promise.all(
    keys.map(async (key) => {
      const result = await readNoticeSource(
        "admin-svc." + key,
        async () => ({ count: await read[key]!() }),
        (v) => v.count === 0,
        until,
      );
      return [key, result] as const;
    }),
  );
  return platformBadgeResponseFor(keys).parse(Object.fromEntries(entries));
}

export function registerWorkspaceBadges(app: FastifyInstance, db: NoticeDb) {
  const quota = actorQuota(12);
  app.get(
    "/api/admin-svc/platform/workspace-badges",
    { preHandler: requirePlatformPermissionPolicy },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const actor = controlActor(req);
      if (!actor) return reply.code(403).send({ error: "forbidden" });
      const until = Date.now() + 500;
      const wait = quota(actor.sub);
      if (wait) return reply.header("Retry-After", String(wait)).code(429).send({ error: "rate_limited" });
      if (req.body !== undefined || !platformBadgeQuerySchema.safeParse(req.query).success)
        return reply.code(400).send({ error: "invalid_request" });
      try {
        const body = await workspaceBadges(db, actor, until - 100);
        const outcome = Object.values(body).some((value) => value?.state === "unavailable")
          ? "partial"
          : "success";
        await beforeDeadline(
          logAuditEvent(db, {
            action: "platform.workspace_badges.read",
            actorId: actor.sub,
            actorRole: actor.role,
            actorEmail: "",
            resourceType: "platform_workspace_badges",
            details: {
              requestId: req.id,
              environment: process.env.AIVO_DEPLOYMENT_ENV ?? process.env.NODE_ENV,
              sources: Object.keys(body),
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

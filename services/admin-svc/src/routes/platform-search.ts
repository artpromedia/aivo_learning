import type { FastifyInstance } from "fastify";
import type { Database } from "@aivo/db";
import { Permission } from "@aivo/security";
import { platformSearchBodySchema } from "@aivo/admin-contracts";
import { controlActor, controlAssignment, signCursor, verifyCursor } from "../lib/control-plane.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { actorQuota, beforeDeadline } from "../lib/notice-scope.js";
import {
  decodePosition,
  searchBinding,
  searchPage,
  auditedSearch,
  searchScopes,
  type SearchRead,
} from "../lib/platform-search.js";
import { logAuditEvent } from "./audit.js";

// The service bootstrap owns the rollout switch. The reserved GET stays unmounted.
export function registerPlatformSearchRoutes(app: FastifyInstance, db: Database) {
  const quota = actorQuota(30),
    sensitiveQuota = actorQuota(5);
  app.post(
    "/api/staff/v1/search",
    {
      bodyLimit: 16_384,
      preHandler: requirePlatformPermissionPolicy,
      onRequest: async (_request, reply) => {
        reply.header("cache-control", "private, no-store");
      },
    },
    async (req, reply) => {
      const end = Date.now() + 1200;
      const actor = controlActor(req);
      if (!actor) return reply.code(403).send({ error: "forbidden" });
      const body = platformSearchBodySchema.safeParse(req.body);
      const learner = !!body.success && body.data.kinds.includes("learner");
      let assignment: Awaited<ReturnType<typeof controlAssignment>> = null;
      const unavailable = () => reply.code(503).send({ error: "search_unavailable" });
      const audit = (decision: string, outcome: string, refs: string[] = []) =>
        beforeDeadline(
          logAuditEvent(db, {
            action: learner ? "platform.search.learner" : "platform.search.read",
            actorId: actor.sub,
            actorRole: actor.role,
            actorEmail: "",
            resourceType: "platform_search",
            // Only owner-resolved opaque refs. Never log the query, client-supplied
            // case or reason, result labels, cursor, or any sensitive identifier.
            details: {
              requestId: /^[A-Za-z0-9._:-]{1,96}$/.test(req.id) ? req.id : "invalid_request_id",
              assignmentId: assignment?.id ?? null,
              epoch: assignment?.epoch ?? null,
              purpose: "platform.search.read",
              decision,
              outcome,
              refs,
            },
          }),
          end,
        );
      const deny = async (code: number, error: string) => {
        try {
          await audit(error, "failure");
        } catch {
          return unavailable();
        }
        return reply.code(code).send({ error });
      };
      try {
        if (!actor.has(Permission.PlatformRead) || actor.tenantId) return deny(403, "forbidden");
        const retry = Math.max(quota(actor.sub), learner ? sensitiveQuota(actor.sub) : 0);
        if (retry) {
          reply.header("retry-after", retry);
          return deny(429, "rate_limited");
        }
        if (!body.success || req.url.includes("?")) return deny(422, "invalid_request");
        const query = body.data;
        const live = async () => {
          const proof = await beforeDeadline(controlAssignment(req), end - 150);
          if (
            !proof ||
            proof.staffId !== actor.sub ||
            proof.context.principal.staffId !== proof.staffId ||
            proof.context.principal.epoch !== proof.epoch ||
            proof.context.principal.assignmentId !== proof.id
          )
            return null;
          return proof;
        };
        assignment = await live();
        if (!assignment) return deny(503, "search_unconfigured");
        const scopes = searchScopes(actor, assignment.context, query);
        const kinds = Object.keys(scopes) as SearchRead["kind"][];
        // No owner-confirmed, openable destination exists for other kinds.
        if (!kinds.length) return deny(403, "forbidden");
        const binding = searchBinding(actor, assignment.context, query);
        const after = query.cursor ? decodePosition(verifyCursor(query.cursor), binding) : null;
        if (query.cursor && !after) return deny(422, "invalid_cursor");
        const until = Math.min(end - 150, Date.now() + 600);
        const reads = await Promise.all(
          kinds.map(async (kind): Promise<SearchRead> => {
            const rows = await beforeDeadline(
              searchPage(db, kind, scopes[kind]!, query, actor.sub, after),
              until,
            ).catch(() => null);
            return { kind, rows, readAt: new Date().toISOString() };
          }),
        );
        const current = await live();
        if (
          !current ||
          binding !== searchBinding(actor, current.context, query) ||
          JSON.stringify(scopes) !== JSON.stringify(searchScopes(actor, current.context, query))
        )
          return deny(403, "forbidden");
        const result = await auditedSearch(
          query,
          reads,
          (pos) => signCursor({ ...pos, binding, expires: Date.now() + 300_000 }),
          audit,
        );
        if (
          Date.now() >= end ||
          JSON.stringify(scopes) !== JSON.stringify(searchScopes(actor, current.context, query))
        )
          return unavailable();
        return reply.send(result);
      } catch {
        return deny(503, "search_unavailable");
      }
    },
  );
}

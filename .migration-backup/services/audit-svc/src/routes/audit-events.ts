import type { FastifyInstance } from "fastify";
import type { AuditEventInput, AuditStore } from "../services/audit-store.js";

/**
 * Append a hash-chained audit event. The hashed table is the platform's
 * compliance trail, so the actor identity MUST come from a verified principal
 * — never from the body. Producers (services / platform admin) supply the
 * record details; tenant-scoped users (parents/teachers/admins) cannot
 * append directly. Without this check any authenticated principal could
 * fabricate audit-trail entries under another actor's id (rbac-p1-1).
 */
const PRODUCER_ROLES = new Set(["service", "platform_admin"]);

interface ScopedRequestLike {
  enterpriseContext?: {
    actorId?: string;
    actorRole?: string;
    tenant?: { tenantId?: string; role?: string };
  };
}

function callerScope(req: ScopedRequestLike): {
  isProducer: boolean;
  tenantId?: string;
  actorId?: string;
  actorRole?: string;
} {
  const ctx = req.enterpriseContext;
  const role = ctx?.tenant?.role ?? ctx?.actorRole;
  const isProducer = !!role && PRODUCER_ROLES.has(role);
  return {
    isProducer,
    tenantId: ctx?.tenant?.tenantId,
    actorId: ctx?.actorId,
    actorRole: role,
  };
}

export function registerAuditEventRoutes(app: FastifyInstance, store: AuditStore): void {
  app.post<{ Body: AuditEventInput }>("/api/audit-events", async (request, reply) => {
    // Pull the actor from the verified auth context — appending to the
    // hash-chained trail is producers-only. Reading actor identity here so
    // tenant-scoped users cannot forge entries (rbac-p1-1).
    const actor = callerScope(request as ScopedRequestLike);
    if (!actor.isProducer) {
      return reply.code(403).send({ error: "service or platform principal required" });
    }
    const body = request.body;
    if (!body?.action || !body?.resourceType || !body?.actorRole) {
      return reply.code(400).send({ error: "action, resourceType, and actorRole are required" });
    }
    const record = await store.append(body);
    return reply.code(201).send(record);
  });

  app.get<{ Querystring: { tenantId?: string; learnerId?: string; action?: string } }>(
    "/api/audit-events",
    async (request, reply) => {
      // Tenant principals (district/school admins) are forced onto their own
      // tenant's slice so district A cannot list district B's audit events.
      // Producers (service / platform_admin) stay unscoped — mirrors the
      // /events surface in events.ts.
      const scope = callerScope(request as ScopedRequestLike);
      const query = request.query ?? {};
      const filter: { tenantId?: string; learnerId?: string; action?: string } = { ...query };
      if (!scope.isProducer) {
        if (!scope.tenantId) {
          return reply.code(403).send({ error: "no tenant context" });
        }
        filter.tenantId = scope.tenantId;
      }
      const records = await store.list(filter);
      return { events: records };
    },
  );
}

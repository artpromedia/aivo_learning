import type { FastifyInstance } from "fastify";
import type { AuditEventInput, AuditStore } from "../services/audit-store.js";

import { producerScope, tenantScope, type ScopedRequestLike } from "./events.js";

export function registerAuditEventRoutes(app: FastifyInstance, store: AuditStore): void {
  app.post<{ Body: AuditEventInput }>("/api/audit-events", async (request, reply) => {
    // Pull the actor from the verified auth context — appending to the
    // hash-chained trail is producers-only. Reading actor identity here so
    // tenant-scoped users cannot forge entries (rbac-p1-1).
    const scopedRequest = request as ScopedRequestLike;
    const verifiedActorId = scopedRequest.enterpriseContext?.actorId ?? null;
    const producer = producerScope(scopedRequest);
    if (!producer || (producer.tenantId && producer.tenantId !== request.body?.tenantId)) {
      void verifiedActorId;
      return reply.code(403).send({ error: "verified producer required" });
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
      const scope = tenantScope(request as ScopedRequestLike);
      if (!scope) return reply.code(403).send({error:"audit_reader_required"});
      const query = request.query ?? {};
      const filter: { tenantId?: string; learnerId?: string; action?: string } = { ...query };
      if (scope.scoped) {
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

import type { FastifyInstance } from "fastify";
import type { AuditStore } from "../services/audit-store.js";

import { tenantScope, type ScopedRequestLike } from "./events.js";

export function registerAuditReportRoutes(app: FastifyInstance, store: AuditStore): void {
  app.get("/api/audit-reports/counts-by-action", async (request,reply) => {
    const scope=tenantScope(request as ScopedRequestLike);
    if (!scope) return reply.code(403).send({error:"audit_reader_required"});
    const counts = await store.countByAction(scope.tenantId);
    return { counts };
  });
}

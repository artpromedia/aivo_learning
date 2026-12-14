/**
 * Incident updates feed (Sprint 8).
 *   GET  /api/statuspage/updates?incidentId=...    feed (newest first)
 *   POST /api/statuspage/incidents/:id/updates     post a standalone update
 */
import type { FastifyInstance } from "fastify";
import { getStatusRepo } from "../statuspage/repository.js";
import type { IncidentLifecycle } from "../statuspage/types.js";
import { requireIncidentOperator } from "../statuspage/rbac.js";
import { appendUpdate } from "./statuspage-incidents.js";
import { emitStatusAudit } from "../statuspage/audit.js";

export function registerUpdateRoutes(app: FastifyInstance): void {
  app.get<{ Querystring: { incidentId?: string } }>("/api/statuspage/updates", async (request) => {
    const updates = await getStatusRepo().listUpdates(request.query.incidentId);
    updates.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { updates };
  });

  app.post<{ Params: { id: string }; Body: { body?: string; lifecycle?: IncidentLifecycle } }>(
    "/api/statuspage/incidents/:id/updates",
    { preHandler: requireIncidentOperator() },
    async (request, reply) => {
      const repo = getStatusRepo();
      const incident = await repo.getIncident(request.params.id);
      if (!incident) return reply.code(404).send({ error: "Incident not found" });
      const b = request.body ?? {};
      if (!b.body) return reply.code(400).send({ error: "body is required" });
      const update = await appendUpdate(
        incident.id,
        b.lifecycle ?? incident.lifecycle,
        b.body,
        (request as any).actorRole ?? "platform_admin",
      );
      await emitStatusAudit(request, "STATUS_INCIDENT_UPDATED", incident.id, { kind: "note" });
      return reply.code(201).send({ update });
    },
  );
}

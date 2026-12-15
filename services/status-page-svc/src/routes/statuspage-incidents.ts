/**
 * Incident lifecycle management (Sprint 8).
 * Lifecycle: investigating → identified → monitoring → resolved.
 *   GET   /api/statuspage/incidents
 *   GET   /api/statuspage/incidents/:id
 *   POST  /api/statuspage/incidents              (platform only)
 *   PATCH /api/statuspage/incidents/:id          (platform only — lifecycle/postmortem)
 *   POST  /api/statuspage/incidents/:id/escalate (platform only — bump impact/lifecycle)
 *
 * Creating an incident records an opening update; PATCHing the lifecycle
 * appends an update so the feed always mirrors state transitions.
 *
 * Rows live in Postgres via the StatusPageRepository. Incident writes use
 * optimistic locking (concurrent writer on another replica → 409); the
 * component status flips that accompany lifecycle transitions are single
 * conditional UPDATEs.
 */
import type { FastifyInstance } from "fastify";
import { getStatusRepo, OptimisticLockError, spId } from "../statuspage/repository.js";
import type {
  IncidentImpact,
  IncidentLifecycle,
  IncidentUpdate,
  StatusIncident,
} from "../statuspage/types.js";
import { requireIncidentOperator } from "../statuspage/rbac.js";
import { emitStatusAudit } from "../statuspage/audit.js";
import { notifyIncidentCreated, notifyIncidentResolved } from "../statuspage/notifier.js";

const LIFECYCLE: IncidentLifecycle[] = ["investigating", "identified", "monitoring", "resolved"];
const IMPACT_LADDER: IncidentImpact[] = ["none", "minor", "major", "critical"];

export async function appendUpdate(
  incidentId: string,
  lifecycle: IncidentLifecycle,
  body: string,
  author: string,
): Promise<IncidentUpdate> {
  const update: IncidentUpdate = {
    id: spId("upd"),
    incidentId,
    lifecycle,
    body,
    author,
    createdAt: new Date().toISOString(),
  };
  await getStatusRepo().addUpdate(update);
  return update;
}

export function registerStatusIncidentRoutes(app: FastifyInstance): void {
  const base = "/api/statuspage/incidents";

  app.get<{ Querystring: { active?: string } }>(base, async (request) => {
    let incidents = await getStatusRepo().listIncidents();
    if (request.query.active === "true") {
      incidents = incidents.filter((i) => i.lifecycle !== "resolved");
    }
    incidents.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { incidents, total: incidents.length };
  });

  app.get<{ Params: { id: string } }>(`${base}/:id`, async (request, reply) => {
    const repo = getStatusRepo();
    const incident = await repo.getIncident(request.params.id);
    if (!incident) return reply.code(404).send({ error: "Incident not found" });
    const updates = (await repo.listUpdates(incident.id)).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    return { incident, updates };
  });

  app.post<{ Body: Partial<StatusIncident> & { message?: string } }>(
    base,
    { preHandler: requireIncidentOperator() },
    async (request, reply) => {
      const b = request.body ?? {};
      if (!b.title) return reply.code(400).send({ error: "title is required" });
      const repo = getStatusRepo();
      const now = new Date().toISOString();
      const incident: StatusIncident = {
        id: spId("inc"),
        title: b.title,
        lifecycle: "investigating",
        impact: b.impact ?? "minor",
        affectedComponentIds: b.affectedComponentIds ?? [],
        affectedTenants: b.affectedTenants ?? [],
        postmortemUrl: b.postmortemUrl ?? null,
        createdBy: (request as any).actorUserId ?? (request as any).actorRole ?? "platform_admin",
        autoCreated: false,
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
      };
      await repo.createIncident(incident);
      await appendUpdate(
        incident.id,
        "investigating",
        b.message ?? `Investigating: ${incident.title}`,
        incident.createdBy,
      );
      // Flip affected components to a degraded state for the public page
      // (only those currently operational — a conditional row update).
      const degraded = incident.impact === "critical" ? "major_outage" : "degraded_performance";
      for (const cid of incident.affectedComponentIds) {
        await repo.setComponentStatus(cid, degraded, now, { onlyIfStatus: "operational" });
      }
      await emitStatusAudit(request, "STATUS_INCIDENT_DECLARED", incident.id, {
        impact: incident.impact,
        components: incident.affectedComponentIds,
      });
      // Fire-and-forget subscriber emails via comms-svc (skipped when
      // COMMS_SVC_URL is unset; the notifier logs every failure).
      void notifyIncidentCreated(incident);
      return reply.code(201).send({ incident });
    },
  );

  app.patch<{
    Params: { id: string };
    Body: { lifecycle?: IncidentLifecycle; message?: string; postmortemUrl?: string };
  }>(`${base}/:id`, { preHandler: requireIncidentOperator() }, async (request, reply) => {
    const repo = getStatusRepo();
    const current = await repo.getIncidentWithVersion(request.params.id);
    if (!current) return reply.code(404).send({ error: "Incident not found" });
    const incident = current.record;
    const b = request.body ?? {};
    const now = new Date().toISOString();

    let restoreComponents = false;
    if (b.lifecycle && LIFECYCLE.includes(b.lifecycle)) {
      incident.lifecycle = b.lifecycle;
      if (b.lifecycle === "resolved") {
        incident.resolvedAt = now;
        restoreComponents = true;
      }
    }
    if (b.postmortemUrl !== undefined) incident.postmortemUrl = b.postmortemUrl;
    incident.updatedAt = now;

    try {
      await repo.updateIncident(incident.id, current.version, incident);
    } catch (err) {
      if (err instanceof OptimisticLockError) {
        return reply.code(409).send({ error: "CONFLICT", message: err.message });
      }
      throw err;
    }

    // Restore affected components once the incident resolves.
    if (restoreComponents) {
      for (const cid of incident.affectedComponentIds) {
        await repo.setComponentStatus(cid, "operational", now);
      }
    }

    const update = await appendUpdate(
      incident.id,
      incident.lifecycle,
      b.message ?? `Status → ${incident.lifecycle}`,
      (request as any).actorRole ?? "platform_admin",
    );
    await emitStatusAudit(request, "STATUS_INCIDENT_UPDATED", incident.id, {
      lifecycle: incident.lifecycle,
    });
    // Subscribers hear about resolution (fire-and-forget, logged on failure).
    if (restoreComponents) void notifyIncidentResolved(incident);
    return { incident, update };
  });

  // Escalate: bump impact one tier and, if still investigating, advance the
  // lifecycle toward "identified" as the escalation signal. Persisted and
  // audited exactly like a PATCH transition.
  app.post<{ Params: { id: string }; Body?: { message?: string } }>(
    `${base}/:id/escalate`,
    { preHandler: requireIncidentOperator() },
    async (request, reply) => {
      const repo = getStatusRepo();
      const current = await repo.getIncidentWithVersion(request.params.id);
      if (!current) return reply.code(404).send({ error: "Incident not found" });
      const incident = current.record;
      const now = new Date().toISOString();

      const prevImpact = incident.impact;
      const idx = IMPACT_LADDER.indexOf(incident.impact);
      const nextImpact =
        IMPACT_LADDER[Math.min(idx + 1, IMPACT_LADDER.length - 1)] ?? incident.impact;
      incident.impact = nextImpact;

      // Advance an open incident one lifecycle step toward identified, but
      // never regress monitoring/resolved incidents.
      if (incident.lifecycle === "investigating") incident.lifecycle = "identified";

      incident.updatedAt = now;
      try {
        await repo.updateIncident(incident.id, current.version, incident);
      } catch (err) {
        if (err instanceof OptimisticLockError) {
          return reply.code(409).send({ error: "CONFLICT", message: err.message });
        }
        throw err;
      }

      // Reflect the heightened impact on affected components for the public
      // page (skip components already at major_outage).
      const escalated = incident.impact === "critical" ? "major_outage" : "degraded_performance";
      for (const cid of incident.affectedComponentIds) {
        await repo.setComponentStatus(cid, escalated, now, { notIfStatus: "major_outage" });
      }

      await appendUpdate(
        incident.id,
        incident.lifecycle,
        request.body?.message ?? `Escalated: impact ${prevImpact} → ${incident.impact}`,
        (request as any).actorRole ?? "platform_admin",
      );
      await emitStatusAudit(request, "STATUS_INCIDENT_UPDATED", incident.id, {
        escalated: true,
        impact: incident.impact,
        lifecycle: incident.lifecycle,
      });
      return reply.send({ escalated: true });
    },
  );
}

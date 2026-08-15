/**
 * Scheduled maintenance with notification windows (Sprint 8).
 *   GET   /api/statuspage/maintenances
 *   POST  /api/statuspage/maintenances           (platform only)
 *   PATCH /api/statuspage/maintenances/:id        (platform only)
 *
 * Rows live in Postgres via the StatusPageRepository; PATCH uses optimistic
 * locking (a concurrent writer on another replica → 409).
 */
import type { FastifyInstance } from "fastify";
import { getStatusRepo, OptimisticLockError, spId } from "../statuspage/repository.js";
import type { Maintenance, MaintenanceState } from "../statuspage/types.js";
import { requirePlatformAdmin } from "../statuspage/rbac.js";
import { emitStatusAudit } from "../statuspage/audit.js";
import { notifyMaintenanceScheduled } from "../statuspage/notifier.js";

const STATES: MaintenanceState[] = ["scheduled", "in_progress", "completed", "cancelled"];

export function registerMaintenanceRoutes(app: FastifyInstance): void {
  const base = "/api/statuspage/maintenances";

  app.get(base, async () => {
    const maintenances = (await getStatusRepo().listMaintenances()).sort((a, b) =>
      a.scheduledStart.localeCompare(b.scheduledStart),
    );
    return { maintenances };
  });

  app.post<{ Body: Partial<Maintenance> }>(
    base,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      const b = request.body ?? {};
      if (!b.title || !b.scheduledStart || !b.scheduledEnd) {
        return reply.code(400).send({ error: "title, scheduledStart, scheduledEnd are required" });
      }
      const repo = getStatusRepo();
      const maintenance: Maintenance = {
        id: spId("mnt"),
        title: b.title,
        description: b.description ?? "",
        componentIds: b.componentIds ?? [],
        state: "scheduled",
        scheduledStart: b.scheduledStart,
        scheduledEnd: b.scheduledEnd,
        notifyLeadMinutes: b.notifyLeadMinutes ?? 60,
        createdBy: (request as any).actorRole ?? "platform_admin",
        createdAt: new Date().toISOString(),
      };
      await repo.createMaintenance(maintenance);
      await emitStatusAudit(request, "STATUS_MAINTENANCE_SCHEDULED", maintenance.id, {
        start: maintenance.scheduledStart,
      });
      // Fire-and-forget subscriber emails via comms-svc (skipped when
      // COMMS_SVC_URL is unset; the notifier logs every failure).
      void notifyMaintenanceScheduled(maintenance);
      return reply.code(201).send({ maintenance });
    },
  );

  app.patch<{ Params: { id: string }; Body: Partial<Maintenance> }>(
    `${base}/:id`,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      const repo = getStatusRepo();
      const current = await repo.getMaintenanceWithVersion(request.params.id);
      if (!current) return reply.code(404).send({ error: "Maintenance not found" });
      const existing = current.record;
      const b = request.body ?? {};
      const nextState = b.state && STATES.includes(b.state) ? b.state : existing.state;
      const updated: Maintenance = {
        ...existing,
        title: b.title ?? existing.title,
        description: b.description ?? existing.description,
        componentIds: b.componentIds ?? existing.componentIds,
        state: nextState,
        scheduledStart: b.scheduledStart ?? existing.scheduledStart,
        scheduledEnd: b.scheduledEnd ?? existing.scheduledEnd,
        notifyLeadMinutes: b.notifyLeadMinutes ?? existing.notifyLeadMinutes,
      };
      try {
        await repo.updateMaintenance(updated.id, current.version, updated);
      } catch (err) {
        if (err instanceof OptimisticLockError) {
          return reply.code(409).send({ error: "CONFLICT", message: err.message });
        }
        throw err;
      }
      // Reflect in-progress maintenance on its components (conditional row
      // updates — restore only components still under maintenance).
      const now = new Date().toISOString();
      if (nextState === "in_progress") {
        for (const cid of updated.componentIds) {
          await repo.setComponentStatus(cid, "under_maintenance", now);
        }
      } else if (nextState === "completed" || nextState === "cancelled") {
        for (const cid of updated.componentIds) {
          await repo.setComponentStatus(cid, "operational", now, {
            onlyIfStatus: "under_maintenance",
          });
        }
      }
      await emitStatusAudit(request, "STATUS_MAINTENANCE_UPDATED", updated.id, {
        state: nextState,
      });
      return { maintenance: updated };
    },
  );
}

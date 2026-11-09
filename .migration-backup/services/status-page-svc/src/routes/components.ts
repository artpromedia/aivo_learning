/**
 * Component & dependency CRUD (Sprint 8). Platform-admin only for writes.
 *   GET    /api/statuspage/components
 *   POST   /api/statuspage/components
 *   PATCH  /api/statuspage/components/:id
 *   DELETE /api/statuspage/components/:id
 *
 * Rows live in Postgres via the StatusPageRepository; PATCH uses optimistic
 * locking (a concurrent writer on another replica → 409).
 */
import type { FastifyInstance } from "fastify";
import {
  componentsById,
  effectiveComponentStatus,
  getStatusRepo,
  OptimisticLockError,
  spId,
} from "../statuspage/repository.js";
import type { StatusComponent } from "../statuspage/types.js";
import { requirePlatformAdmin } from "../statuspage/rbac.js";
import { emitStatusAudit } from "../statuspage/audit.js";

export function registerComponentRoutes(app: FastifyInstance): void {
  const base = "/api/statuspage/components";

  app.get(base, async () => {
    const repo = getStatusRepo();
    const all = await repo.listComponents();
    const byId = componentsById(all);
    const components = [...all]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({ ...c, effectiveStatus: effectiveComponentStatus(byId, c.id) }));
    return { components };
  });

  app.post<{ Body: Partial<StatusComponent> }>(
    base,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      const b = request.body ?? {};
      if (!b.name) return reply.code(400).send({ error: "name is required" });
      const repo = getStatusRepo();
      const component: StatusComponent = {
        id: spId("comp"),
        name: b.name,
        description: b.description ?? "",
        group: b.group ?? "General",
        status: b.status ?? "operational",
        dependsOn: b.dependsOn ?? [],
        affectedTenants: b.affectedTenants ?? [],
        order: b.order ?? (await repo.countComponents()) + 1,
        updatedAt: new Date().toISOString(),
      };
      await repo.createComponent(component);
      await emitStatusAudit(request, "STATUS_COMPONENT_CHANGED", component.id, { op: "create" });
      return reply.code(201).send({ component });
    },
  );

  app.patch<{ Params: { id: string }; Body: Partial<StatusComponent> }>(
    `${base}/:id`,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      const repo = getStatusRepo();
      const current = await repo.getComponentWithVersion(request.params.id);
      if (!current) return reply.code(404).send({ error: "Component not found" });
      const existing = current.record;
      const b = request.body ?? {};
      const updated: StatusComponent = {
        ...existing,
        name: b.name ?? existing.name,
        description: b.description ?? existing.description,
        group: b.group ?? existing.group,
        status: b.status ?? existing.status,
        dependsOn: b.dependsOn ?? existing.dependsOn,
        affectedTenants: b.affectedTenants ?? existing.affectedTenants,
        order: b.order ?? existing.order,
        updatedAt: new Date().toISOString(),
      };
      try {
        await repo.updateComponent(updated.id, current.version, updated);
      } catch (err) {
        if (err instanceof OptimisticLockError) {
          return reply.code(409).send({ error: "CONFLICT", message: err.message });
        }
        throw err;
      }
      await emitStatusAudit(request, "STATUS_COMPONENT_CHANGED", updated.id, {
        op: "update",
        status: updated.status,
      });
      return { component: updated };
    },
  );

  app.delete<{ Params: { id: string } }>(
    `${base}/:id`,
    { preHandler: requirePlatformAdmin() },
    async (request, reply) => {
      const repo = getStatusRepo();
      if (!(await repo.deleteComponent(request.params.id))) {
        return reply.code(404).send({ error: "Component not found" });
      }
      await emitStatusAudit(request, "STATUS_COMPONENT_CHANGED", request.params.id, {
        op: "delete",
      });
      return { removed: true };
    },
  );
}

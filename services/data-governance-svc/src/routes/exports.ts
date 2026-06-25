import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { emitAuditEvent } from "@aivo/audit-svc";
import { buildParentExport, type ParentExportInput } from "../services/export-builder.js";
import { actorOf, isPlatformAdmin } from "./context.js";

function isUuid(s: string | undefined | null): s is string {
  if (!s) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export function registerExportRoutes(app: FastifyInstance, db?: any): void {
  app.post<{ Body: ParentExportInput }>("/api/exports/parent", async (request, reply) => {
    const body = request.body;
    if (!body?.learnerId) {
      return reply.code(400).send({ error: "learnerId is required" });
    }
    // Authenticated actor required; the audit chain previously hard-coded
    // actorRole='parent' which forged the trail — use the real caller now.
    const actor = actorOf(request);
    if (!actor.actorId || !actor.actorRole) {
      return reply.code(401).send({ error: "authentication required" });
    }
    // Platform admins may export any learner; everyone else must own
    // (parentId) the learner row. Without this any authenticated principal
    // could pull the full parent export of any learner (rbac-p1-5).
    if (!isPlatformAdmin(actor)) {
      if (!db) {
        // Without a db we cannot prove ownership; refuse rather than fail
        // open. The in-memory dev path still rejects so the contract holds.
        return reply.code(403).send({ error: "ownership check unavailable" });
      }
      if (!isUuid(body.learnerId) || !isUuid(actor.actorId)) {
        return reply.code(403).send({ error: "out of scope" });
      }
      const rows = await db
        .select({ id: learners.id })
        .from(learners)
        .where(and(eq(learners.id, body.learnerId), eq(learners.parentId, actor.actorId)))
        .limit(1);
      if (rows.length === 0) {
        return reply.code(403).send({ error: "out of scope" });
      }
    }
    void emitAuditEvent({
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      tenantId: actor.tenantId ?? undefined,
      action: "learner_data_export_requested",
      resourceType: "data_export",
      learnerId: body.learnerId,
    });
    const job = buildParentExport(body);
    void emitAuditEvent({
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      tenantId: actor.tenantId ?? undefined,
      action: "learner_data_export_completed",
      resourceType: "data_export",
      resourceId: job.id,
      learnerId: body.learnerId,
      metadata: { formats: job.formats },
    });
    return reply.send(job);
  });
}

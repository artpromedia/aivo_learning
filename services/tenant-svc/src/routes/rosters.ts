import type { FastifyInstance } from "fastify";
import { createServiceAuditClient } from "@aivo/audit-client";
import {
  createRosterImporterStores,
  importRoster,
  type ImportPayload,
  type RosterImporterStores,
} from "../services/roster-importer.js";
import { importRosterPersistent } from "../persistence.js";
import { enforceTenantPolicy } from "../lib/enforce-tenant-policy.js";
import { decideRosterAccess } from "../services/tenant-policy.js";
import { assertDistrictOwned, callerTenant } from "../lib/district-ownership.js";

const STORES: RosterImporterStores = createRosterImporterStores();
const auditClient = createServiceAuditClient();

function emitRosterAudit(
  request: any,
  action: "tenant.sis_import.started" | "tenant.sis_import.completed",
  entityId: string,
  details: Record<string, unknown>,
): void {
  const caller = callerTenant(request);
  const context = request.enterpriseContext ?? request.user ?? {};
  void auditClient.emit({
    tenant_id: caller.tenantId ?? null,
    actor: {
      id: context.actorId ?? context.sub ?? "",
      role: context.tenant?.role ?? context.role ?? "service",
      ip: String(request.ip ?? ""),
      ua: String(request.headers?.["user-agent"] ?? ""),
    },
    action,
    entity: { type: "sis_import", id: entityId },
    outcome: "success",
    details,
    detailsAllowlist: Object.keys(details),
    request_id: String(request.id ?? request.headers?.["x-request-id"] ?? ""),
  });
}

/**
 * Shared accessor for the in-memory roster stores. Used by the governance
 * (DSAR) routes for subject-scoped erase/export and by tests. tenant-svc has
 * no Drizzle handle, so these in-memory stores are the service's only
 * holder of subject-linked SIS data.
 */
export function getRosterStores(): RosterImporterStores {
  return STORES;
}

export function getRosterStoresForTest(): RosterImporterStores {
  return STORES;
}

export function registerRosterRoutes(app: FastifyInstance, db?: any): void {
  app.post<{ Body: ImportPayload }>("/api/rosters/import", async (request, reply) => {
    // Per-route role authorization (school/district/platform admin or service).
    if (!enforceTenantPolicy(request, reply, decideRosterAccess)) return;
    if (!request.body?.districtId) {
      return reply.code(400).send({ error: "districtId is required" });
    }
    // Per-row tenant scope: the district being rostered is client-supplied, so
    // verify the caller's tenant owns it — otherwise a district_admin could
    // write a roster into another tenant's district.
    if (db) {
      if (!(await assertDistrictOwned(db, request.body.districtId, request, reply, { error: "not_found" })))
        return;
    } else {
      const caller = callerTenant(request);
      if (!caller.crossTenant && caller.tenantId && caller.tenantId !== request.body.districtId) {
        return reply.code(404).send({ error: "not_found" });
      }
    }
    // Sprint 09: emit audit at start AND completion of every import.
    emitRosterAudit(request, "tenant.sis_import.started", request.body.districtId, {
      schools: request.body.schools?.length ?? 0,
      classes: request.body.classes?.length ?? 0,
      enrollments: request.body.enrollments?.length ?? 0,
    });
    const result = db
      ? await importRosterPersistent(db, request.body)
      : importRoster(request.body, STORES);
    emitRosterAudit(request, "tenant.sis_import.completed", result.jobId, {
      schoolsCreated: result.schoolsCreated,
      classesUpserted: result.classesUpserted,
      enrollmentsUpserted: result.enrollmentsUpserted,
      teachersAssigned: result.teachersAssigned,
      studentsAdded: result.studentsAdded,
      warningsCount: result.warnings.length,
      preservedParentOwnedFields: result.preservedParentOwnedFields,
    });
    return reply.send(result);
  });
}

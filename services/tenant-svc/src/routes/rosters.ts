import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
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
    void emitAuditEvent({
      actorRole: "district_admin",
      action: "sis_import_started",
      resourceType: "sis_import",
      resourceId: request.body.districtId,
      metadata: {
        schools: request.body.schools?.length ?? 0,
        classes: request.body.classes?.length ?? 0,
        enrollments: request.body.enrollments?.length ?? 0,
      },
    });
    const result = db
      ? await importRosterPersistent(db, request.body)
      : importRoster(request.body, STORES);
    void emitAuditEvent({
      actorRole: "district_admin",
      action: "sis_import_completed",
      resourceType: "sis_import",
      resourceId: result.jobId,
      metadata: {
        schoolsCreated: result.schoolsCreated,
        classesUpserted: result.classesUpserted,
        enrollmentsUpserted: result.enrollmentsUpserted,
        teachersAssigned: result.teachersAssigned,
        studentsAdded: result.studentsAdded,
        warningsCount: result.warnings.length,
        preservedParentOwnedFields: result.preservedParentOwnedFields,
      },
    });
    return reply.send(result);
  });
}

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { audited } from "@aivo/audit-client";
import { tenantServiceSchools } from "../persistence.js";
import { enforceTenantPolicy } from "../lib/enforce-tenant-policy.js";
import { decideTenantProvisioning, decideTenantRead } from "../services/tenant-policy.js";
import { assertDistrictOwned } from "../lib/district-ownership.js";

interface SchoolRecord {
  id: string;
  districtId: string;
  name: string;
  externalId?: string;
}

const SCHOOLS = new Map<string, SchoolRecord>();

// district_id is a uuid column: feeding a malformed path param into the query
// makes Postgres throw (22P02) and surfaces as a 500. Reject it up front.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clearSchoolsForTest(): void {
  SCHOOLS.clear();
}

export function registerSchoolRoutes(app: FastifyInstance, db?: any): void {
  app.post<{
    Params: { districtId: string };
    Body: { name: string; externalId?: string };
  }>(
    "/api/districts/:districtId/schools",
    {
      ...audited("tenant.school.created", {
        entityType: "school",
        entityId: (req) => (req.body as { name?: string })?.name ?? "",
        detailsAllowlist: ["districtId", "name", "externalId"],
        details: (req) => ({
          districtId: (req.params as { districtId?: string })?.districtId,
          name: (req.body as { name?: string })?.name,
          externalId: (req.body as { externalId?: string })?.externalId,
        }),
      }),
    },
    async (request, reply) => {
      if (!enforceTenantPolicy(request, reply, decideTenantProvisioning)) return;
      if (!request.body?.name) {
        return reply.code(400).send({ error: "name is required" });
      }
      if (db && !UUID_RE.test(request.params.districtId)) {
        return reply.code(400).send({ error: "districtId must be a UUID" });
      }
      // Per-row tenant scope: refuse to create a school in a district the
      // caller's tenant does not own (role gate alone let a district_admin
      // write into another district).
      if (db && !(await assertDistrictOwned(db, request.params.districtId, request, reply)))
        return;
      if (db) {
        const [record] = await db
          .insert(tenantServiceSchools)
          .values({
            districtId: request.params.districtId,
            name: request.body.name,
            externalId: request.body.externalId ?? null,
          })
          .returning();
        return reply.code(201).send(record);
      }
      const record: SchoolRecord = {
        id: randomUUID(),
        districtId: request.params.districtId,
        name: request.body.name,
        externalId: request.body.externalId,
      };
      SCHOOLS.set(record.id, record);
      return reply.code(201).send(record);
    },
  );

  app.get<{ Params: { districtId: string } }>(
    "/api/districts/:districtId/schools",
    async (request, reply) => {
      // Role gate (tenant_read) keeps parents/learners off the topology
      // surface; the per-row tenant scope below stops a district admin from
      // reading another district's roster. Without these the GET twin of
      // POST was an open cross-tenant IDOR.
      if (!enforceTenantPolicy(request, reply, decideTenantRead)) return;
      if (db) {
        // DB path: resolve the district's owning tenant and refuse a
        // cross-tenant read (404, not 403 — don't leak existence).
        if (!(await assertDistrictOwned(db, request.params.districtId, request, reply, { schools: [] })))
          return;
      } else {
        // In-memory dev/test path: the district-is-tenant convention (the
        // path districtId equals the caller's tenantId).
        const ctx = request.enterpriseContext;
        const tenantId = ctx?.tenant?.tenantId ?? null;
        const role = ctx?.actorRole ?? null;
        if (role !== "platform_admin" && role !== "service") {
          if (!tenantId) {
            return reply.code(401).send({ error: "tenantId is required (auth context)" });
          }
          if (tenantId !== request.params.districtId) {
            return reply.code(404).send({ schools: [] });
          }
        }
      }
      const schools = db
        ? await db
            .select()
            .from(tenantServiceSchools)
            .where(eq(tenantServiceSchools.districtId, request.params.districtId))
        : Array.from(SCHOOLS.values()).filter((s) => s.districtId === request.params.districtId);
      return { schools };
    },
  );
}

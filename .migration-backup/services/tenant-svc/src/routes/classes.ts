import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { audited } from "@aivo/audit-client";
import { tenantServiceClasses, tenantServiceSchools } from "../persistence.js";
import { enforceTenantPolicy } from "../lib/enforce-tenant-policy.js";
import { decideTenantProvisioning } from "../services/tenant-policy.js";
import { assertDistrictOwned } from "../lib/district-ownership.js";

interface ClassRecord {
  id: string;
  schoolId: string;
  name: string;
  externalId?: string;
}

const CLASSES = new Map<string, ClassRecord>();

export function clearClassesForTest(): void {
  CLASSES.clear();
}

export function registerClassRoutes(app: FastifyInstance, db?: any): void {
  app.post<{
    Params: { schoolId: string };
    Body: { name: string; externalId?: string };
  }>(
    "/api/schools/:schoolId/classes",
    {
      ...audited("tenant.class.created", {
        entityType: "class",
        entityId: (req) => (req.body as { name?: string })?.name ?? "",
        detailsAllowlist: ["schoolId", "name", "externalId"],
        details: (req) => ({
          schoolId: (req.params as { schoolId?: string })?.schoolId,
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
      if (db) {
        const [school] = await db
          .select({ districtId: tenantServiceSchools.districtId })
          .from(tenantServiceSchools)
          .where(eq(tenantServiceSchools.id, request.params.schoolId))
          .limit(1);
        if (!school) return reply.code(404).send({ error: "school not found" });
        // The school resolves to a district — refuse creation unless the
        // caller's tenant owns that district (cross-tenant class-write gap).
        if (!(await assertDistrictOwned(db, school.districtId, request, reply, { error: "school not found" })))
          return;
        const [record] = await db
          .insert(tenantServiceClasses)
          .values({
            districtId: school.districtId,
            schoolId: request.params.schoolId,
            name: request.body.name,
            externalId: request.body.externalId ?? null,
          })
          .returning();
        return reply.code(201).send(record);
      }
      const record: ClassRecord = {
        id: randomUUID(),
        schoolId: request.params.schoolId,
        name: request.body.name,
        externalId: request.body.externalId,
      };
      CLASSES.set(record.id, record);
      return reply.code(201).send(record);
    },
  );
}

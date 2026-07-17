import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { audited } from "@aivo/audit-client";
import { tenantServiceDistricts } from "../persistence.js";
import { enforceTenantPolicy } from "../lib/enforce-tenant-policy.js";
import { decideTenantProvisioning, decideTenantRead } from "../services/tenant-policy.js";
import { callerTenant } from "../lib/district-ownership.js";

interface DistrictRecord {
  id: string;
  tenantId: string;
  name: string;
  externalId?: string;
}

const DISTRICTS = new Map<string, DistrictRecord>();

export function clearDistrictsForTest(): void {
  DISTRICTS.clear();
}

export function registerDistrictRoutes(app: FastifyInstance, db?: any): void {
  app.post<{ Body: { name: string; externalId?: string } }>(
    "/api/districts",
    {
      ...audited("tenant.district.created", {
        entityType: "district",
        entityId: (req) => (req.body as { name?: string })?.name ?? "",
        detailsAllowlist: ["name", "externalId"],
        details: (req) => ({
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
      // The new district is owned by the caller's tenant. platform_admin may
      // provision on behalf of a tenant supplied in the body; every other
      // role's district is stamped with their own tenant so they cannot
      // provision into someone else's boundary.
      const caller = callerTenant(request);
      const bodyTenantId = (request.body as { tenantId?: string })?.tenantId;
      const ownerTenantId = caller.crossTenant
        ? (bodyTenantId ?? caller.tenantId ?? randomUUID())
        : caller.tenantId;
      if (!ownerTenantId) {
        return reply.code(401).send({ error: "tenantId is required (auth context)" });
      }
      if (db) {
        const [record] = await db
          .insert(tenantServiceDistricts)
          .values({
            tenantId: ownerTenantId,
            name: request.body.name,
            externalId: request.body.externalId ?? null,
          })
          .returning();
        return reply.code(201).send(record);
      }
      const record: DistrictRecord = {
        id: randomUUID(),
        tenantId: ownerTenantId,
        name: request.body.name,
        externalId: request.body.externalId,
      };
      DISTRICTS.set(record.id, record);
      return reply.code(201).send(record);
    },
  );

  app.get("/api/districts", async (request, reply) => {
    // A read must be authorized AND tenant-filtered — previously this returned
    // every district to any authenticated caller (cross-tenant enumeration).
    if (!enforceTenantPolicy(request, reply, decideTenantRead)) return;
    const caller = callerTenant(request);
    if (db) {
      const rows = caller.crossTenant
        ? await db.select().from(tenantServiceDistricts)
        : caller.tenantId
          ? await db
              .select()
              .from(tenantServiceDistricts)
              .where(eq(tenantServiceDistricts.tenantId, caller.tenantId))
          : [];
      return { districts: rows };
    }
    const all = Array.from(DISTRICTS.values());
    return {
      districts: caller.crossTenant ? all : all.filter((d) => d.tenantId === caller.tenantId),
    };
  });
}

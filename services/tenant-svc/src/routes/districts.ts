import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { audited } from "@aivo/audit-client";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { tenantServiceDistricts } from "../persistence.js";
import { enforceTenantPolicy } from "../lib/enforce-tenant-policy.js";
import { decideTenantProvisioning } from "../services/tenant-policy.js";

interface DistrictRecord {
  id: string;
  name: string;
  externalId?: string;
}

const DISTRICTS = new Map<string, DistrictRecord>();

export function clearDistrictsForTest(): void {
  DISTRICTS.clear();
}

export function registerDistrictRoutes(app: FastifyInstance, db?: any): void {
  // districtEnterpriseMode kill-switch: the whole org-hierarchy surface —
  // districts, district-scoped schools, school classes and roster imports —
  // is enterprise functionality; a family-only deployment answers 409
  // feature_disabled for all of it (an explicit envelope, not a bare 404,
  // so "off" is distinguishable from "no such route"). The k8s configmap
  // sets the flag TRUE (districts are GA). Governance + internal reports
  // stay open — they serve DSAR/reporting for every topology.
  app.addHook("onRequest", async (request, reply) => {
    if (
      !request.url.startsWith("/api/districts") &&
      !request.url.startsWith("/api/schools") &&
      !request.url.startsWith("/api/rosters")
    )
      return;
    if (resolveEnterpriseFlags(process.env).districtEnterpriseMode) return;
    return reply
      .code(409)
      .send({ error: "feature_disabled", feature: "districtEnterpriseMode" });
  });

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
      if (db) {
        const [record] = await db
          .insert(tenantServiceDistricts)
          .values({ name: request.body.name, externalId: request.body.externalId ?? null })
          .returning();
        return reply.code(201).send(record);
      }
      const record: DistrictRecord = {
        id: randomUUID(),
        name: request.body.name,
        externalId: request.body.externalId,
      };
      DISTRICTS.set(record.id, record);
      return reply.code(201).send(record);
    },
  );

  app.get("/api/districts", async () => ({
    districts: db ? await db.select().from(tenantServiceDistricts) : Array.from(DISTRICTS.values()),
  }));
}

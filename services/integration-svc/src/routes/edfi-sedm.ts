/**
 * Ed-Fi SEDM 6.1 early-access EXPORT adapter routes
 * (docs/iep-platform/INTEROPERABILITY_PLAN.md). Feature-gated on
 * `edfiSedm61` (default OFF) — a disabled surface answers the service's
 * uniform `409 { error: "feature_disabled", feature }` envelope, same as
 * every other gated route in this service (`lib/feature-gate.ts`).
 */
import type { FastifyInstance } from "fastify";
import { verifyJWT } from "@aivo/security";
import { audited } from "@aivo/audit-client";
import { requireFeature } from "../lib/feature-gate.js";
import { resolveEdFiSedmCapabilities } from "../connectors/edfi_sedm/capabilities.js";
import { runEdFiSedmExport } from "../connectors/edfi_sedm/adapter.js";
import {
  createHttpEdFiSedmSourceClient,
  mintEdFiSedmServiceToken,
} from "../connectors/edfi_sedm/source-client.js";
import { ADAPTER_IDENTITY, EDFI_DATA_STANDARD_VERSION, MAPPING_VERSION } from "../connectors/edfi_sedm/types.js";
import { getEdFiSedmCapabilitiesSchema, postEdFiSedmExportSchema } from "./edfi-sedm-schemas.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

interface ExportBody {
  tenantId: string;
  targets: { learnerId: string; planId: string }[];
  runId?: string;
}

async function requireAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    if (!["PLATFORM_ADMIN", "DISTRICT_ADMIN"].includes(payload.role as string)) {
      return reply.status(403).send({ error: "Admin access required" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export function registerEdFiSedmRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/integrations/edfi-sedm/capabilities",
    { schema: getEdFiSedmCapabilitiesSchema, preHandler: requireFeature("edfiSedm61") },
    async () => {
      return {
        adapterIdentity: ADAPTER_IDENTITY,
        dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
        mappingVersion: MAPPING_VERSION,
        capabilities: resolveEdFiSedmCapabilities(),
      };
    },
  );

  app.post(
    "/api/integrations/edfi-sedm/export",
    {
      schema: postEdFiSedmExportSchema,
      preHandler: [requireFeature("edfiSedm61"), requireAdmin],
      ...audited("integration.edfi_sedm.export_run", {
        entityType: "edfi_sedm_export",
        entityId: (r) => (r.body as ExportBody)?.tenantId ?? "",
        details: (r) => ({
          tenantId: (r.body as ExportBody)?.tenantId,
          targetCount: (r.body as ExportBody)?.targets?.length ?? 0,
        }),
        detailsAllowlist: ["tenantId", "targetCount"],
      }),
    },
    async (request, reply) => {
      const body = request.body as ExportBody;
      const user = (request as any).user;
      // Scope check: a DISTRICT_ADMIN may only export their OWN tenant's
      // data; only PLATFORM_ADMIN may cross tenants (same convention as
      // every other admin-scoped route in this service).
      if (user.role !== "PLATFORM_ADMIN" && user.tenantId !== body.tenantId) {
        return reply.status(403).send({ error: "Cannot export another tenant's Ed-Fi SEDM data" });
      }
      const iepSvcUrl = process.env.IEP_SVC_URL;
      if (!iepSvcUrl) {
        return reply.status(409).send({ error: "IEP_SVC_URL is not configured — the adapter cannot reach its canonical source" });
      }

      const sourceClient = createHttpEdFiSedmSourceClient({
        baseUrl: iepSvcUrl,
        getAuthToken: mintEdFiSedmServiceToken,
      });

      const result = await runEdFiSedmExport({
        tenantId: body.tenantId,
        targets: body.targets,
        runId: body.runId,
        sourceClient,
        receiptDb: db ?? undefined,
        triggeredBy: typeof user?.sub === "string" ? user.sub : undefined,
      });

      return reply.send(result);
    },
  );
}

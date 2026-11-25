import { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { districtSettings, districtActivityLog, appendAudit } from "@aivo/db";
import {
  createTenantFlagResolver,
  isValidFlagKey,
  killSwitchEnvVar,
  resolveEnterpriseFlags,
  ENTERPRISE_FLAG_ENV_VARS,
  readBooleanFromSource,
  type EnterpriseFlagKey,
  type TenantOverrides,
} from "@aivo/feature-flags";
import { isPlatformRole, verifyJWT } from "@aivo/security";
/** Bearer-token guard (same shape as routes/users.ts). */
async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

const passthrough = { type: "object", additionalProperties: true, properties: {} } as const;

export async function registerFeatureFlagRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  async function loadOverrides(tenantId: string): Promise<TenantOverrides> {
    const [settings] = await db
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings)
      .where(eq(districtSettings.tenantId, tenantId))
      .limit(1);
    const raw = (settings?.featureOverrides || {}) as Record<string, unknown>;
    const out: TenantOverrides = {};
    for (const [key, value] of Object.entries(raw)) {
      if (isValidFlagKey(key) && typeof value === "boolean") out[key] = value;
    }
    return out;
  }

  const resolver = createTenantFlagResolver({ loadOverrides });

  app.get(
    "/api/users/me/flags",
    {
      schema: { tags: ["FeatureFlags"], security: [{ bearerAuth: [] }], response: { 200: passthrough } },
      preHandler: authenticate,
    },
    async (req: any) => {
      const tenantId: string | null = req.user?.tenantId ?? null;
      const flags = await resolver.resolveForTenant(tenantId);
      return { tenantId, flags };
    },
  );

  app.get(
    "/api/admin/tenants/:tenantId/flags",
    {
      schema: { tags: ["FeatureFlags"], security: [{ bearerAuth: [] }], response: { 200: passthrough } },
      preHandler: authenticate,
    },
    async (req: any, reply: any) => {
      const { tenantId } = req.params as { tenantId: string };
      // Shared customer read: verified claims must name this tenant. The workforce
      // flag inventory uses the separately scoped operational metadata projection.
      if (isPlatformRole(req.user?.role) || req.user?.imp === true || req.user?.impersonatedBy || req.user?.tenantId !== tenantId) {
        return reply.status(403).send({ error: "Forbidden" });
      }
      const defaults = resolveEnterpriseFlags();
      const overrides = await loadOverrides(tenantId);
      const env = process.env as Record<string, string | undefined>;
      const rows = (Object.keys(ENTERPRISE_FLAG_ENV_VARS) as EnterpriseFlagKey[]).map((key) => {
        const killed = readBooleanFromSource(env, killSwitchEnvVar(key), false);
        const override = overrides[key];
        const effective = killed ? false : typeof override === "boolean" ? override : defaults[key];
        return {
          key,
          envVar: ENTERPRISE_FLAG_ENV_VARS[key],
          default: defaults[key],
          override: typeof override === "boolean" ? override : null,
          killed,
          effective,
        };
      });
      return { tenantId, flags: rows };
    },
  );

  // This legacy toggle has no independent approval bound to the flag, tenant and revision.
  app.patch(
    "/api/admin/tenants/:tenantId/flags/:flagKey",
    { preHandler: authenticate },
    async (req: any, reply: any) => {
      const { tenantId, flagKey } = req.params as { tenantId: string; flagKey: string };
      if (db && req.user?.tenantId && req.user.tenantId === tenantId) {
        await appendAudit(db, "district_activity_log", districtActivityLog, {
          tenantId: req.user.tenantId,
          action: "feature_flag.legacy_override_refused",
          actorId: req.user?.sub ?? "unknown",
          actorName: req.user?.email ?? null,
          onBehalfOfId: null,
          resourceType: "feature_flag",
          resourceId: flagKey,
          details: { code: "governed_workflow_required" },
        }).catch(() => {});
      }
      return reply.code(403).send({ error: "forbidden", code: "governed_workflow_required" });
    },
  );
}

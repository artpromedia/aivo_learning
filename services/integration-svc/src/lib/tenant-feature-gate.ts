import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { districtSettings } from "@aivo/db";
import {
  ENTERPRISE_FLAG_ENV_VARS,
  createTenantFlagResolver,
  isValidFlagKey,
  resolveEnterpriseFlags,
  type EnterpriseFeatureFlags,
  type TenantOverrides,
} from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { gatedFlagValue, type GatedFeature } from "./feature-gate.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

/**
 * Tenant-scoped Classroom Sync gating: kill switch > district override
 * (`district_settings.feature_overrides`) > environment default, via
 * `@aivo/feature-flags`. A pilot district can be switched on (or off) without
 * changing the fleet default. Overrides are cached per tenant for
 * `OVERRIDE_TTL_MS`; env and kill layers are re-read on every request so an
 * engaged kill switch takes effect immediately.
 */
const OVERRIDE_TTL_MS = 30_000;

export interface TenantFeatureGate {
  flagsFor(tenantId: string | null | undefined): Promise<EnterpriseFeatureFlags>;
  /** The district's stored override for `feature`, or null when it follows the env default. */
  overrideFor(tenantId: string | null | undefined, feature: GatedFeature): Promise<boolean | null>;
  enabledFor(tenantId: string | null | undefined, feature: GatedFeature): Promise<boolean>;
  require(feature: GatedFeature): (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  invalidate(tenantId?: string): void;
}

export function createTenantFeatureGate(
  db: any,
  opts: { now?: () => number; env?: Record<string, string | undefined> } = {},
): TenantFeatureGate {
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { overrides: TenantOverrides; at: number }>();

  async function loadOverrides(tenantId: string): Promise<TenantOverrides> {
    const hit = cache.get(tenantId);
    if (hit && now() - hit.at < OVERRIDE_TTL_MS) return hit.overrides;
    const overrides: TenantOverrides = {};
    if (db) {
      const [settings] = await db
        .select({ featureOverrides: districtSettings.featureOverrides })
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tenantId))
        .limit(1);
      const raw = (settings?.featureOverrides || {}) as Record<string, unknown>;
      for (const [key, value] of Object.entries(raw)) {
        if (isValidFlagKey(key) && typeof value === "boolean") overrides[key] = value;
      }
    }
    cache.set(tenantId, { overrides, at: now() });
    return overrides;
  }

  const resolver = createTenantFlagResolver({ loadOverrides, cacheTtlMs: 0, env: opts.env, now });

  async function tenantFromRequest(req: FastifyRequest): Promise<string | null> {
    const auth = req.headers.authorization;
    if (typeof auth !== "string" || !auth.startsWith("Bearer ")) return null;
    try {
      const payload = (await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE })) as { tenantId?: unknown };
      return typeof payload.tenantId === "string" && payload.tenantId ? payload.tenantId : null;
    } catch {
      // The route's own auth rejects the token; the gate only needs a tenant.
      return null;
    }
  }

  const gate: TenantFeatureGate = {
    flagsFor: (tenantId) => resolver.resolveForTenant(tenantId),
    async overrideFor(tenantId, feature) {
      if (!tenantId) return null;
      try {
        const value = (await loadOverrides(tenantId))[feature];
        return typeof value === "boolean" ? value : null;
      } catch {
        return null;
      }
    },
    async enabledFor(tenantId, feature) {
      return gatedFlagValue(await resolver.resolveForTenant(tenantId), feature);
    },
    require(feature) {
      return async (req, reply) => {
        const tenantId = await tenantFromRequest(req);
        if (await gate.enabledFor(tenantId, feature)) return;
        reply.code(409).send({
          error: "feature_disabled",
          feature,
          detail: `Enable ${feature} for this district (district_settings.feature_overrides) or set ${ENTERPRISE_FLAG_ENV_VARS[feature]}=true.`,
        });
      };
    },
    invalidate(tenantId) {
      if (tenantId) cache.delete(tenantId);
      else cache.clear();
    },
  };
  return gate;
}

/** The Classroom Sync flags a job, the capability resolver and the reconcile cron need. */
export interface TenantSyncFlags {
  classroomSync: boolean;
  classroomSyncSubmissions: boolean;
  classroomSyncFocus: boolean;
  classroomSyncNotifications: boolean;
  classroomSyncCalendars: boolean;
}

function projectSyncFlags(flags: EnterpriseFeatureFlags): TenantSyncFlags {
  return {
    classroomSync: flags.classroomSync,
    classroomSyncSubmissions: flags.classroomSyncSubmissions,
    classroomSyncFocus: flags.classroomSyncFocus,
    classroomSyncNotifications: flags.classroomSyncNotifications,
    classroomSyncCalendars: flags.classroomSyncCalendars,
  };
}

/**
 * IX03 / D-29: the EFFECTIVE Classroom Sync flags for one tenant (kill
 * switch > district override > env default) for code that runs outside a
 * request — the job runner, the capability resolver it feeds, and the
 * nightly reconciliation cron. Before this they read the env flag only, so a
 * per-tenant override opened the routes while every job answered
 * "classroomSync feature disabled". Read fresh per call (no override cache):
 * a job is not a hot path, and an operator's override change applies to the
 * very next run. A failing override read falls back to the env layer — never
 * more permissive than env + override, and the kill switch always wins.
 */
export async function resolveTenantSyncFlags(
  db: any,
  tenantId: string | null | undefined,
): Promise<TenantSyncFlags> {
  try {
    return projectSyncFlags(await createTenantFeatureGate(db).flagsFor(tenantId));
  } catch {
    return projectSyncFlags(resolveEnterpriseFlags(process.env as Record<string, string | undefined>));
  }
}

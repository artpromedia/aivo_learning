/**
 * Tenant-effective feature flag resolution for `apps/web` server components
 * and BFF routes.
 *
 * Durability: `apps/web` does not connect directly to identity-svc's Postgres
 * (`@aivo/db` / `drizzle-orm` `district_settings.feature_overrides`). Instead,
 * this resolver delegates to identity-svc's internal cross-service read
 * (`GET /api/internal/tenants/:tenantId/flags`), which reads the durable
 * `district_settings.feature_overrides` table and invalidates immediately when
 * an operator writes via `PATCH /api/admin/tenants/:tenantId/flags/:flagKey`.
 *
 * Precedence:
 *   1. Web-pod `AIVO_KILL_<NAME>` env vars ALWAYS win first (instant web-tier
 *      break-glass kill even within the short cache window).
 *   2. Identity-svc's durable per-tenant `district_settings.feature_overrides`
 *      override (`true` or `false`), unless killed on identity-svc.
 *   3. `resolveEnterpriseFlags(process.env)` fleet default on `apps/web`.
 */
import {
  createTenantFlagResolver,
  isValidFlagKey,
  resolveEnterpriseFlags,
  type EnterpriseFeatureFlags,
  type EnterpriseFlagKey,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";
import { internalServiceToken } from "@aivo/security";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

const WEB_TENANT_FLAG_CACHE_TTL_MS = 15_000;

export async function fetchIdentityTenantFlags(tenantId: string) {
  const base = serviceBaseUrl("identity");
  if (!base) return null;
  const url = buildUpstreamUrl(
    base,
    ["api", "internal", "tenants", tenantId, "flags"],
    "",
  );
  const res = await fetch(url, {
    headers: { "x-internal-key": internalServiceToken() },
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(`identity-svc tenant flags read failed: ${res.status}`);
  }
  return (await res.json()) as {
    tenantId?: string;
    overrides?: Record<string, unknown>;
    flags?: Record<string, unknown>;
  };
}

async function fetchTenantOverridesFromIdentity(tenantId: string): Promise<TenantOverrides | null> {
  const body = await fetchIdentityTenantFlags(tenantId);
  if (!body) return null;
  const out: TenantOverrides = {};
  if (body.overrides && typeof body.overrides === "object") {
    for (const [key, value] of Object.entries(body.overrides)) {
      if (isValidFlagKey(key) && typeof value === "boolean") {
        out[key] = value;
      }
    }
  }
  return out;
}

let customLoader: ((tenantId: string) => Promise<TenantOverrides | null>) | null = null;
let resolver: TenantFlagResolver | null = null;

function getResolver(): TenantFlagResolver {
  if (!resolver) {
    resolver = createTenantFlagResolver({
      loadOverrides: (tenantId: string) =>
        customLoader ? customLoader(tenantId) : fetchTenantOverridesFromIdentity(tenantId),
      cacheTtlMs: WEB_TENANT_FLAG_CACHE_TTL_MS,
    });
  }
  return resolver;
}

/** Test-only: reset cached resolver state. */
export function __resetWebTenantFlagCacheForTests(tenantId?: string): void {
  if (tenantId) {
    resolver?.invalidate(tenantId);
  } else {
    resolver = null;
  }
}

/** Test-only: inject a deterministic tenant override loader without live HTTP. */
export function __setWebTenantFlagLoaderForTests(
  loader: ((tenantId: string) => Promise<TenantOverrides | null>) | null,
): void {
  customLoader = loader;
  resolver = null;
}

/**
 * Resolve all enterprise flags for `tenantId` (or fleet defaults when
 * `tenantId` is null/empty).
 */
export async function resolveWebTenantFlags(
  tenantId: string | null | undefined,
): Promise<EnterpriseFeatureFlags> {
  const trimmed = tenantId?.trim() || null;
  if (!trimmed) {
    return resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  }
  return getResolver().resolveForTenant(trimmed);
}

/**
 * Check a single enterprise flag for `tenantId` with full kill-switch >
 * durable tenant override > web env default precedence.
 */
export async function isWebTenantFlagEnabled(
  tenantId: string | null | undefined,
  flagKey: EnterpriseFlagKey,
): Promise<boolean> {
  const flags = await resolveWebTenantFlags(tenantId);
  return flags[flagKey] === true;
}

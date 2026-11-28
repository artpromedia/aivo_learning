/** The authoritative tenant cutover decision fences the legacy IEP store.
 * An unavailable setting stops the operation until it can be retried. */
import { eq } from "drizzle-orm";
import {
  districtSettings,
  verifyCanonicalIepCutoverReadiness,
  type IepCutoverGateVerification,
} from "@aivo/db";
import {
  createTenantFlagResolver,
  isValidFlagKey,
  type EnterpriseFeatureFlags,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";

let resolvers = new WeakMap<object, TenantFlagResolver>();

async function readDistrictOverrides(db: unknown, tenantId: string): Promise<TenantOverrides> {
  const [settings] = await (db as any)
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

function getResolver(db: unknown): TenantFlagResolver {
  const handle = db as object;
  let resolver = resolvers.get(handle);
  if (!resolver) {
    resolver = createTenantFlagResolver({
      requireOverrideRead: true, cacheTtlMs: 0,
      loadOverrides: (tenantId) => readDistrictOverrides(handle, tenantId),
    });
    resolvers.set(handle, resolver);
  }
  return resolver;
}

/** Called from routes/feature-flags.ts after an admin PATCH so both resolver
 *  instances drop their cache for the tenant together, not just one. */
export function invalidateIepCutoverCache(_tenantId?: string): void {
  // Strict IEP decisions bypass the TTL and are read again on every request.
  resolvers = new WeakMap();
}

/** Test-only: drop the module-level singleton so each test starts clean. */
export function __resetIepCutoverResolverForTests(): void {
  resolvers = new WeakMap();
}

export async function resolveTenantFlagsInternal(
  db: unknown,
  tenantId: string,
): Promise<{ tenantId: string; overrides: TenantOverrides; flags: EnterpriseFeatureFlags }> {
  const [overrides, flags] = await Promise.all([
    readDistrictOverrides(db, tenantId),
    getResolver(db).resolveForTenant(tenantId),
  ]);
  return { tenantId, overrides, flags };
}

export async function isIepCanonicalCutoverEnabled(db: unknown, tenantId: string): Promise<boolean> {
  const flags = await getResolver(db).resolveForTenant(tenantId);
  return flags.iepCanonicalCutover;
}

export type { IepCutoverGateVerification };

export async function verifyIepCutoverReadiness(
  db: unknown,
  tenantId: string,
): Promise<IepCutoverGateVerification> {
  return verifyCanonicalIepCutoverReadiness(db, tenantId);
}

/** Thrown by {@link assertLegacyIepWritesAllowed}; routes map it to a typed 410. */
export class IepCanonicalCutoverError extends Error {
  readonly canonical: string;
  constructor(canonical: string) {
    super("iep-legacy-write-retired");
    this.name = "IepCanonicalCutoverError";
    this.canonical = canonical;
  }
}

/**
 * FIRST LINE of every legacy IEP write path this service owns. No-op
 * (resolves) while the tenant has not cut over — the default, and the only
 * behavior for a flag-off tenant; this function never changes what happens
 * on that path. Throws IepCanonicalCutoverError once the tenant has cut
 * over; the caller maps that to HTTP 410 naming `canonical`.
 */
export async function assertLegacyIepWritesAllowed(
  db: unknown,
  tenantId: string,
  canonical: string,
): Promise<void> {
  if (await isIepCanonicalCutoverEnabled(db, tenantId)) {
    throw new IepCanonicalCutoverError(canonical);
  }
}

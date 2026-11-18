/**
 * iep_canonical_cutover — per-tenant legacy-IEP-write retirement gate
 * (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7).
 *
 * `district_settings.feature_overrides` (the same per-tenant override store
 * routes/feature-flags.ts already serves for the admin flag console) is the
 * SINGLE source of truth for whether a tenant has cut over. This module is
 * the one place identity-svc resolves it, so three consumers never disagree:
 *   1. The admin flag console (/api/users/me/flags, /api/admin/tenants/:id/flags)
 *      — generic, needs no changes: it already iterates every registered
 *      ENTERPRISE_FLAG_ENV_VARS key, iepCanonicalCutover included.
 *   2. routes/internal-iep-cutover.ts — the cross-service read apps/web and
 *      family-svc call (they hold no district_settings access of their own;
 *      apps/web's Living IEP store is a physically separate database per
 *      the migration plan's store #1).
 *   3. This service's OWN legacy writer, routes/district.ts's
 *      `POST /api/district/iep` — guarded via `assertLegacyIepWritesAllowed`
 *      below, in-process, no HTTP hop needed.
 *
 * Cache: createTenantFlagResolver's default 30s per-tenant TTL (same as
 * every other consumer of this package). An admin PATCH to
 * .../flags/iepCanonicalCutover invalidates the feature-flags.ts route's OWN
 * resolver instance immediately; THIS module's resolver (a separate
 * instance, needed because feature-flags.ts does not export its own) only
 * sees the change on its next per-tenant cache expiry — so
 * routes/feature-flags.ts also calls invalidate() here after every write.
 * The residual staleness window is bounded by the 30s TTL either way, which
 * matches the eventual-consistency the dual-read comparator already expects
 * around a cutover flip (DATA_MIGRATION_PLAN.md §Drift measurement).
 */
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

let resolver: TenantFlagResolver | null = null;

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
  if (!resolver) {
    resolver = createTenantFlagResolver({
      loadOverrides: (tenantId: string) => readDistrictOverrides(db, tenantId),
    });
  }
  return resolver;
}

/** Called from routes/feature-flags.ts after an admin PATCH so both resolver
 *  instances drop their cache for the tenant together, not just one. */
export function invalidateIepCutoverCache(tenantId?: string): void {
  resolver?.invalidate(tenantId);
}

/** Test-only: drop the module-level singleton so each test starts clean. */
export function __resetIepCutoverResolverForTests(): void {
  resolver = null;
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

/**
 * iep_canonical_cutover legacy-write guard (family-svc side).
 *
 * docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7: a per-tenant
 * flag that, when ON, retires every legacy IEP WRITE route as a typed 410
 * naming the canonical services/iep-svc replacement. family-svc has no
 * write access of its own to identity-svc's district_settings (that
 * per-tenant override store — Sprint B2, services/identity-svc/src/routes
 * /feature-flags.ts), so this consults identity-svc's internal cross-service
 * read (GET /api/internal/iep/cutover) through @aivo/feature-flags'
 * storage-agnostic createTenantFlagResolver — SAME kill-switch > tenant-
 * override > env-default precedence and SAME 30s cache every other
 * consumer of that package gets. A loader failure (identity-svc
 * unreachable/unconfigured) degrades to the env default (OFF), the same
 * fail-open contract createTenantFlagResolver documents for every caller —
 * never a crash on a parent's contribution.
 *
 * Durability: this module has no @aivo/db / drizzle import of its own —
 * family-svc's request-time write path never touches identity-svc's
 * Postgres directly. The tenant override cached here is NOT in-memory-only
 * truth: `district_settings.feature_overrides` is a real drizzle-orm table
 * (@aivo/db) that identity-svc's `GET /api/internal/iep/cutover` and
 * `PATCH /api/admin/tenants/:id/flags/:flagKey` read and write, so the
 * override survives a family-svc pod restart exactly as any other
 * `district_settings`-backed flag does.
 */
import { createTenantFlagResolver, type TenantFlagResolver } from "@aivo/feature-flags";
import { internalServiceToken } from "@aivo/security";

function identitySvcUrl(): string {
  return (process.env.IDENTITY_SVC_URL || "").replace(/\/+$/, "");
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

async function loadOverrides(tenantId: string): Promise<{ iepCanonicalCutover: boolean } | null> {
  const base = identitySvcUrl();
  if (!base) return null; // unconfigured (dev/test without IDENTITY_SVC_URL) → env default (OFF)
  const url = `${base}/api/internal/iep/cutover?tenantId=${encodeURIComponent(tenantId)}`;
  const res = await fetch(url, {
    headers: { "x-internal-key": internalServiceToken() },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`identity-svc iep-cutover read failed: ${res.status}`);
  const body = (await res.json()) as { enabled?: boolean };
  return { iepCanonicalCutover: !!body.enabled };
}

let resolver: TenantFlagResolver | null = null;
function getResolver(): TenantFlagResolver {
  if (!resolver) resolver = createTenantFlagResolver({ loadOverrides });
  return resolver;
}

/** Test-only: reset to the real HTTP-backed resolver. */
export function __resetIepCutoverResolverForTests(): void {
  resolver = null;
}

/** Test-only: inject a fake tenant-override loader so tests never need a
 *  live identity-svc. Pass null to restore the real HTTP-backed resolver. */
export function __setIepCutoverLoaderForTests(
  loader: ((tenantId: string) => Promise<{ iepCanonicalCutover: boolean } | null>) | null,
): void {
  resolver = loader ? createTenantFlagResolver({ loadOverrides: loader }) : null;
}

/**
 * FIRST LINE of every legacy IEP write path family-svc owns. No-op
 * (resolves) while the tenant has not cut over — the default, and the only
 * behavior for a flag-off tenant. Throws IepCanonicalCutoverError once the
 * tenant has cut over; the caller maps that to HTTP 410 naming `canonical`.
 */
export async function assertLegacyIepWritesAllowed(
  tenantId: string,
  canonical: string,
): Promise<void> {
  const flags = await getResolver().resolveForTenant(tenantId);
  if (flags.iepCanonicalCutover) {
    throw new IepCanonicalCutoverError(canonical);
  }
}

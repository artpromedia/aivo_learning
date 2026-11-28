/** The authoritative tenant cutover decision fences the legacy IEP store.
 * An unavailable setting stops the operation until it can be retried.
 *
 * Durability: this module does not connect to identity-svc's Postgres. The
 * resolver's loadOverrides reads identity-svc's internal
 * `GET /api/internal/iep/cutover`, which reads the durable
 * `district_settings.feature_overrides` row through `@aivo/db` / `drizzle-orm`
 * (`services/identity-svc/src/lib/iep-cutover.ts`). `cacheTtlMs: 0` and
 * `requireOverrideRead: true` mean every call reads that row and a failed read
 * is an error, so no tenant override lives only in this pod's memory. */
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
  if (!base) throw new Error("Identity service URL is required for IEP routing");
  const url = `${base}/api/internal/iep/cutover?tenantId=${encodeURIComponent(tenantId)}`;
  const res = await fetch(url, {
    headers: { "x-internal-key": internalServiceToken() },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`identity-svc iep-cutover read failed: ${res.status}`);
  const body = (await res.json()) as { tenantId?: unknown; enabled?: unknown } | null;
  if (body?.tenantId !== tenantId || typeof body.enabled !== "boolean") throw new Error("Invalid tenant cutover decision");
  return { iepCanonicalCutover: body.enabled };
}

let resolver: TenantFlagResolver | null = null;
function getResolver(): TenantFlagResolver {
  if (!resolver) resolver = createTenantFlagResolver({ loadOverrides, cacheTtlMs: 0, requireOverrideRead: true });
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
  resolver = loader ? createTenantFlagResolver({ loadOverrides: loader, cacheTtlMs: 0, requireOverrideRead: true }) : null;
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
  if (await isIepCanonicalCutoverEnabled(tenantId)) {
    throw new IepCanonicalCutoverError(canonical);
  }
}

export async function isIepCanonicalCutoverEnabled(tenantId: string): Promise<boolean> {
  return (await getResolver().resolveForTenant(tenantId)).iepCanonicalCutover;
}

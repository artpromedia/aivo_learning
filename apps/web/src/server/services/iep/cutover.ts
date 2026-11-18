/**
 * iep_canonical_cutover legacy-write guard (apps/web side).
 *
 * docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7: a per-tenant
 * flag that, when ON, retires every legacy IEP WRITE route as a typed 410
 * naming the canonical services/iep-svc replacement — reads keep serving
 * from the legacy store during the compatibility window. Flag OFF (the
 * default) leaves every write below unchanged.
 *
 * apps/web's Living IEP tables are migration-plan store #1 — a physically
 * separate database from identity-svc's district_settings, the single
 * source of truth for the per-tenant override (Sprint B2,
 * services/identity-svc/src/routes/feature-flags.ts). This module consults
 * identity-svc's internal cross-service read (GET /api/internal/iep/cutover)
 * through @aivo/feature-flags' storage-agnostic createTenantFlagResolver —
 * SAME kill-switch > tenant-override > env-default precedence, SAME 30s
 * cache, SAME fail-open-to-env-default-on-loader-failure contract as every
 * other consumer of that package (tenant-flags.ts: "Loader failure degrades
 * to env defaults — never to a crash"). A transient identity-svc outage
 * therefore degrades to the env default (OFF) rather than throwing on a
 * write — this can in theory admit a stray legacy write during an outage
 * for an already-cut-over tenant; the drift comparator
 * (DATA_MIGRATION_PLAN.md §Drift measurement) is the documented backstop
 * that catches it, exactly as it does for any other post-cutover write.
 *
 * Durability: this module has no @aivo/db / drizzle import of its own —
 * apps/web's request-time write path never touches identity-svc's Postgres
 * directly. The tenant override this resolver caches is NOT in-memory-only
 * truth: `district_settings.feature_overrides` is a real drizzle-orm table
 * (@aivo/db) that identity-svc's `GET /api/internal/iep/cutover` and
 * `PATCH /api/admin/tenants/:id/flags/:flagKey` read and write, so the
 * override survives an apps/web pod restart exactly as any other
 * `district_settings`-backed flag does.
 */
import { NextResponse } from "next/server";
import { createTenantFlagResolver, type TenantFlagResolver } from "@aivo/feature-flags";
import { internalServiceToken } from "@aivo/security";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { HttpDomainError } from "../../core/http";

/**
 * Thrown by {@link assertLegacyIepWritesAllowed}. `guard()`
 * (src/server/core/http.ts) recognizes HttpDomainError from ANY call depth
 * — a service-layer function nested several imports deep — so every legacy
 * IEP write route answers this typed 410 without its own try/catch.
 */
export class IepCanonicalCutoverError extends HttpDomainError {
  readonly canonical: string;
  constructor(canonical: string) {
    super("iep-legacy-write-retired");
    this.name = "IepCanonicalCutoverError";
    this.canonical = canonical;
  }
  toResponse(): NextResponse {
    return NextResponse.json(
      {
        error: "iep-legacy-write-retired",
        canonical: this.canonical,
        detail: "This tenant has cut over to the canonical IEP service.",
      },
      { status: 410 },
    );
  }
}

async function loadOverrides(tenantId: string): Promise<{ iepCanonicalCutover: boolean } | null> {
  const base = serviceBaseUrl("identity");
  if (!base) return null; // unconfigured (dev/PGlite) → env default (OFF)
  const url = buildUpstreamUrl(
    base,
    ["api", "internal", "iep", "cutover"],
    `?tenantId=${encodeURIComponent(tenantId)}`,
  );
  const res = await fetch(url, {
    headers: { "x-internal-key": internalServiceToken() },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`identity-svc iep-cutover read failed: ${res.status}`);
  const body = (await res.json()) as { enabled?: boolean };
  return { iepCanonicalCutover: !!body.enabled };
}

const IEP_CUTOVER_CACHE_TTL_MS = 5_000;

let resolver: TenantFlagResolver | null = null;
function getResolver(): TenantFlagResolver {
  if (!resolver) {
    resolver = createTenantFlagResolver({
      loadOverrides,
      cacheTtlMs: IEP_CUTOVER_CACHE_TTL_MS,
    });
  }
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
  resolver = loader
    ? createTenantFlagResolver({ loadOverrides: loader, cacheTtlMs: IEP_CUTOVER_CACHE_TTL_MS })
    : null;
}

/**
 * FIRST LINE of every legacy IEP write path — called from the service-layer
 * functions under this directory (service.ts, activation.ts, readiness.ts,
 * approvals.ts, recommendations.ts, review.ts, ingestion.ts,
 * orchestrator.ts), not only from route handlers, so a write reached
 * through any internal call path is still retired. No-op (resolves) while
 * the tenant has not cut over — the default, and the ONLY behavior for a
 * flag-off tenant; this function never changes what a flag-off tenant sees.
 * Throws IepCanonicalCutoverError once the tenant has cut over.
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

/**
 * Read-side companion to {@link assertLegacyIepWritesAllowed}: are the NEW
 * canonical-plane screens (IEP Agent workspace, canonical learner/family IEP
 * overview — app/api/iep-canonical/*) allowed to render real data for this
 * tenant? This app has no separate "preview" flag of its own — inventing one
 * would mean a second per-tenant boolean drifting from the ONE cutover
 * decision identity-svc's `district_settings.feature_overrides` already
 * owns, so the canonical UI simply turns on in lockstep with the SAME
 * `iep_canonical_cutover` flag that retires the legacy write paths above.
 * Same resolver, same cache, same fail-open-to-OFF-on-loader-failure
 * contract — a transient identity-svc outage degrades a canonical screen to
 * the honest "not enabled" state, never to a crash or to legacy-store data
 * masquerading as canonical.
 *
 * `tenantId` absent (unauthenticated/no-tenant actor) resolves to OFF —
 * fail closed, matching {@link assertLegacyIepWritesAllowed}'s treatment of
 * an unresolved tenant.
 */
export async function isIepCanonicalEnabledForTenant(tenantId: string | null | undefined): Promise<boolean> {
  if (!tenantId) return false;
  const flags = await getResolver().resolveForTenant(tenantId);
  return flags.iepCanonicalCutover;
}

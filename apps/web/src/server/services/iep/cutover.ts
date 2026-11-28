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
  if (!base) {
    if (
      process.env.WEB_TEST_MODE === "1" &&
      process.env.NODE_ENV !== "production" &&
      process.env.AIVO_DEPLOY_ENV !== "production" &&
      process.env.AIVO_DEPLOY_ENV !== "staging"
    ) {
      return { iepCanonicalCutover: false };
    }
    throw new Error("Identity service URL is required for IEP routing");
  }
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
  const body = (await res.json()) as { tenantId?: unknown; enabled?: unknown } | null;
  if (body?.tenantId !== tenantId || typeof body.enabled !== "boolean") throw new Error("Invalid tenant cutover decision");
  return { iepCanonicalCutover: body.enabled };
}

class CutoverUnavailableError extends HttpDomainError {
  readonly statusCode = 503;
  toResponse(): NextResponse {
    return NextResponse.json({ code: "tenant_flags_unavailable", error: this.message, retryable: true }, { status: 503 });
  }
}

let resolver: TenantFlagResolver | null = null;
function getResolver(): TenantFlagResolver {
  if (!resolver) {
    resolver = createTenantFlagResolver({
      loadOverrides,
      requireOverrideRead: true, cacheTtlMs: 0,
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
    ? createTenantFlagResolver({ loadOverrides: loader, requireOverrideRead: true, cacheTtlMs: 0 })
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
  if (await isIepCanonicalEnabledForTenant(tenantId)) {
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
 * An unavailable decision is retryable.
 *
 * `tenantId` absent (unauthenticated/no-tenant actor) resolves to OFF —
 * fail closed, matching {@link assertLegacyIepWritesAllowed}'s treatment of
 * an unresolved tenant.
 */
export async function isIepCanonicalEnabledForTenant(tenantId: string | null | undefined): Promise<boolean> {
  if (!tenantId) return false;
  try {
    return (await getResolver().resolveForTenant(tenantId)).iepCanonicalCutover;
  } catch {
    throw new CutoverUnavailableError("The IEP workspace could not be selected. Please try again.");
  }
}

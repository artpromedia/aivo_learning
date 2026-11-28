/** The authoritative tenant cutover decision fences the legacy IEP store.
 * An unavailable setting stops the operation until it can be retried. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { districtSettings } from "@aivo/db";
import { createTenantFlagResolver, isValidFlagKey, type TenantFlagResolver, type TenantOverrides } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { assessmentRouteLog } from "./route-log.js";

/** Retired legacy IEP writer prefixes (method ∈ POST/PUT/PATCH/DELETE). */
export const RETIRED_IEP_WRITE_PREFIXES: readonly string[] = ["/api/iep/drafts", "/api/iep/amendments"];

export const IEP_LEGACY_WRITER_RETIRED_CODE = "IEP_LEGACY_WRITER_RETIRED" as const;

/** The canonical replacement, by legacy prefix — surfaced as a hint for clients. */
function canonicalHintFor(url: string): string {
  if (url.startsWith("/api/iep/amendments")) return "iep-svc: POST /api/iep/plans/:planId/recommendations → decision → apply saga";
  if (/\/share-links/.test(url)) return "iep-svc family projection: GET /api/iep/family/:learnerId/overview";
  if (/\/signatures/.test(url)) return "iep-svc: POST /api/iep/versions/:versionId/signatures";
  if (/\/team/.test(url)) return "iep-svc: POST /api/iep/learners/:learnerId/case-manager (bootstrap) · POST /api/iep/plans/:planId/team";
  if (/\/goals/.test(url)) return "iep-svc: POST /api/iep/versions/:versionId/goals";
  if (/\/services/.test(url)) return "iep-svc: POST /api/iep/versions/:versionId/service-prescriptions";
  if (/\/present-levels/.test(url)) return "iep-svc: POST /api/iep/versions/:versionId/present-levels";
  if (/\/reports/.test(url)) return "iep-svc: POST /api/iep/plans/:planId/progress-reports";
  if (/\/notes|\/comments|\/revisions|\/notify-in-review/.test(url)) return "iep-svc: meetings / notices / agent workspace";
  if (/\/transition/.test(url)) return "iep-svc: POST /api/iep/plans/:planId/transition";
  return "iep-svc: POST /api/iep/learners/:learnerId/case-manager, then POST /api/iep/plans/:planId/versions";
}

/** The service's database handle, set by `registerLegacyIepWriteGate`; null in unit tests that inject a loader. */
let gateDb: unknown = null;

async function loadOverrides(tenantId: string): Promise<TenantOverrides | null> {
  if (!gateDb) throw new Error("A database is required for IEP routing");
  const [settings] = await (gateDb as any)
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

let resolver: TenantFlagResolver | null = null;
function getResolver(): TenantFlagResolver {
  if (!resolver) resolver = createTenantFlagResolver({ loadOverrides, cacheTtlMs: 0, requireOverrideRead: true });
  return resolver;
}

/** Drop the cached decision for one tenant (or all) after an override changes. */
export function invalidateIepCutoverCache(tenantId?: string): void {
  resolver?.invalidate(tenantId);
}

/** Test-only: inject a fake loader (pass null to restore the real HTTP-backed resolver). */
export function __setIepCutoverLoaderForTests(
  loader: ((tenantId: string) => Promise<{ iepCanonicalCutover: boolean } | null>) | null,
): void {
  resolver = loader ? createTenantFlagResolver({ loadOverrides: loader, cacheTtlMs: 0, requireOverrideRead: true }) : null;
}

export async function isIepCanonicalCutoverEnabled(
  tenantId: string | null | undefined,
  db?: unknown,
): Promise<boolean> {
  if (!tenantId) return false;
  if (db && !gateDb) gateDb = db;
  const flags = await getResolver().resolveForTenant(tenantId);
  return !!flags.iepCanonicalCutover;
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isRetiredIepWrite(method: string, url: string): boolean {
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  const path = url.split("?")[0] ?? url;
  return RETIRED_IEP_WRITE_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * ONE app-level hook covering every retired legacy IEP write route: once the
 * caller's tenant has cut over, the write answers a typed 410 naming the
 * canonical route and touches nothing. Tenant comes from the verified JWT
 * (never a body/param); an unauthenticated write falls through to the
 * route's own 401. Flag OFF → untouched behavior.
 */
export function registerLegacyIepWriteGate(app: FastifyInstance, db?: unknown): void {
  if (db) gateDb = db;
  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    if (!isRetiredIepWrite(req.method, req.url)) return;
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return;
    let tenantId: string | undefined;
    try {
      const claims = (await verifyJWT(header.slice(7))) as { tenantId?: string };
      tenantId = claims.tenantId;
    } catch {
      return; // the route's own authenticate() answers 401
    }
    if (!tenantId) {
      return reply.code(403).send({ error: "A tenant-scoped session is required for IEP authoring.", code: "tenant_scope_required" });
    }
    if (!(await isIepCanonicalCutoverEnabled(tenantId))) return;
    const path = req.url.split("?")[0] ?? req.url;
    assessmentRouteLog.logger.info({ path, tenantId, event: "web.legacy_writer.hit_410" }, "[assessment-svc] legacy IEP writer refused — tenant is on the canonical plane");
    await reply.status(410).send({
      error: "iep-legacy-write-retired",
      code: IEP_LEGACY_WRITER_RETIRED_CODE,
      canonical: canonicalHintFor(path),
      detail: "This tool has moved. IEPs are now created in the canonical workspace, and nothing you entered was changed. Continue in the new authoring page.",
    });
  });
}

/**
 * Shared guards for tenant-svc's service-to-service `/internal/*` routes
 * (IX04 §C: roster load from integration-svc's HttpRosterWriter, LMS
 * course-link / enroll from the LTI launch and API assignment creation).
 *
 * Same contract as identity-svc internal-roster `requireServiceToken`:
 * `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>`; 503 when the token is
 * not configured (fail closed — no dev fallback on this surface), 401 on a
 * missing or mismatched bearer (constant-time compare). These paths are
 * listed in the enterprise auth hook's skipPaths (server.ts) because they
 * authenticate themselves; they never accept a user JWT.
 */
import { matchesLegacyInternalSecret } from "@aivo/security/internal-service-token";
import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { tenants } from "@aivo/db";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Constant time over SHA-256 digests, so the secret's length is not revealed either. */
function bearerMatches(presented: string, expected: string): boolean {
  return matchesLegacyInternalSecret(presented, expected);
}

export async function requireServiceToken(req: FastifyRequest, reply: FastifyReply) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    // Fail closed: without a configured token nothing may use this surface.
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ") || !bearerMatches(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

export type GuardResult = { ok: true; tenantId: string } | { ok: false };

/**
 * Common preamble for every internal handler: a real db (503
 * database_unavailable — never the in-memory stores), a uuid body tenantId,
 * the `x-tenant-id` header (when present) equal to it, and the tenant
 * existing. Sends the refusal itself and returns `{ok:false}`.
 */
export async function guardInternalTenant(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  body: Record<string, unknown>,
): Promise<GuardResult> {
  if (!db) {
    reply.status(503).send({ error: "database_unavailable" });
    return { ok: false };
  }
  const tenantId = body.tenantId;
  if (typeof tenantId !== "string" || !UUID_RE.test(tenantId)) {
    reply.status(400).send({ error: "invalid_request", field: "tenantId" });
    return { ok: false };
  }
  const header = req.headers["x-tenant-id"];
  if (typeof header === "string" && header.length > 0 && header !== tenantId) {
    reply.status(400).send({ error: "tenant_mismatch" });
    return { ok: false };
  }
  const [tenant] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!tenant) {
    reply.status(404).send({ error: "tenant_not_found" });
    return { ok: false };
  }
  return { ok: true, tenantId };
}

export function bodyOf(req: FastifyRequest): Record<string, unknown> {
  const b = req.body;
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

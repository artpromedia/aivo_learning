/**
 * Lightweight RBAC for status-page management routes (Sprint 8).
 *
 * | Action               | platform | district | school |
 * |----------------------|----------|----------|--------|
 * | Declare incidents    |   ✅     |   ❌     |  ❌    |
 * | Schedule maintenance |   ✅     |   ❌     |  ❌    |
 * | Manage components    |   ✅     |   ❌     |  ❌    |
 * | View global status   |   ✅     |   ✅     |  ✅    |
 * | Subscribe to updates |   ✅     |   ✅     |  ✅    |
 *
 * Verification: a Bearer JWT is verified via @aivo/security. The
 * `x-actor-role` header is honoured ONLY under NODE_ENV=test (the vitest
 * suite runs without key material) and only when no Bearer was presented.
 * It used to be accepted in every environment, and also as the fallback for
 * a Bearer that FAILED verification — so any caller who could reach the
 * service could write the public status page by sending
 * `x-actor-role: PLATFORM_ADMIN`.
 *
 * Status-page WRITES are INTENTIONALLY SUPER-ADMIN-ONLY: the public status
 * page speaks for the company, and the canonical platform capability
 * policy registers this as the documented `statusPage.manage` wildcard-only
 * capability (@aivo/security platform-capabilities; listed in
 * docs/platform-capability-matrix.md). The literal role check here is that
 * policy, not drift.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const PLATFORM_ROLES = new Set(["platform_admin", "PLATFORM_ADMIN"]);
const ADMIN_ROLES = new Set([
  "platform_admin",
  "PLATFORM_ADMIN",
  "district_admin",
  "DISTRICT_ADMIN",
  "school_admin",
  "SCHOOL_ADMIN",
]);

/** The unsigned role header is a test-suite affordance, never a credential. */
export function headerRoleAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "test";
}

async function roleFromRequest(req: FastifyRequest): Promise<string | undefined> {
  const auth = req.headers["authorization"];
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    // A presented Bearer is authoritative: if it does not verify, the
    // request has no role — it never falls back to an unsigned header.
    try {
      const mod = (await import("@aivo/security")) as {
        verifyJWT?: <T>(t: string, opts?: { audience?: string | readonly string[] }) => Promise<T>;
      };
      if (!mod.verifyJWT) return undefined;
      const payload = await mod.verifyJWT<{ role?: string }>(auth.slice(7), {
        audience: BEARER_AUDIENCE,
      });
      return typeof payload?.role === "string" ? payload.role : undefined;
    } catch {
      return undefined;
    }
  }
  if (!headerRoleAllowed()) return undefined;
  const headerRole = req.headers["x-actor-role"];
  return typeof headerRole === "string" ? headerRole : undefined;
}

export function requirePlatformAdmin() {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const role = await roleFromRequest(req);
    if (!role || !PLATFORM_ROLES.has(role)) {
      return reply.code(403).send({ error: "Platform admin access required" });
    }
    (req as any).actorRole = role;
  };
}

export function requireAnyAdmin() {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const role = await roleFromRequest(req);
    if (!role || !ADMIN_ROLES.has(role)) {
      return reply.code(403).send({ error: "Admin access required" });
    }
    (req as any).actorRole = role;
  };
}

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

const PLATFORM_ROLES = new Set(["platform_admin", "PLATFORM_ADMIN"]);
// D18 Choice 8: DevOps declares and updates incidents and posts them to the
// status page (super admin keeps the right).
const INCIDENT_OPERATOR_ROLES = new Set([
  "platform_admin",
  "PLATFORM_ADMIN",
  "devops",
  "DEVOPS",
]);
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

interface ActorIdentity {
  role: string;
  userId: string | null;
}

async function actorFromRequest(req: FastifyRequest): Promise<ActorIdentity | undefined> {
  const auth = req.headers["authorization"];
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    // A presented Bearer is authoritative: if it does not verify, the
    // request has no role — it never falls back to an unsigned header.
    try {
      const mod = (await import("@aivo/security")) as {
        verifyJWT?: <T>(t: string) => Promise<T>;
      };
      if (!mod.verifyJWT) return undefined;
      const payload = await mod.verifyJWT<{ sub?: string; userId?: string; role?: string }>(auth.slice(7));
      if (typeof payload?.role !== "string") return undefined;
      const userId =
        typeof payload.sub === "string" && payload.sub.trim()
          ? payload.sub.trim()
          : typeof payload.userId === "string" && payload.userId.trim()
            ? payload.userId.trim()
            : null;
      return { role: payload.role, userId };
    } catch {
      return undefined;
    }
  }
  if (!headerRoleAllowed()) return undefined;
  const headerRole = req.headers["x-actor-role"];
  if (typeof headerRole !== "string") return undefined;
  const headerUser = req.headers["x-actor-id"] ?? req.headers["x-aivo-user"];
  const userId = typeof headerUser === "string" && headerUser.trim() ? headerUser.trim() : null;
  return { role: headerRole, userId };
}

export function requirePlatformAdmin() {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const actor = await actorFromRequest(req);
    if (!actor || !PLATFORM_ROLES.has(actor.role)) {
      return reply.code(403).send({ error: "Platform admin access required" });
    }
    (req as any).actorRole = actor.role;
    (req as any).actorUserId = actor.userId;
  };
}

export function requireIncidentOperator() {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const actor = await actorFromRequest(req);
    if (!actor || !INCIDENT_OPERATOR_ROLES.has(actor.role)) {
      return reply.code(403).send({ error: "Incident operator access required" });
    }
    (req as any).actorRole = actor.role;
    (req as any).actorUserId = actor.userId;
  };
}

export function requireAnyAdmin() {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const actor = await actorFromRequest(req);
    if (!actor || !ADMIN_ROLES.has(actor.role)) {
      return reply.code(403).send({ error: "Admin access required" });
    }
    (req as any).actorRole = actor.role;
    (req as any).actorUserId = actor.userId;
  };
}

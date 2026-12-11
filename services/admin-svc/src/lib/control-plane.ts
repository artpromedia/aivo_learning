import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { hasEffectivePermission, isPlatformRole, type Permission } from "@aivo/security";

/** Called only after both the platform namespace and the route policy verified the request. */
export function controlActor(req: FastifyRequest) {
  const user = (req as FastifyRequest & { user?: Record<string, unknown> }).user;
  if (!user || typeof user.sub !== "string" || !user.sub || typeof user.role !== "string" ||
      !isPlatformRole(user.role) || user.imp || user.impersonatedBy || user.act ||
      (user.tenantId != null && (typeof user.tenantId !== "string" || !user.tenantId)) ||
      (user.permissions != null && (!Array.isArray(user.permissions) || user.permissions.some(v => typeof v !== "string")))) {
    throw Object.assign(new Error("Invalid control plane actor"), { statusCode: 403 });
  }
  const { sub, role } = user;
  const permissions: string[] | null = Array.isArray(user.permissions) ? [...user.permissions] : null;
  const tenantId = typeof user.tenantId === "string" ? user.tenantId : null;
  return { sub, role, permissions, tenantId, has: (p: Permission) => hasEffectivePermission(role, permissions, p) };
}

function mac(body: string) {
  const secret = process.env.CONTROL_PLANE_CURSOR_KEY;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw Object.assign(new Error("Cursor signing unavailable"), { statusCode: 503 });
  }
  return createHmac("sha256", secret).update(JSON.stringify([
    "admin-svc.cursor.v1", process.env.AIVO_DEPLOYMENT_ENV, process.env.NODE_ENV, body,
  ])).digest();
}

export function signCursor(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return body + "." + mac(body).toString("base64url");
}

export function verifyCursor(token: string): unknown | null {
  if (token.length > 2048 || !/^[\w-]+\.[\w-]{43}$/.test(token)) return null;
  const [body, tag] = token.split(".") as [string, string];
  const supplied = Buffer.from(tag, "base64url");
  if (supplied.length !== 32 || supplied.toString("base64url") !== tag || !timingSafeEqual(mac(body), supplied)) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// B1 and B3 require the *same* signed identity and session under both policies.
// No fallback to an assignment inferred from the platform role, email, or subject alone.
export async function controlAssignment(req: FastifyRequest) {
  const actor = controlActor(req);
  const claims = (req as FastifyRequest & { user?: Record<string, unknown> }).user;
  const base = process.env.IDENTITY_SVC_URL;
  if (!base || typeof claims?.sid !== "string" || !claims.sid || actor.tenantId) return null;
  const { fetchWorkforceContext, STAFF_POLICY_VERSION } = await import("@aivo/security");
  const context = await fetchWorkforceContext(req.headers.authorization, base).catch(() => null);
  if (!context) return null;
  const { principal, assignment } = context;
  if (principal.staffId !== actor.sub || principal.sessionId !== claims.sid ||
      principal.policyVersion !== STAFF_POLICY_VERSION || principal.phishingResistant !== true ||
      !Number.isSafeInteger(principal.epoch) || principal.epoch !== assignment.currentEpoch ||
      !Number.isFinite(principal.expiresAtMs) || principal.expiresAtMs <= Date.now()) return null;
  return { id: assignment.id, epoch: assignment.currentEpoch, staffId: principal.staffId, context };
}

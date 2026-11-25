import type { PlatformSession } from "./claims";

/** Cookie verification happens before this check. Token decoding can only require a stricter boundary.
 * Identity verifies the signed bearer and its current database session before permitting a workforce read. */
function bearerClaims(token: string | undefined): Record<string,unknown> | null {
  if (!token || token.length > 32768) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const result: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return result && typeof result === "object" && !Array.isArray(result) ? result as Record<string,unknown> : null;
  } catch { return null; }
}

export function isWorkforceSession(session: PlatformSession): boolean {
  if (session.credentialFamily === "workforce.v1") return true;
  const c = bearerClaims(session.accessToken);
  return !!c && (c.workforceRealm !== undefined || c.aud === "aivo:workforce" ||
    (Array.isArray(c.aud) && c.aud.includes("aivo:workforce")));
}

export async function currentWorkforceSession(session: PlatformSession, identityBase: string | undefined): Promise<PlatformSession | null> {
  if (!identityBase || session.impersonator || !session.mfa || !isWorkforceSession(session)) return null;
  const c = bearerClaims(session.accessToken);
  if (!c || c.aud !== "aivo:workforce" || c.workforceRealm !== "workforce.v1" || c.token_use !== "access" ||
      c.sub !== session.userId || typeof c.sid !== "string" || !c.sid || c.role !== session.role ||
      c.imp !== undefined || c.act !== undefined || c.impersonatedBy !== undefined ||
      typeof c.exp !== "number" || !Number.isFinite(c.exp) || c.exp <= Date.now()/1000) return null;
  try {
    const res = await fetch(new URL("/api/staff/v1/me", identityBase), { headers: {authorization:`Bearer ${session.accessToken}`},
      cache:"no-store", redirect:"error", signal:AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const { principal: p, assignment: a } = await res.json();
    if (!p || !a || p.realm !== "workforce" || p.active !== true || p.phishingResistant !== true ||
        p.staffId !== c.sub || p.sessionId !== c.sid || a.staffId !== p.staffId || !p.assignmentId ||
        a.id !== p.assignmentId || a.active !== true || a.currentEpoch !== p.epoch ||
        !Number.isSafeInteger(p.epoch) || !Number.isFinite(p.expiresAtMs) || p.expiresAtMs <= Date.now()) return null;
    // A legacy role name on a workforce identity is never a positive grant to the legacy plane.
    return { ...session, credentialFamily:"workforce.v1", permissions:[], tenantId:null };
  } catch { return null; }
}

/** These three legacy routes independently authorize workforce authority inside their owning database transaction. */
export function workforceLegacyOwner(svc: string, method: string, parts: readonly string[]): boolean {
  if (svc !== "admin" || parts[0] !== "api" || parts[1] !== "admin-svc") return false;
  if (method === "GET" && parts.length === 3)
    return parts[2] === "platform-config" || parts[2] === "feature-flags";
  return method === "POST" && parts.length === 5 && parts[2] === "platform-config" && parts[4] === "validate" &&
    /^[a-z][a-z0-9-]{0,63}$/.test(parts[3]);
}

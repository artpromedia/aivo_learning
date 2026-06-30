/**
 * Minimal, dependency-free JWT payload decode (UNVERIFIED) for the mobile client.
 *
 * The token is received over a trusted call to identity-svc; the server
 * re-verifies it everywhere it's actually used (BFF forward, service `verifyJWT`,
 * the active-role hook). We only peek at non-sensitive claims (e.g.
 * `availableRoles`) to drive UI. Pure + side-effect-free so it is unit-tested
 * without the React Native runtime.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json =
      typeof atob === "function"
        ? atob(b64)
        : typeof Buffer !== "undefined"
          ? Buffer.from(b64, "base64").toString("utf8")
          : "";
    if (!json) return null;
    const payload = JSON.parse(json) as unknown;
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The `availableRoles` claim as a string[] (empty when absent/malformed). */
export function availableRolesFromToken(token: string): string[] {
  const raw = decodeJwtPayload(token)?.availableRoles;
  return Array.isArray(raw) ? raw.filter((r): r is string => typeof r === "string") : [];
}

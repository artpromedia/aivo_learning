import { createRemoteJWKSet, jwtVerify } from "jose";
import { CF_ACCESS } from "./env";

/**
 * Cloudflare Access edge-identity verification (§5 link in the security chain:
 * Cloudflare Access → Platform Admin authentication → ...).
 *
 * Every request that passes through a Cloudflare Access application carries a
 * signed `Cf-Access-Jwt-Assertion` header. We verify it against the team's JWKS
 * and check the application audience (AUD) tag. This is an INDEPENDENT layer in
 * addition to (never a replacement for) app authentication + RBAC, and in
 * addition to the network-level origin-bypass controls (NetworkPolicy +
 * Authenticated Origin Pulls). See docs/security/platform-admin-access-policy.md.
 */

export const CF_ACCESS_HEADER = "cf-access-jwt-assertion";

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!CF_ACCESS.teamDomain) return null;
  if (!jwks) {
    const url = new URL(`https://${CF_ACCESS.teamDomain}/cdn-cgi/access/certs`);
    jwks = createRemoteJWKSet(url);
  }
  return jwks;
}

export interface CfAccessIdentity {
  /** End-user email asserted by the IdP behind Cloudflare Access. */
  email?: string;
  /** Access application audience this assertion was minted for. */
  aud?: string | string[];
  sub?: string;
  /** Service-token client id, when the caller authenticated with a service token. */
  common_name?: string;
}

export type CfAccessResult =
  | { ok: true; identity: CfAccessIdentity }
  | { ok: false; reason: "missing" | "misconfigured" | "invalid" };

/**
 * Verify a Cf-Access-Jwt-Assertion token. Returns the asserted identity on
 * success. Fails closed on every error path.
 */
export async function verifyCfAccess(token: string | null | undefined): Promise<CfAccessResult> {
  if (!token) return { ok: false, reason: "missing" };
  const set = getJwks();
  if (!set || !CF_ACCESS.aud) return { ok: false, reason: "misconfigured" };
  try {
    const { payload } = await jwtVerify(token, set, {
      issuer: `https://${CF_ACCESS.teamDomain}`,
      audience: CF_ACCESS.aud,
    });
    return {
      ok: true,
      identity: {
        email: typeof payload.email === "string" ? payload.email : undefined,
        aud: payload.aud,
        sub: payload.sub,
        common_name: typeof payload.common_name === "string" ? payload.common_name : undefined,
      },
    };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

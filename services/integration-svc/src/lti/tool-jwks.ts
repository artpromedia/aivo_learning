/**
 * The tool key set AIVO advertises to LMS platforms — the ONE body served at
 * GET /api/lti/jwks (the `jwks_uri` Dynamic Registration and the manual
 * platform form register, src/routes/lti-dynamic-registration.ts) and at
 * GET /.well-known/jwks.json.
 *
 * It is the union of:
 *   - the LTI_PRIVATE_KEY pair (src/lti/keys.ts): the CURRENT key and,
 *     during a rotation overlap, the PREVIOUS one. Every tool-signed LTI JWT
 *     uses the current key/kid — the deep-linking response
 *     (POST /api/lti/deeplinking/select), the AGS client assertion
 *     (mintAgsAccessToken, src/lti/ags-token.ts) and the bearers
 *     POST /api/lti/token mints;
 *   - the publishable oidc_signing_keys set (src/lti/signing-keys.ts), kept
 *     for any caller that verifies against identity-svc's key store.
 *
 * De-duplicated by kid with the env keys first, so a DB row can never shadow
 * the key AIVO actually signs with. Every member passes a public-parameter
 * allowlist: private material (d, p, q, dp, dq, qi, oth) and symmetric keys
 * are never served, even from a malformed row. Keys without a kid are
 * dropped — every AIVO signature names its kid, so a platform could never
 * select one.
 */
import type * as jose from "jose";
import { getLtiPublicJwks } from "./keys.js";
import { listPublicSigningJwks } from "./signing-keys.js";
import type { LtiDb } from "./persistence.js";

/** The only members a served key may carry, per asymmetric key type. */
const PUBLIC_MEMBERS: Record<string, readonly string[]> = {
  RSA: ["n", "e"],
  EC: ["crv", "x", "y"],
  OKP: ["crv", "x"],
};
const COMMON_MEMBERS = ["kty", "kid", "use", "alg"] as const;

/**
 * The public half of one JWK, or null when it is not a publishable signing
 * key (symmetric / unknown kty, missing kid, missing public parameters).
 */
export function toPublicToolJwk(input: unknown): jose.JWK | null {
  if (!input || typeof input !== "object") return null;
  const jwk = input as Record<string, unknown>;
  const kty = typeof jwk.kty === "string" ? jwk.kty : "";
  const members = PUBLIC_MEMBERS[kty];
  if (!members) return null;
  if (typeof jwk.kid !== "string" || !jwk.kid) return null;
  const out: Record<string, unknown> = {};
  for (const m of [...COMMON_MEMBERS, ...members]) {
    if (typeof jwk[m] === "string") out[m] = jwk[m];
  }
  if (!members.every((m) => typeof out[m] === "string")) return null;
  return out as jose.JWK;
}

export interface ToolJwks {
  keys: jose.JWK[];
  /**
   * False when the oidc_signing_keys read failed: the set still holds every
   * LTI_PRIVATE_KEY key (what AIVO signs with), but a cache must not keep it.
   */
  complete: boolean;
}

/** The advertised tool key set: LTI env keys ∪ DB keys, de-duplicated by kid. */
export async function getToolPublicJwks(db?: LtiDb, now: Date = new Date()): Promise<ToolJwks> {
  const env = (await getLtiPublicJwks()).keys;
  let stored: unknown[] = [];
  let complete = true;
  if (db) {
    try {
      stored = await listPublicSigningJwks(db, now);
    } catch {
      complete = false;
    }
  }
  const keys: jose.JWK[] = [];
  const seen = new Set<string>();
  for (const candidate of [...env, ...stored]) {
    const jwk = toPublicToolJwk(candidate);
    if (!jwk || seen.has(jwk.kid!)) continue;
    seen.add(jwk.kid!);
    keys.push(jwk);
  }
  return { keys, complete };
}

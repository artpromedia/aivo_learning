/**
 * Sprint 1 (Enterprise Identity) — JWT authentication-context claims.
 *
 * Extends issued access tokens with NIST 800-63B-aligned context claims:
 *   - `amr` (Authentication Methods References): which factors were used to
 *     authenticate, e.g. `["pwd"]` for password-only and `["pwd","mfa"]`
 *     after a verified second factor / step-up.
 *   - `acr` (Authentication Context Class Reference): the resulting
 *     assurance level — `"aal1"` (single factor) or `"aal2"` (multi-factor).
 *
 * `signJWT` from `@aivo/security` is generic and signs whatever payload it
 * is given; this module centralises the amr/acr convention so callers don't
 * each re-derive the mapping. Federated-login flows (OIDC RP, SAML ACS) and
 * the step-up exchange route their access tokens through here.
 */
import {
  CUSTOMER_ACCESS_AUDIENCES,
  PLATFORM_ACCESS_AUDIENCES,
  isPlatformRole,
  signJWT,
} from "@aivo/security";

/**
 * The `aud` an access token carries (red team 2026-11-04, SEC-2): every
 * service that verifies user bearers passes its own audience to `verifyJWT`,
 * so the token names the web app and those services. Platform operators
 * (PLATFORM_ADMIN and the scoped internal roles) get the platform list, which
 * adds `aivo:platform-admin`. Purpose-carrying exchange tokens (MFA, step-up,
 * WebAuthn, enroll, OIDC transaction) never get an `aud`.
 */
export function accessTokenAudience(role: unknown): string[] {
  const canonical = typeof role === "string" ? role.trim().toUpperCase() : "";
  return [...(isPlatformRole(canonical) ? PLATFORM_ACCESS_AUDIENCES : CUSTOMER_ACCESS_AUDIENCES)];
}

/** Authentication Method Reference: password / knowledge factor. */
export const AMR_PWD = "pwd";
/** Authentication Method Reference: a second factor was verified. */
export const AMR_MFA = "mfa";

export type Aal = "aal1" | "aal2";

/**
 * Derive the Authentication Context Class Reference (assurance level) from
 * the set of authentication methods used. Any `mfa` factor lifts the
 * session to AAL2; otherwise it is AAL1.
 */
export function deriveAcr(amr: readonly string[]): Aal {
  return amr.includes(AMR_MFA) ? "aal2" : "aal1";
}

export interface AccessTokenClaims {
  sub: string;
  tenantId: string;
  role: string;
  email?: string;
  name?: string | null;
  /** Allow callers to attach additional, flow-specific claims. */
  [k: string]: unknown;
}

export interface AccessTokenOptions {
  /** Authentication methods used. Defaults to `["pwd"]`. */
  amr?: string[];
  /** Override the assurance level. Defaults to {@link deriveAcr}(amr). */
  acr?: Aal;
  /** Token TTL as a jose duration string. Defaults to signJWT's 15m. */
  expiresIn?: string;
}

/**
 * Sign an access token, attaching `amr`/`acr` context claims. Unknown
 * claims on `claims` are preserved verbatim, so this is a drop-in upgrade
 * for raw `signJWT({...})` call sites that want assurance-level metadata
 * without changing their existing payload shape.
 */
export async function signAccessToken(
  claims: AccessTokenClaims,
  opts: AccessTokenOptions = {},
): Promise<string> {
  const amr = opts.amr && opts.amr.length ? Array.from(new Set(opts.amr)) : [AMR_PWD];
  const acr = opts.acr ?? deriveAcr(amr);
  // token_use "access" (ninth red-team round): the explicit family marker
  // every bearer validator's default policy keys on. Stamped LAST so no
  // caller-supplied claim can override it; the same holds for `aud` (SEC-2).
  const payload = {
    ...claims,
    amr,
    acr,
    aud: accessTokenAudience(claims.role),
    token_use: "access" as const,
  };
  return opts.expiresIn ? signJWT(payload, opts.expiresIn) : signJWT(payload);
}

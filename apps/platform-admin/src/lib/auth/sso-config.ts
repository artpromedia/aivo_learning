/**
 * Every server-side setting the SSO start + callback routes need to complete
 * a sign-in. The login page offers SSO only when all are present, so the
 * button never leads to a dead /login?error=sso_unavailable round trip.
 */
const SSO_REQUIRED_ENV = [
  "PLATFORM_SSO_AUTHORIZE_URL",
  "PLATFORM_SSO_TOKEN_URL",
  "PLATFORM_SSO_CLIENT_ID",
  "PLATFORM_SSO_JWKS_URL",
  "PLATFORM_SSO_ISSUER",
  "JWT_PRIVATE_KEY",
  "JWT_PUBLIC_KEY",
  "WORKFORCE_PHISHING_RESISTANT_ACR",
  "INTERNAL_SERVICE_KEY",
  "IDENTITY_SVC_URL",
] as const;

export function missingSsoSettings(env: Partial<NodeJS.ProcessEnv> = process.env): string[] {
  return SSO_REQUIRED_ENV.filter((key) => !env[key]?.trim());
}

export function platformSsoConfigured(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return missingSsoSettings(env).length === 0;
}

/**
 * Whether staff must sign in through workforce SSO (Okta) instead of email,
 * password and MFA. Controlled only by PLATFORM_STAFF_SSO_REQUIRED: the exact
 * value "true" turns it on, anything else (including unset) leaves it off.
 *
 * Deliberately independent of AIVO_AUTH_ENTRY_V2, which drives customer
 * account entry and stays on in production. With this flag off the SSO routes
 * stay in place but dormant; staff use the identity-svc admin-login path
 * (password, then a forced second factor). identity-svc keys its refusal of
 * that path on the same flag, so both sides must be set together.
 */
export function staffSsoRequired(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return env.PLATFORM_STAFF_SSO_REQUIRED === "true";
}

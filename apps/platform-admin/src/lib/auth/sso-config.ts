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

export function staffSsoRequired(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return env.AIVO_AUTH_ENTRY_V2 === "true";
}

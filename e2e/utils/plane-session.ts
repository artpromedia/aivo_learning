import { createHmac } from "node:crypto";

/**
 * Mint the platform control plane's session cookie (aivo_platform_session)
 * the same way utils/session.ts mints the customer cookie: compact HS256 JWS
 * over `{ s: payload, iat }`, byte-compatible with apps/platform-admin's
 * cookie-crypto (sealPlatformSession/openPlatformSession), signed with the
 * same COOKIE_SECRET || AUTH_SECRET resolution falling back to the app's dev
 * default. The claims must satisfy validatePlatformClaims: platform audience
 * + issuer, a PLATFORM_ADMIN_ROLES role, and mfa=true.
 */
export type PlaneRole =
  | "PLATFORM_ADMIN"
  | "DEVOPS"
  | "FINANCE"
  | "SALES"
  | "MARKETING"
  | "SUPPORT"
  | "ENGINEERING"
  | "CUSTOMER_CARE"
  | "SECURITY";

const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";
const PLACEHOLDER_SECRETS = new Set([
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  DEV_SECRET,
]);

function signingKey(): string {
  const configured = process.env.COOKIE_SECRET || process.env.AUTH_SECRET || "";
  if (!configured || PLACEHOLDER_SECRETS.has(configured)) return DEV_SECRET;
  return configured;
}

function seal(payload: unknown): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256" }), "utf8").toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ s: payload, iat: Math.floor(Date.now() / 1000) }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", signingKey()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export const PLANE_SESSION_COOKIE = "aivo_platform_session";

/**
 * A real operator account behind the session. Lanes whose BFF calls reach a
 * service that rechecks access-token authority (admin-svc, identity-svc,
 * billing-svc; docs/security/access-token-authority.md) must pass one: the
 * BFF forwards `accessToken` (or re-mints it, keeping its `sid`), and a
 * platform-role token is accepted only for a users row with that role and
 * a live sessions row named by `sid`.
 */
export interface PlaneAccount {
  userId: string;
  email: string;
  accessToken: string;
}

export function mintPlaneSession(role: PlaneRole = "PLATFORM_ADMIN", account?: PlaneAccount): string {
  return seal({
    userId: account?.userId ?? `plane-e2e-${role.toLowerCase()}`,
    role,
    tenantId: null,
    email: account?.email ?? `${role.toLowerCase()}@aivo.internal`,
    ...(account ? { accessToken: account.accessToken } : {}),
    name: `${role} Journey`,
    audience: process.env.PLATFORM_SESSION_AUDIENCE || "aivo:platform-admin",
    issuer: process.env.PLATFORM_SESSION_ISSUER || "aivo:identity-svc",
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Date.now(),
  });
}

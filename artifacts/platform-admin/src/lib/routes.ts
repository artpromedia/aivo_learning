/**
 * Route isolation for the Platform Admin host (§4).
 * ------------------------------------------------------------------
 * admin.aivolearning.com serves ONLY:
 *   /                      (redirects to /platform)
 *   /login, /login/mfa     (internal login surface)
 *   /platform/**           (the control plane)
 *   /health, /api/**       (health + server-side BFF/auth routes)
 * Everything else — /district/**, /school/**, consumer routes, public signup —
 * returns a non-disclosing 404. This is enforced in middleware in addition to
 * the fact that those routes physically do not exist in this app.
 *
 * Pure + dependency-free for exhaustive unit testing (see __tests__/routes.test.ts).
 */

const ALLOWED_EXACT = new Set(["/", "/login", "/login/mfa", "/health"]);
const ALLOWED_PREFIXES = ["/platform", "/api"];

/**
 * Probe endpoints are exempt from CF-Access enforcement AND the host allowlist:
 * kubelet probes originate inside the cluster with the pod IP as Host and no
 * Cf-Access-Jwt-Assertion. /api/ready is the readinessProbe target (F-27
 * secret gate) — without this exemption the middleware's non-disclosing 404
 * kept every pod permanently unready (staging deploy 29696111863).
 */
export function isHealthPath(pathname: string): boolean {
  return pathname === "/health" || pathname === "/api/health" || pathname === "/api/ready";
}

/** True when the path is part of the permitted Platform Admin surface. */
export function isAllowedPath(pathname: string): boolean {
  if (ALLOWED_EXACT.has(pathname)) return true;
  return ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/**
 * Routes explicitly forbidden on this host (used for clearer audit logging /
 * tests). Any customer or consumer surface requested here is a misrouting or a
 * probe and must be refused without revealing that this is the platform plane.
 */
const FORBIDDEN_PREFIXES = [
  "/district",
  "/school",
  "/parent",
  "/learner",
  "/teacher",
  "/therapist",
  "/caregiver",
  "/signup",
  "/checkout",
  "/onboarding",
  "/admin", // legacy combined-admin path must not resolve here either
];

export function isForbiddenCustomerPath(pathname: string): boolean {
  return FORBIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

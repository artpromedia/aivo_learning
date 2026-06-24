import { test, expect } from "@playwright/test";
import { authHeaders } from "../utils/session";

/**
 * Admin surfaces — deny-by-default through the BFF seam.
 *
 * The district / impersonation admin endpoints are served by identity-svc behind the
 * `/api/bff/identity` proxy. This spec proves the security envelope holds at the edge: an
 * unauthenticated request NEVER returns data — it is rejected (401/403) when the service is
 * reachable, or 502/503 when it isn't, but always an error envelope, never a 2xx leak. This
 * assertion is robust in the apps/web-only harness (the proxy returns 503 SERVICE_UNCONFIGURED
 * for an unconfigured upstream).
 *
 * Full positive RBAC (200 for the right role, 403 for the wrong one) requires the identity-svc
 * backend, so those assertions run only when E2E_ADMIN_FULL_STACK=1 and skip otherwise.
 */

// District endpoints behind requireDistrictAdmin (403 for any non-district/platform actor).
const DISTRICT_GET = [
  "/api/bff/identity/api/district/analytics/engagement",
  "/api/bff/identity/api/district/analytics/cohorts",
  "/api/bff/identity/api/district/analytics/mastery",
  "/api/bff/identity/api/district/iep/summary",
  "/api/bff/identity/api/district/iep/learners",
  "/api/bff/identity/api/district/iep/evaluations-in-progress",
  "/api/bff/identity/api/district/interventions",
];

// The impersonation history is role-scoped, not role-gated: a non-platform actor still gets 200
// but sees only their own (empty) history. Kept separate so the 403 assertion stays accurate.
const IMPERSONATION_GET = "/api/bff/identity/api/impersonation/history";

const fullStack = process.env.E2E_ADMIN_FULL_STACK === "1";

test.describe("admin RBAC — unauthenticated never leaks data", () => {
  for (const path of [...DISTRICT_GET, IMPERSONATION_GET]) {
    test(`GET ${path} → denied/unavailable without a session`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status(), "must not return 2xx without auth").toBeGreaterThanOrEqual(400);
      const body = (await res.json().catch(() => ({ status: "error" }))) as { status?: string };
      expect(body.status ?? "error").toBe("error");
    });
  }
});

test.describe("admin RBAC — role enforcement (requires the identity-svc backend)", () => {
  test.skip(!fullStack, "set E2E_ADMIN_FULL_STACK=1 with the full stack running");

  for (const path of DISTRICT_GET) {
    test(`GET ${path} as teacher → 403`, async ({ request }) => {
      const res = await request.get(path, { headers: authHeaders("teacher") });
      expect(res.status()).toBe(403);
    });
    test(`GET ${path} as district_admin → 200`, async ({ request }) => {
      const res = await request.get(path, { headers: authHeaders("district_admin") });
      expect(res.status()).toBe(200);
    });
  }

  test(`GET ${IMPERSONATION_GET} as platform_admin → 200`, async ({ request }) => {
    const res = await request.get(IMPERSONATION_GET, { headers: authHeaders("platform_admin") });
    expect(res.status()).toBe(200);
  });
});

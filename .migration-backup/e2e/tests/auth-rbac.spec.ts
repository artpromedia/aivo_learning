import { test, expect } from "@playwright/test";
import { authHeaders, LEARNER_ID } from "../utils/session";

/**
 * Deny-by-default proof across the enterprise surfaces: every protected route is 401 without a
 * session and 403 for a signed-in actor whose role lacks the permission. This is the security
 * backbone of the ported features (S1/S2/S8/S9 etc.), asserted end-to-end over HTTP.
 */

const PROTECTED_GET = [
  "/api/brain/master",
  "/api/brain/fleet",
  "/api/devices",
  `/api/progress/${LEARNER_ID}/bkt`,
  `/api/learn/surfaces/${LEARNER_ID}`,
  `/api/learn/special-needs/${LEARNER_ID}`,
];

test.describe("RBAC — unauthenticated is 401", () => {
  for (const path of PROTECTED_GET) {
    test(`GET ${path} → 401 without session`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(401);
      const body = await res.json();
      expect(body.status).toBe("error");
      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  }
});

test.describe("RBAC — wrong role is 403", () => {
  // (route, role that is authenticated but LACKS the required permission)
  const cases: Array<{ path: string; role: Parameters<typeof authHeaders>[0]; note: string }> = [
    // brain:read is held by staff/parent roles per the canonical RBAC registry
    // (apps/web/src/server/core/rbac.ts ROLE_PERMS); `learner` is the role that
    // genuinely lacks it, so it is the correct deny case here.
    { path: "/api/brain/master", role: "learner", note: "learner lacks brain:read" },
    { path: "/api/devices", role: "teacher", note: "device:manage is admin-only" },
    { path: `/api/progress/${LEARNER_ID}/bkt`, role: "learner", note: "learner lacks progress:read" },
  ];
  for (const { path, role, note } of cases) {
    test(`GET ${path} as ${role} → 403 (${note})`, async ({ request }) => {
      const res = await request.get(path, { headers: authHeaders(role) });
      expect(res.status()).toBe(403);
      const body = await res.json();
      expect(body.status).toBe("error");
      expect(body.error.code).toBe("FORBIDDEN");
    });
  }
});

/**
 * Sprint 8 — district route coverage smoke test.
 *
 * Asserts that every registered `/api/district/*` endpoint rejects an
 * unauthenticated request with 401/403, proving the global tenant-scope
 * hook is in front of all of them.
 *
 * Uses Fastify.inject against an in-process app so it runs everywhere
 * (no live :3001 required).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

// Minimum surface that MUST be present and tenant-gated. If any of
// these are not behind the hook, the test fails. Add new district
// endpoints here whenever you ship one — that's the whole point.
const DISTRICT_ROUTES: Array<[string, string]> = [
  ["GET", "/api/district/tenant"],
  ["GET", "/api/district/setup"],
  ["GET", "/api/district/settings"],
  ["PUT", "/api/district/settings"],
  ["PATCH", "/api/district/settings/complete"],
  ["GET", "/api/district/sso"],
  ["PUT", "/api/district/sso"],
  ["GET", "/api/district/admins"],
  ["POST", "/api/district/admins"],
  ["POST", "/api/district/admins/00000000-0000-0000-0000-000000000000/deactivate"],
  ["POST", "/api/district/admins/00000000-0000-0000-0000-000000000000/reactivate"],
  ["POST", "/api/district/admins/00000000-0000-0000-0000-000000000000/reset-password"],
  ["GET", "/api/district/admins/mfa-stats"],
  ["PUT", "/api/district/admins/force-mfa"],
  ["GET", "/api/district/analytics/cohorts"],
  ["GET", "/api/district/analytics/engagement"],
  ["GET", "/api/district/analytics/mastery"],
  ["GET", "/api/district/iep/summary"],
  ["GET", "/api/district/iep/learners"],
  ["GET", "/api/district/iep/evaluations-in-progress"],
  ["GET", "/api/district/interventions"],
  // Inc 41 (DIST-INVITE-001) — token-hashed staff invitation surface.
  ["POST", "/api/district/staff"],
  ["GET", "/api/district/staff/invites"],
  ["DELETE", "/api/district/staff/invites/00000000-0000-0000-0000-000000000000"],
];

async function bootstrapDistrictApp() {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictTenantScope } = await import(
    "../src/hooks/require-district-admin.js"
  );
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const app = Fastify();
  // Tenant-scope hook short-circuits before any DB access, but the
  // route registration still references `(app as any).db`.
  (app as any).db = {};
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await app.ready();
  return app;
}

test("every /api/district/* route rejects unauthenticated requests via the tenant-scope hook", async () => {
  const app = await bootstrapDistrictApp();
  try {
    for (const [method, path] of DISTRICT_ROUTES) {
      const res = await app.inject({
        method: method as any,
        url: path,
        headers: { "content-type": "application/json" },
        payload: ["POST", "PUT", "PATCH"].includes(method) ? "{}" : undefined,
      });
      assert.ok(
        res.statusCode === 401 || res.statusCode === 403,
        `${method} ${path} should be rejected without auth (got ${res.statusCode})`,
      );
    }
  } finally {
    await app.close();
  }
});


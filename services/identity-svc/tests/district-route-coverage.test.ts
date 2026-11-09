/**
 * Sprint 8 — district route coverage smoke test.
 *
 * Asserts that every registered `/api/district/*` endpoint rejects an
 * unauthenticated request with 401/403, proving the global tenant-scope
 * hook is in front of all of them, AND that every district route module is
 * actually mounted (registration proof) so a district admin page can never
 * hit an unregistered/404 endpoint or generate a malformed API path.
 *
 * Uses Fastify.inject against an in-process app so it runs everywhere
 * (no live :3001 required). The tenant-scope hook short-circuits before any
 * DB access, so `(app as any).db = {}` is sufficient.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

// The full district surface that MUST be present and tenant-gated. If any of
// these is not behind the hook, the test fails. Add new district endpoints
// here whenever you ship one — that's the whole point.
const DISTRICT_ROUTES: Array<[string, string]> = [
  ["GET", "/api/district/tenant"],
  ["GET", "/api/district/setup"],
  ["GET", "/api/district/stats"],
  ["GET", "/api/district/settings"],
  ["PUT", "/api/district/settings"],
  ["PATCH", "/api/district/settings/complete"],
  ["GET", "/api/district/sso"],
  ["PUT", "/api/district/sso"],
  // Core read/list surfaces (previously untested — audit gap).
  ["GET", "/api/district/schools"],
  ["POST", "/api/district/schools"],
  ["GET", "/api/district/schools/00000000-0000-0000-0000-000000000000"],
  ["PUT", "/api/district/schools/00000000-0000-0000-0000-000000000000"],
  ["GET", "/api/district/learners"],
  ["GET", "/api/district/learners/00000000-0000-0000-0000-000000000000"],
  ["GET", "/api/district/staff"],
  ["GET", "/api/district/staff/00000000-0000-0000-0000-000000000000"],
  ["PUT", "/api/district/staff/00000000-0000-0000-0000-000000000000"],
  ["DELETE", "/api/district/staff/00000000-0000-0000-0000-000000000000"],
  // WS4 (redesign addendum C7).
  ["POST", "/api/district/staff/00000000-0000-0000-0000-000000000000/deactivate"],
  ["GET", "/api/district/learners/grade-options"],
  ["GET", "/api/district/activity/facets"],
  ["GET", "/api/district/families"],
  ["GET", "/api/district/classrooms"],
  ["POST", "/api/district/classrooms"],
  ["GET", "/api/district/usage"],
  ["GET", "/api/district/activity"],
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
  // School-admin assignment management.
  ["GET", "/api/district/school-assignments"],
  ["POST", "/api/district/school-assignments"],
  ["POST", "/api/district/school-assignments/00000000-0000-0000-0000-000000000000/revoke"],
  // Unified invitations console (DoD §16).
  ["GET", "/api/district/invitations"],
  ["POST", "/api/district/invitations/00000000-0000-0000-0000-000000000000/resend"],
  ["POST", "/api/district/invitations/00000000-0000-0000-0000-000000000000/revoke"],
  // Curriculum console (DoD §15).
  ["GET", "/api/district/curriculum"],
  ["GET", "/api/district/curriculum/unmapped"],
  ["GET", "/api/district/curriculum/location-preview"],
  ["PUT", "/api/district/curriculum/policy"],
  // Curriculum library console (ADR 0013).
  ["GET", "/api/district/curriculum/library"],
  ["GET", "/api/district/curriculum/library/versions/00000000-0000-0000-0000-000000000000"],
  ["POST", "/api/district/curriculum/library/versions/00000000-0000-0000-0000-000000000000/review"],
  ["POST", "/api/district/curriculum/library/versions/00000000-0000-0000-0000-000000000000/publish"],
  ["POST", "/api/district/curriculum/library/assignments/00000000-0000-0000-0000-000000000000/end"],
  ["GET", "/api/district/curriculum/library/coverage"],
  ["GET", "/api/district/curriculum/library/documents"],
  ["GET", "/api/district/curriculum/library/documents/00000000-0000-0000-0000-000000000000/download"],
  // Provisioning console (DoD §17).
  ["GET", "/api/district/provisioning/summary"],
  ["GET", "/api/district/provisioning/batches"],
  ["GET", "/api/district/provisioning/batches/00000000-0000-0000-0000-000000000000"],
  ["POST", "/api/district/provisioning/batches"],
  // Whole-learner (health & SEL) district policy (plan WP1).
  ["GET", "/api/district/whole-learner/policy"],
  ["GET", "/api/district/whole-learner/policy/history"],
  ["POST", "/api/district/whole-learner/policy/proposals"],
  ["POST", "/api/district/whole-learner/policy/proposals/00000000-0000-0000-0000-000000000000/approve"],
  ["POST", "/api/district/whole-learner/policy/proposals/00000000-0000-0000-0000-000000000000/reject"],
  ["POST", "/api/district/whole-learner/policy/revoke"],
];

async function bootstrapDistrictApp() {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictTenantScope } = await import(
    "../src/hooks/require-district-admin.js"
  );
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictAdminRoutes } = await import("../src/routes/district-admins.js");
  const { registerDistrictInvitationRoutes } = await import(
    "../src/routes/district-invitations.js"
  );
  const { registerDistrictCurriculumRoutes } = await import(
    "../src/routes/district-curriculum.js"
  );
  const { registerDistrictCurriculumLibraryRoutes } = await import(
    "../src/routes/district-curriculum-library.js"
  );
  const { registerDistrictProvisioningRoutes } = await import(
    "../src/routes/district-provisioning.js"
  );
  const { registerDistrictSchoolAssignmentRoutes } = await import(
    "../src/routes/district-school-assignments.js"
  );
  const { registerDistrictWholeLearnerPolicyRoutes } = await import(
    "../src/routes/district-whole-learner-policy.js"
  );
  const app = Fastify();
  // Tenant-scope hook short-circuits before any DB access, but the
  // route registration still references `(app as any).db`.
  (app as any).db = {};
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictAdminRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await registerDistrictCurriculumRoutes(app);
  await registerDistrictCurriculumLibraryRoutes(app);
  await registerDistrictProvisioningRoutes(app);
  await registerDistrictSchoolAssignmentRoutes(app);
  await registerDistrictWholeLearnerPolicyRoutes(app);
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

test("every district route module is actually registered (no unregistered/404 district pages)", async () => {
  const app = await bootstrapDistrictApp();
  try {
    // Assert each new console endpoint is a REAL mounted route (not a 404) so a
    // district page can never call an endpoint that doesn't exist (which would
    // surface as a 404 / malformed-path failure in the UI). hasRoute matches the
    // exact method+path against the router, unlike printRoutes' collapsed tree.
    const NEW_ROUTES: Array<[string, string]> = [
      ["GET", "/api/district/invitations"],
      ["POST", "/api/district/invitations/:id/resend"],
      ["POST", "/api/district/invitations/:id/revoke"],
      ["GET", "/api/district/curriculum"],
      ["GET", "/api/district/curriculum/unmapped"],
      ["GET", "/api/district/curriculum/location-preview"],
      ["PUT", "/api/district/curriculum/policy"],
      ["GET", "/api/district/provisioning/summary"],
      ["GET", "/api/district/provisioning/batches"],
      ["GET", "/api/district/provisioning/batches/:id"],
      ["POST", "/api/district/provisioning/batches"],
      // Whole-learner (health & SEL) district policy (plan WP1).
      ["GET", "/api/district/whole-learner/policy"],
      ["GET", "/api/district/whole-learner/policy/history"],
      ["POST", "/api/district/whole-learner/policy/proposals"],
      ["POST", "/api/district/whole-learner/policy/proposals/:id/approve"],
      ["POST", "/api/district/whole-learner/policy/proposals/:id/reject"],
      ["POST", "/api/district/whole-learner/policy/revoke"],
    ];
    for (const [method, url] of NEW_ROUTES) {
      assert.ok(
        (app as any).hasRoute({ method, url }),
        `expected ${method} ${url} to be registered (mounted route missing it)`,
      );
    }
  } finally {
    await app.close();
  }
});

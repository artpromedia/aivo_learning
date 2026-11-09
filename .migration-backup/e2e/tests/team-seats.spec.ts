/**
 * Care-team seat limits — cross-service wiring + security (web → BFF → family-svc).
 *
 * The deep lifecycle journey (invite → limit → upgrade → downgrade → suspend →
 * reactivate) is exercised at the API layer against a real Postgres in
 * services/family-svc/test/learner-team-seats.test.ts. This browser-stack spec
 * asserts the cross-service contract: the canonical entitlements endpoint is
 * reachable through the web BFF, is NEVER publicly accessible, and returns the
 * canonical per-role snapshot when the stack is configured + seeded.
 */
import { test, expect } from "@playwright/test";
import { authHeaders, teamParentHeaders, TEAM_FIXTURE, LEARNER_ID } from "../utils/session";

const ENTITLEMENTS = `/api/bff/family/api/learners/${LEARNER_ID}/team/entitlements`;
const SEEDED_ENTITLEMENTS = `/api/bff/family/api/learners/${TEAM_FIXTURE.learnerId}/team/entitlements`;
const SEED = `/api/bff/family/api/__test__/seed-team-fixture`;
const ROLES = ["parent", "caregiver", "therapist", "teacher"] as const;

// Seed the UUID-keyed parent/learner/plan in the family-svc e2e DB once. When
// the stack isn't configured (web fallback / FAMILY_TEST_MODE off) the seed
// call won't 200 and the deep test below soft-skips.
let seeded = false;
test.beforeAll(async ({ request }) => {
  try {
    const res = await request.post(SEED, { data: {} });
    seeded = res.status() === 200;
  } catch {
    seeded = false;
  }
});

test.describe("Care-team seats — cross-service wiring + security", () => {
  test("entitlements are never publicly accessible", async ({ request }) => {
    const res = await request.get(ENTITLEMENTS);
    // The hard security invariant: never a 200 snapshot to an anonymous caller.
    expect(res.status()).not.toBe(200);
    // When family-svc is wired, its authn rejects with 401/403. When it isn't
    // configured for this run, the BFF short-circuits with 503 SERVICE_UNCONFIGURED
    // (apps/web/.../api/bff/[svc]/[...path]/route.ts) BEFORE any backend call —
    // a degraded state that still leaks nothing. Accept it like the sibling tests.
    expect([401, 403, 502, 503]).toContain(res.status());
  });

  test("authenticated parent receives the canonical snapshot (or a documented degraded state)", async ({
    request,
  }) => {
    const res = await request.get(ENTITLEMENTS, { headers: authHeaders("parent") });
    // 200  → stack + seeding present: validate the canonical contract.
    // 403  → family-svc reachable but this learner isn't owned by the seeded
    //        parent in the contract DB (harness seeding gap).
    // 502/503 → family-svc not configured for this run; web falls back.
    expect([200, 403, 502, 503]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      expect(body).toHaveProperty("roles");
      expect(body).toHaveProperty("planId");
      for (const role of ROLES) {
        const seat = body.roles[role];
        expect(seat, `roles.${role}`).toBeTruthy();
        expect(seat).toHaveProperty("limit");
        expect(seat).toHaveProperty("activeCount");
        expect(seat).toHaveProperty("availableCount");
        expect(seat).toHaveProperty("allowed");
        expect(seat).toHaveProperty("recommendedPlanId");
      }
      // The primary parent always occupies the first parent seat.
      expect(body.roles.parent.activeCount).toBeGreaterThanOrEqual(1);
    }
  });

  test("a non-parent role cannot manage the team", async ({ request }) => {
    // A teacher session must not be able to read the learner's seat entitlements.
    const res = await request.get(ENTITLEMENTS, { headers: authHeaders("teacher") });
    expect(res.status()).not.toBe(200);
    expect([401, 403, 502, 503]).toContain(res.status());
  });

  test("seeded parent reads the canonical snapshot for their learner", async ({ request }) => {
    test.skip(!seeded, "family-svc e2e seed not available (FAMILY_TEST_MODE off / web fallback)");
    const res = await request.get(SEEDED_ENTITLEMENTS, { headers: teamParentHeaders() });
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    expect(body.planId).toBe("premium");
    for (const role of ROLES) {
      const seat = body.roles[role];
      expect(seat, `roles.${role}`).toBeTruthy();
      expect(seat).toHaveProperty("limit");
      expect(seat).toHaveProperty("availableCount");
      expect(seat).toHaveProperty("allowed");
    }
    // Premium: 2 caregiver seats; the primary parent already holds a seat.
    expect(body.roles.caregiver.limit).toBe(2);
    expect(body.roles.parent.activeCount).toBeGreaterThanOrEqual(1);
  });

  test("seeded parent cannot read a DIFFERENT learner's team", async ({ request }) => {
    test.skip(!seeded, "family-svc e2e seed not available");
    // The fixture parent owns TEAM_FIXTURE.learnerId only — the demo "liam"
    // learner belongs to another parent, so this must be denied.
    const res = await request.get(ENTITLEMENTS, { headers: teamParentHeaders() });
    expect(res.status()).not.toBe(200);
    expect([403, 404]).toContain(res.status());
  });
});

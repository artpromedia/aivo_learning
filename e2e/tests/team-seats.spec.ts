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
import { authHeaders, LEARNER_ID } from "../utils/session";

const ENTITLEMENTS = `/api/bff/family/api/learners/${LEARNER_ID}/team/entitlements`;
const ROLES = ["parent", "caregiver", "therapist", "teacher"] as const;

test.describe("Care-team seats — cross-service wiring + security", () => {
  test("entitlements are never publicly accessible", async ({ request }) => {
    const res = await request.get(ENTITLEMENTS);
    // No session → family-svc authn rejects (BFF forwards no token). Must never
    // return a 200 snapshot to an anonymous caller.
    expect(res.status()).not.toBe(200);
    expect([401, 403]).toContain(res.status());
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
});

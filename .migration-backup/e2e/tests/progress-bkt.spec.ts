import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Standards & progress — Bayesian Knowledge Tracing (S8). progress:read (staff/admin, NOT learner).
 * Asserts the calibrated mastery series computed from the seeded CBM probes.
 */
test("GET /api/progress/:learner/bkt as teacher → 200 with BKT series", async ({ request }) => {
  const res = await request.get(`/api/progress/${LEARNER_ID}/bkt`, { headers: authHeaders("teacher") });
  const series = await expectOk<Array<{ seriesId: string; subject: string; pKnown: number; observations: number }>>(res);
  expect(Array.isArray(series)).toBe(true);
  for (const s of series) {
    expect(typeof s.seriesId).toBe("string");
    expect(typeof s.subject).toBe("string");
    expect(s.pKnown).toBeGreaterThanOrEqual(0);
    expect(s.pKnown).toBeLessThanOrEqual(100);
    expect(s.observations).toBeGreaterThanOrEqual(0);
  }
});

test("GET /api/progress/:learner/bkt as learner → 403 (no progress:read)", async ({ request }) => {
  const res = await request.get(`/api/progress/${LEARNER_ID}/bkt`, { headers: authHeaders("learner") });
  expect(res.status()).toBe(403);
});

import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Scenario E — entitlement + weekly usage, enforced server-side.
 *
 * Seeded learners are on the Free plan (no plan assignment row): core
 * tutors (Nova + Sage) are metered against the 3600-second weekly pool;
 * every other tutor prepares as subscription_needed. Deep pool-exhaustion
 * mechanics (reserve → heartbeat → deny) are covered by the DB-backed
 * suites: services/learning-svc/tests/{lesson-shell,usage-ledger}.test.ts.
 */

test("Free plan: non-core tutor prepares as subscription_needed (deep-link guard)", async ({ request }) => {
  const prep = await expectOk<{ status: string; lesson?: unknown; stateContext?: { reason?: string } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "spark" },
    }),
  );
  expect(prep.status).toBe("subscription_needed");
  expect(prep.lesson).toBeUndefined();
});

test("Free plan: core tutor is metered — usage snapshot rides the ready payload", async ({ request }) => {
  const prep = await expectOk<{
    status: string;
    usage: { usageLimited: boolean; remainingSeconds: number | null; weeklyLimitSeconds: number | null; resetsAt: string | null } | null;
  }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  expect(prep.status).toBe("ready");
  expect(prep.usage?.usageLimited).toBe(true);
  expect(prep.usage?.weeklyLimitSeconds).toBe(3600);
  expect(prep.usage?.remainingSeconds).not.toBeNull();
  expect(prep.usage?.remainingSeconds!).toBeLessThanOrEqual(3600);
  // The reset day feeds the celebration copy ("resets Monday").
  expect(prep.usage?.resetsAt).toBeTruthy();
});

test("every one of the 14 tutors resolves to a shell definition (registry-complete gating)", async ({ request }) => {
  const registry = await expectOk<{ tutors: Array<{ slug: string }> }>(
    await request.get("/api/lesson-shell/tutors", { headers: authHeaders("learner") }),
  );
  for (const tutor of registry.tutors) {
    const prep = await expectOk<{ status: string }>(
      await request.post("/api/lesson-shell/prepare", {
        headers: authHeaders("learner"),
        data: { learnerId: LEARNER_ID, tutorSlug: tutor.slug },
      }),
    );
    // Free plan: nova/sage → ready|resume; everything else must be the
    // explicit entitlement state — never an error, never a chat.
    if (tutor.slug === "nova" || tutor.slug === "sage") {
      expect(["ready", "resume"]).toContain(prep.status);
    } else {
      expect(prep.status).toBe("subscription_needed");
    }
  }
});

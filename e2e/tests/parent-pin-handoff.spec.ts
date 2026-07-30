import { test, expect } from "@playwright/test";
import { authHeaders } from "../utils/session";

/**
 * Parent → homework → learner PIN handoff (link-context defects).
 *
 * The PIN-gate deep links used to be bare `/onboarding/pin-gate` hrefs, so the
 * gate lost the learner's identity and substituted the FIRST learner on the
 * roster. This spec proves — over HTTP, in the browserless `api` project —
 * that the server-rendered learner-profile layout now emits a PARAMETERIZED
 * link carrying exactly the learner being viewed, for more than one child of
 * the same seeded parent (ppl-sarah guards liam AND maya), and that no bare
 * pin-gate href remains on the page.
 *
 * Scope note: the homework rows, the pin-gate picker, and the PIN keypad are
 * client components (not present in SSR HTML), and `signInLearner` is a server
 * action (not black-box invokable without its build-time action id) — this
 * project has no browser to click through them. That half of the handoff is
 * covered by unit tests against the real action + PGlite in
 * apps/web/src/lib/auth/learner-return-to.test.ts (validator accept/reject
 * matrix, and signInLearner redirecting to the validated returnTo).
 */

const CASES = [
  { learnerId: "liam", name: "Liam" },
  { learnerId: "maya", name: "Maya" },
] as const;

for (const { learnerId, name } of CASES) {
  test(`learner-profile layout links the PIN gate with ${learnerId}'s own identity`, async ({ request }) => {
    const res = await request.get(`/parent/learners/${learnerId}/homework`, {
      headers: authHeaders("parent"),
    });
    expect(res.status()).toBe(200);
    const html = await res.text();

    // The "Open learning space" button (server component) carries the exact
    // learner + name. `&` is entity-encoded inside SSR attribute values.
    expect(html).toContain(`/onboarding/pin-gate?learnerId=${learnerId}`);
    expect(html).toMatch(new RegExp(`learnerId=${learnerId}&(?:amp;)?name=${name}`));

    // No context-free pin-gate link is left anywhere on the rendered page —
    // a bare href is exactly the defect (first-learner substitution downstream).
    expect(html).not.toContain('href="/onboarding/pin-gate"');
  });
}

test("the profile layout is auth-gated (no PIN-gate link leaks to anonymous)", async ({ request }) => {
  const res = await request.get("/parent/learners/liam/homework", { maxRedirects: 0 });
  expect(res.status()).toBeGreaterThanOrEqual(300);
  expect(res.status()).toBeLessThan(400);
  expect(res.headers()["location"]).toContain("/signin");
});

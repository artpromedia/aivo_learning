import { test, expect } from "@playwright/test";
import { authHeaders, LEARNER_ID } from "../utils/session";

// liam's seeded guardians are ["sarah", "grandma-lee"] (apps/web seed.ts) —
// guardian-scoped billing reads must authenticate as an actual guardian.
const GUARDIAN_ID = "sarah";

/**
 * Parent subscription / 30-day trial / Free-package surfaces, black-box over
 * the BFF in the self-contained topology (no BILLING_SVC_URL, no Stripe).
 *
 * What this proves end-to-end over HTTP:
 *   - the per-learner plan read defaults to the REAL Free plan (no
 *     subscription rows = Free, never "none"/locked);
 *   - checkout enforces explicit trial/price consent (TERMS_NOT_ACCEPTED)
 *     and answers honestly when no payment provider is configured — no
 *     fake success states anywhere on the money path;
 *   - non-purchasable plans are rejected server-side;
 *   - the weekly-usage read is honest when the ledger is unreachable
 *     (503 usage_unavailable, never a fabricated fresh quota);
 *   - cancel/resume answer honestly without a provider (503) instead of
 *     fabricating {cancelled:true};
 *   - billing mutations are permission-gated (401 unauthenticated,
 *     403 for roles without billing:manage).
 *
 * The full lifecycle with a live provider (trial persistence + consent,
 * conversion, dunning, paused mapping) is covered DB-backed in
 * services/billing-svc/tests/trial-lifecycle.test.ts, and the Free-plan
 * quota enforcement in services/learning-svc/tests/usage-ledger.test.ts +
 * services/tutor-svc/tests/free-plan-gate.test.ts.
 */

async function errCode(res: { json(): Promise<any> }): Promise<string | undefined> {
  const body = await res.json().catch(() => null);
  return body?.error?.code ?? body?.code;
}

// ── plan reads ───────────────────────────────────────────────────────────────

test("learner plan read defaults to the Free plan (no subscription rows)", async ({ request }) => {
  const res = await request.get(`/api/billing/learners/${LEARNER_ID}/plan`, {
    headers: authHeaders("parent", GUARDIAN_ID),
  });
  expect(res.status()).toBe(200);
  const body = await res.json();
  const plan = body?.data ?? body;
  expect(plan.planId ?? plan.plan).toBe("free");
});

test("weekly usage read is honest when the ledger is unreachable (no fabricated quota)", async ({ request }) => {
  const res = await request.get(`/api/billing/learners/${LEARNER_ID}/usage`, {
    headers: authHeaders("parent", GUARDIAN_ID),
  });
  expect(res.status()).toBe(503);
  expect(await errCode(res)).toBe("usage_unavailable");
});

test("weekly usage read requires a session", async ({ request }) => {
  const res = await request.get(`/api/billing/learners/${LEARNER_ID}/usage`);
  expect(res.status()).toBe(401);
});

// ── checkout: consent + honest provider states ───────────────────────────────

test("checkout without explicit consent → 400 TERMS_NOT_ACCEPTED", async ({ request }) => {
  const res = await request.post(`/api/billing/checkout/session`, {
    headers: authHeaders("parent", GUARDIAN_ID),
    data: { planId: "pro", learnerId: LEARNER_ID },
  });
  expect(res.status()).toBe(400);
  expect(await errCode(res)).toBe("TERMS_NOT_ACCEPTED");
});

test("checkout of a non-purchasable plan → 400 PLAN_NOT_SELF_SERVE", async ({ request }) => {
  const res = await request.post(`/api/billing/checkout/session`, {
    headers: authHeaders("parent", GUARDIAN_ID),
    data: { planId: "free", learnerId: LEARNER_ID, termsAccepted: true },
  });
  expect(res.status()).toBe(400);
  // Rejected either by the body schema (VALIDATION) or the handler
  // (PLAN_NOT_SELF_SERVE) — both are honest 400s, never a checkout.
  expect(["PLAN_NOT_SELF_SERVE", "VALIDATION"]).toContain(await errCode(res));
});

test("checkout with consent but no payment provider → actionable failure, never fake success", async ({ request }) => {
  const res = await request.post(`/api/billing/checkout/session`, {
    headers: authHeaders("parent", GUARDIAN_ID),
    data: { planId: "pro", learnerId: LEARNER_ID, termsAccepted: true },
  });
  // Self-contained topology has no STRIPE_SECRET_KEY: the route must fail
  // loud (5xx with an actionable code), and must NEVER return a checkoutUrl.
  expect(res.status()).toBeGreaterThanOrEqual(500);
  const body = await res.json().catch(() => null);
  expect(body?.data?.checkoutUrl ?? body?.checkoutUrl).toBeUndefined();
});

test("checkout is billing-manager-gated: learner session → 403", async ({ request }) => {
  const res = await request.post(`/api/billing/checkout/session`, {
    headers: authHeaders("learner"),
    data: { planId: "pro", learnerId: LEARNER_ID, termsAccepted: true },
  });
  expect(res.status()).toBe(403);
});

// ── cancel / resume: honest without a provider, permission-gated ─────────────

test("cancel answers honestly with no provider configured (503, not fake success)", async ({ request }) => {
  const res = await request.post(`/api/billing/subscription/cancel`, {
    headers: authHeaders("parent", GUARDIAN_ID),
    data: {},
  });
  expect(res.status()).toBe(503);
  expect(await errCode(res)).toBe("BILLING_UNCONFIGURED");
});

test("cancel is billing-manager-gated: learner session → 403", async ({ request }) => {
  const res = await request.post(`/api/billing/subscription/cancel`, {
    headers: authHeaders("learner"),
    data: {},
  });
  expect(res.status()).toBe(403);
});

test("resume is billing-manager-gated and honest without a provider", async ({ request }) => {
  const denied = await request.post(`/api/billing/subscription/resume`, {
    headers: authHeaders("learner"),
    data: {},
  });
  expect(denied.status()).toBe(403);

  const unconfigured = await request.post(`/api/billing/subscription/resume`, {
    headers: authHeaders("parent", GUARDIAN_ID),
    data: {},
  });
  expect(unconfigured.status()).toBe(503);
});

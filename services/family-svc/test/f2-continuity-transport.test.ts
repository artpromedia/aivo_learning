/**
 * F2 — default continuity transport against billing-svc's provider-transition
 * contract (no database; fetch is injected). Covers the service-caller
 * headers family-svc presents and how each billing answer is classified:
 *   200                       → applied
 *   409 TRANSITION_NOOP       → applied (already landed on an earlier attempt)
 *   409 other / 401 / 403     → failed, not retryable
 *   503                       → failed, retryable
 *   BILLING_SVC_URL unset     → failed, retryable (never silently skipped)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDefaultContinuityTransport } from "../src/services/continuity/transport.js";

const ENV = { BILLING_SVC_URL: "http://billing.test/", INTERNAL_SERVICE_TOKEN: "f2-transport-token" } as NodeJS.ProcessEnv;
const INPUT = {
  transitionId: "11111111-1111-4111-8111-111111111111",
  learnerId: "22222222-2222-4222-8222-222222222222",
  tenantId: "33333333-3333-4333-8333-333333333333",
  toProviderOwnership: "aivo:household",
};

function fakeFetch(status: number, body: unknown, seen: Array<{ url: string; headers: Record<string, string>; body: unknown }>) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}

const noSleep = async () => {};

test("F2 transport: presents family-svc service identity, learner tenant and a per-transition idempotency key", async () => {
  const prev = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN = ENV.INTERNAL_SERVICE_TOKEN;
  try {
    const seen: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
    const t = createDefaultContinuityTransport(ENV, { fetchImpl: fakeFetch(200, { learnerSubscriptionId: "ls-1" }, seen), sleep: noSleep });
    const r = await t.payerTransition(INPUT);
    assert.deepEqual(r, { ok: true, detail: { httpStatus: 200, learnerSubscriptionId: "ls-1" } });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, `http://billing.test/api/billing/learners/${INPUT.learnerId}/provider-transition`);
    assert.equal(seen[0].headers["x-internal-service"], "family-svc");
    assert.equal(seen[0].headers["x-aivo-audience"], "billing-svc");
    assert.equal(seen[0].headers["x-tenant-id"], INPUT.tenantId);
    assert.equal(seen[0].headers["x-idempotency-key"], `${INPUT.transitionId}:plan_assignment_transitioned`);
    assert.equal(seen[0].headers["x-service-token"], ENV.INTERNAL_SERVICE_TOKEN);
    assert.deepEqual(seen[0].body, { to: "aivo:household" });
  } finally {
    if (prev === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prev;
  }
});

test("F2 transport: 409 TRANSITION_NOOP on a retried commit is 'already applied'; other refusals are terminal failures", async () => {
  const seen: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
  const noop = await createDefaultContinuityTransport(ENV, {
    fetchImpl: fakeFetch(409, { error: "Subscription already has provider ownership aivo:household", code: "TRANSITION_NOOP" }, seen),
    sleep: noSleep,
  }).payerTransition(INPUT);
  assert.deepEqual(noop, { ok: true, detail: { httpStatus: 409, alreadyApplied: true, learnerSubscriptionId: null } });

  const noOwner = await createDefaultContinuityTransport(ENV, {
    fetchImpl: fakeFetch(409, { error: "Learner has no billing owner", code: "NO_BILLING_OWNER" }, seen),
    sleep: noSleep,
  }).payerTransition(INPUT);
  assert.equal(noOwner.ok, false);
  assert.equal(noOwner.ok === false && noOwner.status, "failed");
  assert.equal(noOwner.ok === false && noOwner.status === "failed" && noOwner.retryable, false);
  assert.match(String(noOwner.ok === false && noOwner.status === "failed" ? noOwner.detail?.bodyExcerpt : ""), /NO_BILLING_OWNER/);

  const unauthorised = await createDefaultContinuityTransport(ENV, {
    fetchImpl: fakeFetch(401, { error: "Invalid service token", code: "SERVICE_TOKEN_INVALID" }, seen),
    sleep: noSleep,
  }).payerTransition(INPUT);
  assert.equal(unauthorised.ok === false && unauthorised.status === "failed" && unauthorised.retryable, false);
});

test("F2 transport: 503 is retryable; an unset BILLING_SVC_URL fails closed and retryable, never skips", async () => {
  const seen: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
  const down = await createDefaultContinuityTransport(ENV, { fetchImpl: fakeFetch(503, { error: "down" }, seen), sleep: noSleep }).payerTransition(INPUT);
  assert.equal(down.ok, false);
  assert.equal(down.ok === false && down.status === "failed" && down.retryable, true);
  assert.equal(seen.length, 3, "bounded retries on 503");

  const unset = await createDefaultContinuityTransport({} as NodeJS.ProcessEnv, { fetchImpl: fakeFetch(200, {}, seen), sleep: noSleep }).payerTransition(INPUT);
  assert.deepEqual(unset, { ok: false, status: "failed", error: "billing_svc_url_unset", retryable: true });
  assert.equal(seen.length, 3, "no call is made without a configured URL");
});

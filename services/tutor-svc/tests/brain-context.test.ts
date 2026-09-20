/**
 * F06a — the shared brain-profile fetch distinguishes the five states
 * instead of collapsing 401/403/404/5xx/network/staleness into `{}`:
 *
 *   usable | stale | not_assessed | unauthorized | unavailable
 *
 * Every non-usable state still returns `context: {}` (downstream shape
 * unchanged — deterministic tutoring serves), and the legacy wrapper
 * `fetchBrainContext` keeps its exact old contract.
 */
process.env.NODE_ENV = "test";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";

import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  fetchBrainContext,
  fetchBrainContextDetailed,
  brainIdentityFrom,
} from "../src/lib/brain.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";

// ---- fetch stub (tests/curriculum-context-resolver.test.ts pattern) -------
type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;

function installFetchStub(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response> | Error,
) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    const out = await handler(url, init);
    if (out instanceof Error) throw out;
    return out;
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

/** brain-svc's real 200 shape: top-level keys camelCased, no wrapper. */
const APPROVED_ROW = {
  id: "brain-1",
  version: 7,
  approvalStatus: "approved",
  learningProfileRevisionId: "22222222-2222-4222-8222-222222222222",
  functioningLevelProfile: { level: "SUPPORTED" },
  masteryLevels: { "ccss-math.K.CC.B.4": 0.3 },
  updatedAt: "2026-09-18T12:00:00Z",
};

describe("fetchBrainContextDetailed — profile state mapping", () => {
  afterEach(() => {
    restoreFetch();
    delete process.env.AIVO_BRAIN_CONTEXT_STALE_DAYS;
  });

  it("200 → usable, with snake_case normalization and identity extraction", async () => {
    installFetchStub((url) => {
      assert.ok(url.includes(`/api/brain/${LEARNER}?approved=true`));
      return jsonResponse(APPROVED_ROW);
    });
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "usable");
    assert.deepEqual(
      (result.context.functioning_level_profile as { level: string }).level,
      "SUPPORTED",
    );
    assert.equal(result.context.approval_status, "approved");
    const identity = brainIdentityFrom(result.context);
    assert.equal(identity.brainStateId, "brain-1");
    assert.equal(identity.brainVersion, 7);
    assert.equal(identity.profileRevisionId, "22222222-2222-4222-8222-222222222222");
  });

  it("401 and 403 → unauthorized (deployment misconfiguration is visible, not silent)", async () => {
    for (const status of [401, 403]) {
      installFetchStub(() => jsonResponse({ detail: "nope" }, { status }));
      const result = await fetchBrainContextDetailed(LEARNER);
      assert.equal(result.state, "unauthorized", `status ${status}`);
      assert.deepEqual(result.context, {});
    }
  });

  it("404 → not_assessed (no brain state / no approved revision)", async () => {
    installFetchStub(() => jsonResponse({ detail: "Brain state not found" }, { status: 404 }));
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "not_assessed");
    assert.deepEqual(result.context, {});
  });

  it("5xx → unavailable", async () => {
    installFetchStub(() => jsonResponse({ detail: "boom" }, { status: 500 }));
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "unavailable");
    assert.deepEqual(result.context, {});
  });

  it("network failure → unavailable", async () => {
    installFetchStub(() => new Error("ECONNREFUSED"));
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "unavailable");
    assert.deepEqual(result.context, {});
  });

  it("stale downgrade is OPT-IN: without the env an old approved row stays usable", async () => {
    installFetchStub(() =>
      jsonResponse({ ...APPROVED_ROW, updatedAt: "2020-01-01T00:00:00Z" }),
    );
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "usable");
  });

  it("AIVO_BRAIN_CONTEXT_STALE_DAYS downgrades an old approved row to stale (context withheld)", async () => {
    process.env.AIVO_BRAIN_CONTEXT_STALE_DAYS = "30";
    installFetchStub(() =>
      jsonResponse({ ...APPROVED_ROW, updatedAt: "2020-01-01T00:00:00Z" }),
    );
    const stale = await fetchBrainContextDetailed(LEARNER);
    assert.equal(stale.state, "stale");
    // The stale profile is NOT served as current personalization.
    assert.deepEqual(stale.context, {});

    // A fresh row under the same policy stays usable.
    installFetchStub(() =>
      jsonResponse({ ...APPROVED_ROW, updatedAt: new Date().toISOString() }),
    );
    const fresh = await fetchBrainContextDetailed(LEARNER);
    assert.equal(fresh.state, "usable");
  });

  it("legacy wrapper keeps the exact old contract: bare context or {}", async () => {
    installFetchStub(() => jsonResponse(APPROVED_ROW));
    const usable = await fetchBrainContext(LEARNER);
    assert.equal(usable.approval_status, "approved");

    installFetchStub(() => jsonResponse({ detail: "nope" }, { status: 401 }));
    assert.deepEqual(await fetchBrainContext(LEARNER), {});

    installFetchStub(() => new Error("ECONNRESET"));
    assert.deepEqual(await fetchBrainContext(LEARNER), {});
  });

  it("honors a legacy `state` wrapper defensively", async () => {
    installFetchStub(() => jsonResponse({ state: APPROVED_ROW }));
    const result = await fetchBrainContextDetailed(LEARNER);
    assert.equal(result.state, "usable");
    assert.equal(result.context.approval_status, "approved");
  });
});

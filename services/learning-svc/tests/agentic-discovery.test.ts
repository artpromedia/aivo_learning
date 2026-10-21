/**
 * Agentic discovery on learning-svc's prepare (platform follow-up — the
 * agent session must be reachable from the primary lesson path).
 *
 * Pins the honest-failure contract: only tutor-svc's explicit
 * `available: true` with a same-origin route advertises a session; every
 * failure (unconfigured, no token in production, non-2xx, malformed body,
 * thrown fetch, unusable route) reads unavailable and never throws.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAgenticForPrepare } from "../src/services/agentic-discovery.js";

const env = { TUTOR_SVC_URL: "http://tutor-svc:3000/", INTERNAL_SERVICE_TOKEN: "tok", NODE_ENV: "test" };

function fakeFetch(status: number, body: unknown, seen?: Array<{ url: string; headers: Record<string, string> }>): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    seen?.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

test("advertises the agent session only on tutor-svc's explicit yes, via the service-authenticated probe", async () => {
  const seen: Array<{ url: string; headers: Record<string, string> }> = [];
  const r = await resolveAgenticForPrepare("spark", {
    env,
    fetchImpl: fakeFetch(200, { available: true, sessionRoute: "/api/tutor/agent/session", profileVersion: "spark-agent@3" }, seen),
  });
  assert.deepEqual(r, { available: true, sessionRoute: "/api/tutor/agent/session", profileVersion: "spark-agent@3" });
  assert.equal(seen[0]!.url, "http://tutor-svc:3000/api/tutor/agent/availability?tutorKey=spark");
  assert.equal(seen[0]!.headers["x-service-token"], "tok");
  assert.equal(seen[0]!.headers["x-internal-service"], "learning-svc");
});

test("a withheld tutor carries tutor-svc's own reason", async () => {
  const r = await resolveAgenticForPrepare("nova", {
    env,
    fetchImpl: fakeFetch(200, { available: false, reason: "agentic rollout flag is off" }),
  });
  assert.deepEqual(r, { available: false, reason: "agentic rollout flag is off" });
});

test("every failure is an honest 'unreachable', never a thrown error or an invented yes", async () => {
  const unreachable = { available: false, reason: "tutor-svc unreachable" };
  assert.deepEqual(await resolveAgenticForPrepare("spark", { env: { ...env, TUTOR_SVC_URL: "" } }), unreachable);
  assert.deepEqual(
    await resolveAgenticForPrepare("spark", { env: { TUTOR_SVC_URL: "http://t", NODE_ENV: "production" } }),
    unreachable,
    "no service token in production → no call",
  );
  assert.deepEqual(await resolveAgenticForPrepare("spark", { env, fetchImpl: fakeFetch(503, {}) }), unreachable);
  assert.deepEqual(await resolveAgenticForPrepare("spark", { env, fetchImpl: fakeFetch(200, "not json") }), unreachable);
  const throwing = (async () => {
    throw new Error("ECONNREFUSED");
  }) as unknown as typeof fetch;
  assert.deepEqual(await resolveAgenticForPrepare("spark", { env, fetchImpl: throwing }), unreachable);
  // An off-origin or malformed route is never advertised to a client.
  const offOrigin = await resolveAgenticForPrepare("spark", {
    env,
    fetchImpl: fakeFetch(200, { available: true, sessionRoute: "https://evil.example/agent" }),
  });
  assert.equal(offOrigin.available, false);
  assert.equal("sessionRoute" in offOrigin, false);
});

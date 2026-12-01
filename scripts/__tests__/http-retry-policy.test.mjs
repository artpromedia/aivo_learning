/**
 * scripts/ops/http-retry-policy.mts — the bounded 429 recovery policy of the
 * staging fixture controller (Mobile E2E #595: "therapist caseload read
 * failed: HTTP 429"). Every case runs on a fake clock: sleeps advance time
 * instead of waiting, so 45 s / 60 s Retry-After values cost nothing.
 *
 *   node --test scripts/__tests__/http-retry-policy.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_RETRY_POLICY,
  HttpRetryError,
  parseRetryAfter,
  backoffMs,
  serverDelayWithJitterMs,
  isPreHandlerLimiterRejection,
  endpointTemplate,
  fetchWithRetryPolicy,
  abortableSleep,
} from "../ops/http-retry-policy.mts";

const T0 = Date.parse("2026-09-24T17:13:00Z");
const URL_CASELOAD = "https://staging.example/api/bff/family/api/family/therapist/caseload";

/** A fake clock: sleep advances it; fetch can also advance it (request duration). */
function harness(responses, { requestMs = 200, random = () => 0.5 } = {}) {
  let now = T0;
  const sent = [];
  const waits = [];
  const events = [];
  let i = 0;
  return {
    sent,
    waits,
    events,
    get now() { return now; },
    deps: {
      now: () => now,
      random,
      sleep: async (ms, signal) => {
        if (signal?.aborted) throw new Error("aborted");
        waits.push(ms);
        now += ms;
      },
      correlationId: () => `fxc-test-${sent.length + 1}`,
      onEvent: (e) => events.push(e),
      fetch: async (url, init) => {
        sent.push({ url, method: init?.method ?? "GET", requestId: new Headers(init?.headers).get("x-request-id") });
        const next = responses[Math.min(i++, responses.length - 1)];
        now += requestMs;
        return typeof next === "function" ? next(init) : next;
      },
    },
  };
}

const ok = (body = []) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const limited = (headers = {}) =>
  new Response(JSON.stringify({ statusCode: 429, error: "Too Many Requests", message: "Rate limit exceeded" }), { status: 429, headers });
const limiter429 = (retryAfter) =>
  new Response(JSON.stringify({ statusCode: 429, error: "Too Many Requests", message: "Rate limit exceeded, retry in 1 minute" }), {
    status: 429,
    headers: { ...(retryAfter !== undefined ? { "retry-after": retryAfter } : {}), "x-ratelimit-limit": "120", "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(retryAfter ?? 60) },
  });

// ─────────────────────────────────────────────────────────────────────────────
// Retry-After parsing
// ─────────────────────────────────────────────────────────────────────────────

test("Retry-After: delta-seconds, HTTP-date, absent, malformed, zero, expired and excessive values are classified deterministically", () => {
  assert.deepEqual(parseRetryAfter("45", T0), { kind: "delay", ms: 45_000, form: "delta-seconds" });
  assert.deepEqual(parseRetryAfter("60", T0), { kind: "delay", ms: 60_000, form: "delta-seconds" });
  assert.deepEqual(parseRetryAfter(" 60 ", T0), { kind: "delay", ms: 60_000, form: "delta-seconds" });
  assert.deepEqual(parseRetryAfter("Thu, 24 Sep 2026 17:14:00 GMT", T0), { kind: "delay", ms: 60_000, form: "http-date" });
  assert.deepEqual(parseRetryAfter("Thursday, 24-Sep-26 17:13:30 GMT", T0), { kind: "delay", ms: 30_000, form: "http-date" }, "RFC 850 (obsolete) form");
  assert.deepEqual(parseRetryAfter("Thu Sep 24 17:13:30 2026", T0), { kind: "delay", ms: 30_000, form: "http-date" }, "asctime (obsolete) form");
  assert.deepEqual(parseRetryAfter(null, T0), { kind: "none", reason: "absent" });
  assert.deepEqual(parseRetryAfter("", T0), { kind: "none", reason: "absent" });
  assert.deepEqual(parseRetryAfter("0", T0), { kind: "none", reason: "zero" });
  assert.deepEqual(parseRetryAfter("Thu, 24 Sep 2026 17:12:00 GMT", T0), { kind: "none", reason: "expired" });
  assert.deepEqual(parseRetryAfter("Thu, 24 Sep 2026 17:13:00 GMT", T0), { kind: "none", reason: "expired" }, "exactly now is expired");
  for (const bad of ["-5", "1.5", "abc", "60s", "Thu, 32 Sep 2026 17:14:00 GMT", "2026-09-24T17:14:00Z"]) {
    assert.deepEqual(parseRetryAfter(bad, T0), { kind: "none", reason: "malformed" }, bad);
  }
  const huge = parseRetryAfter("99999999999999999999", T0);
  assert.equal(huge.kind, "delay");
  assert.equal(huge.ms, Number.POSITIVE_INFINITY, "a delay too large to represent is infinite, never wrapped or truncated");
  assert.deepEqual(parseRetryAfter("31536000", T0), { kind: "delay", ms: 31_536_000_000, form: "delta-seconds" }, "a year is represented exactly; the budget decides");
});

test("backoff floors are never undercut and are capped; a server delay is only ever extended by jitter", () => {
  const p = DEFAULT_RETRY_POLICY;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((a) => backoffMs(a, p, () => 0)), [5_000, 10_000, 20_000, 30_000, 30_000, 30_000]);
  assert.deepEqual([1, 2, 3].map((a) => backoffMs(a, p, () => 1)), [6_250, 12_500, 25_000], "at most +25 %");
  assert.equal(backoffMs(1, p, () => Number.NaN), 5_000, "a broken random source adds nothing");
  assert.equal(serverDelayWithJitterMs(60_000, () => 0), 60_000);
  assert.equal(serverDelayWithJitterMs(60_000, () => 1), 61_000, "jitter above a server delay is at most 1 s");
  assert.equal(serverDelayWithJitterMs(2_000, () => 1), 2_200, "and at most 10 %");
  assert.equal(serverDelayWithJitterMs(Number.POSITIVE_INFINITY, () => 0.5), Number.POSITIVE_INFINITY);
});

test("the pre-handler limiter signature needs remaining 0 AND the limiter's own 429 body", async () => {
  const fastifyBody = { statusCode: 429, error: "Too Many Requests", message: "Rate limit exceeded, retry in 1 minute" };
  const r = (body, headers) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 429, headers });
  assert.equal(await isPreHandlerLimiterRejection(limiter429("60")), true, "family-svc / tutor-svc default body");
  assert.equal(await isPreHandlerLimiterRejection(r({ error: "Rate limit exceeded, retry in 45 seconds" }, { "x-ratelimit-limit": "300", "x-ratelimit-remaining": "0" })), true, "identity-svc's reshaped body");
  assert.equal(await isPreHandlerLimiterRejection(r(fastifyBody, { "ratelimit-limit": "120", "ratelimit-remaining": "0" })), true, "draft-spec header names");
  // Not proof: the plugin stamps x-ratelimit-* on every response it lets through.
  assert.equal(await isPreHandlerLimiterRejection(r(fastifyBody, { "x-ratelimit-limit": "120", "x-ratelimit-remaining": "37" })), false, "remaining > 0: the request passed the limiter");
  assert.equal(await isPreHandlerLimiterRejection(r({ error: "Too many invitations", retryAfterSeconds: 3600 }, { "x-ratelimit-limit": "120", "x-ratelimit-remaining": "0", "retry-after": "3600" })), false, "a handler's own 429 (invite limiter)");
  assert.equal(await isPreHandlerLimiterRejection(r({ error: "too_many_requests", message: "slow down", retryAfterSeconds: 30 }, { "x-ratelimit-limit": "30", "x-ratelimit-remaining": "0" })), false, "@aivo/rate-limit (runs inside the handler)");
  assert.equal(await isPreHandlerLimiterRejection(r({ status: "error", error: { code: "RATE_LIMITED", ref: "AIVO-429-RATE_LIMITED" } }, { "retry-after": "10" })), false, "web authorize()");
  assert.equal(await isPreHandlerLimiterRejection(limited({ "retry-after": "60" })), false, "Retry-After alone is no proof");
  assert.equal(await isPreHandlerLimiterRejection(r("<html>429</html>", { "x-ratelimit-limit": "120", "x-ratelimit-remaining": "0" })), false, "non-JSON body");
  assert.equal(await isPreHandlerLimiterRejection(r(fastifyBody, { "x-ratelimit-limit": "lots", "x-ratelimit-remaining": "0" })), false);
  assert.equal(await isPreHandlerLimiterRejection(new Response(JSON.stringify(fastifyBody), { status: 503, headers: { "x-ratelimit-limit": "1", "x-ratelimit-remaining": "0" } })), false);
});

test("diagnostics carry an endpoint TEMPLATE: ids, emails, tokens and the query string never appear", () => {
  assert.equal(endpointTemplate("get", URL_CASELOAD), "GET /api/bff/family/api/family/therapist/caseload");
  assert.equal(
    endpointTemplate("POST", "https://s/api/bff/family/api/access/learner/e50facc4-06d4-4837-9d45-4c6862310ded/invite/caregiver?token=abc"),
    "POST /api/bff/family/api/access/learner/:id/invite/caregiver",
  );
  assert.equal(endpointTemplate("GET", `https://s/api/bff/identity/api/auth/invite/${encodeURIComponent("raw+token/=x")}`), "GET /api/bff/identity/api/auth/invite/:id");
  assert.equal(endpointTemplate("GET", "https://s/api/bff/identity/api/auth/invite/Zm9vYmFyYmF6cXV4cXV1eHh4eHh4"), "GET /api/bff/identity/api/auth/invite/:id");
  assert.equal(endpointTemplate("GET", "https://s/api/users/e2e.parent@example.com/x"), "GET /api/users/:id/x");
});

// ─────────────────────────────────────────────────────────────────────────────
// The retrying fetch
// ─────────────────────────────────────────────────────────────────────────────

test("#595 regression: a read answered 429 with Retry-After 45 and then 60 recovers within the budget", async () => {
  const h = harness([limiter429("45"), limiter429("60"), ok([{ id: "l-1" }])]);
  const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: { method: "GET" }, alias: "therapist.primary" }, h.deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), [{ id: "l-1" }]);
  assert.equal(h.sent.length, 3);
  // Server delays are minimums: 45 s and 60 s were waited in full (plus ≤1 s jitter), never clamped to 30 s.
  assert.deepEqual(h.waits, [45_500, 60_500]);
  assert.ok(h.now - T0 < DEFAULT_RETRY_POLICY.budgetMs, `recovered inside the ${DEFAULT_RETRY_POLICY.budgetMs} ms budget`);
  // Diagnostics: sanitized, correlated, one line per replay.
  assert.equal(h.events.length, 2);
  assert.deepEqual(
    h.events.map((e) => [e.endpoint, e.alias, e.status, e.attempt, e.waitMs, e.reason, e.retryAfter, e.correlationId]),
    [
      ["GET /api/bff/family/api/family/therapist/caseload", "therapist.primary", 429, 1, 45_500, "rate-limited", "45 s (delta-seconds)", "fxc-test-1"],
      ["GET /api/bff/family/api/family/therapist/caseload", "therapist.primary", 429, 2, 60_500, "rate-limited", "60 s (delta-seconds)", "fxc-test-2"],
    ],
  );
  assert.deepEqual(h.sent.map((s) => s.requestId), ["fxc-test-1", "fxc-test-2", "fxc-test-3"], "every attempt carries its own x-request-id");
});

test("an HTTP-date Retry-After is waited until that instant", async () => {
  const h = harness([limiter429("Thu, 24 Sep 2026 17:13:50 GMT"), ok()], { random: () => 0 });
  const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps);
  assert.equal(res.status, 200);
  assert.deepEqual(h.waits, [49_800], "50 s from T0, less the 200 ms the first request took");
});

test("absent, malformed, zero and expired Retry-After fall back to the bounded backoff (never a hot loop)", async () => {
  for (const ra of [undefined, "soon", "0", "Thu, 24 Sep 2026 17:00:00 GMT"]) {
    const h = harness([limiter429(ra), limiter429(ra), ok()], { random: () => 0 });
    const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps);
    assert.equal(res.status, 200, String(ra));
    assert.deepEqual(h.waits, [5_000, 10_000], String(ra));
  }
});

test("without any Retry-After the backoff alone outlasts a whole one-minute limiter window", async () => {
  const h = harness([limited(), limited(), limited(), limited(), limited(), ok()], { random: () => 0, requestMs: 50 });
  const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps);
  assert.equal(res.status, 200);
  assert.deepEqual(h.waits, [5_000, 10_000, 20_000, 30_000, 30_000]);
  assert.ok(h.waits.reduce((a, b) => a + b, 0) > 60_000, "the old 2/4/8 s ladder waited 14 s in total");
});

test("repeated 429 ends at the attempt budget with rate-limit-budget-exhausted", async () => {
  const h = harness([limiter429("1")]);
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps), (err) => {
    assert.ok(err instanceof HttpRetryError);
    assert.equal(err.code, "rate-limit-budget-exhausted");
    assert.equal(err.attempts, DEFAULT_RETRY_POLICY.maxAttempts);
    assert.equal(err.status, 429);
    assert.match(err.message, /^rate-limit-budget-exhausted: GET \/api\/bff\/family\/api\/family\/therapist\/caseload — still 429 after 6\/6 attempts/);
    return true;
  });
  assert.equal(h.sent.length, DEFAULT_RETRY_POLICY.maxAttempts);
});

test("repeated 429 ends at the ELAPSED budget: a wait that does not fit fails at once instead of sending early", async () => {
  const h = harness([limiter429("60"), limiter429("60"), limiter429("60"), ok()], { random: () => 0 });
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps), (err) => {
    assert.equal(err.code, "rate-limit-budget-exhausted");
    assert.match(err.message, /asks for a 60 s \(delta-seconds\) wait but only \d+ ms of the 180000 ms budget remain, too few for the wait plus a full 30000 ms attempt \(attempt 3\/6\)/);
    return true;
  });
  assert.deepEqual(h.waits, [60_000, 60_000], "two full waits; the third would overrun the budget, so no early request");
  assert.equal(h.sent.length, 3);
  assert.ok(h.now - T0 <= DEFAULT_RETRY_POLICY.budgetMs);
});

test("an excessive Retry-After fails immediately with rate-limit-budget-exhausted, without sleeping", async () => {
  for (const ra of ["3600", "99999999999999999999", "Fri, 25 Sep 2026 17:13:00 GMT"]) {
    const h = harness([limiter429(ra), ok()]);
    await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps), /rate-limit-budget-exhausted/, ra);
    assert.deepEqual(h.waits, [], ra);
    assert.equal(h.sent.length, 1, ra);
  }
});

test("the budget and attempt count are configurable per request", async () => {
  const h = harness([limiter429("45"), ok()]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, policy: { budgetMs: 30_000 } }, h.deps),
    /rate-limit-budget-exhausted/,
  );
  const h2 = harness([limiter429("1"), limiter429("1"), ok()]);
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, policy: { maxAttempts: 2 } }, h2.deps), /after 2\/2 attempts/);
});

test("a 4xx/5xx other than 429 is returned to the caller's own error path, unretried", async () => {
  for (const status of [401, 403, 404, 500, 502, 503]) {
    const h = harness([new Response("{}", { status }), ok()]);
    const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, h.deps);
    assert.equal(res.status, status);
    assert.equal(h.sent.length, 1, `HTTP ${status} is never replayed here`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Replay safety
// ─────────────────────────────────────────────────────────────────────────────

test("an unsafe write is never replayed on 429, even with the limiter signature", async () => {
  const h = harness([limiter429("5"), ok()]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/parent/learners", init: { method: "POST", body: "{}" } }, h.deps),
    (err) => err.code === "rate-limited-write-not-replayed" && err.status === 429 && /no verified idempotency/.test(err.message),
  );
  assert.equal(h.sent.length, 1);
});

test("a pre-handler-429 write replays ONLY a 429 that carries the limiter signature", async () => {
  const signed = harness([limiter429("5"), new Response('{"id":"x"}', { status: 201 })]);
  const res = await fetchWithRetryPolicy({ url: "https://s/api/bff/family/api/x", init: { method: "POST" }, replay: "pre-handler-429" }, signed.deps);
  assert.equal(res.status, 201);
  assert.equal(signed.sent.length, 2);

  const bare = harness([limited({ "retry-after": "5" }), new Response("{}", { status: 201 })]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/bff/family/api/x", init: { method: "POST" }, replay: "pre-handler-429" }, bare.deps),
    (err) => err.code === "rate-limited-write-not-replayed" && /without the pre-handler limiter signature/.test(err.message),
  );
  assert.equal(bare.sent.length, 1, "a 429 without the signature may have come after a write");
});

test("an idempotent write replays a 429 like a read", async () => {
  const h = harness([limited({ "retry-after": "2" }), ok()]);
  const res = await fetchWithRetryPolicy({ url: "https://s/api/x", init: { method: "PUT" }, replay: "idempotent" }, h.deps);
  assert.equal(res.status, 200);
  assert.equal(h.sent.length, 2);
});

test("a hung request is aborted at the per-attempt timeout; a read retries within budget, a write fails without replay", async () => {
  // A fetch that never answers on its own: it settles only when its signal aborts.
  const hang = (init) =>
    new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
  const policy = { requestTimeoutMs: 20, budgetMs: 10_000 };

  const read = harness([hang, ok()], { random: () => 0 });
  // Real timers here (the timeout is a real setTimeout); sleeps stay fake.
  const res = await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, policy: { ...policy, backoffBaseMs: 1 } }, read.deps);
  assert.equal(res.status, 200);
  assert.equal(read.sent.length, 2);

  const write = harness([hang, ok()]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/parent/learners", init: { method: "POST" }, policy }, write.deps),
    (err) => err.code === "request-timeout" && /never replayed on an ambiguous outcome/.test(err.message),
  );
  assert.equal(write.sent.length, 1);

  const stuck = harness([hang]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, policy: { ...policy, maxAttempts: 2, backoffBaseMs: 1 } }, stuck.deps),
    (err) => err.code === "request-timeout" && err.attempts === 2,
  );
});

test("a network error: a read retries, a pre-handler-429 write does not", async () => {
  const boom = () => { throw new TypeError("fetch failed"); };
  const read = harness([boom, ok()], { random: () => 0 });
  assert.equal((await fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, read.deps)).status, 200);
  const write = harness([boom, ok()]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/x", init: { method: "POST" }, replay: "pre-handler-429" }, write.deps),
    (err) => err.code === "request-failed",
  );
  assert.equal(write.sent.length, 1);
});

test("cancellation stops a pending wait and an in-flight attempt, and is never retried", async () => {
  const ac = new AbortController();
  const h = harness([limiter429("60"), ok()]);
  h.deps.sleep = (ms, signal) => {
    ac.abort(new Error("run cancelled"));
    return abortableSleep(ms, signal);
  };
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, signal: ac.signal }, h.deps), (err) => err.code === "cancelled");
  assert.equal(h.sent.length, 1);

  const ac2 = new AbortController();
  const h2 = harness([
    (init) => {
      setTimeout(() => ac2.abort(new Error("run cancelled")), 5);
      return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
    },
    ok(),
  ]);
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, signal: ac2.signal }, h2.deps), (err) => err.code === "cancelled");
  assert.equal(h2.sent.length, 1);

  const ac3 = new AbortController();
  ac3.abort();
  const h3 = harness([ok()]);
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {}, signal: ac3.signal }, h3.deps), (err) => err.code === "cancelled");
  assert.equal(h3.sent.length, 0, "an already-cancelled request is never sent");
});

test("abortableSleep resolves after the delay and rejects on abort", async () => {
  await abortableSleep(1);
  const ac = new AbortController();
  const p = abortableSleep(60_000, ac.signal);
  ac.abort(new Error("stop"));
  await assert.rejects(p, /stop/);
});

test("no diagnostic or error ever carries headers, bodies, cookies, tokens or the query string", async () => {
  const secretUrl = "https://s/api/bff/identity/api/auth/invite/c2VjcmV0LWludml0ZS10b2tlbi12YWx1ZQ?pin=1234";
  const h = harness([limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1")]);
  let message = "";
  await fetchWithRetryPolicy(
    { url: secretUrl, init: { headers: { cookie: "aivo_session=SECRETCOOKIE", authorization: "Bearer SECRETBEARER" } } },
    h.deps,
  ).catch((err) => { message = err.message; });
  const everything = message + JSON.stringify(h.events);
  for (const needle of ["c2VjcmV0", "pin=", "1234", "SECRETCOOKIE", "SECRETBEARER", "Rate limit exceeded"]) {
    assert.ok(!everything.includes(needle), `leaked ${needle}`);
  }
  assert.match(message, /GET \/api\/bff\/identity\/api\/auth\/invite\/:id/);
});

test("a wait is only taken when a FULL attempt still fits after it: no write ever goes out with a sub-second timeout", async () => {
  // Adversarial review: Retry-After 179 fit the old check, so attempt 2 went out
  // with a ~300 ms timeout and a write then failed as "ambiguous" — possibly
  // after the server had accepted it.
  const h = harness([limiter429("179"), new Response("{}", { status: 201 })]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/bff/family/api/access/invitations/i/accept", init: { method: "POST" }, replay: "pre-handler-429" }, h.deps),
    (err) => err.code === "rate-limit-budget-exhausted" && /too few for the wait plus a full 30000 ms attempt/.test(err.message),
  );
  assert.equal(h.sent.length, 1, "no second send with a truncated timeout");
  assert.deepEqual(h.waits, []);

  // 60 + 60 + 57: the third wait would leave < 30 s for the attempt after it.
  const seq = harness([limiter429("60"), limiter429("60"), limiter429("57"), ok()], { random: () => 0 });
  await assert.rejects(fetchWithRetryPolicy({ url: URL_CASELOAD, init: {} }, seq.deps), /rate-limit-budget-exhausted/);
  assert.deepEqual(seq.waits, [60_000, 60_000]);
  assert.ok(seq.now - T0 + DEFAULT_RETRY_POLICY.requestTimeoutMs <= DEFAULT_RETRY_POLICY.budgetMs + 1_000);
});

test("sequential-idempotent (check-then-insert) replays a 429 but never a timeout, when the first run may still be inserting", async () => {
  const r429 = harness([limited({ "retry-after": "2" }), new Response("{}", { status: 200 })]);
  const res = await fetchWithRetryPolicy({ url: "https://s/api/bff/family/api/__test__/quiz-fixture", init: { method: "POST" }, replay: "sequential-idempotent" }, r429.deps);
  assert.equal(res.status, 200);
  assert.equal(r429.sent.length, 2, "a 429 came back: the first attempt is over, a sequential repeat is safe");

  const hang = (init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
  const slow = harness([hang, new Response("{}", { status: 200 })]);
  await assert.rejects(
    fetchWithRetryPolicy({ url: "https://s/api/bff/family/api/__test__/quiz-fixture", init: { method: "POST" }, replay: "sequential-idempotent", policy: { requestTimeoutMs: 20 } }, slow.deps),
    (err) => err.code === "request-timeout" && /may still be running/.test(err.message),
  );
  assert.equal(slow.sent.length, 1, "never a second insert racing the first");
});

test("route words are not ids in the diagnostic template", () => {
  assert.equal(endpointTemplate("PATCH", "https://s/api/account/language-preferences"), "PATCH /api/account/language-preferences");
  assert.equal(endpointTemplate("GET", "https://s/api/bff/family/api/family/activity-feed/e50facc4-06d4-4837-9d45-4c6862310ded"), "GET /api/bff/family/api/family/activity-feed/:id");
  assert.equal(endpointTemplate("GET", "https://s/x/abcdefghijklmnopqrstu9"), "GET /x/:id", "a 20+ char segment with a digit is still an id");
});

test("caller-assigned requestId is sent as x-request-id on attempt 1 and preserved on HttpRetryError after a timeout", async () => {
  const hang = (init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
  const h = harness([hang]);
  await assert.rejects(
    fetchWithRetryPolicy(
      {
        url: "https://s/api/bff/learning/api/learning/lesson-shell/prepare",
        init: { method: "POST" },
        replay: "unsafe",
        requestId: "fxc-prep-caller123",
        policy: { requestTimeoutMs: 25 },
      },
      h.deps,
    ),
    (err) =>
      err instanceof HttpRetryError &&
      err.code === "request-timeout" &&
      err.correlationId === "fxc-prep-caller123" &&
      /no response within 25 ms/.test(err.message),
  );
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].requestId, "fxc-prep-caller123");
  assert.equal(DEFAULT_RETRY_POLICY.requestTimeoutMs, 30_000, "route-scoped override leaves DEFAULT_RETRY_POLICY intact");
});

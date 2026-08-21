/**
 * checkClerkSecretKey — the boot-time advisory proof of CLERK_SECRET_KEY
 * against the live instance (src/lib/clerk/client.ts).
 *
 * The 2026-08-21 outage class: session tokens verify networkless in
 * prod-like environments, so a revoked/foreign secret key boots clean and
 * first surfaces as every unlinked adult stuck on the exchange retry card.
 * These tests pin the check's classification: only Clerk's OWN refusal (401,
 * or 403 with a parsed Clerk error body) may report key_rejected — an
 * edge/WAF 403, a Clerk 5xx, and a network failure stay "unreachable"
 * (advisory, never paged as a dead key). No network: fetch is injected.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { checkClerkSecretKey } from "../src/lib/clerk/client.js";
import { _resetClerkConfigCache } from "../src/lib/clerk/config.js";

process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_boot_check_suite";
process.env.CLERK_JWT_KEY = "-----BEGIN PUBLIC KEY-----\nstub\n-----END PUBLIC KEY-----";
process.env.CLERK_ISSUER = "https://clerk.test.aivo";
process.env.CLERK_AUTHORIZED_PARTIES = "https://app.test.aivo";

beforeEach(() => _resetClerkConfigCache());

function response(status: number, body?: unknown, jsonThrows = false): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (jsonThrows) throw new Error("not json");
      return body;
    },
  } as unknown as Response;
}

function fetchReturning(res: Response): typeof fetch {
  const impl = async (_url: unknown, init?: RequestInit) => {
    // The probe must authenticate with the configured key and honour aborts.
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.authorization, "Bearer sk_test_boot_check_suite");
    assert.ok(init?.signal, "abortable — the boot path must never hang");
    return res;
  };
  return impl as unknown as typeof fetch;
}

test("200 → ok (the key belongs to a live instance)", async () => {
  const result = await checkClerkSecretKey({ fetchImpl: fetchReturning(response(200, { keys: [{}] })) });
  assert.deepEqual(result, { outcome: "ok" });
});

test("401 → key_rejected (api.clerk.com only 401s a refused credential)", async () => {
  const result = await checkClerkSecretKey({ fetchImpl: fetchReturning(response(401)) });
  assert.deepEqual(result, { outcome: "key_rejected", status: 401 });
});

test("403 WITH a parsed Clerk error body → key_rejected", async () => {
  const result = await checkClerkSecretKey({
    fetchImpl: fetchReturning(response(403, { errors: [{ code: "authorization_invalid" }] })),
  });
  assert.deepEqual(result, { outcome: "key_rejected", status: 403 });
});

test("bare edge/WAF 403 (HTML body) → unreachable, NOT the key's fault", async () => {
  const result = await checkClerkSecretKey({
    fetchImpl: fetchReturning(response(403, undefined, /* jsonThrows */ true)),
  });
  assert.deepEqual(result, { outcome: "unreachable", status: 403 });
});

test("403 with an empty errors array → unreachable (no Clerk refusal parsed)", async () => {
  const result = await checkClerkSecretKey({
    fetchImpl: fetchReturning(response(403, { errors: [] })),
  });
  assert.deepEqual(result, { outcome: "unreachable", status: 403 });
});

test("Clerk 5xx → unreachable", async () => {
  const result = await checkClerkSecretKey({ fetchImpl: fetchReturning(response(503)) });
  assert.deepEqual(result, { outcome: "unreachable", status: 503 });
});

test("network throw → unreachable, never a throw out of the check", async () => {
  const impl = (async () => {
    throw new Error("getaddrinfo ENOTFOUND api.clerk.com");
  }) as unknown as typeof fetch;
  const result = await checkClerkSecretKey({ fetchImpl: impl });
  assert.deepEqual(result, { outcome: "unreachable" });
});

test("legacy mode (no usable Clerk config) → skipped, no fetch", async () => {
  const saved = process.env.AUTH_PROVIDER;
  const savedKey = process.env.CLERK_SECRET_KEY;
  try {
    process.env.AUTH_PROVIDER = "legacy";
    delete process.env.CLERK_SECRET_KEY;
    _resetClerkConfigCache();
    const impl = (async () => {
      throw new Error("fetch must not be called");
    }) as unknown as typeof fetch;
    const result = await checkClerkSecretKey({ fetchImpl: impl });
    assert.deepEqual(result, { outcome: "skipped" });
  } finally {
    process.env.AUTH_PROVIDER = saved;
    process.env.CLERK_SECRET_KEY = savedKey;
    _resetClerkConfigCache();
  }
});

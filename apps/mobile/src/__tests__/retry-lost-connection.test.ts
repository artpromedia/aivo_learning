import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fetchRetryingLostConnection } from "../net/retry-lost-connection.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("retries once after fetch throws and reuses the same URL and init", async () => {
  const url = "https://app.test/api/bff/identity/api/auth/pin-login";
  const init: RequestInit = { method: "POST", body: "pin" };
  const response = new Response(null, { status: 200 });
  const calls: Array<{ url: string | URL | Request; init?: RequestInit }> = [];
  const fetchImpl = (async (input: string | URL | Request, fetchInit?: RequestInit) => {
    calls.push({ url: input, init: fetchInit });
    if (calls.length === 1) throw new TypeError("connection reset");
    return response;
  }) as typeof fetch;

  const result = await fetchRetryingLostConnection(url, init, fetchImpl);

  assert.strictEqual(result, response);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.url, url);
  assert.equal(calls[1]?.url, url);
  assert.strictEqual(calls[0]?.init, init);
  assert.strictEqual(calls[1]?.init, init);
});

test("propagates the second fetch error after exactly one retry", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls += 1;
    throw new TypeError(calls === 1 ? "first connection reset" : "second connection reset");
  }) as typeof fetch;

  await assert.rejects(
    fetchRetryingLostConnection("https://app.test/pin-login", { method: "POST" }, fetchImpl),
    /second connection reset/,
  );
  assert.equal(calls, 2);
});

test("returns a 401 response without retrying", async () => {
  const response = new Response(null, { status: 401 });
  let calls = 0;
  const fetchImpl = (async () => {
    calls += 1;
    return response;
  }) as typeof fetch;

  const result = await fetchRetryingLostConnection("https://app.test/pin-login", {}, fetchImpl);

  assert.strictEqual(result, response);
  assert.equal(calls, 1);
});

test("returns a 500 response without retrying", async () => {
  const response = new Response(null, { status: 500 });
  let calls = 0;
  const fetchImpl = (async () => {
    calls += 1;
    return response;
  }) as typeof fetch;

  const result = await fetchRetryingLostConnection("https://app.test/pin-login", {}, fetchImpl);

  assert.strictEqual(result, response);
  assert.equal(calls, 1);
});

test("pinLogin retries a lost connection without bypassing the helper", () => {
  const authSrc = readFileSync(path.join(HERE, "..", "auth.ts"), "utf8");
  const pinStart = authSrc.indexOf("export async function pinLogin");
  const inviteStart = authSrc.indexOf("export interface InvitePreview");
  assert.ok(pinStart >= 0 && inviteStart > pinStart, "pinLogin source boundaries exist");
  const pinLogin = authSrc.slice(pinStart, inviteStart);

  assert.match(pinLogin, /fetchRetryingLostConnection\(/);
  assert.doesNotMatch(pinLogin, /await fetch\(/);
});

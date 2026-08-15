import test from "node:test";
import assert from "node:assert/strict";

import { pingEmailOutbox, pingPostmark } from "../src/routes/health.js";

test("pingPostmark fails when the server token is missing", async () => {
  let called = false;
  const fetchStub = (async () => {
    called = true;
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  const result = await pingPostmark("", fetchStub);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /not configured/i);
  assert.equal(called, false);
});

test("pingPostmark treats an authenticated 401 as unhealthy", async () => {
  let presentedToken = "";
  const fetchStub = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    presentedToken = headers.get("x-postmark-server-token") ?? "";
    return new Response(JSON.stringify({ ErrorCode: 10 }), { status: 401 });
  }) as typeof fetch;

  const result = await pingPostmark("bad-token", fetchStub);
  assert.equal(presentedToken, "bad-token");
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /HTTP 401/);
});

test("pingPostmark succeeds only on a real 2xx credential response", async () => {
  const fetchStub = (async () => new Response("{}", { status: 200 })) as typeof fetch;
  const result = await pingPostmark("valid-token", fetchStub);
  assert.equal(result.ok, true);
});

test("pingEmailOutbox fails closed when the drain worker is disabled", async () => {
  let queries = 0;
  const db = {
    async execute() {
      queries++;
      return { rows: [] };
    },
  };

  const result = await pingEmailOutbox(db, { EMAIL_OUTBOX_WORKER_DISABLED: "1" });
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /cannot drain/i);
  assert.equal(queries, 0);
});

test("pingEmailOutbox verifies the durable table when delivery is enabled", async () => {
  let queries = 0;
  const db = {
    async execute() {
      queries++;
      return { rows: [] };
    },
  };

  const result = await pingEmailOutbox(db, {});
  assert.equal(result.ok, true);
  assert.equal(queries, 1);
});

test("pingPostmark surfaces Postmark's own message on a rejected credential", async () => {
  const fetchStub = (async () =>
    new Response(JSON.stringify({ ErrorCode: 10, Message: "InvalidAPIKey: this key is not valid" }), {
      status: 403,
    })) as typeof fetch;

  const result = await pingPostmark("revoked-token", fetchStub);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /HTTP 403/);
  assert.match(result.error ?? "", /InvalidAPIKey/);
});

test("pingPostmark names the sandbox token explicitly so operators know it can never pass", async () => {
  const fetchStub = (async () =>
    new Response(JSON.stringify({ ErrorCode: 10, Message: "Test credentials" }), { status: 403 })) as typeof fetch;

  const result = await pingPostmark("POSTMARK_API_TEST", fetchStub);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /sandbox token/i);
  assert.match(result.error ?? "", /never delivers real mail/i);
});

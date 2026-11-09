/**
 * BK-F4 — GET /api/admin-svc/domain-items forwards the caller's EXACT query
 * string to learning-svc (docs/admin/bk-f4-item-bank-paging-design.md).
 *
 * The admin grid repeats `f=` (one per filter); rebuilding the string from
 * Fastify's parsed query joined a repeated key's values with commas, so a
 * two-filter grid view reached learning-svc as one malformed filter. A stub
 * learning-svc records what arrives. No database.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import Fastify from "fastify";
import { bearer } from "./ws2-helpers.js";

const OPERATOR = { sub: "c6d20000-3333-4000-8000-0000000000f4", role: "PLATFORM_ADMIN", email: "bk-f4@aivo.dev" };

let upstream: http.Server;
const seen: Array<{ url: string; method: string }> = [];
let reply: { status: number; body: unknown } = { status: 200, body: { rows: [], items: [], total: 0 } };
let previousUrl: string | undefined;

before(async () => {
  upstream = http.createServer((req, res) => {
    seen.push({ url: req.url ?? "", method: req.method ?? "" });
    res.writeHead(reply.status, { "content-type": "application/json" });
    res.end(JSON.stringify(reply.body));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  previousUrl = process.env.LEARNING_SVC_URL;
  process.env.LEARNING_SVC_URL = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
});

after(async () => {
  if (previousUrl === undefined) delete process.env.LEARNING_SVC_URL;
  else process.env.LEARNING_SVC_URL = previousUrl;
  await new Promise<void>((resolve) => upstream.close(() => resolve()));
});

async function buildApp() {
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  const app = Fastify({ logger: false });
  registerDomainItemRoutes(app, {});
  await app.ready();
  return app;
}

test("rawQueryString: the bytes after `?`, or nothing", async () => {
  const { rawQueryString } = await import("../src/routes/domain-items.js");
  assert.equal(rawQueryString("/api/admin-svc/domain-items?f=a%3Aeq%3Ab&f=c%3Aeq%3Ad"), "f=a%3Aeq%3Ab&f=c%3Aeq%3Ad");
  assert.equal(rawQueryString("/api/admin-svc/domain-items"), "");
  assert.equal(rawQueryString(undefined), "");
});

test("the list forwards repeated grid filters, cursor, size, sort and search byte for byte", async () => {
  const app = await buildApp();
  try {
    seen.length = 0;
    reply = { status: 200, body: { rows: [{ itemId: "i1" }], items: [{ itemId: "i1" }], total: 1, offset: 1, nextCursor: null, prevCursor: null } };
    const qs = "f=subject%3Aeq%3Amath&f=grade%3Aeq%3A4&size=25&sort=createdAt%3Adesc&q=nova%20wp&cursor=eyJvIjoyNX0&status=approved";
    const res = await app.inject({ method: "GET", url: `/api/admin-svc/domain-items?${qs}`, headers: await bearer(OPERATOR) });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), reply.body);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].method, "GET");
    assert.equal(seen[0].url, `/api/learning/domain-items?${qs}`);
    // both grid filters arrive as two parameters, not one comma-joined value
    assert.deepEqual(new URL(seen[0].url, "http://x").searchParams.getAll("f"), ["subject:eq:math", "grade:eq:4"]);

    seen.length = 0;
    await app.inject({ method: "GET", url: "/api/admin-svc/domain-items", headers: await bearer(OPERATOR) });
    assert.equal(seen[0].url, "/api/learning/domain-items");
  } finally {
    await app.close();
  }
});

test("learning-svc's 400 (an unknown filter value) passes through with its body", async () => {
  const app = await buildApp();
  try {
    reply = { status: 400, body: { error: "invalid_query", field: "subject", reason: "unknown_value" } };
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/domain-items?subject=basket", headers: await bearer(OPERATOR) });
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.json(), reply.body);
  } finally {
    await app.close();
  }
});

test("without content.manage the list is a typed 403 and learning-svc is never called", async () => {
  const app = await buildApp();
  try {
    seen.length = 0;
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/domain-items?size=10",
      headers: await bearer({ sub: OPERATOR.sub, role: "ENGINEERING" }),
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "capability_required");
    assert.equal(seen.length, 0);
  } finally {
    await app.close();
  }
});

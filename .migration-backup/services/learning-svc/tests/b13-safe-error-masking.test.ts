/**
 * G-016: learning-svc never echoes a server error's message. The app is
 * built against a database that does not exist, so the item-bank query
 * fails in the driver ("Failed query: select ... params: <filter>"). The
 * route must answer 500 `{ error: "internal_error", ref }` with `ref` equal
 * to the `x-request-id`, never the driver text.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const broken = new URL(process.env.DATABASE_URL!);
  broken.pathname = `${broken.pathname.replace(/\/$/, "")}_b13_absent`;
  process.env.DATABASE_URL = broken.toString();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  await app.ready();
});

after(async () => {
  await app?.close();
  if (!SKIP) {
    const { closeDb } = await import("@aivo/db");
    await closeDb?.();
  }
});

test("forced DB error → 500 internal_error with ref, no SQL or params", { skip: SKIP }, async () => {
  const token = await signJWT({
    sub: "00000000-0000-4000-8000-0000000000b1",
    tenantId: "00000000-0000-4000-8000-0000000000b2",
    role: "PLATFORM_ADMIN",
  });
  const res = await app.inject({
    method: "GET",
    url: "/api/learning/domain-items?schema=b13-secret-filter",
    headers: { authorization: `Bearer ${token}`, "x-request-id": "learning-ref-1" },
  });
  assert.equal(res.statusCode, 500, res.body);
  assert.deepEqual(res.json(), { error: "internal_error", ref: "learning-ref-1" });
  assert.doesNotMatch(res.body, /select|params|does not exist|_b13_absent|b13-secret-filter/i);
});

test("4xx keeps Fastify's default client-error shape and message", { skip: SKIP }, async () => {
  const token = await signJWT({
    sub: "00000000-0000-4000-8000-0000000000b1",
    tenantId: "00000000-0000-4000-8000-0000000000b2",
    role: "PLATFORM_ADMIN",
  });
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/domain-items",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    payload: "{",
  });
  assert.equal(res.statusCode, 400);
  const body = res.json();
  assert.equal(body.statusCode, 400);
  assert.equal(body.error, "Bad Request");
  assert.equal(typeof body.message, "string");
  assert.ok(body.message.length > 0);
});

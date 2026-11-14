/**
 * CORS allowlist (red team 2026-11-04, SEC-2). admin-svc used to register
 * @fastify/cors with `origin: true` + credentials, reflecting ANY origin.
 * It now uses @aivo/security `corsPluginOptions()`: only the origins in
 * CORS_ORIGINS get `access-control-allow-origin`.
 *
 * No database needed: the requests below are answered by the CORS hook
 * (preflight) or by the platform namespace guard before any query runs.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";

const LISTED = "https://admin.aivo.test";
const UNLISTED = "https://evil.example";

let app: Awaited<ReturnType<typeof import("../src/index").buildApp>>;
const prev = { cors: process.env.CORS_ORIGINS, appUrl: process.env.APP_URL };

before(async () => {
  process.env.CORS_ORIGINS = LISTED;
  delete process.env.APP_URL;
  const { buildApp } = await import("../src/index");
  const { createDb } = await import("@aivo/db");
  // Lazy client: no connection is made by the requests in this file.
  const db = createDb(process.env.DATABASE_URL || "postgres://127.0.0.1:1/cors_allowlist_unused");
  app = await buildApp({}, db as never);
  await app.ready();
});

after(async () => {
  await app?.close();
  if (prev.cors === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = prev.cors;
  if (prev.appUrl !== undefined) process.env.APP_URL = prev.appUrl;
});

function preflight(origin: string) {
  return app.inject({
    method: "OPTIONS",
    url: "/api/platform/leads",
    headers: { origin, "access-control-request-method": "GET" },
  });
}

test("a preflight from a listed origin is allowed with credentials", async () => {
  const res = await preflight(LISTED);
  assert.equal(res.headers["access-control-allow-origin"], LISTED);
  assert.equal(res.headers["access-control-allow-credentials"], "true");
});

test("a preflight from an unlisted origin gets no access-control-allow-origin", async () => {
  const res = await preflight(UNLISTED);
  assert.equal(res.headers["access-control-allow-origin"], undefined);
});

test("a sibling or look-alike of a listed origin is not echoed", async () => {
  for (const origin of ["https://evil.admin.aivo.test", "https://admin.aivo.test.evil.example", "http://admin.aivo.test"]) {
    const res = await preflight(origin);
    assert.equal(res.headers["access-control-allow-origin"], undefined, origin);
  }
});

test("a server-to-server request with no Origin is still served and gets no CORS grant", async () => {
  const res = await app.inject({ method: "GET", url: "/health" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["access-control-allow-origin"], undefined);
});

test("with nothing configured, a production-like boot denies every origin", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevCors = process.env.CORS_ORIGINS;
  // NODE_ENV=staging takes the same deny-all branch of the shared policy as
  // production without tripping the production-only boot guards.
  process.env.NODE_ENV = "staging";
  delete process.env.CORS_ORIGINS;
  delete process.env.APP_URL;
  let strict: typeof app | undefined;
  try {
    const { buildApp } = await import("../src/index");
    const { createDb } = await import("@aivo/db");
    const db = createDb(process.env.DATABASE_URL || "postgres://127.0.0.1:1/cors_allowlist_unused");
    strict = await buildApp({}, db as never);
    await strict.ready();
    for (const origin of [LISTED, UNLISTED]) {
      const res = await strict.inject({
        method: "OPTIONS",
        url: "/api/platform/leads",
        headers: { origin, "access-control-request-method": "GET" },
      });
      assert.equal(res.headers["access-control-allow-origin"], undefined, origin);
    }
  } finally {
    await strict?.close();
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevCors === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = prevCors;
  }
});

test("a credentialed request from an unlisted origin is not reflected", async () => {
  const res = await app.inject({
    method: "GET",
    url: "/api/platform/leads",
    headers: { origin: UNLISTED, cookie: "access_token=x" },
  });
  assert.equal(res.headers["access-control-allow-origin"], undefined);
  const listed = await app.inject({
    method: "GET",
    url: "/api/platform/leads",
    headers: { origin: LISTED },
  });
  assert.equal(listed.headers["access-control-allow-origin"], LISTED);
});

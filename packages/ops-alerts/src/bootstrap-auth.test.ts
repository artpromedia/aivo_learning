/**
 * The ops-alerts outbox endpoints' x-service-token check (red team
 * 2026-11-04, SEC-2). It compared the header with `!==`; it now compares
 * SHA-256 digests with timingSafeEqual. The accepted value set is unchanged:
 * the configured INTERNAL_SERVICE_TOKEN is allowed, a wrong / wrong-length /
 * missing token is refused, and (as before) the endpoints are open when no
 * token is configured.
 *
 * Synthetic values only; no network (an unroutable proxy URL, no auto-flush).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import { bootstrapOpsAlerts } from "./bootstrap.js";

const TOKEN = "synthetic-ops-alerts-service-token-0123";
const PATHS = ["/api/internal/ops-alerts-outbox", "/api/internal/metrics/ops-alerts-outbox"];
const ENV_KEYS = [
  "INTERNAL_SERVICE_TOKEN",
  "ALERTS_PROXY_URL",
  "OPS_ALERTS_AUTOFLUSH_MS",
  "OPS_ALERTS_OUTBOX_PG_TABLE",
  "OPS_ALERTS_OUTBOX_FILE_PATH",
  "OPS_ALERTS_SHUTDOWN_PERSIST_PATH",
] as const;
const SAVED: Record<string, string | undefined> = {};

async function build(token: string | undefined): Promise<FastifyInstance> {
  if (token === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = token;
  const app = Fastify({ logger: false });
  const boot = await bootstrapOpsAlerts({
    service: "fixture-svc",
    app,
    installSignalHandlers: false,
    installFatalHandler: false,
  });
  app.addHook("onClose", async () => {
    boot.client.stopAutoFlush();
  });
  await app.ready();
  return app;
}

describe("ops-alerts outbox endpoints: service token", () => {
  before(() => {
    for (const key of ENV_KEYS) SAVED[key] = process.env[key];
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.ALERTS_PROXY_URL = "http://127.0.0.1:9";
    process.env.OPS_ALERTS_AUTOFLUSH_MS = "0";
  });

  after(() => {
    for (const key of ENV_KEYS) {
      if (SAVED[key] === undefined) delete process.env[key];
      else process.env[key] = SAVED[key];
    }
  });

  it("allows the configured token", async () => {
    const app = await build(TOKEN);
    try {
      for (const url of PATHS) {
        const res = await app.inject({ method: "GET", url, headers: { "x-service-token": TOKEN } });
        assert.equal(res.statusCode, 200, url);
      }
    } finally {
      await app.close();
    }
  });

  it("denies a wrong token, a wrong-length token and a missing token", async () => {
    const app = await build(TOKEN);
    try {
      const denied: Array<Record<string, string>> = [
        { "x-service-token": `${TOKEN.slice(0, -1)}X` }, // same length
        { "x-service-token": TOKEN.slice(0, 8) }, // shorter
        { "x-service-token": `${TOKEN}-and-more` }, // longer
        { "x-service-token": "" },
        { "x-service-token": "aivo-internal-dev-token" },
        {},
      ];
      for (const headers of denied) {
        for (const url of PATHS) {
          const res = await app.inject({ method: "GET", url, headers });
          assert.equal(res.statusCode, 401, `${url} ${JSON.stringify(headers)}`);
        }
      }
    } finally {
      await app.close();
    }
  });

  it("keeps the previous behaviour when no token is configured (the check is skipped)", async () => {
    const app = await build(undefined);
    try {
      const res = await app.inject({ method: "GET", url: PATHS[0] });
      assert.equal(res.statusCode, 200);
    } finally {
      await app.close();
    }
  });

  it("compares digests in constant time, not with an equality operator", () => {
    const src = readFileSync(fileURLToPath(new URL("./bootstrap.ts", import.meta.url)), "utf8");
    assert.doesNotMatch(src, /\]\s*[!=]==\s*expectedToken/);
    assert.match(src, /timingSafeEqual\(digest\(presented\), digest\(expected\)\)/);
    assert.equal(src.match(/!serviceTokenMatches\(req\.headers\["x-service-token"\], expectedToken\)/g)?.length, 2);
  });
});

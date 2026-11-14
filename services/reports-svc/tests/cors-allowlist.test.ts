/**
 * CORS allowlist (red team 2026-11-04, SEC-2). reports-svc used to register
 * @fastify/cors with `origin: true` + credentials, reflecting ANY origin.
 * It now uses @aivo/security `corsPluginOptions()`: only the origins in
 * CORS_ORIGINS get `access-control-allow-origin`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/server.js";

const LISTED = "https://app.aivo.test";
const UNLISTED = "https://evil.example";

let app: FastifyInstance | null = null;

afterEach(async () => {
  await app?.close();
  app = null;
  vi.unstubAllEnvs();
});

async function boot(env: Record<string, string>): Promise<FastifyInstance> {
  vi.stubEnv("APP_URL", "");
  vi.stubEnv("CORS_ORIGINS", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  app = await buildApp({ skipAuth: true, db: null });
  await app.ready();
  return app;
}

function preflight(a: FastifyInstance, origin: string) {
  return a.inject({
    method: "OPTIONS",
    url: "/healthz",
    headers: { origin, "access-control-request-method": "GET" },
  });
}

describe("reports-svc CORS", () => {
  it("allows a listed origin with credentials", async () => {
    const a = await boot({ CORS_ORIGINS: LISTED });
    const res = await preflight(a, LISTED);
    expect(res.headers["access-control-allow-origin"]).toBe(LISTED);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    const get = await a.inject({ method: "GET", url: "/healthz", headers: { origin: LISTED } });
    expect(get.headers["access-control-allow-origin"]).toBe(LISTED);
  });

  it("gives an unlisted origin no access-control-allow-origin", async () => {
    const a = await boot({ CORS_ORIGINS: LISTED });
    const res = await preflight(a, UNLISTED);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    const get = await a.inject({ method: "GET", url: "/healthz", headers: { origin: UNLISTED } });
    expect(get.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("does not echo a sibling or look-alike of a listed origin", async () => {
    const a = await boot({ CORS_ORIGINS: LISTED });
    for (const origin of ["https://evil.app.aivo.test", "https://app.aivo.test.evil.example", "http://app.aivo.test"]) {
      const res = await preflight(a, origin);
      expect(res.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
  });

  // NODE_ENV=staging takes the same production-like branch of the shared
  // policy; a production boot additionally needs Postgres and the artifact
  // bucket, which this file does not provide.
  it("denies every origin when nothing is configured in a production-like environment", async () => {
    const a = await boot({ NODE_ENV: "staging" });
    for (const origin of [LISTED, UNLISTED]) {
      const res = await preflight(a, origin);
      expect(res.headers["access-control-allow-origin"], origin).toBeUndefined();
      const get = await a.inject({ method: "GET", url: "/healthz", headers: { origin } });
      expect(get.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
  });

  it("refuses to boot in production with a wildcard allowlist", async () => {
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CORS_ORIGINS", "*");
    await expect(buildApp({ skipAuth: true, db: null })).rejects.toThrow(/wildcard/);
  });

  it("still serves a server-to-server request that carries no Origin", async () => {
    const a = await boot({ CORS_ORIGINS: LISTED });
    const res = await a.inject({ method: "GET", url: "/healthz" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

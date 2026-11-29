/**
 * learning-svc's global auth hook (lib/tenant.ts) exempted every URL that
 * merely STARTED with /docs or /json (deferred item X11), so a route such as
 * /docs-export or /json-import would have been served without a credential.
 * The exemption is now exact: /docs itself and paths under it, and only
 * while learning-svc actually serves its docs (development/test, or staging
 * with LEARNING_SVC_DOCS_ENABLED=1; never production).
 *
 * No store and no network: a bare Fastify app with the real hook and stub
 * routes that answer 200 when the hook lets the request through. Synthetic
 * values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const ENV_KEYS = ["NODE_ENV", "ENV", "INTERNAL_SERVICE_TOKEN", "LEARNING_SVC_DOCS_ENABLED"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

let registerAuthHook: (app: FastifyInstance) => void;

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = "synthetic-learning-docs-token-0123456789";
  ({ registerAuthHook } = await import("../src/lib/tenant.js"));
});

after(() => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

const DOCS = ["/docs", "/docs/", "/docs/json", "/docs/static/index.html"];
const LOOKALIKES = ["/docs-anything", "/docsx", "/documents", "/json", "/json-anything", "/jsonl"];

async function statusFor(env: Record<string, string | undefined>, urls: string[]): Promise<Record<string, number>> {
  for (const key of ["NODE_ENV", "ENV", "LEARNING_SVC_DOCS_ENABLED"] as const) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  const app = Fastify({ logger: false });
  try {
    registerAuthHook(app);
    for (const route of new Set(urls.map((url) => url.split("?")[0]!))) app.get(route, async () => ({ ok: true }));
    await app.ready();
    const out: Record<string, number> = {};
    for (const url of urls) out[url] = (await app.inject({ method: "GET", url })).statusCode;
    return out;
  } finally {
    await app.close();
  }
}

describe("learning-svc auth hook: /docs exemption is exact (X11)", () => {
  it("a route that merely starts with /docs or /json still needs a credential", async () => {
    for (const env of [{ NODE_ENV: "test" }, { NODE_ENV: "development" }, { NODE_ENV: "staging", LEARNING_SVC_DOCS_ENABLED: "1" }]) {
      const res = await statusFor(env, LOOKALIKES);
      for (const url of LOOKALIKES) assert.equal(res[url], 401, `${JSON.stringify(env)} ${url}`);
    }
  });

  it("/docs and paths under it are exempt while the docs are served", async () => {
    for (const env of [{ NODE_ENV: "test" }, { NODE_ENV: "staging", LEARNING_SVC_DOCS_ENABLED: "1" }]) {
      const res = await statusFor(env, DOCS);
      for (const url of DOCS) assert.equal(res[url], 200, `${JSON.stringify(env)} ${url}`);
    }
  });

  it("/docs is not exempt where the docs are not served", async () => {
    for (const env of [{ NODE_ENV: "staging" }, { NODE_ENV: "test", ENV: "production" }, {}]) {
      const res = await statusFor(env, DOCS);
      for (const url of DOCS) assert.equal(res[url], 401, `${JSON.stringify(env)} ${url}`);
    }
  });
});

describe("learning-svc auth hook: the health exemption is exact too (X11 class)", () => {
  it("/health and / are exempt; a route that merely starts with /health is not", async () => {
    const res = await statusFor({ NODE_ENV: "test" }, ["/health", "/health?probe=1", "/", "/health-report", "/healthz", "/health/learners"]);
    assert.equal(res["/health"], 200);
    assert.equal(res["/health?probe=1"], 200);
    assert.equal(res["/"], 200);
    for (const url of ["/health-report", "/healthz", "/health/learners"]) assert.equal(res[url], 401, url);
  });

  it("serializes the image SHA, agent fallback, or null on unauthenticated /health", async () => {
    const { registerHealthRoutes } = await import("../src/routes/health.js");
    const app = Fastify({ logger: false });
    const imageSha = "a".repeat(40);
    const agentSha = "b".repeat(40);
    const keys = ["GIT_SHA", "AGENT_BUILD_SHA"] as const;
    const prior = keys.map((key) => process.env[key]);
    try {
      registerAuthHook(app);
      registerHealthRoutes(app);
      for (const [gitSha, agentBuildSha, expected] of [
        [imageSha, agentSha, imageSha],
        ["", agentSha, agentSha],
        [undefined, undefined, null],
      ] as const) {
        for (const [key, value] of [["GIT_SHA", gitSha], ["AGENT_BUILD_SHA", agentBuildSha]] as const) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
        const health = await app.inject({ method: "GET", url: "/health" });
        assert.equal(health.statusCode, 200, health.body);
        const { status, service, sha } = health.json();
        assert.deepEqual({ status, service, sha }, { status: "ok", service: "learning-svc", sha: expected });
      }
    } finally {
      keys.forEach((key, index) => {
        const value = prior[index];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      });
      await app.close();
    }
  });
});

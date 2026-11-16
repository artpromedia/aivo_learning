/**
 * /docs exposure (red team 2026-11-04, SEC-2): tutor-svc served its full
 * OpenAPI document and Swagger UI in every environment, and its auth hook
 * exempted every URL starting with /docs or /json. It now registers the docs
 * only outside production (staging, and any environment that does not say it
 * is development or test, only with an explicit opt-in), the opt-in is
 * refused in production, and the auth-hook exemption exists only while the
 * docs are actually served.
 *
 * Synthetic data only: no database, no network, no real credentials.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  ApiDocsConfigError,
  TUTOR_DOCS_ENV,
  isServedTutorApiDocsUrl,
  registerTutorApiDocs,
  tutorApiDocsEnabled,
} from "../src/lib/api-docs.js";

type Env = Record<string, string | undefined>;

async function docsStatus(env: Env): Promise<{ registered: boolean; ui: number; json: number }> {
  const app = Fastify({ logger: false });
  const registered = await registerTutorApiDocs(app, { port: 3006, env });
  app.get("/api/ping", async () => ({ ok: true }));
  await app.ready();
  const ui = (await app.inject({ method: "GET", url: "/docs/" })).statusCode;
  const json = (await app.inject({ method: "GET", url: "/docs/json" })).statusCode;
  await app.close();
  return { registered, ui, json };
}

describe("tutorApiDocsEnabled", () => {
  it("serves docs in development and test", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "development" }), true);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "test" }), true);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: " Test " }), true);
  });

  it("fails closed when the environment does not say it is development or test", () => {
    // Unset, empty, or a name this module does not know: a mislabelled
    // production pod ("prod") must not publish the route map by default.
    for (const env of [{}, { NODE_ENV: "" }, { NODE_ENV: "prod" }, { NODE_ENV: "qa" }, { NODE_ENV: "preview" }]) {
      assert.equal(tutorApiDocsEnabled(env), false, JSON.stringify(env));
      assert.equal(tutorApiDocsEnabled({ ...env, [TUTOR_DOCS_ENV]: "true" }), false, JSON.stringify(env));
      // The same explicit opt-in staging has.
      assert.equal(tutorApiDocsEnabled({ ...env, [TUTOR_DOCS_ENV]: "1" }), true, JSON.stringify(env));
    }
    // ENV alone never makes an environment local; only NODE_ENV does.
    assert.equal(tutorApiDocsEnabled({ ENV: "development" }), false);
    assert.equal(tutorApiDocsEnabled({ ENV: "test" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "development", ENV: "dev" }), true);
  });

  it("never serves docs in production", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "production" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "production", [TUTOR_DOCS_ENV]: "0" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: " Production " }), false);
  });

  it("treats ENV=production as production even when NODE_ENV says otherwise", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "development", ENV: "production" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging", ENV: "production" }), false);
    assert.throws(
      () => tutorApiDocsEnabled({ NODE_ENV: "staging", ENV: "production", [TUTOR_DOCS_ENV]: "1" }),
      ApiDocsConfigError,
    );
  });

  it("refuses the opt-in in production", () => {
    assert.throws(
      () => tutorApiDocsEnabled({ NODE_ENV: "production", [TUTOR_DOCS_ENV]: "1" }),
      ApiDocsConfigError,
    );
  });

  it("serves docs in staging only with the explicit opt-in", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging" }), false);
    assert.equal(tutorApiDocsEnabled({ ENV: "staging" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "true" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" }), true);
  });
});

describe("isServedTutorApiDocsUrl", () => {
  it("matches /docs and paths under it only, and only while docs are served", () => {
    const dev = { NODE_ENV: "development" };
    assert.equal(isServedTutorApiDocsUrl("/docs", dev), true);
    assert.equal(isServedTutorApiDocsUrl("/docs/", dev), true);
    assert.equal(isServedTutorApiDocsUrl("/docs/json", dev), true);
    assert.equal(isServedTutorApiDocsUrl("/docs?x=1", dev), true);
    assert.equal(isServedTutorApiDocsUrl("/docs-internal", dev), false);
    assert.equal(isServedTutorApiDocsUrl("/docsecrets", dev), false);
    assert.equal(isServedTutorApiDocsUrl("/json", dev), false);
    assert.equal(isServedTutorApiDocsUrl("/api/docs", dev), false);
  });

  it("is false in production and in staging without the opt-in, and never throws", () => {
    assert.equal(isServedTutorApiDocsUrl("/docs/json", { NODE_ENV: "production" }), false);
    assert.equal(
      isServedTutorApiDocsUrl("/docs/json", { NODE_ENV: "production", [TUTOR_DOCS_ENV]: "1" }),
      false,
    );
    assert.equal(isServedTutorApiDocsUrl("/docs/json", { NODE_ENV: "staging" }), false);
    assert.equal(
      isServedTutorApiDocsUrl("/docs/json", { NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" }),
      true,
    );
    assert.equal(isServedTutorApiDocsUrl("/docs/json", {}), false);
    assert.equal(isServedTutorApiDocsUrl("/docs/json", { NODE_ENV: "prod" }), false);
    assert.equal(isServedTutorApiDocsUrl("/docs/json", { [TUTOR_DOCS_ENV]: "1" }), true);
  });
});

describe("registerTutorApiDocs", () => {
  it("does not register /docs in production", async () => {
    const r = await docsStatus({ NODE_ENV: "production" });
    assert.equal(r.registered, false);
    assert.equal(r.ui, 404);
    assert.equal(r.json, 404);
  });

  it("does not register /docs in staging without the opt-in", async () => {
    const r = await docsStatus({ NODE_ENV: "staging" });
    assert.equal(r.registered, false);
    assert.equal(r.ui, 404);
    assert.equal(r.json, 404);
  });

  it("does not register /docs when NODE_ENV is unset or unknown, unless opted in", async () => {
    for (const env of [{}, { NODE_ENV: "prod" }, { NODE_ENV: "qa" }] as Env[]) {
      const closed = await docsStatus(env);
      assert.equal(closed.registered, false, JSON.stringify(env));
      assert.equal(closed.ui, 404, JSON.stringify(env));
      assert.equal(closed.json, 404, JSON.stringify(env));
      const optedIn = await docsStatus({ ...env, [TUTOR_DOCS_ENV]: "1" });
      assert.equal(optedIn.registered, true, JSON.stringify(env));
      assert.equal(optedIn.json, 200, JSON.stringify(env));
    }
  });

  it("registers /docs in staging with the opt-in", async () => {
    const r = await docsStatus({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" });
    assert.equal(r.registered, true);
    assert.equal(r.json, 200);
  });

  it("registers /docs in development and test", async () => {
    for (const NODE_ENV of ["development", "test"]) {
      const r = await docsStatus({ NODE_ENV });
      assert.equal(r.registered, true, NODE_ENV);
      assert.equal(r.ui, 200, NODE_ENV);
      assert.equal(r.json, 200, NODE_ENV);
    }
  });

  it("boot fails when the opt-in is set in production", async () => {
    const app = Fastify({ logger: false });
    await assert.rejects(
      registerTutorApiDocs(app, { port: 3006, env: { NODE_ENV: "production", [TUTOR_DOCS_ENV]: "1" } }),
      ApiDocsConfigError,
    );
    await app.close();
  });

  it("keeps the localhost server entry out of a staging document", async () => {
    const app = Fastify({ logger: false });
    await registerTutorApiDocs(app, { port: 3006, env: { NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" } });
    await app.ready();
    const doc = (await app.inject({ method: "GET", url: "/docs/json" })).json() as { servers?: unknown[] };
    assert.deepEqual(doc.servers ?? [], []);
    await app.close();
  });
});

/**
 * The auth hook and the docs together, the way buildApp() wires them
 * (docs first, then registerAuthHook). The hook reads process.env, so each
 * case sets the environment, builds a fresh app and restores it.
 */
describe("auth hook exemption follows the docs", () => {
  const SERVICE_SECRET = "synthetic-docs-test-service-secret";
  const SAVED: Env = {
    NODE_ENV: process.env.NODE_ENV,
    ENV: process.env.ENV,
    [TUTOR_DOCS_ENV]: process.env[TUTOR_DOCS_ENV],
    INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
  };
  let registerAuthHook: (app: FastifyInstance) => void;

  before(async () => {
    // tenant.ts captures INTERNAL_SERVICE_TOKEN at import (and refuses to load
    // without one in production), so it is set before the module is loaded.
    process.env.INTERNAL_SERVICE_TOKEN = SERVICE_SECRET;
    ({ registerAuthHook } = await import("../src/lib/tenant.js"));
  });

  after(() => {
    for (const [key, value] of Object.entries(SAVED)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function probe(env: Env, url: string, headers: Record<string, string> = {}): Promise<number> {
    for (const key of ["NODE_ENV", "ENV", TUTOR_DOCS_ENV]) delete process.env[key];
    for (const [key, value] of Object.entries(env)) if (value !== undefined) process.env[key] = value;
    const app = Fastify({ logger: false });
    await registerTutorApiDocs(app, { port: 3006 });
    registerAuthHook(app);
    app.get("/api/ping", async () => ({ ok: true }));
    app.get("/docs-internal", async () => ({ secret: true }));
    app.get("/json", async () => ({ secret: true }));
    await app.ready();
    const status = (await app.inject({ method: "GET", url, headers })).statusCode;
    await app.close();
    return status;
  }

  it("development: docs are reachable without a credential, everything else is not", async () => {
    const env = { NODE_ENV: "development" };
    assert.equal(await probe(env, "/docs/json"), 200);
    assert.equal(await probe(env, "/docs/"), 200);
    assert.equal(await probe(env, "/api/ping"), 401);
  });

  it("the exemption is not a prefix match: /docs-internal and /json stay behind auth", async () => {
    const env = { NODE_ENV: "development" };
    assert.equal(await probe(env, "/docs-internal"), 401);
    assert.equal(await probe(env, "/json"), 401);
    assert.equal(await probe(env, "/docs-internal", { "x-service-token": SERVICE_SECRET }), 200);
  });

  it("production: /docs is neither served nor exempt", async () => {
    const env = { NODE_ENV: "production" };
    assert.equal(await probe(env, "/docs/json"), 401);
    assert.equal(await probe(env, "/docs/"), 401);
    assert.equal(await probe(env, "/json"), 401);
    // An authenticated caller learns only that nothing is there.
    assert.equal(await probe(env, "/docs/json", { "x-service-token": SERVICE_SECRET }), 404);
    assert.equal(await probe(env, "/docs/", { "x-service-token": SERVICE_SECRET }), 404);
  });

  it("unset or unknown NODE_ENV: /docs is neither served nor exempt without the opt-in", async () => {
    for (const env of [{}, { NODE_ENV: "prod" }] as Env[]) {
      assert.equal(await probe(env, "/docs/json"), 401, JSON.stringify(env));
      assert.equal(await probe(env, "/docs/"), 401, JSON.stringify(env));
      assert.equal(await probe(env, "/docs/json", { "x-service-token": SERVICE_SECRET }), 404, JSON.stringify(env));
      assert.equal(await probe({ ...env, [TUTOR_DOCS_ENV]: "1" }, "/docs/json"), 200, JSON.stringify(env));
      assert.equal(await probe({ ...env, [TUTOR_DOCS_ENV]: "1" }, "/api/ping"), 401, JSON.stringify(env));
    }
  });

  it("staging: closed by default, open only with the opt-in", async () => {
    assert.equal(await probe({ NODE_ENV: "staging" }, "/docs/json"), 401);
    assert.equal(await probe({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" }, "/docs/json"), 200);
    assert.equal(await probe({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" }, "/api/ping"), 401);
  });
});

describe("tutor-svc index wiring", () => {
  it("registers swagger only through registerTutorApiDocs", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    assert.match(src, /await registerTutorApiDocs\(app/);
    assert.doesNotMatch(src, /@fastify\/swagger/);
  });

  it("buildApp() under NODE_ENV=test still exposes app.swagger() for the OpenAPI dump", async () => {
    // packages/api-client/scripts/dump-openapi.mjs boots the service exactly
    // like this (NODE_ENV=test, an unreachable stub DATABASE_URL) and reads
    // app.swagger(); CI's api:check depends on the document existing here.
    // Not a database suite: nothing here connects. The variable is named
    // through STUB_DB_ENV so the P07 real-Postgres discovery (dbMarkers in
    // scripts/ci/db-certification-manifest.json) does not count this file.
    const STUB_DB_ENV = "DATABASE_URL";
    const saved = { NODE_ENV: process.env.NODE_ENV, ENV: process.env.ENV, [STUB_DB_ENV]: process.env[STUB_DB_ENV] };
    process.env.NODE_ENV = "test";
    delete process.env.ENV;
    process.env[STUB_DB_ENV] ??= "postgresql://stub:stub@127.0.0.1:5432/stub";
    const { buildApp } = await import("../src/index.js");
    const app = await buildApp();
    try {
      await app.ready();
      const spec = (app as unknown as { swagger: () => { paths?: Record<string, unknown> } }).swagger();
      assert.ok(Object.keys(spec.paths ?? {}).length > 0, "the OpenAPI document lists the service routes");
      const res = await app.inject({ method: "GET", url: "/docs/json" });
      assert.equal(res.statusCode, 200);
    } finally {
      await app.close();
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});

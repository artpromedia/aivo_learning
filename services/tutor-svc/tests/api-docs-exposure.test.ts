/**
 * /docs exposure (red team 2026-11-04, SEC-2): tutor-svc served its full
 * OpenAPI document and Swagger UI in every environment. It now registers
 * them only outside production (staging only with an explicit opt-in), and
 * the opt-in is refused in production.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import {
  ApiDocsConfigError,
  TUTOR_DOCS_ENV,
  registerTutorApiDocs,
  tutorApiDocsEnabled,
} from "../src/lib/api-docs.js";

async function docsStatus(env: Record<string, string | undefined>): Promise<{
  registered: boolean;
  ui: number;
  json: number;
}> {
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
    assert.equal(tutorApiDocsEnabled({}), true);
  });

  it("never serves docs in production", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "production" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "production", [TUTOR_DOCS_ENV]: "0" }), false);
  });

  it("refuses the opt-in in production", () => {
    assert.throws(
      () => tutorApiDocsEnabled({ NODE_ENV: "production", [TUTOR_DOCS_ENV]: "1" }),
      ApiDocsConfigError,
    );
  });

  it("serves docs in staging only with the explicit opt-in", () => {
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging" }), false);
    assert.equal(tutorApiDocsEnabled({ NODE_ENV: "staging", [TUTOR_DOCS_ENV]: "1" }), true);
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
    assert.equal(r.json, 404);
  });

  it("registers /docs in development", async () => {
    const r = await docsStatus({ NODE_ENV: "development" });
    assert.equal(r.registered, true);
    assert.equal(r.ui, 200);
    assert.equal(r.json, 200);
  });

  it("boot fails when the opt-in is set in production", async () => {
    const app = Fastify({ logger: false });
    await assert.rejects(
      registerTutorApiDocs(app, { port: 3006, env: { NODE_ENV: "production", [TUTOR_DOCS_ENV]: "1" } }),
      ApiDocsConfigError,
    );
    await app.close();
  });
});

describe("tutor-svc index wiring", () => {
  it("registers swagger only through registerTutorApiDocs", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    assert.match(src, /registerTutorApiDocs\(app/);
    assert.doesNotMatch(src, /@fastify\/swagger/);
  });
});

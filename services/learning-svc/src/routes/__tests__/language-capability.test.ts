/**
 * Instructional-language capability surface (Workstream 9, point 3):
 * GET /api/learning/language/instructional-capability(/:locale).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerLanguageCapabilityRoutes } from "../language-capability.js";

async function buildTestApp() {
  const app = Fastify({ logger: false });
  registerLanguageCapabilityRoutes(app);
  return app;
}

test("GET .../instructional-capability returns the full deterministic matrix, en certified and nothing else", async () => {
  const app = await buildTestApp();
  const res = await app.inject({ method: "GET", url: "/api/learning/language/instructional-capability" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body.locales));
  assert.ok(body.locales.length >= 10);
  const en = body.locales.find((r: any) => r.locale === "en");
  assert.equal(en.instructionalContentCertification, "certified");
  assert.equal(en.assessmentEquivalence, "certified");
  const certifiedRows = body.locales.filter((r: any) => r.instructionalContentCertification === "certified");
  assert.equal(certifiedRows.length, 1, "only English is certified — that IS the truth");
  await app.close();
});

test("GET .../instructional-capability/:locale returns interface-only for a known non-English locale", async () => {
  const app = await buildTestApp();
  const res = await app.inject({ method: "GET", url: "/api/learning/language/instructional-capability/es" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.capability.locale, "es");
  assert.equal(body.capability.instructionalContentCertification, "interface-only");
  assert.equal(body.capability.assessmentEquivalence, "unsupported");
  await app.close();
});

test("GET .../instructional-capability/:locale for an unrecognized locale returns 200 with an honest 'unsupported' row, never a 404", async () => {
  const app = await buildTestApp();
  const res = await app.inject({ method: "GET", url: "/api/learning/language/instructional-capability/not-a-real-locale" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.capability.instructionalContentCertification, "unsupported");
  await app.close();
});

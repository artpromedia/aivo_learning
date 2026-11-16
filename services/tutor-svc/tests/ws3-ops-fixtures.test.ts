/**
 * C9 (WS3) — local fixture mode populates tutor-ops readiness and traces.
 *
 * After seedOpsFixtures (local only — the guard refuses production and
 * staging before any database access), the real agent-ops routes read:
 *   - readiness: nova/sage carry traffic metrics, and nova's persisted
 *     lifecycle stage is the fixture's (never a traffic-admitting stage);
 *   - traces, outcomes, incidents and lifecycle audit history for nova are
 *     non-empty.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import {
  LocalFixtureRefusedError,
  OPS_FIXTURE_MARKER,
  createDb,
  decideLocalFixtures,
  seedOpsFixtures,
} from "@aivo/db";
import { registerAgentOpsRoutes } from "../src/routes/agentOps.js";
import { _resetTutorLifecycleCacheForTest } from "../src/agent/tutor-lifecycle.js";
import { _resetTutorControlsCacheForTest } from "../src/agent/tutor-controls.js";
import { dbSuiteDatabaseUrl, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const url = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const localEnv = { AIVO_LOCAL_FIXTURES: "1", NODE_ENV: "test", DATABASE_URL: url };
// A database local fixture mode refuses (not loopback, a deployed-env marker) skips here, and FAILS the certification run.
const fixtureRefusal = url ? (decideLocalFixtures(localEnv).reason ?? null) : null;
const allowed = !!url && !prerequisiteSkipOrFail(fixtureRefusal && `local fixture mode refuses this database (${fixtureRefusal})`);
const db = allowed ? createDb(url) : null;
after(async () => {
  if (db) {
    // Leave the shared test database as other suites expect it.
    await db.execute(sql`DELETE FROM tutor_agent_lifecycle WHERE updated_by = ${OPS_FIXTURE_MARKER}`);
    await db.execute(sql`DELETE FROM model_deployment_bindings WHERE deployment_id LIKE 'fixture-%'`);
    await (db as any).$client.end();
  }
});

test("C9: the fixture seed refuses production and staging (no database touched)", async () => {
  const touched: string[] = [];
  const handle = new Proxy({}, { get: (_t, p) => (touched.push(String(p)), () => undefined) });
  for (const env of [
    { ...localEnv, DATABASE_URL: "postgres://localhost/x", NODE_ENV: "production" },
    { ...localEnv, DATABASE_URL: "postgres://localhost/x", ENV: "staging" },
  ]) {
    await assert.rejects(seedOpsFixtures(handle, { env }), LocalFixtureRefusedError);
  }
  assert.deepEqual(touched, []);
});

test("C9: tutor-ops readiness and traces are populated in local fixture mode", { skip: !allowed }, async () => {
  process.env.NODE_ENV = "test";
  delete process.env.AGENT_ENABLED_TUTORS;
  delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  await seedOpsFixtures(db, { env: localEnv });
  _resetTutorLifecycleCacheForTest();
  _resetTutorControlsCacheForTest();

  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as { auth?: unknown }).auth = { sub: "service", role: "service", tenantId: "" };
  });
  registerAgentOpsRoutes(app, db);
  try {
    const readiness = await app.inject({ url: "/api/tutor/agent/ops/readiness" });
    assert.equal(readiness.statusCode, 200, readiness.body);
    const tutors = readiness.json().tutors as Array<Record<string, any>>;
    const nova = tutors.find((t) => t.tutorKey === "nova")!;
    assert.ok(nova.metrics.turns > 0, JSON.stringify(nova.metrics));
    assert.notEqual(nova.metrics.note, "no_traffic");
    const novaStage = JSON.stringify(nova);
    assert.ok(novaStage.includes('"shadow"'), "nova shows the fixture lifecycle stage");

    for (const path of ["traces", "outcomes", "incidents", "audit"]) {
      const r = await app.inject({ url: `/api/tutor/agent/ops/nova/${path}` });
      assert.equal(r.statusCode, 200, `${path}: ${r.body}`);
      const b = r.json();
      const n = path === "traces" ? b.count : path === "outcomes" ? b.totals.turns : path === "incidents" ? b.count : b.total;
      assert.ok(n > 0, `${path} is populated`);
    }
  } finally {
    await app.close();
  }
});

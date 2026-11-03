/**
 * C9 (WS3) — local ops fixtures are unconditionally off outside a local
 * environment, and populate the operator surfaces when they are allowed.
 *
 *   - the guard refuses production, staging and every deployed-environment
 *     marker, a missing opt-in flag, an unset NODE_ENV and a non-local
 *     database host; it allows only an explicit local development/test run;
 *   - seedOpsFixtures refuses BEFORE touching the database handle (the
 *     handle here throws on any property access);
 *   - against Postgres (DATABASE_URL): the seed is idempotent, every model
 *     binding passes the schema's own model_binding_row_is_valid(), no
 *     binding is canary/production, lifecycles never admit traffic, and
 *     traces carry no learner text.
 */
import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  LocalFixtureRefusedError,
  assertLocalFixtureEnvironment,
  decideLocalFixtures,
} from "../local-fixture-guard.js";
import {
  OPS_FIXTURE_IDS,
  OPS_FIXTURE_LIFECYCLES,
  OPS_FIXTURE_MARKER,
  seedOpsFixtures,
} from "../seed-ops-fixtures.js";
import { createDb } from "../index.js";

const LOCAL_URL = "postgres://postgres:postgres@localhost:5432/aivo_dev";
const local = { AIVO_LOCAL_FIXTURES: "1", NODE_ENV: "development", DATABASE_URL: LOCAL_URL };

/** A database handle that fails the test if anything touches it. */
const untouchable = new Proxy(
  {},
  {
    get(_t, prop) {
      throw new Error(`database handle touched (${String(prop)}) before the guard`);
    },
  },
);

describe("local fixture guard", () => {
  it("allows only an explicit local development/test run", () => {
    expect(decideLocalFixtures(local)).toEqual({ allowed: true });
    expect(decideLocalFixtures({ ...local, NODE_ENV: "test" })).toEqual({ allowed: true });
    for (const host of ["127.0.0.1", "postgres", "db", "host.docker.internal"]) {
      expect(decideLocalFixtures({ ...local, DATABASE_URL: `postgres://u:p@${host}:5432/x` }).allowed, host).toBe(true);
    }
    // Unix socket.
    expect(decideLocalFixtures({ ...local, DATABASE_URL: "postgres:///aivo?host=/var/run/postgresql" }).allowed).toBe(true);
  });

  it("refuses production and staging however they are spelled", () => {
    for (const [name, value] of [
      ["NODE_ENV", "production"],
      ["NODE_ENV", "staging"],
      ["ENV", "production"],
      ["ENV", "staging"],
      ["APP_ENV", "prod"],
      ["AIVO_ENV", "Staging"],
      ["DEPLOY_ENV", "prod-eu"],
      ["DEPLOYMENT_ENV", "staging-2"],
      ["ENVIRONMENT", "LIVE"],
      ["RAILWAY_ENVIRONMENT", "production"],
      ["VERCEL_ENV", "production"],
    ]) {
      const d = decideLocalFixtures({ ...local, [name]: value });
      expect(d.allowed, `${name}=${value}`).toBe(false);
      expect(() => assertLocalFixtureEnvironment({ ...local, [name]: value })).toThrow(LocalFixtureRefusedError);
    }
    expect(decideLocalFixtures({ ...local, NODE_ENV: "production" }).reason).toBe("node_env_not_local");
    expect(decideLocalFixtures({ ...local, ENV: "staging" })).toMatchObject({
      reason: "deployed_environment_marker",
      detail: "ENV",
    });
  });

  it("refuses without the opt-in, with an unset NODE_ENV, or a remote database", () => {
    expect(decideLocalFixtures({ ...local, AIVO_LOCAL_FIXTURES: undefined }).reason).toBe("flag_not_set");
    expect(decideLocalFixtures({ ...local, AIVO_LOCAL_FIXTURES: "true" }).reason).toBe("flag_not_set");
    expect(decideLocalFixtures({ ...local, NODE_ENV: undefined }).reason).toBe("node_env_not_local");
    expect(decideLocalFixtures({ ...local, DATABASE_URL: undefined }).reason).toBe("database_url_missing");
    const remote = decideLocalFixtures({ ...local, DATABASE_URL: "postgres://u:p@db.prod.internal:5432/aivo" });
    expect(remote).toMatchObject({ allowed: false, reason: "database_not_local", detail: "db.prod.internal" });
    expect(decideLocalFixtures({ ...local, DATABASE_URL: "not a url" }).reason).toBe("database_not_local");
  });

  it("seedOpsFixtures refuses before touching the database in production or staging", async () => {
    for (const env of [
      { ...local, NODE_ENV: "production" },
      { ...local, NODE_ENV: "staging" },
      { ...local, ENV: "staging" },
      { ...local, AIVO_LOCAL_FIXTURES: "0" },
    ]) {
      await expect(seedOpsFixtures(untouchable, { env })).rejects.toBeInstanceOf(LocalFixtureRefusedError);
    }
  });
});

const url = process.env.DATABASE_URL;
const dbAllowed = !!url && decideLocalFixtures({ ...local, DATABASE_URL: url }).allowed;

describe.skipIf(!dbAllowed)("seedOpsFixtures against Postgres", () => {
  const db: any = dbAllowed ? createDb(url!) : null;
  const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
  afterAll(async () => {
    // Leave the shared test database as other suites expect it.
    await db.execute(sql`DELETE FROM tutor_agent_lifecycle WHERE updated_by = ${OPS_FIXTURE_MARKER}`);
    await db.execute(sql`DELETE FROM model_deployment_bindings WHERE deployment_id LIKE 'fixture-%'`);
    await db.$client.end();
  });

  it("is idempotent and only writes honest, non-serving fixture rows", async () => {
    const env = { ...local, DATABASE_URL: url };
    const first = await seedOpsFixtures(db, { env });
    const second = await seedOpsFixtures(db, { env });
    expect(second.providers).toBe(0);
    expect(second.modelBindings).toBe(0);
    expect(second.lifecycles).toBe(0);
    expect(second.auditEvents).toBe(0);
    expect(second.traces).toBe(first.traces);

    const traces = rows(
      await db.execute(sql`SELECT count(*)::int AS n, max(length(rationale))::int AS r FROM tutor_decision_traces WHERE correlation_id LIKE ${`${OPS_FIXTURE_MARKER}:%`}`),
    )[0];
    expect(traces.n).toBe(first.traces);
    expect(traces.r).toBe(0);

    const bindings = rows(
      await db.execute(sql`SELECT deployment_id, stage,
          model_binding_row_is_valid(deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, rollback_deployment_id, receipt_status) AS valid
        FROM model_deployment_bindings WHERE deployment_id LIKE 'fixture-%'`),
    );
    expect(bindings).toHaveLength(3);
    for (const b of bindings) {
      expect(b.valid, b.deployment_id).toBe(true);
      expect(["canary", "production"]).not.toContain(b.stage);
    }

    const lifecycles = rows(
      await db.execute(sql`SELECT tutor_key, stage, rollout_percent FROM tutor_agent_lifecycle WHERE updated_by = ${OPS_FIXTURE_MARKER}`),
    );
    expect(lifecycles.length).toBeLessThanOrEqual(OPS_FIXTURE_LIFECYCLES.length);
    for (const l of lifecycles) {
      expect(l.rollout_percent).toBe(0);
      expect(["canary", "production"]).not.toContain(l.stage);
    }

    const providers = rows(
      await db.execute(sql`SELECT canonical_id, lifecycle, builtin FROM integration_providers WHERE canonical_id LIKE 'fixture-%' ORDER BY canonical_id`),
    );
    expect(providers.map((p: any) => p.lifecycle)).toEqual(["VALIDATED", "PAUSED", "NEEDS_CONFIGURATION"]);
    expect(providers.every((p: any) => p.builtin === false)).toBe(true);

    const [tenant] = rows(await db.execute(sql`SELECT name FROM tenants WHERE id = ${OPS_FIXTURE_IDS.tenant}::uuid`));
    expect(tenant.name).toContain("non-production");
  });
});

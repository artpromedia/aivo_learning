/**
 * C9 (WS3) — local fixture mode populates the provider registry.
 *
 *   - every fixture provider definition (@aivo/db OPS_FIXTURE_PROVIDERS)
 *     passes this service's own runProviderChecks: an installed adapter
 *     family, a capability subset, valid origins, reference-only secrets —
 *     so the fixture list cannot drift from the adapter registry;
 *   - after seedOpsFixtures (local only), GET /api/platform/providers lists
 *     the fixture providers beside the built-ins;
 *   - the seed refuses in production/staging before touching the database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { initKeys, signJWT } from "@aivo/security";
import {
  LocalFixtureRefusedError,
  OPS_FIXTURE_PROVIDERS,
  decideLocalFixtures,
  provisionTestDatabase,
  seedOpsFixtures,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { runProviderChecks } from "../routes/provider-registry.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const localEnv = (url: string) => ({ AIVO_LOCAL_FIXTURES: "1", NODE_ENV: "test", DATABASE_URL: url });

describe("C9 provider fixtures are valid registry definitions", () => {
  it("every fixture provider passes runProviderChecks", () => {
    for (const p of OPS_FIXTURE_PROVIDERS) {
      const checks = runProviderChecks(p as unknown as Record<string, unknown>);
      expect(checks.filter((c) => !c.ok), p.canonicalId).toEqual([]);
    }
  });

  it("the seed refuses production and staging before touching the database", async () => {
    const touched: string[] = [];
    const db = new Proxy({}, { get: (_t, p) => (touched.push(String(p)), () => undefined) });
    for (const NODE_ENV of ["production", "staging"]) {
      await expect(
        seedOpsFixtures(db, { env: { ...localEnv("postgres://localhost/x"), NODE_ENV } }),
      ).rejects.toBeInstanceOf(LocalFixtureRefusedError);
    }
    expect(touched).toEqual([]);
  });
});

const url = process.env.DATABASE_URL ?? "";
const SKIP = dbSuiteSkip() || !decideLocalFixtures(localEnv(url)).allowed;

describe.skipIf(SKIP)("C9 provider registry in local fixture mode", () => {
  let db: any;
  let teardown: () => Promise<void>;
  let app: FastifyInstance;

  beforeAll(async () => {
    await initKeys();
    ({ db, teardown } = await provisionTestDatabase());
    await seedOpsFixtures(db, { env: localEnv(url) });
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
  });
  afterAll(async () => {
    // Leave the shared test database as other suites expect it.
    await db?.execute(sql`DELETE FROM tutor_agent_lifecycle WHERE updated_by = 'aivo-local-fixture'`);
    await db?.execute(sql`DELETE FROM model_deployment_bindings WHERE deployment_id LIKE 'fixture-%'`);
    await app?.close();
    await teardown?.();
  });

  it("GET /api/platform/providers lists the fixture providers", async () => {
    const res = await app.inject({
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${await signJWT({ sub: "0c0c0c0c-0000-4000-8000-000000000001", role: "PLATFORM_ADMIN" } as any)}` },
    });
    expect(res.statusCode).toBe(200);
    const byId = new Map(res.json().providers.map((p: any) => [p.canonicalId, p]));
    for (const p of OPS_FIXTURE_PROVIDERS) {
      const row = byId.get(p.canonicalId) as any;
      expect(row, p.canonicalId).toBeTruthy();
      expect(row.lifecycle).toBe(p.lifecycle);
      expect(row.builtin).toBe(false);
    }
    expect(res.json().providers.some((p: any) => p.builtin)).toBe(true);
  });
});

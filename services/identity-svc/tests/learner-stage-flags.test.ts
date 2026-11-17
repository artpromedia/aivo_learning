import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { PgDialect } from "drizzle-orm/pg-core";
import { initKeys, signJWT } from "@aivo/security";
import { registerFeatureFlagRoutes } from "../src/routes/feature-flags.js";

test("authenticated tenant learner-stage flags reach the wire and respect the identity kill switch", async () => {
  const names = ["AIVO_FEATURE_LEARNER_STAGE_V1", "AIVO_KILL_LEARNER_STAGE_V1"] as const;
  const saved = names.map((name) => process.env[name]);
  const overrides = new Map<string, Record<string, unknown>>([
    ["pilot", { learnerStageV1: true }],
    ["disabled", { learnerStageV1: false }],
    ["malformed", { learnerStageV1: "true" }],
  ]);
  const dialect = new PgDialect();
  const apps: ReturnType<typeof Fastify>[] = [];
  async function server() {
    const app = Fastify();
    apps.push(app);
    app.decorate("db", {
      select: () => ({ from: () => ({ where: (condition: Parameters<PgDialect["sqlToQuery"]>[0]) => ({
        limit: async () => {
          const tenant = dialect.sqlToQuery(condition).params[0] as string;
          if (tenant === "offline") throw new Error("store unavailable");
          const featureOverrides = overrides.get(tenant);
          return featureOverrides ? [{ featureOverrides }] : [];
        },
      }) }) }),
    });
    await registerFeatureFlagRoutes(app);
    await app.ready();
    return app;
  }
  try {
    names.forEach((name) => delete process.env[name]);
    await initKeys();
    const app = await server();
    assert.equal((await app.inject({ method: "GET", url: "/api/users/me/flags" })).statusCode, 401);
    assert.equal((await app.inject({ method: "GET", url: "/api/users/me/flags", headers: { authorization: "Bearer invalid" } })).statusCode, 401);
    const read = async (target: typeof app, tenantId: string) => {
      const token = await signJWT({ sub: "learner", tenantId, role: "LEARNER" });
      const response = await target.inject({ method: "GET", url: "/api/users/me/flags", headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.statusCode, 200, response.body);
      assert.equal(response.json().tenantId, tenantId);
      return response.json().flags.learnerStageV1;
    };
    assert.equal(await read(app, "pilot"), true);
    for (const tenant of ["disabled", "missing", "malformed", "offline"]) assert.equal(await read(app, tenant), false);
    process.env.AIVO_FEATURE_LEARNER_STAGE_V1 = "true";
    process.env.AIVO_KILL_LEARNER_STAGE_V1 = "true";
    const killed = await server();
    assert.equal(await read(killed, "pilot"), false);
    assert.equal(await read(killed, "missing"), false);
  } finally {
    await Promise.all(apps.map((app) => app.close()));
    names.forEach((name, index) => { if (saved[index] === undefined) delete process.env[name]; else process.env[name] = saved[index]; });
  }
});

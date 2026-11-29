import test from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.mjs";
import { dynamic, GET } from "../src/app/api/health/route.ts";

test("health route is dynamic and reports runtime build metadata", async (t) => {
  const original = { GIT_SHA: process.env.GIT_SHA, AGENT_BUILD_SHA: process.env.AGENT_BUILD_SHA };
  t.after(() => {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  assert.equal(dynamic, "force-dynamic");

  const gitSha = "a".repeat(40);
  const agentSha = "b".repeat(40);
  process.env.GIT_SHA = gitSha;
  process.env.AGENT_BUILD_SHA = agentSha;
  const primary = GET();
  assert.equal(primary.status, 200);
  assert.deepEqual(await primary.json(), { status: "ok", sha: gitSha });

  delete process.env.GIT_SHA;
  assert.deepEqual(await GET().json(), { status: "ok", sha: agentSha });

  delete process.env.AGENT_BUILD_SHA;
  assert.deepEqual(await GET().json(), { status: "ok", sha: null });
});

test("the server's canonical /health/ path aliases the existing API route", async () => {
  assert.equal(config.trailingSlash, true);
  assert.deepEqual(await config.rewrites(), [{ source: "/health/", destination: "/api/health/" }]);
});

/** N-10a: comms-svc's liveness and readiness bodies name the running build as `sha`
 * (docker/Dockerfile.service sets GIT_SHA; scripts/e2e/staging-release-verify.mjs compares it). */
import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/routes/health.js";

const SHA = "0123456789abcdef0123456789abcdef01234567";

test("comms liveness and readiness report the build sha", async () => {
  const prev = process.env.GIT_SHA;
  process.env.GIT_SHA = SHA;
  const server = Fastify();
  // The readiness probe reads Postgres; a refusing stub makes it report degraded (503), which still carries sha.
  registerHealthRoutes(server, { execute: async () => { throw new Error("no database in this test"); } });
  await server.ready();
  try {
    for (const path of ["/health", "/healthz"]) {
      const res = await server.inject({ method: "GET", url: path });
      assert.equal(res.statusCode, 200, path);
      assert.deepEqual(res.json(), { status: "healthy", service: "comms-svc", sha: SHA }, path);
    }
    const ready = await server.inject({ method: "GET", url: "/api/comms/health" });
    assert.equal(ready.statusCode, 503);
    assert.equal(ready.json().sha, SHA);
    delete process.env.GIT_SHA;
    const prevAgent = process.env.AGENT_BUILD_SHA;
    delete process.env.AGENT_BUILD_SHA;
    assert.equal((await server.inject({ method: "GET", url: "/health" })).json().sha, null);
    if (prevAgent !== undefined) process.env.AGENT_BUILD_SHA = prevAgent;
  } finally {
    await server.close();
    if (prev === undefined) delete process.env.GIT_SHA;
    else process.env.GIT_SHA = prev;
  }
});

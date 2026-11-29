/** N-10a: /health names the running build as `sha` (docker/Dockerfile.service sets
 * GIT_SHA; scripts/e2e/staging-release-verify.mjs compares it). The response schema
 * must list it, or Fastify's serializer would drop it. */
import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/routes/health.js";

const SHA = "0123456789abcdef0123456789abcdef01234567";

test("both speech-eval health paths report the build sha, or null", async () => {
  const prev = { sha: process.env.GIT_SHA, agent: process.env.AGENT_BUILD_SHA };
  const server = Fastify();
  registerHealthRoutes(server);
  await server.ready();
  try {
    process.env.GIT_SHA = SHA;
    for (const path of ["/health", "/api/speech-eval/health"]) {
      const res = await server.inject({ method: "GET", url: path });
      assert.equal(res.statusCode, 200, path);
      assert.equal(res.json().sha, SHA, path);
    }
    delete process.env.GIT_SHA;
    delete process.env.AGENT_BUILD_SHA;
    const body = (await server.inject({ method: "GET", url: "/health" })).json();
    assert.ok("sha" in body);
    assert.equal(body.sha, null);
  } finally {
    await server.close();
    for (const [k, v] of [["GIT_SHA", prev.sha], ["AGENT_BUILD_SHA", prev.agent]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

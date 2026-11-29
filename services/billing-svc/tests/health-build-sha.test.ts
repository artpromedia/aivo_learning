/** N-10a: /health names the running build as `sha` (docker/Dockerfile.service sets
 * GIT_SHA from GIT_COMMIT; scripts/e2e/staging-release-verify.mjs compares it). */
import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/routes/health.js";

const SHA = "0123456789abcdef0123456789abcdef01234567";

async function app() {
  const server = Fastify();
  registerHealthRoutes(server);
  await server.ready();
  return server;
}

test("every billing health path reports the build sha", async () => {
  const prev = { sha: process.env.GIT_SHA, agent: process.env.AGENT_BUILD_SHA, stripe: process.env.STRIPE_SECRET_KEY };
  process.env.GIT_SHA = SHA;
  delete process.env.STRIPE_SECRET_KEY; // no live Stripe probe in a unit test
  const server = await app();
  try {
    for (const path of ["/health", "/healthz", "/api/billing/health"]) {
      const res = await server.inject({ method: "GET", url: path });
      assert.equal(res.statusCode, 200, path);
      assert.equal(res.json().sha, SHA, path);
      assert.equal(res.json().service, "billing-svc", path);
    }
    delete process.env.GIT_SHA;
    process.env.AGENT_BUILD_SHA = SHA;
    assert.equal((await server.inject({ method: "GET", url: "/health" })).json().sha, SHA);
    delete process.env.AGENT_BUILD_SHA;
    const body = (await server.inject({ method: "GET", url: "/health" })).json();
    assert.ok("sha" in body);
    assert.equal(body.sha, null);
  } finally {
    await server.close();
    for (const [k, v] of [["GIT_SHA", prev.sha], ["AGENT_BUILD_SHA", prev.agent], ["STRIPE_SECRET_KEY", prev.stripe]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

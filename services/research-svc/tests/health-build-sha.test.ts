/** N-10a: /health names the running build as `sha` (docker/Dockerfile.service sets
 * GIT_SHA; scripts/e2e/staging-release-verify.mjs compares it). Both paths now use
 * the response schema, which lists sha. */
import { afterEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/routes/health.js";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const prev = { sha: process.env.GIT_SHA, agent: process.env.AGENT_BUILD_SHA };

afterEach(() => {
  for (const [k, v] of [["GIT_SHA", prev.sha], ["AGENT_BUILD_SHA", prev.agent]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("research-svc health", () => {
  it("reports the build sha on both paths, and null outside an image", async () => {
    const server = Fastify();
    registerHealthRoutes(server);
    await server.ready();
    process.env.GIT_SHA = SHA;
    for (const path of ["/health", "/api/research/health"]) {
      const res = await server.inject({ method: "GET", url: path });
      expect(res.statusCode).toBe(200);
      expect(res.json().sha).toBe(SHA);
      expect(res.json().service).toBe("research-svc");
    }
    delete process.env.GIT_SHA;
    delete process.env.AGENT_BUILD_SHA;
    const body = (await server.inject({ method: "GET", url: "/health" })).json();
    expect(body).toHaveProperty("sha", null);
    await server.close();
  });
});

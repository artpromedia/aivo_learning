import Fastify from "fastify";
import { expect, test, vi } from "vitest";
import { registerHealthRoutes } from "../routes/health.js";

test.each([
  { git: "primary-commit", agent: "fallback-commit", sha: "primary-commit" },
  { git: "", agent: "fallback-commit", sha: "fallback-commit" },
  { git: undefined, agent: undefined, sha: null },
])("health aliases serialize build SHA $sha", async ({ git, agent, sha }) => {
  vi.stubEnv("GIT_SHA", git);
  vi.stubEnv("AGENT_BUILD_SHA", agent);
  const app = Fastify();
  try {
    registerHealthRoutes(app);
    for (const url of ["/health", "/api/engagement/health"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ status: "ok", service: "engagement-svc", sha });
    }
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});

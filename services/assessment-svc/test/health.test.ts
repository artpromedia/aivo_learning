import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/routes/health.js";

const cases = [
  { git: "primary-commit", agent: "fallback-commit", sha: "primary-commit" },
  { git: "", agent: "fallback-commit", sha: "fallback-commit" },
  { git: undefined, agent: undefined, sha: null },
];

test("health aliases serialize build SHA with primary, fallback and unknown values", async (t) => {
  const gitBefore = process.env.GIT_SHA;
  const agentBefore = process.env.AGENT_BUILD_SHA;
  const app = Fastify();
  t.after(async () => {
    setEnv("GIT_SHA", gitBefore);
    setEnv("AGENT_BUILD_SHA", agentBefore);
    await app.close();
  });
  await registerHealthRoutes(app);

  for (const { git, agent, sha } of cases) {
    setEnv("GIT_SHA", git);
    setEnv("AGENT_BUILD_SHA", agent);
    for (const url of ["/health", "/api/assessments/health"]) {
      const response = await app.inject({ method: "GET", url });
      assert.equal(response.statusCode, 200);
      const body = response.json();
      assert.equal(body.status, "healthy");
      assert.equal(body.service, "assessment-svc");
      assert.equal(body.sha, sha);
    }
  }
});

function setEnv(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

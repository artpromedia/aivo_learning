import { expect, it, vi } from "vitest";
import { InMemorySyncQueue } from "../queue/retry.js";
import { buildApp } from "../server.js";

it("serializes the running build SHA on both integration health routes", async () => {
  const app = await buildApp({ skipAuth: true, db: null, queue: new InMemorySyncQueue() });
  const imageSha = "a".repeat(40);
  const agentSha = "b".repeat(40);
  try {
    for (const [gitSha, agentBuildSha, sha] of [
      [imageSha, agentSha, imageSha],
      ["", agentSha, agentSha],
      [undefined, undefined, null],
    ] as const) {
      vi.stubEnv("GIT_SHA", gitSha);
      vi.stubEnv("AGENT_BUILD_SHA", agentBuildSha);
      for (const url of ["/health", "/api/integrations/health"]) {
        const health = await app.inject({ method: "GET", url });
        expect(health.statusCode, health.body).toBe(200);
        expect(health.json()).toMatchObject({ status: "ok", service: "integration-svc", sha });
      }
    }
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});

import { expect, test, vi } from "vitest";
import { buildApp } from "../server.js";

test("public health routes identify the running build", async () => {
  vi.stubEnv("GIT_SHA", "problem-session-build");
  vi.stubEnv("AGENT_BUILD_SHA", "fallback-build");
  try {
    const app = await buildApp();
    try {
      for (const url of ["/health", "/healthz"]) {
        const response = await app.inject({ method: "GET", url });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({ status: "ok", service: "problem-session-svc", sha: "problem-session-build" });
      }
    } finally {
      await app.close();
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

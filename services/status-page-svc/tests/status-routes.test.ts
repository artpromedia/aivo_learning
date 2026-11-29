/**
 * Sprint 6 (production readiness) — status-page-svc unit coverage.
 *
 * status-page-svc is stateless, so these run with no DB / no broker.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/index.js";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

describe("status-page-svc routes", () => {
  it.each([
    ["image-commit", "agent-commit", "image-commit"],
    ["", "agent-commit", "agent-commit"],
    [undefined, undefined, null],
  ] as const)("serves build identity from %s / %s", async (gitSha, agentSha, sha) => {
    vi.stubEnv("GIT_SHA", gitSha);
    vi.stubEnv("AGENT_BUILD_SHA", agentSha);
    try {
      for (const url of ["/health", "/api/status/health"]) {
        const response = await app.inject({ method: "GET", url });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({ status: "ok", service: "status-page-svc", sha });
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("incidents list is shaped as { incidents, total }", async () => {
    const res = await app.inject({ method: "GET", url: "/api/status/incidents" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.incidents)).toBe(true);
    expect(typeof body.total).toBe("number");
  });

  it("uptime is honest: null values with reason until measurements exist", async () => {
    const res = await app.inject({ method: "GET", url: "/api/status/uptime" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.collected).toBe(false);
    expect(body.reason).toBe("not-collected");
    expect(body.uptime.overall).toBeNull();
    expect(Array.isArray(body.uptime.byService)).toBe(true);
    expect(body.uptime.byService.every((s: any) => s.uptime === null)).toBe(true);
  });

  it("creating an incident requires admin (rejects anonymous)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/status/incidents",
      payload: { title: "x", description: "y", severity: "minor" },
    });
    expect([401, 403]).toContain(res.statusCode);
  });

  it("unknown service returns 404", async () => {
    const res = await app.inject({ method: "GET", url: "/api/status/service/does-not-exist" });
    expect(res.statusCode).toBe(404);
  });
});

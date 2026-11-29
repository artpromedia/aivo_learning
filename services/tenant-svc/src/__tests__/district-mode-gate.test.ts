/**
 * districtEnterpriseMode gating for the tenant-svc org-hierarchy surface.
 *
 * AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=false → the district / school /
 * class / roster routes answer 409 feature_disabled, while governance
 * and health stay up for family-only deployments. Unset keeps the historical
 * dev/test behavior (routes registered); production requires the enterprise
 * configmap to opt in (see districtEnterpriseModeEnabled).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

const FLAG = "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE";
const savedFlag = process.env[FLAG];
let app: FastifyInstance | null = null;

afterEach(async () => {
  if (savedFlag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = savedFlag;
  if (app) await app.close();
  app = null;
});

async function boot(flagValue: string | undefined): Promise<FastifyInstance> {
  if (flagValue === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flagValue;
  app = await buildApp({ skipAuth: true, db: null });
  // Platform-admin context so a registered route always answers with real
  // data (not a role refusal) — keeps the 404-vs-registered signal clean.
  app.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = {
      actorId: "admin-1",
      actorRole: "platform_admin",
      requestId: "rq",
    };
  });
  return app;
}

const DISTRICT_SURFACE = [
  { method: "GET" as const, url: "/api/districts" },
  { method: "POST" as const, url: "/api/districts", payload: { name: "D" } },
  { method: "GET" as const, url: "/api/districts/d1/schools" },
  { method: "GET" as const, url: "/api/schools/s1/classes" },
  { method: "POST" as const, url: "/api/rosters/import", payload: {} },
];

describe("districtEnterpriseMode gating", () => {
  it("flag off → every district/school/class/roster route answers 409 feature_disabled", async () => {
    const a = await boot("false");
    for (const probe of DISTRICT_SURFACE) {
      const res = await a.inject(probe);
      expect(res.statusCode, `${probe.method} ${probe.url}`).toBe(409);
      expect(res.json()).toMatchObject({
        error: "feature_disabled",
        feature: "districtEnterpriseMode",
      });
    }
  });

  it("flag off → family-facing surfaces are unaffected (health stays green)", async () => {
    const a = await boot("false");
    const imageSha = "a".repeat(40);
    const agentSha = "b".repeat(40);
    try {
      for (const [gitSha, agentBuildSha, expected] of [
        [imageSha, agentSha, imageSha],
        ["", agentSha, agentSha],
        [undefined, undefined, null],
      ] as const) {
        vi.stubEnv("GIT_SHA", gitSha);
        vi.stubEnv("AGENT_BUILD_SHA", agentBuildSha);
        for (const url of ["/health", "/healthz"]) {
          const health = await a.inject({ method: "GET", url });
          expect(health.statusCode, health.body).toBe(200);
          expect(health.json()).toEqual({ status: "ok", service: "tenant-svc", sha: expected });
        }
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("flag on → the district surface is registered and answers", async () => {
    const a = await boot("true");
    const res = await a.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(200);
  });

  it("flag unset → ON (kill-switch default; districts are GA)", async () => {
    // Districts are GA, so this flag is a KILL SWITCH, not a rollout gate
    // (unlike sisSync/lti13): absent means enabled in every environment. The
    // old unset→OFF default was one half of the 2026-08 /admin outage — a
    // deployment that failed to mount the enterprise ConfigMap silently lost
    // a shipped customer capability. Only an explicit falsy value disables.
    const a = await boot(undefined);
    const res = await a.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(200);
  });

  it("flag invalid → fail closed (409 feature_disabled, never a silent default)", async () => {
    const a = await boot("bananas");
    const res = await a.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "districtEnterpriseMode" });
  });
});

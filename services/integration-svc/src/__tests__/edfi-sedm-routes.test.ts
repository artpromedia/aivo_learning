/**
 * Ed-Fi SEDM 6.1 route gating — same uniform `409 { error: "feature_disabled",
 * feature }` envelope every other gated surface in this service uses
 * (see enterprise-flag-gating.test.ts).
 */
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

const FLAG = "AIVO_FEATURE_EDFI_SEDM_61";
const saved = process.env[FLAG];
let app: FastifyInstance | null = null;

afterEach(async () => {
  if (saved === undefined) delete process.env[FLAG];
  else process.env[FLAG] = saved;
  if (app) await app.close();
  app = null;
});

async function boot(flag?: string): Promise<FastifyInstance> {
  if (flag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flag;
  app = await buildApp({ skipAuth: true, db: null });
  return app;
}

describe("edfiSedm61 gating", () => {
  it("flag off → GET capabilities answers feature_disabled", async () => {
    const a = await boot("false");
    const res = await a.inject({ method: "GET", url: "/api/integrations/edfi-sedm/capabilities" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "edfiSedm61" });
  });

  it("flag unset → OFF (manifest default)", async () => {
    const a = await boot(undefined);
    const res = await a.inject({ method: "GET", url: "/api/integrations/edfi-sedm/capabilities" });
    expect(res.statusCode).toBe(409);
  });

  it("flag off → POST export answers feature_disabled (never runs an export)", async () => {
    const a = await boot("false");
    const res = await a.inject({
      method: "POST",
      url: "/api/integrations/edfi-sedm/export",
      payload: { tenantId: "tnt-1", targets: [{ learnerId: "lrn-1", planId: "plan-1" }] },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "edfiSedm61" });
  });

  it("flag on → GET capabilities answers with the pinned adapter identity and per-surface status", async () => {
    const a = await boot("true");
    const res = await a.inject({ method: "GET", url: "/api/integrations/edfi-sedm/capabilities" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
    expect(body.dataStandardVersion).toBe("6.1");
    expect(Array.isArray(body.capabilities)).toBe(true);
    const idea = body.capabilities.find((c: { surface: string }) => c.surface === "IDEA_EVENTS");
    expect(idea.status).toBe("NOT_AVAILABLE_SOURCE");
  });

  it("flag on → POST export without auth answers 401 (past the gate, into the route's own auth)", async () => {
    const a = await boot("true");
    const res = await a.inject({
      method: "POST",
      url: "/api/integrations/edfi-sedm/export",
      payload: { tenantId: "tnt-1", targets: [{ learnerId: "lrn-1", planId: "plan-1" }] },
    });
    expect(res.statusCode).toBe(401);
  });
});

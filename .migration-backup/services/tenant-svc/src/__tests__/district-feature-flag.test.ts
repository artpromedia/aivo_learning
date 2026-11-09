/**
 * districtEnterpriseMode kill-switch: both flag states are supported
 * workflows.
 *   ON  — /api/districts/* serves the district lifecycle (production state;
 *          the k8s configmap sets it).
 *   OFF — the whole district surface answers 409 feature_disabled; routes
 *          outside /api/districts are untouched.
 */
import { describe, expect, it, afterEach, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

let app: FastifyInstance | null = null;

async function bootApp(): Promise<FastifyInstance> {
  // In-memory store + platform-admin principal, matching the sibling
  // schools-routes suite: these tests pin the kill-switch wiring, not auth.
  const built = await buildApp({ skipAuth: true, db: null });
  built.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = {
      actorId: "admin-1",
      actorRole: "platform_admin",
      requestId: "rq",
    };
  });
  await built.ready();
  return built;
}

beforeEach(() => {
  process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "true";
});

afterEach(async () => {
  process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "true";
  if (app) await app.close();
  app = null;
});

describe("districtEnterpriseMode kill-switch", () => {
  it("OFF: district routes answer 409 feature_disabled", async () => {
    process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "false";
    app = await bootApp();
    const res = await app.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({
      error: "feature_disabled",
      feature: "districtEnterpriseMode",
    });
  });

  it("OFF: the nested district-school surface is gated too", async () => {
    process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "false";
    app = await bootApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/districts/d-1/schools",
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("feature_disabled");
  });

  it("OFF: non-district routes are unaffected", async () => {
    process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "false";
    app = await bootApp();
    const res = await app.inject({ method: "GET", url: "/healthz" });
    expect(res.statusCode).not.toBe(409);
  });

  it("ON: district routes pass the kill-switch", async () => {
    app = await bootApp();
    const res = await app.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(200);
  });
});

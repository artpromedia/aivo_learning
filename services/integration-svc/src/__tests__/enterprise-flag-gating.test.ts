/**
 * Enterprise-flag route gating (AIVO_FEATURE_SIS_SYNC / AIVO_FEATURE_LTI_13).
 *
 * buildApp resolves the flags at construction time and simply skips
 * registering the SIS / LTI route modules when a flag is off, so a disabled
 * surface answers with Fastify's plain 404 — indistinguishable from a route
 * that never existed. The production configmap sets both flags "true";
 * the manifest default is false, so an unset env means OFF here.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

const SIS_FLAG = "AIVO_FEATURE_SIS_SYNC";
const LTI_FLAG = "AIVO_FEATURE_LTI_13";

const saved: Record<string, string | undefined> = {
  [SIS_FLAG]: process.env[SIS_FLAG],
  [LTI_FLAG]: process.env[LTI_FLAG],
};
let app: FastifyInstance | null = null;

afterEach(async () => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (app) await app.close();
  app = null;
});

async function boot(flags: { sis?: string; lti?: string }): Promise<FastifyInstance> {
  if (flags.sis === undefined) delete process.env[SIS_FLAG];
  else process.env[SIS_FLAG] = flags.sis;
  if (flags.lti === undefined) delete process.env[LTI_FLAG];
  else process.env[LTI_FLAG] = flags.lti;
  app = await buildApp({ skipAuth: true, db: null });
  return app;
}

describe("sisSync gating", () => {
  it("flag off → the SIS import route is not registered (404)", async () => {
    const a = await boot({ sis: "false", lti: "false" });
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    expect(res.statusCode).toBe(404);
  });

  it("flag unset → OFF (manifest default; production opts in via configmap)", async () => {
    const a = await boot({});
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    expect(res.statusCode).toBe(404);
  });

  it("flag on → the SIS import route answers (not 404)", async () => {
    const a = await boot({ sis: "true", lti: "false" });
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    // Registered: fails validation (no export payload fields / no tenant
    // context with skipAuth), never Fastify's not-found.
    expect(res.statusCode).toBe(400);
  });
});

describe("lti13 gating", () => {
  it("flag off → every LTI entrypoint is unregistered (404)", async () => {
    const a = await boot({ sis: "false", lti: "false" });
    for (const probe of [
      { method: "POST" as const, url: "/api/lti/validate", payload: { payload: {} } },
      { method: "GET" as const, url: "/api/lti/login?iss=x&login_hint=y&target_link_uri=z" },
      { method: "GET" as const, url: "/api/lti/jwks" },
      { method: "GET" as const, url: "/api/lti/platforms" },
    ]) {
      const res = await a.inject(probe);
      expect(res.statusCode, probe.url).toBe(404);
    }
  });

  it("flag on → LTI routes answer (not 404)", async () => {
    const a = await boot({ sis: "false", lti: "true" });
    const validate = await a.inject({
      method: "POST",
      url: "/api/lti/validate",
      payload: { payload: { iss: "x" } },
    });
    expect(validate.statusCode).toBe(200);
    // No db handle in this boot → 503 from the handler, proving registration.
    const jwks = await a.inject({ method: "GET", url: "/api/lti/jwks" });
    expect(jwks.statusCode).toBe(503);
    const login = await a.inject({
      method: "GET",
      url: "/api/lti/login?iss=https%3A%2F%2Flms.example&login_hint=u1&target_link_uri=https%3A%2F%2Faivo.example%2Fl",
    });
    expect(login.statusCode).toBe(503);
  });

  it("flags are independent — SIS on / LTI off", async () => {
    const a = await boot({ sis: "true", lti: "false" });
    const sis = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    expect(sis.statusCode).toBe(400);
    const lti = await a.inject({ method: "GET", url: "/api/lti/jwks" });
    expect(lti.statusCode).toBe(404);
  });
});

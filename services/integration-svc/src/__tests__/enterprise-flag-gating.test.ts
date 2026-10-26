/**
 * Enterprise-flag route gating (AIVO_FEATURE_SIS_SYNC / AIVO_FEATURE_LTI_13).
 *
 * Gating is ROUTE-LEVEL (requireFeature preHandler), not registration-level:
 * a disabled surface answers with the uniform, honest
 * `409 { error: "feature_disabled", feature }` envelope — operators and
 * clients can tell "feature is off" apart from "no such route", and the
 * off-state stays a first-class, tested workflow. The production configmap
 * sets both flags "true"; the manifest default is false, so an unset env
 * means OFF here.
 *
 * LTI platform registration CRUD (/api/lti/platforms) deliberately stays
 * available while lti13 is OFF so operators can configure an LMS before
 * enabling the protocol legs (see src/lib/feature-gate.ts).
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

function expectDisabled(res: { statusCode: number; json: () => unknown }, feature: string) {
  expect(res.statusCode).toBe(409);
  expect(res.json()).toMatchObject({ error: "feature_disabled", feature });
}

describe("sisSync gating", () => {
  it("flag off → the SIS import route answers with the feature_disabled envelope", async () => {
    const a = await boot({ sis: "false", lti: "false" });
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    expectDisabled(res, "sisSync");
  });

  it("flag unset → OFF (manifest default; production opts in via configmap)", async () => {
    const a = await boot({});
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    expectDisabled(res, "sisSync");
  });

  it("flag on → the SIS import route answers (not gated)", async () => {
    const a = await boot({ sis: "true", lti: "false" });
    const res = await a.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: {} },
    });
    // Registered and past the gate: fails validation (no export payload
    // fields / no tenant context with skipAuth), never feature_disabled.
    expect(res.statusCode).toBe(400);
  });
});

describe("lti13 gating", () => {
  it("flag off → every LTI protocol entrypoint answers feature_disabled", async () => {
    const a = await boot({ sis: "false", lti: "false" });
    for (const probe of [
      { method: "POST" as const, url: "/api/lti/validate", payload: { payload: {} } },
      { method: "GET" as const, url: "/api/lti/login?iss=x&login_hint=y&target_link_uri=z" },
      { method: "GET" as const, url: "/api/lti/jwks" },
    ]) {
      const res = await a.inject(probe);
      expect(res.statusCode, probe.url).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "lti13" });
    }
  });

  it("flag off → platform registration CRUD stays available (operator pre-config)", async () => {
    const a = await boot({ sis: "false", lti: "false" });
    const res = await a.inject({ method: "GET", url: "/api/lti/platforms" });
    expect(res.statusCode).not.toBe(404);
    expect(res.statusCode).not.toBe(409);
  });

  it("flag on → LTI routes answer (not gated)", async () => {
    const a = await boot({ sis: "false", lti: "true" });
    const validate = await a.inject({
      method: "POST",
      url: "/api/lti/validate",
      payload: { payload: { iss: "x" } },
    });
    expect(validate.statusCode).toBe(200);
    // No db handle in this boot: the tool JWKS answers from the
    // LTI_PRIVATE_KEY keys alone (IX04 — it used to 503 without the
    // oidc_signing_keys table), proving the gate passed and the handler ran.
    const jwks = await a.inject({ method: "GET", url: "/api/lti/jwks" });
    expect(jwks.statusCode).toBe(200);
    expect(Array.isArray(jwks.json().keys)).toBe(true);
    // The login leg is store-backed (BX11 removed the DB-only duplicate), so
    // with no db it runs on the memory store: an unregistered issuer is a
    // 403 from the handler — again proving the gate passed.
    const login = await a.inject({
      method: "GET",
      url: "/api/lti/login?iss=https%3A%2F%2Flms.example&login_hint=u1&target_link_uri=https%3A%2F%2Faivo.example%2Fl",
    });
    expect(login.statusCode).toBe(403);
    expect(login.json()).toMatchObject({ error: "unregistered_platform" });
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
    expectDisabled(lti, "lti13");
  });
});

/**
 * SEC-2: iep-svc's `authenticate` accepts the Ed-Fi SEDM export's signed
 * service token (caller integration-svc, audience iep-svc) as the district
 * export principal, with the tenant taken only from the signed claim; keeps
 * the legacy shared secret for that principal in accept mode only; and
 * leaves the user-bearer path untouched.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { generateServiceKeyPair, initKeys, signJWT, signServiceToken } from "@aivo/security";
import { authenticate } from "../auth.js";

const LEGACY = "iep-sec2-legacy-secret";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const integration = generateServiceKeyPair();
const tutor = generateServiceKeyPair();

const ENV = ["SERVICE_PUBLIC_KEYS_JSON", "AIVO_SERVICE_AUTH_MODE", "INTERNAL_SERVICE_TOKEN", "NODE_ENV"] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));

let app: FastifyInstance;

beforeAll(async () => {
  await initKeys();
  app = Fastify({ logger: false });
  app.get("/api/iep/plans/:planId", { preHandler: authenticate }, async (req) => ({ auth: req.auth }));
  app.post("/api/iep/plans", { preHandler: authenticate }, async (req) => ({ auth: req.auth }));
  await app.ready();
});

function configure() {
  process.env.NODE_ENV = "production";
  process.env.INTERNAL_SERVICE_TOKEN = LEGACY;
  delete process.env.AIVO_SERVICE_AUTH_MODE;
  process.env.SERVICE_PUBLIC_KEYS_JSON = JSON.stringify({
    "integration-svc": integration.publicKeyPem,
    "tutor-svc": tutor.publicKeyPem,
  });
}

afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const signedBy = (caller: string, key: string, tenantId?: string) =>
  signServiceToken({ caller, audience: "iep-svc", tenantId, privateKeyPem: key });

const get = (headers: Record<string, string>) =>
  app.inject({ method: "GET", url: "/api/iep/plans/p1", headers: { "x-support-reason": "edfi_sedm_61_export", ...headers } });

describe("iep-svc export service authentication", () => {
  it("a signed integration-svc token reads as the district export principal in its signed tenant, and nothing looser does", async () => {
    configure();
    const token = signedBy("integration-svc", integration.privateKeyPem, T1);
    const res = await get({ "x-aivo-service-token": token });
    expect(res.statusCode).toBe(200);
    expect(res.json().auth).toEqual({ sub: "system:integration-svc:edfi-sedm-61", tenantId: T1, role: "DISTRICT_ADMIN" });
    // Refused: a disagreeing x-tenant-id, another caller, a forged key, a
    // token with no tenant, and any write.
    expect((await get({ "x-aivo-service-token": token, "x-tenant-id": T2 })).statusCode).toBe(401);
    expect((await get({ "x-aivo-service-token": signedBy("tutor-svc", tutor.privateKeyPem, T1) })).statusCode).toBe(401);
    expect((await get({ "x-aivo-service-token": signedBy("integration-svc", tutor.privateKeyPem, T1) })).statusCode).toBe(401);
    expect((await get({ "x-aivo-service-token": signedBy("integration-svc", integration.privateKeyPem) })).statusCode).toBe(401);
    const write = await app.inject({ method: "POST", url: "/api/iep/plans", headers: { "x-aivo-service-token": token }, payload: {} });
    expect(write.statusCode).toBe(401);
  });

  it("legacy secret: accepted for the export caller in accept mode, refused in enforce mode", async () => {
    configure();
    const legacy = { "x-service-token": LEGACY, "x-internal-service": "integration-svc", "x-tenant-id": T2 };
    const ok = await get(legacy);
    expect(ok.statusCode).toBe(200);
    expect(ok.json().auth.tenantId).toBe(T2);
    expect((await get({ ...legacy, "x-internal-service": "tutor-svc" })).statusCode).toBe(401);
    expect((await get({ ...legacy, "x-service-token": "wrong" })).statusCode).toBe(401);
    // Key distribution: integration-svc's key not published here yet → the legacy secret decides.
    process.env.SERVICE_PUBLIC_KEYS_JSON = "";
    const gap = await get({ ...legacy, "x-tenant-id": T1, "x-aivo-service-token": signedBy("integration-svc", integration.privateKeyPem, T1) });
    expect(gap.statusCode).toBe(200);
    process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
    expect((await get(legacy)).statusCode).toBe(401);
    configure();
    process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
    expect((await get({ "x-aivo-service-token": signedBy("integration-svc", integration.privateKeyPem, T1) })).statusCode).toBe(200);
  });

  // Regression pin: the user-bearer path is unchanged (this passed before the change too).
  it("a user bearer is verified exactly as before, and no credential at all is still 401", async () => {
    configure();
    const bearer = await signJWT({ sub: "u1", tenantId: T1, role: "TEACHER" });
    const res = await get({ authorization: `Bearer ${bearer}`, "x-service-token": LEGACY, "x-internal-service": "integration-svc", "x-tenant-id": T2 });
    expect(res.statusCode).toBe(200);
    expect(res.json().auth.sub).toBe("u1");
    expect(res.json().auth.tenantId).toBe(T1);
    expect((await get({})).statusCode).toBe(401);
  });
});

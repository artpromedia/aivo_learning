import { generateKeyPairSync } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { enterpriseAuthAudience, registerEnterpriseAuthHook } from "../fastify-auth.js";

/**
 * Token audience through the shared enterprise auth hook (red team
 * 2026-11-04, SEC-2): the default verifier passes
 * `bearerAudiences(sourceService)` to @aivo/security `verifyJWT`, so a
 * bearer minted for another audience is refused by every service that uses
 * the hook. homework-svc is not called by the platform admin console, so it
 * accepts aivo:homework-svc and aivo:customer only.
 */

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

let app: FastifyInstance;
const prevMode = process.env.AIVO_JWT_AUDIENCE_MODE;

async function bearer(extra: Record<string, unknown> = {}): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT(
    { sub: "u1", tenantId: "t1", role: "TEACHER", token_use: "access", ...extra },
    "5m",
  );
  return `Bearer ${token}`;
}

beforeAll(async () => {
  process.env.JWT_PUBLIC_KEY = publicKey;
  process.env.JWT_PRIVATE_KEY = privateKey;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  app = Fastify();
  registerEnterpriseAuthHook(app, { sourceService: "homework-svc" });
  app.get("/api/whoami", async (req) => ({ actorId: req.enterpriseContext?.actorId ?? null }));
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

afterEach(() => {
  if (prevMode === undefined) delete process.env.AIVO_JWT_AUDIENCE_MODE;
  else process.env.AIVO_JWT_AUDIENCE_MODE = prevMode;
});

describe("registerEnterpriseAuthHook audience", () => {
  it("defaults the audience to bearerAudiences(sourceService)", () => {
    expect([...(enterpriseAuthAudience({ sourceService: "homework-svc" }) as string[])]).toEqual([
      "aivo:homework-svc",
      "aivo:customer",
    ]);
    expect([...(enterpriseAuthAudience({ sourceService: "audit-svc" }) as string[])]).toEqual([
      "aivo:audit-svc",
      "aivo:customer",
      "aivo:platform",
    ]);
    expect(enterpriseAuthAudience({ sourceService: "x-svc", audience: "aivo:other" })).toBe("aivo:other");
  });

  it("refuses to register for a service missing from the audience map", () => {
    const other = Fastify();
    expect(() => registerEnterpriseAuthHook(other, { sourceService: "unlisted-svc" })).toThrow(
      /not in BEARER_VERIFYING_SERVICES/,
    );
    // A service that brings its own verifier is not affected.
    expect(() =>
      registerEnterpriseAuthHook(other, { sourceService: "unlisted-svc", verify: async () => null }),
    ).not.toThrow();
  });

  it("refuses a bearer whose aud names another service", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/whoami",
      headers: { authorization: await bearer({ aud: ["aivo:web", "aivo:tutor-svc"] }) },
    });
    expect(res.statusCode).toBe(401);
  });

  it("refuses a platform-plane bearer (the console does not call homework-svc)", async () => {
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    const res = await app.inject({
      method: "GET",
      url: "/api/whoami",
      headers: { authorization: await bearer({ aud: "aivo:platform" }) },
    });
    expect(res.statusCode).toBe(401);
  });

  it("accepts a customer-plane bearer and one minted for the service", async () => {
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    for (const aud of ["aivo:customer", "aivo:homework-svc"]) {
      const res = await app.inject({
        method: "GET",
        url: "/api/whoami",
        headers: { authorization: await bearer({ aud }) },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ actorId: "u1" });
    }
  });

  it("accepts a bearer without aud in accept mode and refuses it in enforce mode", async () => {
    delete process.env.AIVO_JWT_AUDIENCE_MODE;
    const accepted = await app.inject({
      method: "GET",
      url: "/api/whoami",
      headers: { authorization: await bearer() },
    });
    expect(accepted.statusCode).toBe(200);

    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    const refused = await app.inject({
      method: "GET",
      url: "/api/whoami",
      headers: { authorization: await bearer() },
    });
    expect(refused.statusCode).toBe(401);
  });
});

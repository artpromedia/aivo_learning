/**
 * The oidc_signing_keys half of the public tool key set (/api/lti/jwks,
 * served by registerLtiOidcRoutes — ONLY public JWKs for active +
 * grace-window keys, with cache headers; the LTI_PRIVATE_KEY half and the
 * union are pinned in lti-tool-jwks.test.ts) — and the BX11 login-ownership
 * pin: registerLtiRoutes registers no /api/lti/login (the store-backed OIDC
 * leg is the only login leg).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { idempotencyKeys, ltiPlatforms, oidcSigningKeys } from "@aivo/db";
import { registerLtiOidcRoutes, registerLtiRoutes } from "../routes/lti.js";
import { listPublicSigningJwks, ROTATION_GRACE_MS } from "../lti/signing-keys.js";

const PLATFORM_ROW = {
  id: "22222222-2222-4222-8222-222222222222",
  tenantId: "11111111-1111-4111-8111-111111111111",
  issuer: "https://lms.example",
  clientId: "aivo-client-1",
  authLoginUrl: "https://lms.example/auth/login?vendor=aivo",
};

interface FakeDbOptions {
  platforms?: Array<Record<string, unknown>>;
  signingKeys?: Array<Record<string, unknown>>;
}

function fakeDb(opts: FakeDbOptions = {}) {
  const idemRows: Array<Record<string, unknown>> = [];
  const platforms = opts.platforms ?? [PLATFORM_ROW];
  const signingKeys = opts.signingKeys ?? [];
  return {
    idemRows,
    select: () => ({
      from: (table: unknown) => {
        if (table === oidcSigningKeys) {
          return { orderBy: async () => [...signingKeys] };
        }
        return {
          where: () => ({
            limit: async () => (table === ltiPlatforms ? platforms.slice(0, 2) : []),
          }),
        };
      },
    }),
    insert: (table: unknown) => ({
      values: (v: Record<string, unknown>) => ({
        onConflictDoNothing: async () => {
          if (table === idempotencyKeys) idemRows.push(v);
        },
      }),
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
}

let app: FastifyInstance | null = null;
afterEach(async () => {
  if (app) await app.close();
  app = null;
  delete process.env.LTI_LAUNCH_URL;
});

async function buildLtiApp(db: unknown): Promise<FastifyInstance> {
  app = Fastify({ logger: false });
  registerLtiRoutes(app, db as never);
  await app.ready();
  return app;
}

async function buildOidcApp(db: unknown): Promise<FastifyInstance> {
  app = Fastify({ logger: false });
  registerLtiOidcRoutes(app, db as never);
  await app.ready();
  return app;
}

describe("/api/lti/login ownership (BX11)", () => {
  it("registerLtiRoutes no longer registers a login leg — the store-backed OIDC leg is the only one", async () => {
    const a = await buildLtiApp(fakeDb());
    const res = await a.inject({
      method: "GET",
      url: "/api/lti/login?iss=" + encodeURIComponent(PLATFORM_ROW.issuer) + "&login_hint=u&target_link_uri=%2F",
    });
    // No route here: the DB-backed duplicate (whose idempotency_keys state
    // nothing consumed) is gone. registerLtiOidcRoutes owns the leg; its
    // full login → launch flow is covered in __tests__/lti-launch.test.ts and
    // __tests__/lti-server-composition.test.ts.
    expect(res.statusCode).toBe(404);
  });
});

describe("GET /api/lti/jwks", () => {
  // No LTI_PRIVATE_KEY here: the served set is the DB half alone.
  const savedPem = process.env.LTI_PRIVATE_KEY;
  beforeEach(() => {
    delete process.env.LTI_PRIVATE_KEY;
  });
  afterEach(() => {
    if (savedPem !== undefined) process.env.LTI_PRIVATE_KEY = savedPem;
  });

  const NOW = Date.now();
  const KEYS = [
    {
      publicJwk: { kty: "RSA", kid: "active-1", use: "sig", alg: "RS256", n: "pub-n", e: "AQAB" },
      jwk: { kty: "RSA", kid: "active-1", d: "PRIVATE-MATERIAL" },
      active: true,
      rotatedAt: null,
      createdAt: new Date(NOW),
    },
    {
      publicJwk: { kty: "RSA", kid: "graced-2", use: "sig", alg: "RS256", n: "pub-n2", e: "AQAB" },
      jwk: { kty: "RSA", kid: "graced-2", d: "PRIVATE-MATERIAL" },
      active: false,
      rotatedAt: new Date(NOW - ROTATION_GRACE_MS / 2),
      createdAt: new Date(NOW - 10_000),
    },
    {
      publicJwk: { kty: "RSA", kid: "expired-3", use: "sig", alg: "RS256", n: "pub-n3", e: "AQAB" },
      jwk: { kty: "RSA", kid: "expired-3", d: "PRIVATE-MATERIAL" },
      active: false,
      rotatedAt: new Date(NOW - ROTATION_GRACE_MS - 60_000),
      createdAt: new Date(NOW - 20_000),
    },
  ];

  it("serves active + grace-window public keys only, with cache headers", async () => {
    const a = await buildOidcApp(fakeDb({ signingKeys: KEYS }));
    const res = await a.inject({ method: "GET", url: "/api/lti/jwks" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
    const body = res.json() as { keys: Array<Record<string, unknown>> };
    expect(body.keys.map((k) => k.kid)).toEqual(["active-1", "graced-2"]);
    // Only public JWK fields — never the private key column.
    for (const key of body.keys) {
      expect(key.d).toBeUndefined();
      expect(key.use).toBe("sig");
      expect(key.alg).toBe("RS256");
      expect(key.kty).toBe("RSA");
    }
  });

  it("listPublicSigningJwks drops keys without a public_jwk instead of leaking the private jwk", async () => {
    const rows = [
      { publicJwk: null, jwk: { kid: "legacy", d: "PRIVATE" }, active: true, rotatedAt: null, createdAt: new Date() },
    ];
    const keys = await listPublicSigningJwks(fakeDb({ signingKeys: rows }) as never);
    expect(keys).toEqual([]);
  });
});

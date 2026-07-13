/**
 * LTI 1.3 OIDC third-party login initiation (/api/lti/login) and the public
 * tool key set (/api/lti/jwks):
 *   - happy path: platform resolved from the registry, 302 to its auth
 *     endpoint with the complete OIDC parameter set, state+nonce persisted
 *     durably (idempotency_keys route "lti.oidc.login");
 *   - unregistered issuer refused (403), never redirected;
 *   - form POST initiation accepted (urlencoded parser);
 *   - JWKS serves ONLY public JWKs for active + grace-window keys, with
 *     cache headers.
 */
import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { idempotencyKeys, ltiPlatforms, oidcSigningKeys } from "@aivo/db";
import { registerLtiRoutes } from "../routes/lti.js";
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

const LOGIN_QS =
  "iss=" +
  encodeURIComponent(PLATFORM_ROW.issuer) +
  "&login_hint=lms-user-7&target_link_uri=" +
  encodeURIComponent("https://aivo.example/lessons/42") +
  "&client_id=aivo-client-1&lti_message_hint=mh-1&lti_deployment_id=dep-9";

describe("GET|POST /api/lti/login", () => {
  it("302-redirects to the platform auth endpoint with the full OIDC param set and persists state+nonce", async () => {
    process.env.LTI_LAUNCH_URL = "https://tool.aivo.example/api/lti/launch";
    const db = fakeDb();
    const a = await buildLtiApp(db);
    const res = await a.inject({ method: "GET", url: `/api/lti/login?${LOGIN_QS}` });
    expect(res.statusCode).toBe(302);

    const location = new URL(res.headers.location as string);
    expect(location.origin + location.pathname).toBe("https://lms.example/auth/login");
    // Pre-existing query params on the registered auth URL survive.
    expect(location.searchParams.get("vendor")).toBe("aivo");
    expect(location.searchParams.get("scope")).toBe("openid");
    expect(location.searchParams.get("response_type")).toBe("id_token");
    expect(location.searchParams.get("response_mode")).toBe("form_post");
    expect(location.searchParams.get("prompt")).toBe("none");
    expect(location.searchParams.get("client_id")).toBe("aivo-client-1");
    expect(location.searchParams.get("redirect_uri")).toBe(
      "https://tool.aivo.example/api/lti/launch",
    );
    expect(location.searchParams.get("login_hint")).toBe("lms-user-7");
    expect(location.searchParams.get("lti_message_hint")).toBe("mh-1");
    const state = location.searchParams.get("state")!;
    const nonce = location.searchParams.get("nonce")!;
    expect(state.length).toBeGreaterThanOrEqual(32);
    expect(nonce.length).toBeGreaterThanOrEqual(32);
    expect(state).not.toBe(nonce);

    // State + nonce persisted durably, keyed by state, scoped to the
    // platform's tenant, with a bounded TTL.
    expect(db.idemRows).toHaveLength(1);
    const row = db.idemRows[0] as {
      tenantId: string;
      route: string;
      idempotencyKey: string;
      responseBody: Record<string, unknown>;
      expiresAt: Date;
    };
    expect(row.route).toBe("lti.oidc.login");
    expect(row.tenantId).toBe(PLATFORM_ROW.tenantId);
    expect(row.idempotencyKey).toBe(state);
    expect(row.responseBody.nonce).toBe(nonce);
    expect(row.responseBody.issuer).toBe(PLATFORM_ROW.issuer);
    expect(row.responseBody.clientId).toBe("aivo-client-1");
    expect(row.responseBody.targetLinkUri).toBe("https://aivo.example/lessons/42");
    expect(row.responseBody.ltiDeploymentId).toBe("dep-9");
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(row.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 11 * 60_000);
  });

  it("accepts the form-POST initiation variant", async () => {
    const db = fakeDb();
    const a = await buildLtiApp(db);
    const res = await a.inject({
      method: "POST",
      url: "/api/lti/login",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: LOGIN_QS,
    });
    expect(res.statusCode).toBe(302);
    expect(db.idemRows).toHaveLength(1);
  });

  it("rejects an unregistered issuer with 403 and persists nothing", async () => {
    const db = fakeDb({ platforms: [] });
    const a = await buildLtiApp(db);
    const res = await a.inject({ method: "GET", url: `/api/lti/login?${LOGIN_QS}` });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("unregistered_platform");
    expect(db.idemRows).toHaveLength(0);
  });

  it("requires iss, login_hint, and target_link_uri", async () => {
    const a = await buildLtiApp(fakeDb());
    const res = await a.inject({
      method: "GET",
      url: "/api/lti/login?iss=https%3A%2F%2Flms.example",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("missing_login_parameters");
  });

  it("requires client_id when the issuer has multiple registrations", async () => {
    const db = fakeDb({
      platforms: [PLATFORM_ROW, { ...PLATFORM_ROW, id: "33333333-3333-4333-8333-333333333333", clientId: "aivo-client-2" }],
    });
    const a = await buildLtiApp(db);
    const qsNoClient =
      "iss=" +
      encodeURIComponent(PLATFORM_ROW.issuer) +
      "&login_hint=u&target_link_uri=" +
      encodeURIComponent("https://aivo.example/l");
    const res = await a.inject({ method: "GET", url: `/api/lti/login?${qsNoClient}` });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("client_id_required");
  });
});

describe("GET /api/lti/jwks", () => {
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
    const a = await buildLtiApp(fakeDb({ signingKeys: KEYS }));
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

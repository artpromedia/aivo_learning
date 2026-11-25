/**
 * PR3-P0-02 — LTI AGS passback end-to-end semantics:
 *   - the client-credentials mint builds a spec-shaped private_key_jwt
 *     request and only returns a token on the platform's 2xx;
 *   - the score route returns ok ONLY after the platform accepted the POST,
 *     mints server-side when no access_token is supplied, dedupes duplicate
 *     scores via idempotency_keys (recorded only after success), and
 *     surfaces platform rejections as failures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { generateKeyPairSync } from "node:crypto";
import * as jose from "jose";
import { idempotencyKeys, ltiPlatforms } from "@aivo/db";
import { mintAgsAccessToken, AGS_SCORE_SCOPE, type PlatformTokenTarget } from "../lti/ags-token.js";
import { registerLtiRoutes } from "../routes/lti.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const TENANT = "11111111-1111-4111-8111-111111111111";
const PLATFORM: PlatformTokenTarget = {
  platformId: "22222222-2222-4222-8222-222222222222",
  issuer: "https://lms.example",
  clientId: "aivo-client-1",
  authTokenUrl: "https://lms.example/oauth/token",
};

describe("mintAgsAccessToken", () => {
  it("posts a spec-shaped client-credentials grant and returns the token", async () => {
    let seen: { url: string; body: URLSearchParams } | null = null;
    const token = await mintAgsAccessToken(PLATFORM, {
      privateKeyPem: PRIVATE_PEM,
      fetchImpl: async (url, init) => {
        seen = { url: url as string, body: new URLSearchParams(String(init?.body)) };
        return new Response(JSON.stringify({ access_token: "at-123" }), { status: 200 });
      },
    });
    expect(token).toBe("at-123");
    expect(seen!.url).toBe(PLATFORM.authTokenUrl);
    expect(seen!.body.get("grant_type")).toBe("client_credentials");
    expect(seen!.body.get("scope")).toBe(AGS_SCORE_SCOPE);
    expect(seen!.body.get("client_assertion_type")).toBe(
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    );
    // The assertion is a valid RS256 JWT: iss=sub=clientId, aud=token URL.
    const claims = jose.decodeJwt(seen!.body.get("client_assertion")!);
    expect(claims.iss).toBe(PLATFORM.clientId);
    expect(claims.sub).toBe(PLATFORM.clientId);
    expect(claims.aud).toBe(PLATFORM.authTokenUrl);
    expect(claims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("throws on a token-endpoint rejection — no token, no silent success", async () => {
    await expect(
      mintAgsAccessToken(PLATFORM, {
        privateKeyPem: PRIVATE_PEM,
        fetchImpl: async () => new Response("denied", { status: 401 }),
      }),
    ).rejects.toThrow(/rejected/);
  });

  it("fails closed without LTI_PRIVATE_KEY", async () => {
    const prev = process.env.LTI_PRIVATE_KEY;
    delete process.env.LTI_PRIVATE_KEY;
    try {
      await expect(mintAgsAccessToken(PLATFORM, { fetchImpl: async () => new Response("{}") })).rejects.toThrow(
        /LTI_PRIVATE_KEY/,
      );
    } finally {
      if (prev !== undefined) process.env.LTI_PRIVATE_KEY = prev;
    }
  });
});

// ---------------------------------------------------------------------------
// Score route — thenable drizzle stub with platform + idempotency tables.
// ---------------------------------------------------------------------------

function makeDb() {
  const idempotencyRows: any[] = [];
  const platformRows = [
    {
      platformId: PLATFORM.platformId,
      tenantId: TENANT,
      issuer: PLATFORM.issuer,
      clientId: PLATFORM.clientId,
      authTokenUrl: PLATFORM.authTokenUrl,
      jwksUrl: "https://lms.example/jwks",
      authLoginUrl: "https://lms.example/auth",
      agsEndpoints: [],
    },
  ];
  const db = {
    idempotencyRows,
    // resolvePublishedProviderPolicy now reads the workforce connector hold
    // (workforce_runtime_policy via db.execute) before the registry row; no
    // operator hold exists in these scenarios.
    execute: async () => [{ held: false }],
    select(_cols?: unknown) {
      const q: any = {
        _table: null as unknown,
        from(table: unknown) {
          q._table = table;
          return q;
        },
        innerJoin() {
          return q;
        },
        where() {
          return q;
        },
        limit() {
          return q;
        },
        then(resolve: any, reject: any) {
          const rows =
            q._table === idempotencyKeys ? [...idempotencyRows] : q._table === ltiPlatforms ? [...platformRows] : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return q;
    },
    insert(table: unknown) {
      return {
        values(v: any) {
          const chain = {
            onConflictDoNothing: async () => {
              if (table === idempotencyKeys) idempotencyRows.push(v);
            },
            returning: async () => {
              if (table === idempotencyKeys) idempotencyRows.push(v);
              return [v];
            },
            then(resolve: any, reject: any) {
              if (table === idempotencyKeys) idempotencyRows.push(v);
              return Promise.resolve([v]).then(resolve, reject);
            },
          };
          return chain;
        },
      };
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
  };
  return db;
}

async function buildScoreApp(db: any) {
  const app = Fastify({ logger: false });
  registerLtiRoutes(app as any, db, { outboundLookup: async () => [{ address: "93.184.216.34", family: 4 }] });
  await app.ready();
  return app;
}

describe("POST /api/lti/ags/score", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  const prevKey = process.env.LTI_PRIVATE_KEY;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
    process.env.LTI_PRIVATE_KEY = PRIVATE_PEM;
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
    if (prevKey === undefined) delete process.env.LTI_PRIVATE_KEY;
    else process.env.LTI_PRIVATE_KEY = prevKey;
    vi.unstubAllGlobals();
  });

  const score = (over: Record<string, unknown> = {}) => ({
    lineitem_url: "https://lms.example/api/lti/courses/1/line_items/9",
    score: 88,
    max_score: 100,
    user_id: "lti-user-1",
    platform_issuer: PLATFORM.issuer,
    tenant_id: TENANT,
    ...over,
  });

  it("mints server-side, POSTs to the platform, and returns ok ONLY on 2xx — then dedupes", async () => {
    const posts: { url: string; auth: string | undefined }[] = [];
    vi.stubGlobal("fetch", async (url: any, init?: any) => {
      const u = String(url);
      if (u === PLATFORM.authTokenUrl) {
        return new Response(JSON.stringify({ access_token: "minted-token" }), { status: 200 });
      }
      posts.push({ url: u, auth: init?.headers?.authorization });
      return new Response("", { status: 200 });
    });
    const db = makeDb();
    const app = await buildScoreApp(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { "x-service-token": "unit-test-token" },
      payload: score(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe("https://lms.example/api/lti/courses/1/line_items/9/scores");
    expect(posts[0].auth).toBe("Bearer minted-token");
    // Idempotency recorded after success → identical repost dedupes, no 2nd POST.
    (db.idempotencyRows[0] as any).expiresAt = new Date(Date.now() + 60_000);
    const again = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { "x-service-token": "unit-test-token" },
      payload: score(),
    });
    expect(again.json().deduplicated).toBe(true);
    expect(posts).toHaveLength(1);
    await app.close();
  });

  it("platform rejection → non-2xx, NO idempotency record (retryable), never ok:true", async () => {
    vi.stubGlobal("fetch", async (url: any) => {
      if (String(url) === PLATFORM.authTokenUrl) {
        return new Response(JSON.stringify({ access_token: "minted-token" }), { status: 200 });
      }
      return new Response("nope", { status: 403 });
    });
    const db = makeDb();
    const app = await buildScoreApp(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { "x-service-token": "unit-test-token" },
      payload: score(),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("platform_rejected_score");
    expect(db.idempotencyRows).toHaveLength(0);
    await app.close();
  });

  it("token mint failure → 502, score never reaches the platform", async () => {
    const posts: string[] = [];
    vi.stubGlobal("fetch", async (url: any) => {
      if (String(url) === PLATFORM.authTokenUrl) return new Response("denied", { status: 401 });
      posts.push(String(url));
      return new Response("", { status: 200 });
    });
    const app = await buildScoreApp(makeDb());
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { "x-service-token": "unit-test-token" },
      payload: score(),
    });
    expect(res.statusCode).toBe(502);
    expect(posts).toHaveLength(0);
    await app.close();
  });

  it("401s without any credential", async () => {
    const app = await buildScoreApp(makeDb());
    const res = await app.inject({ method: "POST", url: "/api/lti/ags/score", payload: score() });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

/**
 * OIDC provider security (round-2 fix).
 *
 * The provider used to identify the end user from a plain `aivo_user_id`
 * cookie that nothing in the platform sets, and accepted any client_id and
 * any redirect_uri — so any caller could mint an authorization code, and
 * then an id_token and access token, for ANY user id, delivered to a URL of
 * their choosing. /oidc/rotate also let anyone rotate the signing keys when
 * INTERNAL_SERVICE_TOKEN was unset (undefined !== undefined is false).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const REDIRECT = "https://tool.example.test/cb";

async function boot() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb, users, tenants } = await import("@aivo/db");
  const { registerOidcProviderRoutes } = await import("../src/routes/oidc-provider.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerOidcProviderRoutes(app);
  await app.ready();
  const tenantId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "OIDC sec", slug: `oidc-sec-${tenantId}` } as never);
  await db.insert(users).values({ id: userId, tenantId, name: "Victim", email: `${userId}@t.test`, role: "PARENT" } as never);
  return { app, userId, tenantId };
}

const pkce = () => {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
};
const authorizeUrl = (clientId: string, redirect: string, challenge: string) =>
  `/oidc/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirect)}&code_challenge=${challenge}&code_challenge_method=S256`;

test("OIDC provider: forged cookie, unregistered clients and redirects, impersonation and key rotation are refused", { skip: SKIP }, async (t) => {
  const prior = { clients: process.env.OIDC_PROVIDER_CLIENTS, svc: process.env.INTERNAL_SERVICE_TOKEN };
  const { signJWT } = await import("@aivo/security");
  const ctx = await boot();
  const { challenge, verifier } = pkce();
  try {
    await t.test("closed when no client is registered", async () => {
      delete process.env.OIDC_PROVIDER_CLIENTS;
      const res = await ctx.app.inject({ method: "GET", url: authorizeUrl("any", REDIRECT, challenge) });
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().error, "unauthorized_client");
    });

    process.env.OIDC_PROVIDER_CLIENTS = JSON.stringify([{ clientId: "tool", redirectUris: [REDIRECT] }]);

    await t.test("a forged aivo_user_id cookie no longer authenticates anyone", async () => {
      const res = await ctx.app.inject({
        method: "GET",
        url: authorizeUrl("tool", REDIRECT, challenge),
        cookies: { aivo_user_id: ctx.userId },
      });
      assert.equal(res.statusCode, 401);
      assert.equal(res.json().error, "login_required");
      assert.equal(res.headers.location, undefined, "no code is issued");
    });

    await t.test("unregistered client and unregistered redirect URI: 400, never a redirect", async () => {
      const bearer = `Bearer ${await signJWT({ sub: ctx.userId, role: "PARENT", tenantId: ctx.tenantId } as never)}`;
      const unknown = await ctx.app.inject({ method: "GET", url: authorizeUrl("evil", REDIRECT, challenge), headers: { authorization: bearer } });
      assert.equal(unknown.statusCode, 400);
      assert.equal(unknown.json().error, "unauthorized_client");
      const evilRedirect = await ctx.app.inject({
        method: "GET",
        url: authorizeUrl("tool", "https://attacker.example/cb", challenge),
        headers: { authorization: bearer },
      });
      assert.equal(evilRedirect.statusCode, 400);
      assert.equal(evilRedirect.headers.location, undefined);
      const prefix = await ctx.app.inject({
        method: "GET",
        url: authorizeUrl("tool", `${REDIRECT}/../steal`, challenge),
        headers: { authorization: bearer },
      });
      assert.equal(prefix.statusCode, 400, "exact match only");
    });

    await t.test("an impersonation token cannot authorize a client", async () => {
      const imp = `Bearer ${await signJWT({ sub: ctx.userId, role: "PARENT", tenantId: ctx.tenantId, impersonatedBy: crypto.randomUUID() } as never)}`;
      const res = await ctx.app.inject({ method: "GET", url: authorizeUrl("tool", REDIRECT, challenge), headers: { authorization: imp } });
      assert.equal(res.statusCode, 403);
    });

    await t.test("the verified user gets a code; tokens only for the registered client; refresh bound to its client", async () => {
      const bearer = `Bearer ${await signJWT({ sub: ctx.userId, role: "PARENT", tenantId: ctx.tenantId } as never)}`;
      const res = await ctx.app.inject({ method: "GET", url: authorizeUrl("tool", REDIRECT, challenge), headers: { authorization: bearer } });
      assert.equal(res.statusCode, 302, res.body);
      const location = new URL(String(res.headers.location));
      assert.equal(`${location.origin}${location.pathname}`, REDIRECT);
      const code = location.searchParams.get("code")!;
      const token = await ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: { grant_type: "authorization_code", code, client_id: "tool", redirect_uri: REDIRECT, code_verifier: verifier },
      });
      assert.equal(token.statusCode, 200, token.body);
      const body = token.json() as { id_token: string; refresh_token: string };
      const claims = JSON.parse(Buffer.from(body.id_token.split(".")[1], "base64url").toString("utf8"));
      assert.equal(claims.sub, ctx.userId);
      const foreignClient = await ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: { grant_type: "refresh_token", refresh_token: body.refresh_token, client_id: "evil" },
      });
      assert.equal(foreignClient.statusCode, 400);
      process.env.OIDC_PROVIDER_CLIENTS = JSON.stringify([
        { clientId: "tool", redirectUris: [REDIRECT] },
        { clientId: "other", redirectUris: ["https://other.example/cb"] },
      ]);
      const otherRegistered = await ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: { grant_type: "refresh_token", refresh_token: body.refresh_token, client_id: "other" },
      });
      assert.equal(otherRegistered.statusCode, 400, "a refresh token is bound to the client it was issued to");
      const own = await ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: { grant_type: "refresh_token", refresh_token: body.refresh_token, client_id: "tool" },
      });
      assert.equal(own.statusCode, 200, own.body);
    });

    await t.test("key rotation fails closed when INTERNAL_SERVICE_TOKEN is unset", async () => {
      delete process.env.INTERNAL_SERVICE_TOKEN;
      const res = await ctx.app.inject({ method: "POST", url: "/oidc/rotate" });
      assert.equal(res.statusCode, 401);
      process.env.INTERNAL_SERVICE_TOKEN = "svc-secret-for-test";
      const wrong = await ctx.app.inject({ method: "POST", url: "/oidc/rotate", headers: { "x-service-token": "nope" } });
      assert.equal(wrong.statusCode, 401);
    });
  } finally {
    if (prior.clients === undefined) delete process.env.OIDC_PROVIDER_CLIENTS;
    else process.env.OIDC_PROVIDER_CLIENTS = prior.clients;
    if (prior.svc === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prior.svc;
    await ctx.app.close();
  }
});

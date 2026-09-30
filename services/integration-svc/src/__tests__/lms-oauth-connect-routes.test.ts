/**
 * District LMS connect routes through the real integration-svc app on real
 * Postgres (buildApp, real JWTs, provider simulated at the fetch boundary):
 *
 *   1. Canvas Developer Key (OAuth2): POST /connect stores the key encrypted
 *      with the instance origin and returns that instance's
 *      /login/oauth2/auth URL; the callback exchanges the code at the same
 *      instance's /login/oauth2/token and keeps the key for refresh.
 *   2. Denied consent and a bad state land on the district console
 *      (/admin/district/integrations?error=...), never a 404 route.
 *   3. Clever: the callback resolves /me -> district -> district-app token
 *      (Basic client auth) and persists only the district grant, never the
 *      administrator's SSO token.
 *
 * Ordinary runs without a database skip; under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 a missing DATABASE_URL fails the suite.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import { integrationConnections, provisionTestDatabase, tenants, users } from "@aivo/db";
import { buildApp } from "../server.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { decryptConnectionCredentials } from "../lib/credentials.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = Math.random().toString(36).slice(2, 10);
const CANVAS = "https://district.instructure.test";

describe.skipIf(SKIP)("LMS connect routes (real Postgres)", () => {
  let db: any;
  let teardown: (() => Promise<void>) | undefined;
  let app: FastifyInstance;
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  async function district(tag: string) {
    const [t] = await db.insert(tenants).values({ name: `LMS ${tag} ${RUN}`, type: "B2B_DISTRICT" }).returning();
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, role: "DISTRICT_ADMIN", name: `admin ${tag}`, email: `lms-${tag}-${RUN}@test.local` })
      .returning();
    const authorization = `Bearer ${await signJWT({ sub: u.id, role: "DISTRICT_ADMIN", tenantId: t.id })}`;
    return { tenantId: t.id as string, headers: { authorization } };
  }

  async function connection(tenantId: string, connectorId: string) {
    const [row] = await db
      .select()
      .from(integrationConnections)
      .where(and(eq(integrationConnections.tenantId, tenantId), eq(integrationConnections.connectorId, connectorId)));
    return row;
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  beforeAll(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv("AIVO_FEATURE_SIS_SYNC", "true");
    vi.stubEnv("CLEVER_CLIENT_ID", "clever-client");
    vi.stubEnv("CLEVER_CLIENT_SECRET", "clever-secret");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function startCanvas(headers: Record<string, string>, tenantId: string) {
    const res = await app.inject({
      method: "POST",
      url: "/api/integrations/connect",
      headers,
      payload: {
        tenantId,
        connectorId: "canvas_lms",
        credentials: { clientId: "10000000000001", clientSecret: "canvas-dev-key-secret" },
        config: { canvasUrl: `${CANVAS}/courses/1`, authMode: "oauth2" },
        clientConnectionId: "local-conn-1",
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { authorizationUrl: string; connection: Record<string, unknown> };
    const authUrl = new URL(body.authorizationUrl);
    return { body, authUrl, state: authUrl.searchParams.get("state")! };
  }

  it("Canvas Developer Key: per-instance authorize, encrypted key, per-instance code exchange", async () => {
    const d = await district("canvas");
    const { body, authUrl, state } = await startCanvas(d.headers, d.tenantId);

    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(`${CANVAS}/login/oauth2/auth`);
    expect(authUrl.searchParams.get("client_id")).toBe("10000000000001");
    expect(authUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(body.connection).not.toHaveProperty("credentials");
    expect(JSON.stringify(body)).not.toContain("canvas-dev-key-secret");

    const pending = await connection(d.tenantId, "canvas_lms");
    expect(pending.status).toBe("pending");
    expect(pending.config).toMatchObject({ canvasUrl: CANVAS, authMode: "oauth2" });
    expect(JSON.stringify(pending.credentials)).not.toContain("canvas-dev-key-secret");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        if (String(url) === `${CANVAS}/login/oauth2/token`) {
          return json({ access_token: "canvas-at", refresh_token: "canvas-rt", expires_in: 3600, token_type: "Bearer" });
        }
        return json({ error: "unexpected" }, 500);
      }),
    );
    const cb = await app.inject({ method: "GET", url: `/api/integrations/oauth/callback?code=abc&state=${state}` });
    expect(cb.statusCode).toBe(302);
    const complete = new URL(String(cb.headers.location));
    expect(complete.pathname).toBe("/api/integrations/oauth/complete");
    expect(complete.searchParams.get("connectorId")).toBe("canvas_lms");
    expect(complete.searchParams.get("localConnectionId")).toBe("local-conn-1");

    expect(calls).toHaveLength(1);
    const form = new URLSearchParams(String(calls[0].init?.body));
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("client_id")).toBe("10000000000001");
    expect(form.get("code_verifier")?.length).toBeGreaterThanOrEqual(43);

    const authorized = await connection(d.tenantId, "canvas_lms");
    expect(authorized.status).toBe("authorized");
    expect(authorized.config).toMatchObject({ canvasUrl: CANVAS });
    expect(decryptConnectionCredentials(authorized.credentials)).toMatchObject({
      clientId: "10000000000001",
      clientSecret: "canvas-dev-key-secret",
      accessToken: "canvas-at",
      refreshToken: "canvas-rt",
    });
  });

  it("Canvas connect rejects a non-HTTPS instance and a missing Developer Key secret", async () => {
    const d = await district("canvas-bad");
    const http = await app.inject({
      method: "POST",
      url: "/api/integrations/connect",
      headers: d.headers,
      payload: {
        tenantId: d.tenantId,
        connectorId: "canvas_lms",
        credentials: { clientId: "1", clientSecret: "long-enough-secret" },
        config: { canvasUrl: "http://district.instructure.test", authMode: "oauth2" },
      },
    });
    expect(http.statusCode).toBe(400);
    const noSecret = await app.inject({
      method: "POST",
      url: "/api/integrations/connect",
      headers: d.headers,
      payload: {
        tenantId: d.tenantId,
        connectorId: "canvas_lms",
        credentials: { clientId: "1", clientSecret: "x" },
        config: { canvasUrl: CANVAS, authMode: "oauth2" },
      },
    });
    expect(noSecret.statusCode).toBe(400);
    expect(await connection(d.tenantId, "canvas_lms")).toBeUndefined();
  });

  it("denied consent and a bad state redirect to the district integrations console", async () => {
    const d = await district("denied");
    const { state } = await startCanvas(d.headers, d.tenantId);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const denied = await app.inject({
      method: "GET",
      url: `/api/integrations/oauth/callback?error=access_denied&state=${state}`,
    });
    expect(denied.statusCode).toBe(302);
    const loc = new URL(String(denied.headers.location));
    expect(loc.pathname).toBe("/admin/district/integrations");
    expect(loc.searchParams.get("error")).toBe("access_denied");

    const bad = await app.inject({ method: "GET", url: "/api/integrations/oauth/callback?code=x&state=short" });
    expect(new URL(String(bad.headers.location)).pathname).toBe("/admin/district/integrations");
    expect(new URL(String(bad.headers.location)).searchParams.get("error")).toBe("invalid_state");

    // The consumed state cannot be replayed into a token exchange.
    const replay = await app.inject({ method: "GET", url: `/api/integrations/oauth/callback?code=x&state=${state}` });
    expect(new URL(String(replay.headers.location)).searchParams.get("error")).toBe("invalid_or_expired_state");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await connection(d.tenantId, "canvas_lms")).status).toBe("pending");
  });

  async function startClever(headers: Record<string, string>) {
    const res = await app.inject({ method: "GET", url: "/api/integrations/oauth/clever/authorize", headers });
    expect(res.statusCode).toBe(200);
    const authUrl = new URL((res.json() as { authorizationUrl: string }).authorizationUrl);
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe("https://clever.com/oauth/authorize");
    return authUrl.searchParams.get("state")!;
  }

  it("Clever: stores the district-app grant resolved from /me, never the SSO token", async () => {
    const d = await district("clever");
    const state = await startClever(d.headers);
    const basic = `Basic ${Buffer.from("clever-client:clever-secret").toString("base64")}`;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
        if (u === "https://clever.com/oauth/tokens" && init?.method === "POST") {
          if (auth !== basic) return json({ error: "invalid_client" }, 401);
          return json({ access_token: "sso-user-token", token_type: "bearer" });
        }
        if (u === "https://api.clever.com/v3.0/me") {
          if (auth !== "Bearer sso-user-token") return json({}, 401);
          return json({ data: { id: "user-1", district: "district-42", type: "district_admin" } });
        }
        if (u === "https://clever.com/oauth/tokens?district=district-42") {
          if (auth !== basic) return json({}, 401);
          return json({
            data: [
              { id: "tok-1", owner: { type: "district", id: "district-42" }, access_token: "district-app-token" },
            ],
          });
        }
        return json({ error: "unexpected" }, 500);
      }),
    );

    const cb = await app.inject({ method: "GET", url: `/api/integrations/oauth/callback?code=abc&state=${state}` });
    expect(cb.statusCode).toBe(302);
    expect(new URL(String(cb.headers.location)).searchParams.get("connectorId")).toBe("clever");
    const exchange = calls.find((c) => c.init?.method === "POST")!;
    expect(String(exchange.init?.body)).not.toContain("clever-secret");

    const row = await connection(d.tenantId, "clever");
    expect(row.status).toBe("authorized");
    expect(row.config).toMatchObject({ districtId: "district-42" });
    const creds = decryptConnectionCredentials(row.credentials);
    expect(creds).toEqual({ districtId: "district-42", districtToken: "district-app-token", tokenType: "district_app" });
    expect(JSON.stringify(creds)).not.toContain("sso-user-token");
  });

  it("Clever: a district that has not authorized the app fails closed to the console", async () => {
    const d = await district("clever-unauth");
    const state = await startClever(d.headers);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (u === "https://clever.com/oauth/tokens" && init?.method === "POST") return json({ access_token: "sso" });
        if (u.endsWith("/v3.0/me")) return json({ data: { id: "u", district: "district-99" } });
        if (u.startsWith("https://clever.com/oauth/tokens?district=")) return json({ data: [] });
        return json({}, 500);
      }),
    );
    const cb = await app.inject({ method: "GET", url: `/api/integrations/oauth/callback?code=abc&state=${state}` });
    const loc = new URL(String(cb.headers.location));
    expect(loc.pathname).toBe("/admin/district/integrations");
    expect(loc.searchParams.get("error")).toBe("clever_district_not_authorized");
    expect(await connection(d.tenantId, "clever")).toBeUndefined();
  });
});

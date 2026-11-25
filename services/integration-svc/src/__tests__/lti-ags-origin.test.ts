/**
 * G-017: POST /api/lti/ags/score mints a client-credentials bearer for the
 * registered platform and POSTs it to `${lineitem_url}/scores`. The URL must
 * be https on an origin the platform registration vouches for (issuer /
 * token / login / JWKS origins, or `ags_endpoints`) and resolve publicly;
 * otherwise 422 `lti.lineitem_origin_mismatch` and nothing is minted or sent.
 * A JWT caller can never supply its own `access_token`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { idempotencyKeys } from "@aivo/db";
import { signJWT } from "@aivo/security";

const mint = vi.hoisted(() => vi.fn(async () => "minted-token"));
vi.mock("../lti/ags-token.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lti/ags-token.js")>()),
  mintAgsAccessToken: mint,
}));

const { registerLtiRoutes } = await import("../routes/lti.js");

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ISSUER = "https://lms.example.com";

function platformRow(over: Record<string, unknown> = {}) {
  return {
    platformId: "22222222-2222-4222-8222-222222222222",
    tenantId: TENANT,
    issuer: ISSUER,
    clientId: "aivo-client-1",
    authTokenUrl: "https://sso.lms.example.com/oauth/token",
    jwksUrl: "https://sso.lms.example.com/jwks",
    authLoginUrl: "https://sso.lms.example.com/authorize",
    agsEndpoints: ["https://district.lms-cloud.example.net"],
    ...over,
  };
}

/** Drizzle-shaped stub: platform lookups answer `rows`, nothing is deduped. */
function makeDb(rows: unknown[]) {
  return {
    // resolvePublishedProviderPolicy now reads the workforce connector hold
    // (workforce_runtime_policy via db.execute) before the registry row; no
    // operator hold exists in these scenarios.
    execute: async () => [{ held: false }],
    select() {
      const q: any = {
        _table: null as unknown,
        from(table: unknown) {
          q._table = table;
          return q;
        },
        innerJoin: () => q,
        where: () => q,
        limit: () => q,
        then(resolve: any, reject: any) {
          return Promise.resolve(q._table === idempotencyKeys ? [] : rows).then(resolve, reject);
        },
      };
      return q;
    },
    insert() {
      return { values: () => ({ onConflictDoNothing: async () => undefined, returning: async () => [{ id: "x" }] }) };
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
  };
}

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];

async function buildApp(rows: unknown[] = [platformRow()], lookup = publicLookup) {
  const app = Fastify({ logger: false });
  registerLtiRoutes(app as any, makeDb(rows) as any, { outboundLookup: lookup });
  await app.ready();
  return app;
}

const posted: string[] = [];

beforeEach(() => {
  process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  posted.length = 0;
  mint.mockClear();
  vi.stubGlobal("fetch", async (url: any) => {
    posted.push(String(url));
    return new Response("", { status: 200 });
  });
});

afterEach(() => {
  delete process.env.INTERNAL_SERVICE_TOKEN;
  vi.unstubAllGlobals();
});

const score = (lineitemUrl: string, over: Record<string, unknown> = {}) => ({
  lineitem_url: lineitemUrl,
  score: 7,
  max_score: 10,
  user_id: "lti-user-1",
  platform_issuer: ISSUER,
  tenant_id: TENANT,
  ...over,
});

const asService = { "x-service-token": "unit-test-token" };

describe("AGS score lineitem origin (G-017)", () => {
  it("foreign origin → 422 lti.lineitem_origin_mismatch; nothing minted or sent", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("https://attacker.example.org/lineitems/1"),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ code: "lti.lineitem_origin_mismatch" });
    expect(mint).not.toHaveBeenCalled();
    expect(posted).toHaveLength(0);
    await app.close();
  });

  it("http scheme on the registered host → 422", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("http://lms.example.com/api/lti/courses/1/line_items/9"),
    });
    expect(res.statusCode).toBe(422);
    expect(mint).not.toHaveBeenCalled();
    expect(posted).toHaveLength(0);
    await app.close();
  });

  it("registered origin that resolves to a private address → 422", async () => {
    const app = await buildApp([platformRow()], async () => [{ address: "10.0.0.7", family: 4 }]);
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("https://lms.example.com/api/lti/courses/1/line_items/9"),
    });
    expect(res.statusCode).toBe(422);
    expect(mint).not.toHaveBeenCalled();
    await app.close();
  });

  it("matching origin → 200, minted bearer sent to <lineitem>/scores", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("https://lms.example.com/api/lti/courses/1/line_items/9"),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(mint).toHaveBeenCalledOnce();
    expect(posted).toEqual(["https://lms.example.com/api/lti/courses/1/line_items/9/scores"]);
    await app.close();
  });

  it("an origin listed in the registration's ags_endpoints → 200", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("https://district.lms-cloud.example.net/api/lti/courses/3/line_items/4"),
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it("a JWT caller may not supply access_token (internal token only)", async () => {
    const app = await buildApp();
    const teacher = await signJWT({ sub: "t-1", tenantId: TENANT, role: "TEACHER" });
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${teacher}` },
      payload: score("https://attacker.example.org/lineitems/1", { access_token: "attacker-chosen" }),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: "access_token_not_allowed" });
    expect(posted).toHaveLength(0);
    await app.close();
  });

  it("a JWT caller cannot reach another tenant's platform through resource_link_db_id", async () => {
    const app = await buildApp([platformRow({ tenantId: OTHER_TENANT })]);
    const teacher = await signJWT({ sub: "t-1", tenantId: TENANT, role: "TEACHER" });
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${teacher}` },
      payload: {
        lineitem_url: "https://lms.example.com/api/lti/courses/1/line_items/9",
        score: 1,
        max_score: 1,
        user_id: "u",
        resource_link_db_id: "33333333-3333-4333-8333-333333333333",
      },
    });
    expect(res.statusCode).toBe(404);
    expect(mint).not.toHaveBeenCalled();
    await app.close();
  });

  it("a token endpoint on a private address is never sent the client assertion", async () => {
    const app = await buildApp([platformRow({ authTokenUrl: "https://169.254.169.254/token" })]);
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score("https://lms.example.com/api/lti/courses/1/line_items/9"),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ code: "lti.token_url_unsafe" });
    expect(mint).not.toHaveBeenCalled();
    await app.close();
  });
});

describe("agsScoresUrl (BX11 item 5)", () => {
  it("appends /scores to the PATH, preserving a query string", async () => {
    const { agsScoresUrl } = await import("../lti/ags-token.js");
    expect(agsScoresUrl("https://lms.example.com/api/lti/courses/1/line_items/9")).toBe(
      "https://lms.example.com/api/lti/courses/1/line_items/9/scores",
    );
    // Canvas-style line items carry a query string — /scores goes on the
    // path, the query survives.
    expect(agsScoresUrl("https://lms.example.com/api/lti/courses/1/line_items/9?type_id=x")).toBe(
      "https://lms.example.com/api/lti/courses/1/line_items/9/scores?type_id=x",
    );
    expect(agsScoresUrl("https://lms.example.com/line_items/9/")).toBe(
      "https://lms.example.com/line_items/9/scores",
    );
  });

  it("the score route posts to the query-preserving scores URL", async () => {
    const lineitem = "https://lms.example.com/api/lti/courses/1/line_items/9?type_id=x";
    const app = await buildApp([platformRow()]);
    const posted: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        posted.push(String(url));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: score(lineitem),
    });
    expect(res.statusCode).toBe(200);
    expect(posted).toEqual([
      "https://lms.example.com/api/lti/courses/1/line_items/9/scores?type_id=x",
    ]);
    await app.close();
  });
});

/**
 * IX04 — POST /api/lti/ags/score:
 *   - forwards an optional, bounded `comment` in the AGS score body;
 *   - resolves `lineitem_url` server-side from what the launch stored for the
 *     resource link (the active AIVO assignment's line item, else a lone
 *     tracked lti_ags_lineitems row) when the caller does not name it — and
 *     the resolved URL still passes the registration-origin check (G-017).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { idempotencyKeys, lmsAssignments, ltiAgsLineitems, ltiResourceLinks } from "@aivo/db";

const mint = vi.hoisted(() => vi.fn(async () => "minted-token"));
vi.mock("../lti/ags-token.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lti/ags-token.js")>()),
  mintAgsAccessToken: mint,
}));

const { registerLtiRoutes } = await import("../routes/lti.js");

const TENANT = "11111111-1111-4111-8111-111111111111";
const ISSUER = "https://lms.example.com";
const RESOURCE_LINK = "33333333-3333-4333-8333-333333333333";
const platformRow = {
  platformId: "22222222-2222-4222-8222-222222222222",
  tenantId: TENANT,
  issuer: ISSUER,
  clientId: "aivo-client-1",
  authTokenUrl: "https://lms.example.com/oauth/token",
  jwksUrl: "https://lms.example.com/jwks",
  authLoginUrl: "https://lms.example.com/authorize",
  agsEndpoints: [],
};

/** Drizzle-shaped stub answering per table. */
function makeDb(tables: { assignments?: unknown[]; lineitems?: unknown[] }) {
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
          let rows: unknown[] = [];
          if (q._table === ltiResourceLinks) rows = [platformRow];
          else if (q._table === lmsAssignments) rows = tables.assignments ?? [];
          else if (q._table === ltiAgsLineitems) rows = tables.lineitems ?? [];
          else if (q._table === idempotencyKeys) rows = [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return q;
    },
    insert() {
      return {
        values: () => ({
          onConflictDoNothing: async () => undefined,
          returning: async () => [{ id: "x" }],
        }),
      };
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
  };
}

const posted: Array<{ url: string; body: Record<string, unknown> }> = [];

async function buildApp(tables: Parameters<typeof makeDb>[0] = {}) {
  const app = Fastify({ logger: false });
  registerLtiRoutes(app as any, makeDb(tables) as any, {
    outboundLookup: async () => [{ address: "93.184.216.34", family: 4 }],
  });
  await app.ready();
  return app;
}

beforeEach(() => {
  process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  posted.length = 0;
  mint.mockClear();
  vi.stubGlobal("fetch", async (url: any, init: any) => {
    posted.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response("", { status: 200 });
  });
});

afterEach(() => {
  delete process.env.INTERNAL_SERVICE_TOKEN;
  vi.unstubAllGlobals();
});

const asService = { "x-service-token": "unit-test-token" };
const base = { score: 8, max_score: 10, user_id: "lti-user-1", resource_link_db_id: RESOURCE_LINK };

describe("AGS score comment", () => {
  it("forwards a bounded comment in the score body", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: { ...base, lineitem_url: `${ISSUER}/api/lti/courses/1/line_items/9`, comment: "Great persistence on fractions" },
    });
    expect(res.statusCode).toBe(200);
    expect(posted).toHaveLength(1);
    expect(posted[0].url).toBe(`${ISSUER}/api/lti/courses/1/line_items/9/scores`);
    expect(Object.keys(posted[0].body).sort()).toEqual(
      ["activityProgress", "comment", "gradingProgress", "scoreGiven", "scoreMaximum", "timestamp", "userId"].sort(),
    );
    expect(posted[0].body.comment).toBe("Great persistence on fractions");
    await app.close();
  });

  it("omits the key without a comment and refuses an oversized / non-string one", async () => {
    const app = await buildApp();
    const plain = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: { ...base, lineitem_url: `${ISSUER}/li/1` },
    });
    expect(plain.statusCode).toBe(200);
    expect(posted[0].body).not.toHaveProperty("comment");
    for (const comment of ["x".repeat(1001), 42]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/lti/ags/score",
        headers: asService,
        payload: { ...base, lineitem_url: `${ISSUER}/li/2`, comment },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: "invalid_comment" });
    }
    expect(posted).toHaveLength(1);
    await app.close();
  });
});

describe("AGS score line item resolved from the stored assignment / resource link", () => {
  it("uses the active assignment's line item when lineitem_url is omitted", async () => {
    const app = await buildApp({ assignments: [{ lineitemUrl: `${ISSUER}/api/lti/courses/1/line_items/7` }] });
    const res = await app.inject({ method: "POST", url: "/api/lti/ags/score", headers: asService, payload: base });
    expect(res.statusCode).toBe(200);
    expect(posted[0].url).toBe(`${ISSUER}/api/lti/courses/1/line_items/7/scores`);
    await app.close();
  });

  it("falls back to a lone tracked line item; ambiguity or nothing stored is a 400", async () => {
    const tracked = await buildApp({ lineitems: [{ lineitemUrl: `${ISSUER}/li/tracked` }] });
    expect((await tracked.inject({ method: "POST", url: "/api/lti/ags/score", headers: asService, payload: base })).statusCode).toBe(200);
    expect(posted[0].url).toBe(`${ISSUER}/li/tracked/scores`);
    await tracked.close();

    for (const tables of [
      {},
      { lineitems: [{ lineitemUrl: `${ISSUER}/li/a` }, { lineitemUrl: `${ISSUER}/li/b` }] },
      { assignments: [{ lineitemUrl: `${ISSUER}/li/a` }, { lineitemUrl: `${ISSUER}/li/b` }] },
    ]) {
      const app = await buildApp(tables);
      const res = await app.inject({ method: "POST", url: "/api/lti/ags/score", headers: asService, payload: base });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: "missing_parameters" });
      await app.close();
    }
    expect(posted).toHaveLength(1);
  });

  it("a stored line item off the registration's origins is still refused (G-017)", async () => {
    const app = await buildApp({ assignments: [{ lineitemUrl: "https://attacker.example/li/1" }] });
    const res = await app.inject({ method: "POST", url: "/api/lti/ags/score", headers: asService, payload: base });
    expect(res.statusCode).toBe(422);
    expect(mint).not.toHaveBeenCalled();
    expect(posted).toHaveLength(0);
    await app.close();
  });

  it("without resource_link_db_id the caller must still name the line item", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: asService,
      payload: { score: 8, max_score: 10, user_id: "u", platform_issuer: ISSUER, tenant_id: TENANT },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "missing_parameters" });
    await app.close();
  });
});

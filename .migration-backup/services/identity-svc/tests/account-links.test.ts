/**
 * Account linking (PR3-P1-06) — route-level tests on a thenable drizzle
 * stub: registry validation, bearer auth, verified-token linking with legacy
 * column backfill, takeover/already-linked collisions (audited as
 * ACCOUNT_LINK_REJECTED), unlink + last-credential lockout protection.
 * Provider verification is exercised through the REAL google tokeninfo path
 * with a stubbed global fetch.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { identityLinks, users } from "@aivo/db";
import { registerAccountLinkRoutes } from "../src/routes/account-links.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";

interface FakeState {
  links: any[];
  /** Rows returned by successive identity_links SELECTs (the stub cannot
   *  interpret SQL filters, so each test enqueues the filtered results the
   *  real WHERE clauses would produce). Falls back to `links`. */
  linkSelectQueue: any[][];
  userRow: { id: string; passwordHash: string | null; googleId?: string | null; appleId?: string | null };
  audits: any[];
  userUpdates: any[];
}

function fakeDb(state: FakeState) {
  const db: any = {
    select() {
      const q: any = {
        _table: null as unknown,
        from(t: unknown) {
          q._table = t;
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          let rows: unknown[] = [];
          if (q._table === identityLinks) {
            rows = state.linkSelectQueue.length > 0 ? state.linkSelectQueue.shift()! : [...state.links];
          } else if (q._table === users) rows = [state.userRow];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return q;
    },
    insert(table: unknown) {
      return {
        values(v: any) {
          return {
            returning: async () => {
              if (table === identityLinks) {
                const row = { id: `link-${state.links.length + 1}`, linkedAt: new Date(), ...v };
                state.links.push(row);
                return [row];
              }
              return [v];
            },
          };
        },
      };
    },
    update(table: unknown) {
      return {
        set(setArg: any) {
          return {
            where: async () => {
              if (table === users) {
                state.userUpdates.push(setArg);
                Object.assign(state.userRow, setArg);
              }
            },
          };
        },
      };
    },
    delete() {
      return {
        where: async () => {
          state.links.pop();
        },
      };
    },
    transaction: async (cb: any) => {
      const tx = {
        execute: async () => [],
        insert: () => ({
          values: (v: any) => ({
            returning: async () => {
              state.audits.push(v);
              return [v];
            },
          }),
        }),
      };
      return cb(tx);
    },
  };
  return db;
}

// The route module filters collisions in SQL; the stub returns ALL link rows,
// so emulate the where() filters the route relies on by pre-shaping state in
// each test (single-purpose row sets).

let restoreFetch: typeof fetch;
beforeEach(() => {
  restoreFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = "google-client-test";
});
afterEach(() => {
  globalThis.fetch = restoreFetch;
});

function stubGoogleTokeninfo(payload: Record<string, string>, status = 200) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } })) as any;
}

async function appWith(state: FakeState) {
  const app = Fastify({ logger: false });
  (app as any).decorate("db", fakeDb(state));
  await registerAccountLinkRoutes(app as any);
  await app.ready();
  return app;
}

function freshState(overrides: Partial<FakeState> = {}): FakeState {
  return {
    links: [],
    linkSelectQueue: [],
    userRow: { id: USER_ID, passwordHash: "argon2:something", googleId: null, appleId: null },
    audits: [],
    userUpdates: [],
    ...overrides,
  };
}

const GOOD_TOKENINFO = {
  aud: "google-client-test",
  iss: "https://accounts.google.com",
  sub: "google-sub-123",
  email: "parent@example.com",
  email_verified: "true",
  name: "Pat Parent",
  exp: String(Math.floor(Date.now() / 1000) + 600),
};

test("401 without a bearer; 400 for an unknown provider", async () => {
  const state = freshState();
  const app = await appWith(state);
  const noAuth = await app.inject({ method: "POST", url: "/api/auth/links/google", payload: { idToken: "x" } });
  assert.equal(noAuth.statusCode, 401);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const bad = await app.inject({
    method: "POST",
    url: "/api/auth/links/facebook",
    headers: { authorization: `Bearer ${token}` },
    payload: { idToken: "x" },
  });
  assert.equal(bad.statusCode, 400);
  await app.close();
});

test("verified google token links, backfills users.googleId, audits ACCOUNT_LINK_ADDED", async () => {
  const state = freshState();
  stubGoogleTokeninfo(GOOD_TOKENINFO);
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/links/google",
    headers: { authorization: `Bearer ${token}` },
    payload: { idToken: "good-token" },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { connected: true, provider: "google" });
  assert.equal(state.links.length, 1);
  assert.equal(state.links[0].externalId, "google-sub-123");
  assert.equal(state.userRow.googleId, "google-sub-123"); // legacy login keeps working
  assert.equal(state.audits.at(-1)?.eventType, "ACCOUNT_LINK_ADDED");
  await app.close();
});

test("a rejected provider token never writes a link", async () => {
  const state = freshState();
  stubGoogleTokeninfo({ ...GOOD_TOKENINFO, aud: "someone-else" });
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/links/google",
    headers: { authorization: `Bearer ${token}` },
    payload: { idToken: "bad-aud" },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(state.links.length, 0);
  await app.close();
});

test("takeover: an external id linked to ANOTHER user → 409 + ACCOUNT_LINK_REJECTED audit", async () => {
  const state = freshState({
    links: [{ id: "link-x", userId: OTHER_USER, provider: "google", externalId: "google-sub-123" }],
  });
  stubGoogleTokeninfo(GOOD_TOKENINFO);
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/links/google",
    headers: { authorization: `Bearer ${token}` },
    payload: { idToken: "good-token" },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "ACCOUNT_LINK_TAKEN");
  assert.equal(state.audits.at(-1)?.eventType, "ACCOUNT_LINK_REJECTED");
  assert.equal(state.links.length, 1); // nothing new written
  await app.close();
});

test("unlink: last credential of a passwordless account is protected", async () => {
  const state = freshState({
    links: [{ id: "link-1", userId: USER_ID, provider: "google", externalId: "google-sub-123" }],
    linkSelectQueue: [
      [{ id: "link-1", userId: USER_ID, provider: "google", externalId: "google-sub-123" }], // existing link
      [], // no OTHER provider links (ne filter)
    ],
    userRow: { id: USER_ID, passwordHash: null, googleId: "google-sub-123", appleId: null },
  });
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "DELETE",
    url: "/api/auth/links/google",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "CANNOT_UNLINK_LAST_CREDENTIAL");
  assert.equal(state.links.length, 1); // still linked
  await app.close();
});

test("unlink with a password set succeeds, clears the legacy column, audits", async () => {
  const state = freshState({
    links: [{ id: "link-1", userId: USER_ID, provider: "google", externalId: "google-sub-123" }],
    linkSelectQueue: [
      [{ id: "link-1", userId: USER_ID, provider: "google", externalId: "google-sub-123" }], // existing link
      [], // no OTHER provider links (ne filter)
    ],
    userRow: { id: USER_ID, passwordHash: "argon2:x", googleId: "google-sub-123", appleId: null },
  });
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "DELETE",
    url: "/api/auth/links/google",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { disconnected: true, provider: "google" });
  assert.equal(state.links.length, 0);
  assert.equal(state.userRow.googleId, null);
  assert.equal(state.audits.at(-1)?.eventType, "ACCOUNT_LINK_REMOVED");
  await app.close();
});

test("GET /api/auth/links merges the caller's links with the provider registry", async () => {
  const state = freshState({
    links: [{ id: "link-1", userId: USER_ID, provider: "google", externalId: "g1", email: "p@example.com", linkedAt: new Date() }],
  });
  const app = await appWith(state);
  const token = await signJWT({ sub: USER_ID, tenantId: TENANT, role: "PARENT" });
  const res = await app.inject({
    method: "GET",
    url: "/api/auth/links",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as { providers: { provider: string; linked: boolean; available: boolean }[] };
  const google = body.providers.find((p) => p.provider === "google")!;
  assert.equal(google.linked, true);
  assert.equal(google.available, true); // GOOGLE_CLIENT_ID configured in this test
  const ms = body.providers.find((p) => p.provider === "microsoft")!;
  assert.equal(ms.linked, false);
  await app.close();
});

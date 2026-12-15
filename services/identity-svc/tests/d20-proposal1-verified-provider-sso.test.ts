import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { eq, sql } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  learners,
  sessions,
  userExternalIdentities,
  ssoOauthTransactions,
  tenantStudentDataConsent,
} from "@aivo/db";
import { registerLearnerSsoRoutes } from "../src/routes/learner-sso.js";
import { registerVerifiedProviderSsoRoutes } from "../src/routes/verified-provider-sso.js";

const DATABASE_URL = process.env.DATABASE_URL;

const BINDING_COOKIE = /^aivo_sso_b_[0-9a-f]{16}$/;

/** The binding cookie a start route set, as the browser would hold it. */
function bindingOf(start: any): { name: string; value: string; raw: any } {
  const set = start.cookies.filter((c: any) => BINDING_COOKIE.test(c.name));
  assert.equal(set.length, 1, "the start route gives the browser one binding cookie");
  return { name: set[0].name, value: set[0].value, raw: set[0] };
}

/** The cookie jar of a browser that called these start routes. */
function browserOf(...starts: any[]): Record<string, string> {
  return Object.fromEntries(starts.map((start) => [bindingOf(start).name, bindingOf(start).value]));
}

test(
  "D20 Phase B Proposal 1 (real Postgres): verified Clever teacher/learner OAuth sign-in, unrostered 403 (no JIT), state replay 403, district mismatch 403, consent gate, Google graceful fallback & instant-login stays closed",
  { skip: !DATABASE_URL },
  async () => {
    const db = createDb(DATABASE_URL!);
    const suffix = crypto.randomUUID().slice(0, 8);

    const [tenant] = await db
      .insert(tenants)
      .values({
        name: `D20 P1 District ${suffix}`,
        settings: { cleverDistrictId: `dist-${suffix}`, googleStudentSsoEnabled: false },
      } as any)
      .returning();

    const [teacher] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `teacher+${suffix}@p1.test`,
        name: "Ms. Rivera",
        role: "TEACHER",
      } as any)
      .returning();

    const [studentUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `student+${suffix}@p1.test`,
        name: "Leo Rivera",
        role: "LEARNER",
      } as any)
      .returning();

    const [studentLearner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: studentUser.id,
        parentId: teacher.id,
        name: "Leo Rivera",
        gradeLevel: "5",
      } as any)
      .returning();

    await db.insert(userExternalIdentities).values([
      {
        tenantId: tenant.id,
        userId: teacher.id,
        provider: "clever",
        externalUserId: `clever-t-${suffix}`,
        externalDistrictId: `dist-${suffix}`,
      },
      {
        tenantId: tenant.id,
        userId: studentUser.id,
        provider: "clever",
        externalUserId: `clever-s-${suffix}`,
        externalDistrictId: `dist-${suffix}`,
      },
    ]);

    let nextCleverIdentity: { id: string; district: string } = {
      id: `clever-t-${suffix}`,
      district: `dist-${suffix}`,
    };
    let nextGoogleUser: { sub: string; email: string; email_verified: boolean } = {
      sub: `google-sub-${suffix}`,
      email: `student+${suffix}@p1.test`,
      email_verified: true,
    };
    const fakeEnv: NodeJS.ProcessEnv = {
      CLEVER_CLIENT_ID: "clever-cid",
      CLEVER_CLIENT_SECRET: "clever-csec",
    };

    const fakeFetch: typeof fetch = async (input: any) => {
      const url = String(input);
      if (url === "https://clever.com/oauth/tokens") {
        return new Response(JSON.stringify({ access_token: "clever-tok-1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url === "https://api.clever.com/v3.0/me") {
        return new Response(
          JSON.stringify({ data: { id: nextCleverIdentity.id, district: nextCleverIdentity.district } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "google-tok-1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url === "https://openidconnect.googleapis.com/v1/userinfo") {
        return new Response(JSON.stringify(nextGoogleUser), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    };

    const app = Fastify({ logger: false });
    await app.register(cookie, { secret: "d20-p1-cookie-secret" });
    (app as any).db = db;
    await registerLearnerSsoRoutes(app);
    await registerVerifiedProviderSsoRoutes(app, { fetchFn: fakeFetch, env: fakeEnv });
    await app.ready();

    try {
      // 0. Closed instant-login route stays permanently closed (N1)
      const instant = await app.inject({
        method: "POST",
        url: "/api/sso/instant/clever/login",
        payload: { email: studentUser.email },
      });
      assert.equal(instant.statusCode, 403);
      assert.equal(instant.json().error, "provider_assertion_required");

      // 1. Verified Clever TEACHER sign-in succeeds and mints a real session
      const tStart = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      assert.equal(tStart.statusCode, 200);
      const { state: tState, authorizationUrl } = tStart.json();
      assert.ok(authorizationUrl.includes("https://clever.com/oauth/authorize"));
      assert.ok(authorizationUrl.includes("code_challenge_method=S256"));

      nextCleverIdentity = { id: `clever-t-${suffix}`, district: `dist-${suffix}` };
      const tCb = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(tState)}`,
        cookies: browserOf(tStart),
      });
      assert.equal(tCb.statusCode, 200, `tCb=${tCb.body}`);
      assert.equal(tCb.json().user.id, teacher.id);
      assert.equal(tCb.json().user.role, "TEACHER");
      assert.ok(tCb.json().accessToken);

      // 2. Replaying the same single-use state fails closed (403 invalid_state)
      const replay = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(tState)}`,
        cookies: browserOf(tStart),
      });
      assert.equal(replay.statusCode, 403);
      assert.equal(replay.json().error, "invalid_state");

      // 2a. The start route binds the transaction to the browser: an HttpOnly cookie
      // of its own, never echoed in the body, and not sent to the provider.
      const aStart = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      const aSet = bindingOf(aStart);
      assert.match(aSet.value, /^[A-Za-z0-9_-]{43}$/);
      assert.equal(aSet.raw.httpOnly, true);
      assert.equal(String(aSet.raw.sameSite).toLowerCase(), "lax");
      assert.equal(aSet.raw.path, "/");
      assert.ok(!aStart.body.includes(aSet.value), "the binding value is not in the response body");
      assert.ok(!aStart.json().authorizationUrl.includes(aSet.value), "the binding value is not sent to the provider");
      const aState = aStart.json().state;
      const aCallback = `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(aState)}`;
      nextCleverIdentity = { id: `clever-t-${suffix}`, district: `dist-${suffix}` };

      // 2b. Another browser that was handed the unused callback link is refused:
      // with no cookie at all ...
      const noCookie = await app.inject({ method: "GET", url: aCallback });
      assert.equal(noCookie.statusCode, 403);
      assert.equal(noCookie.json().error, "invalid_state");
      assert.equal(noCookie.cookies.find((c: any) => c.name === "refreshToken"), undefined);

      // ... with the cookie of a sign-in it started itself ...
      const bStart = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      const bSet = bindingOf(bStart);
      assert.notEqual(bSet.name, aSet.name);
      assert.notEqual(bSet.value, aSet.value);
      const otherBrowser = await app.inject({ method: "GET", url: aCallback, cookies: browserOf(bStart) });
      assert.equal(otherBrowser.statusCode, 403);
      assert.equal(otherBrowser.json().error, "invalid_state");
      assert.equal(otherBrowser.cookies.find((c: any) => c.name === "refreshToken"), undefined);

      // ... with its own value put under the first browser's cookie name ...
      const forged = await app.inject({ method: "GET", url: aCallback, cookies: { [aSet.name]: bSet.value } });
      assert.equal(forged.statusCode, 403);
      assert.equal(forged.json().error, "invalid_state");
      assert.equal(forged.cookies.find((c: any) => c.name === "refreshToken"), undefined);

      // ... and with a value that is not a binding at all.
      const malformed = await app.inject({ method: "GET", url: aCallback, cookies: { [aSet.name]: "x" } });
      assert.equal(malformed.statusCode, 403);
      assert.equal(malformed.json().error, "invalid_state");

      // 2c. None of those attempts consumed the transaction: the browser that
      // started the sign-in still completes it, once, and the callback removes
      // the cookie it used.
      const aOk = await app.inject({ method: "GET", url: aCallback, cookies: browserOf(aStart) });
      assert.equal(aOk.statusCode, 200, `aOk=${aOk.body}`);
      assert.equal(aOk.json().user.id, teacher.id);
      const cleared = aOk.cookies.find((c: any) => c.name === aSet.name) as any;
      assert.ok(cleared, "the callback clears the binding cookie it consumed");
      assert.equal(cleared.value, "");
      const aReplay = await app.inject({ method: "GET", url: aCallback, cookies: browserOf(aStart) });
      assert.equal(aReplay.statusCode, 403);

      // 2d. Two sign-ins started at the same moment in one browser, neither
      // request carrying a cookie yet: each has its own cookie, so neither
      // overwrites the other and both complete, in either order.
      const [tab1, tab2] = await Promise.all([
        app.inject({ method: "GET", url: `/api/auth/sso/clever/start?tenantId=${tenant.id}` }),
        app.inject({ method: "GET", url: `/api/auth/sso/clever/start?tenantId=${tenant.id}` }),
      ]);
      assert.notEqual(bindingOf(tab1).name, bindingOf(tab2).name);
      const jar = browserOf(bStart, tab1, tab2);
      assert.equal(Object.keys(jar).length, 3);
      for (const start of [tab2, bStart, tab1]) {
        const done = await app.inject({
          method: "GET",
          url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(start.json().state)}`,
          cookies: jar,
        });
        assert.equal(done.statusCode, 200, `tab=${done.body}`);
      }

      // 2e. A browser may hold eight unfinished sign-ins. Below that a start
      // removes nothing. The start that finds eight removes those cookies and
      // keeps its own, so the Cookie header cannot grow without bound and the
      // sign-in the person is waiting for still completes.
      const pendingStarts: any[] = [];
      let pendingJar: Record<string, string> = {};
      for (let i = 0; i < 8; i++) {
        const start = await app.inject({
          method: "GET",
          url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
          cookies: pendingJar,
        });
        assert.equal(start.statusCode, 200, `pending=${start.body}`);
        const set = start.cookies.filter((c: any) => BINDING_COOKIE.test(c.name));
        assert.equal(set.length, 1, "a start below the limit sets its own cookie and clears none");
        pendingStarts.push(start);
        pendingJar = { ...pendingJar, [set[0].name]: set[0].value };
      }
      assert.equal(Object.keys(pendingJar).length, 8);
      const ninth = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
        cookies: { ...pendingJar, unrelated: "kept" },
      });
      assert.equal(ninth.statusCode, 200, `ninth=${ninth.body}`);
      const ninthSet = ninth.cookies.filter((c: any) => BINDING_COOKIE.test(c.name));
      const ninthCleared = ninthSet.filter((c: any) => c.value === "");
      const ninthIssued = ninthSet.filter((c: any) => c.value !== "");
      assert.deepEqual(ninthCleared.map((c: any) => c.name).sort(), Object.keys(pendingJar).sort());
      for (const c of ninthCleared) assert.equal(c.path, "/");
      assert.equal(ninthIssued.length, 1, "the ninth start still gets its own cookie");
      assert.ok(!(ninthIssued[0].name in pendingJar));
      assert.equal(ninth.cookies.find((c: any) => c.name === "unrelated"), undefined, "no other cookie is touched");
      // The browser now holds only the ninth cookie: an older sign-in is
      // refused and must be started again; the ninth completes.
      const afterJar = { [ninthIssued[0].name]: ninthIssued[0].value };
      const dropped = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(pendingStarts[0].json().state)}`,
        cookies: afterJar,
      });
      assert.equal(dropped.statusCode, 403);
      assert.equal(dropped.json().error, "invalid_state");
      const ninthDone = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(ninth.json().state)}`,
        cookies: afterJar,
      });
      assert.equal(ninthDone.statusCode, 200, `ninthDone=${ninthDone.body}`);

      // 2f. A start that cannot store its transaction leaves the browser's
      // cookies as they were: it sets none and removes none, also for a
      // browser at the limit. Otherwise a failed start would take away the
      // cookies of sign-ins still in flight.
      const failingDb = new Proxy(db as any, {
        get(target, prop) {
          if (prop === "insert") {
            return (table: unknown) => {
              if (table === ssoOauthTransactions) throw new Error("transaction store unavailable");
              return target.insert(table);
            };
          }
          const value = Reflect.get(target, prop);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const failingApp = Fastify({ logger: false });
      await failingApp.register(cookie, { secret: "d20-p1-cookie-secret" });
      (failingApp as any).db = failingDb;
      await registerVerifiedProviderSsoRoutes(failingApp, { fetchFn: fakeFetch, env: fakeEnv });
      try {
        for (const jar of [{}, pendingJar]) {
          const failed = await failingApp.inject({
            method: "GET",
            url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
            cookies: jar,
          });
          assert.equal(failed.statusCode, 500);
          assert.deepEqual(
            failed.cookies.filter((c: any) => BINDING_COOKIE.test(c.name)),
            [],
            "a failed start neither sets nor clears a binding cookie",
          );
        }
      } finally {
        await failingApp.close();
      }

      // 3. Learner sign-in WITHOUT district student-data consent fails closed (403 consent_missing)
      const sStart1 = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      nextCleverIdentity = { id: `clever-s-${suffix}`, district: `dist-${suffix}` };
      const sNoConsent = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(sStart1.json().state)}`,
        cookies: browserOf(sStart1),
      });
      assert.equal(sNoConsent.statusCode, 403);
      assert.equal(sNoConsent.json().error, "consent_missing");

      // 4. Grant live district student-data consent -> Clever LEARNER sign-in succeeds
      await db.insert(tenantStudentDataConsent).values({
        tenantId: tenant.id,
        basis: "ferpa_school_official",
        recordedByUserId: teacher.id,
      } as any);
      const sStart2 = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      const sOk = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(sStart2.json().state)}`,
        cookies: browserOf(sStart2),
      });
      assert.equal(sOk.statusCode, 200, `sOk=${sOk.body}`);
      assert.equal(sOk.json().user.id, studentUser.id);
      assert.equal(sOk.json().learner.id, studentLearner.id);

      // 5. Unrostered Clever user gets 403 account_not_rostered and creates ZERO user rows
      const beforeUsers = await db.select().from(users).where(eq(users.tenantId, tenant.id));
      const uStart = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      nextCleverIdentity = { id: "clever-unknown-999", district: `dist-${suffix}` };
      const uCb = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(uStart.json().state)}`,
        cookies: browserOf(uStart),
      });
      assert.equal(uCb.statusCode, 403);
      assert.equal(uCb.json().error, "account_not_rostered");
      const afterUsers = await db.select().from(users).where(eq(users.tenantId, tenant.id));
      assert.equal(afterUsers.length, beforeUsers.length);

      // 6. Cross-tenant Clever district mismatch fails closed (403 district_mismatch)
      const dStart = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      nextCleverIdentity = { id: `clever-t-${suffix}`, district: "other-district-999" };
      const dCb = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(dStart.json().state)}`,
        cookies: browserOf(dStart),
      });
      assert.equal(dCb.statusCode, 403);
      assert.equal(dCb.json().error, "district_mismatch");

      // 7. Google student sign-in fails gracefully when unconfigured (503, choice #9)
      const gUnconf = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/start?tenantId=${tenant.id}`,
      });
      assert.equal(gUnconf.statusCode, 503);
      assert.equal(gUnconf.json().error, "provider_not_configured");

      // 8. When configured but district flag is off -> 403 provider_not_enabled
      fakeEnv.GOOGLE_CLIENT_ID = "g-cid";
      fakeEnv.GOOGLE_CLIENT_SECRET = "g-csec";
      const gDisabled = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/start?tenantId=${tenant.id}`,
      });
      assert.equal(gDisabled.statusCode, 403);
      assert.equal(gDisabled.json().error, "provider_not_enabled");

      // 9. When district enables Google student SSO -> rostered student succeeds, unrostered fails 403
      await db
        .update(tenants)
        .set({ settings: { cleverDistrictId: `dist-${suffix}`, googleStudentSsoEnabled: true } } as any)
        .where(eq(tenants.id, tenant.id));

      const gStart1 = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/start?tenantId=${tenant.id}`,
      });
      assert.equal(gStart1.statusCode, 200);
      // The Google callback is bound to the starting browser in the same way.
      const gNoCookie = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/callback?code=g1&state=${encodeURIComponent(gStart1.json().state)}`,
      });
      assert.equal(gNoCookie.statusCode, 403);
      assert.equal(gNoCookie.json().error, "invalid_state");
      assert.equal(gNoCookie.cookies.find((c: any) => c.name === "refreshToken"), undefined);
      const gOk = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/callback?code=g1&state=${encodeURIComponent(gStart1.json().state)}`,
        cookies: browserOf(gStart1),
      });
      assert.equal(gOk.statusCode, 200, `gOk=${gOk.body}`);
      assert.equal(gOk.json().user.id, studentUser.id);

      const gStart2 = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/start?tenantId=${tenant.id}`,
      });
      nextGoogleUser = { sub: "g-unrostered", email: "nobody@p1.test", email_verified: true };
      const gRefuse = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/callback?code=g2&state=${encodeURIComponent(gStart2.json().state)}`,
        cookies: browserOf(gStart2),
      });
      assert.equal(gRefuse.statusCode, 403);
      assert.equal(gRefuse.json().error, "account_not_rostered");

      // 10. On HTTPS environments the binding cookie carries the __Host- prefix.
      // A browser accepts such a cookie only with Secure, Path=/ and no Domain,
      // so a slip in any of them would make every callback fail there. The
      // callback must look the cookie up under the prefixed name, and clear it
      // with the same attributes.
      const savedNodeEnv = process.env.NODE_ENV;
      try {
        for (const mode of ["production", "staging"]) {
          process.env.NODE_ENV = mode;
          const hStart = await app.inject({
            method: "GET",
            url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
          });
          assert.equal(hStart.statusCode, 200, `${mode} start=${hStart.body}`);
          const hSet = hStart.cookies.filter((c: any) => /aivo_sso_b_/.test(c.name)) as any[];
          assert.equal(hSet.length, 1, `${mode}: one binding cookie`);
          assert.match(hSet[0].name, /^__Host-aivo_sso_b_[0-9a-f]{16}$/);
          assert.equal(hSet[0].secure, true);
          assert.equal(hSet[0].path, "/");
          assert.equal(hSet[0].domain, undefined);
          assert.equal(hSet[0].httpOnly, true);
          assert.equal(String(hSet[0].sameSite).toLowerCase(), "lax");
          assert.equal(hSet[0].maxAge, 600);

          const hCallback = `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(hStart.json().state)}`;
          nextCleverIdentity = { id: `clever-t-${suffix}`, district: `dist-${suffix}` };

          // The right value under the unprefixed name is not the binding here.
          const bare = await app.inject({
            method: "GET",
            url: hCallback,
            cookies: { [hSet[0].name.replace("__Host-", "")]: hSet[0].value },
          });
          assert.equal(bare.statusCode, 403, `${mode} bare=${bare.body}`);
          assert.equal(bare.json().error, "invalid_state");

          const hOk = await app.inject({
            method: "GET",
            url: hCallback,
            cookies: { [hSet[0].name]: hSet[0].value },
          });
          assert.equal(hOk.statusCode, 200, `${mode} hOk=${hOk.body}`);
          assert.equal(hOk.json().user.id, teacher.id);
          const hCleared = hOk.cookies.find((c: any) => c.name === hSet[0].name) as any;
          assert.ok(hCleared, `${mode}: the callback clears the prefixed cookie`);
          assert.equal(hCleared.value, "");
          assert.equal(hCleared.secure, true);
          assert.equal(hCleared.path, "/");
          assert.equal(hCleared.domain, undefined);
        }
      } finally {
        if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = savedNodeEnv;
      }
    } finally {
      await db.delete(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tenant.id)).catch(() => {});
      await db.delete(ssoOauthTransactions).where(eq(ssoOauthTransactions.tenantId, tenant.id)).catch(() => {});
      await db.delete(userExternalIdentities).where(eq(userExternalIdentities.tenantId, tenant.id)).catch(() => {});
      await db.delete(sessions).where(eq(sessions.userId, teacher.id)).catch(() => {});
      await db.delete(sessions).where(eq(sessions.userId, studentUser.id)).catch(() => {});
      await db.delete(learners).where(eq(learners.id, studentLearner.id)).catch(() => {});
      await db.delete(users).where(eq(users.tenantId, tenant.id)).catch(() => {});
      await db.delete(tenants).where(eq(tenants.id, tenant.id)).catch(() => {});
      await app.close();
      await closeDb(db);
    }
  },
);

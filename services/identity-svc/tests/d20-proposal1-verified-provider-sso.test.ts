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
      });
      assert.equal(tCb.statusCode, 200, `tCb=${tCb.body}`);
      assert.equal(tCb.json().user.id, teacher.id);
      assert.equal(tCb.json().user.role, "TEACHER");
      assert.ok(tCb.json().accessToken);

      // 2. Replaying the same single-use state fails closed (403 invalid_state)
      const replay = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(tState)}`,
      });
      assert.equal(replay.statusCode, 403);
      assert.equal(replay.json().error, "invalid_state");

      // 3. Learner sign-in WITHOUT district student-data consent fails closed (403 consent_missing)
      const sStart1 = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/start?tenantId=${tenant.id}`,
      });
      nextCleverIdentity = { id: `clever-s-${suffix}`, district: `dist-${suffix}` };
      const sNoConsent = await app.inject({
        method: "GET",
        url: `/api/auth/sso/clever/callback?code=abc&state=${encodeURIComponent(sStart1.json().state)}`,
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
      const gOk = await app.inject({
        method: "GET",
        url: `/api/auth/sso/google/student/callback?code=g1&state=${encodeURIComponent(gStart1.json().state)}`,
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
      });
      assert.equal(gRefuse.statusCode, 403);
      assert.equal(gRefuse.json().error, "account_not_rostered");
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

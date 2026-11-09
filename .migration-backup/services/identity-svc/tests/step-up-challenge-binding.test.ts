/**
 * Step-up challenge one-time semantics + truthful token claims (red-team
 * round 7).
 *
 * - A step-up challenge carries a jti and yields AT MOST one step-up
 *   token: two concurrent TOTP verifies of the same challenge+code produce
 *   exactly one token; a sequential replay refuses; a fresh challenge with
 *   a later TOTP timestep succeeds (one accept per RFC-6238 timestep).
 * - Email OTP rows are BOUND to their challenge (purpose embeds the
 *   challenge jti) — a code issued for one challenge never satisfies
 *   another.
 * - The issued StepUpJWT tells the truth: factor is the factor that
 *   ACTUALLY completed (recovery on the fallback path), and amr never
 *   claims "pwd" (["otp","mfa"] for TOTP/email, ["mfa"] for recovery).
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42bind";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes, mintAccessToken } = await import("../src/routes/auth.js");
  const { registerStepUpRoutes } = await import("../src/routes/step-up.js");
  const { configureStepUpReplayStore } = await import("../src/services/step-up.js");
  const db = createDb(process.env.DATABASE_URL!);
  configureStepUpReplayStore(db);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerStepUpRoutes(app);
  await app.ready();
  return { app, db, mintAccessToken };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedTotpUser(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("challenge-binding-test");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Challenge Binding ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `challenge-binding-${stamp()}@example.test`,
      name: "Challenge Binding Tester",
      role: "DISTRICT_ADMIN",
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      mfaEnabled: true,
      mfaMethod: "totp",
      totpSecretEncrypted: encryptSecret(base32Secret),
    } as any)
    .returning();
  return { tenant, user, base32Secret };
}

async function totpCode(base32Secret: string, timestamp?: number): Promise<string> {
  const { Secret, TOTP } = await import("otpauth");
  const totp = new TOTP({
    issuer: process.env.TOTP_ISSUER || "AIVO Learning",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(base32Secret),
  });
  return totp.generate(timestamp ? { timestamp } : undefined);
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, mfaCodes, mfaRecoveryCodes, consumedStepUpJtis } = await import(
    "@aivo/db"
  );
  const { inArray } = await import("drizzle-orm");
  await db.delete(consumedStepUpJtis).where(inArray(consumedStepUpJtis.userId, userIds));
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(mfaRecoveryCodes).where(inArray(mfaRecoveryCodes.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

async function initiateTotp(app: any, token: string, scope = "user:delete") {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/step-up/initiate",
    headers: { authorization: `Bearer ${token}` },
    payload: { scope, factor: "totp" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.factor, "totp");
  return body.challengeToken as string;
}

test(
  "step-up TOTP: one challenge + one code yield exactly one stepUpToken; replays refuse; a later timestep succeeds",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    try {
      // Round 9: the bearer carries the stable login-session id the
      // challenge binds to.
      const bearer = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      const [a, b] = await Promise.all([
        app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${bearer}` },
          payload: { challengeToken, totpCode: code },
        }),
        app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${bearer}` },
          payload: { challengeToken, totpCode: code },
        }),
      ]);
      const bodies = [a, b].map((r) => ({ status: r.statusCode, json: r.json() as any }));
      const winners = bodies.filter((r) => r.status === 200 && r.json.stepUpToken);
      assert.equal(winners.length, 1, `exactly one stepUpToken: ${a.body} | ${b.body}`);
      assert.equal(bodies.filter((r) => r.status !== 200).length, 1, "exactly one refusal");

      // Truthful claims: TOTP completion says totp, never "pwd".
      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT(winners[0].json.stepUpToken, { tokenUse: "exchange" })) as any;
      assert.equal(claims.factor, "totp");
      assert.deepEqual(claims.amr, ["otp", "mfa"]);
      assert.equal(claims.acr, "aal2");

      // Sequential replay of the SAME challenge refuses, even with a
      // fresh code.
      const nextCode = await totpCode(base32Secret, Date.now() + 30_000);
      const replay = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken, totpCode: nextCode },
      });
      assert.equal(replay.statusCode, 400, replay.body);

      // A FRESH challenge with the SAME consumed code refuses (one accept
      // per timestep) …
      const challenge2 = await initiateTotp(app, bearer);
      const sameStep = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken: challenge2, totpCode: code },
      });
      assert.equal(sameStep.statusCode, 400, sameStep.body);

      // … and a fresh challenge with the LATER timestep's code succeeds.
      const challenge3 = await initiateTotp(app, bearer);
      const fresh = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken: challenge3, totpCode: nextCode },
      });
      assert.equal(fresh.statusCode, 200, fresh.body);
      assert.ok((fresh.json() as any).stepUpToken);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "step-up recovery fallback: the token says recovery (never the challenge's nominal factor) and amr never claims pwd",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db);
    try {
      const { regenerateRecoveryCodes } = await import("../src/services/mfa-recovery.js");
      const codes = await regenerateRecoveryCodes(db, user.id);
      const bearer = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, bearer);

      const res = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken, recoveryCode: codes[0] },
      });
      assert.equal(res.statusCode, 200, res.body);
      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT((res.json() as any).stepUpToken, { tokenUse: "exchange" })) as any;
      assert.equal(claims.factor, "recovery", "token names the factor that actually completed");
      assert.deepEqual(claims.amr, ["mfa"], "no pwd, no otp — only what was proven");
      assert.equal(claims.acr, "aal2");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "step-up email OTP: the code row is bound to its exact challenge — another challenge's verify never accepts it; token claims are truthful",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db);
    const { mfaCodes } = await import("@aivo/db");
    const { hashOtpCode, verifyJWT } = await import("@aivo/security");
    try {
      // Issue two email challenges via the service (the route's comms send
      // is unreachable in tests); insert the OTP row BOUND to challenge A.
      const { issueStepUpChallenge } = await import("../src/services/step-up.js");
      const ctx = { sub: user.id, tenantId: tenant.id, role: user.role, email: user.email };
      // Round 9: challenges bind to the bearer's stable sid.
      const sid = crypto.randomUUID();
      const bearer0 = await mintAccessToken(db, user, "15m", { sid });
      const a = await issueStepUpChallenge(ctx as any, "user:delete", "email", sid);
      const b = await issueStepUpChallenge(ctx as any, "user:delete", "email", sid);
      await db.insert(mfaCodes).values({
        userId: user.id,
        codeHash: hashOtpCode("445566"),
        purpose: `su:${a.jti.slice(0, 16)}`,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      } as any);
      const bearer = bearer0;

      // Challenge B's verify never accepts A's code (bound purpose).
      const cross = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken: b.challengeToken, emailCode: "445566" },
      });
      assert.equal(cross.statusCode, 400, cross.body);

      // Challenge A's own verify accepts it, once.
      const ok = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify",
        headers: { authorization: `Bearer ${bearer}` },
        payload: { challengeToken: a.challengeToken, emailCode: "445566" },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      const claims = (await verifyJWT((ok.json() as any).stepUpToken, { tokenUse: "exchange" })) as any;
      assert.equal(claims.factor, "email");
      assert.deepEqual(claims.amr, ["otp", "mfa"]);
      assert.equal(claims.acr, "aal2");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

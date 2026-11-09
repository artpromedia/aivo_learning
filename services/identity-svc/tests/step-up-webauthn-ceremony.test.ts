/**
 * Step-up WebAuthn ceremony isolation + one-time semantics (red-team
 * round 6, adversarial-review closure).
 *
 * Before this round the step-up initiate door signed its ceremony tokens
 * with purpose "login", so a step-up ceremony — a possession proof for ONE
 * scoped action — could be redeemed at the public LOGIN verify door for a
 * FULL session, and the step-up door itself neither consumed the ceremony
 * jti nor guarded its counter update. Now:
 *   - step-up ceremonies carry purpose "webauthn-step-up": the login door
 *     refuses them and the step-up door refuses login-purpose ceremonies;
 *   - the step-up door durably consumes the ceremony jti after the
 *     signature verifies — a replay of the same assertion (same or new
 *     step-up challenge) never issues a second step-up token;
 *   - the counter update is the same CAS as the login mint boundary.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42ceremony";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

const RP_ID = "localhost";
const ORIGIN = "https://admin.test";

function coseFromEcJwk(jwk: { x?: string; y?: string }): Buffer {
  const x = Buffer.from(jwk.x!, "base64url");
  const y = Buffer.from(jwk.y!, "base64url");
  return Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
    x,
    Buffer.from([0x22, 0x58, 0x20]),
    y,
  ]);
}

function makeSoftwareAuthenticator() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" }) as { x?: string; y?: string };
  const credentialId = crypto.randomBytes(32).toString("base64url");
  const cosePublicKey = coseFromEcJwk(jwk).toString("base64");
  function signAssertion(challengeB64url: string, counter: number) {
    const clientDataJSON = Buffer.from(
      JSON.stringify({
        type: "webauthn.get",
        challenge: challengeB64url,
        origin: ORIGIN,
        crossOrigin: false,
      }),
    );
    const rpIdHash = crypto.createHash("sha256").update(RP_ID).digest();
    const flags = Buffer.from([0x01]);
    const counterBuf = Buffer.alloc(4);
    counterBuf.writeUInt32BE(counter);
    const authenticatorData = Buffer.concat([rpIdHash, flags, counterBuf]);
    const clientDataHash = crypto.createHash("sha256").update(clientDataJSON).digest();
    const signature = crypto
      .createSign("SHA256")
      .update(Buffer.concat([authenticatorData, clientDataHash]))
      .sign(privateKey);
    return {
      id: credentialId,
      rawId: credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: clientDataJSON.toString("base64url"),
        authenticatorData: authenticatorData.toString("base64url"),
        signature: signature.toString("base64url"),
      },
    };
  }
  return { credentialId, cosePublicKey, signAssertion };
}

async function withWebauthnEnv(fn: () => Promise<void>): Promise<void> {
  const priorRp = process.env.WEBAUTHN_RP_ID;
  const priorOrigins = process.env.WEBAUTHN_ORIGINS;
  try {
    process.env.WEBAUTHN_RP_ID = RP_ID;
    process.env.WEBAUTHN_ORIGINS = ORIGIN;
    await fn();
  } finally {
    if (priorRp === undefined) delete process.env.WEBAUTHN_RP_ID;
    else process.env.WEBAUTHN_RP_ID = priorRp;
    if (priorOrigins === undefined) delete process.env.WEBAUTHN_ORIGINS;
    else process.env.WEBAUTHN_ORIGINS = priorOrigins;
  }
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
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
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedUserWithPasskey(db: any, role = "DISTRICT_ADMIN") {
  const { tenants, users, webauthnCredentials } = await import("@aivo/db");
  const authenticator = makeSoftwareAuthenticator();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `StepUp Ceremony ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `stepup-ceremony-${stamp()}@example.test`,
      name: "StepUp Ceremony Tester",
      role,
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      mfaEnabled: true,
      mfaMethod: "webauthn",
    } as any)
    .returning();
  await db.insert(webauthnCredentials).values({
    userId: user.id,
    credentialId: authenticator.credentialId,
    publicKey: authenticator.cosePublicKey,
    counter: 0,
  } as any);
  return { tenant, user, authenticator };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, adminSessions, webauthnCredentials, consumedStepUpJtis } =
    await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(consumedStepUpJtis).where(inArray(consumedStepUpJtis.userId, userIds));
  await db.delete(webauthnCredentials).where(inArray(webauthnCredentials.userId, userIds));
  await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

async function bearerFor(db: any, user: any): Promise<string> {
  const { mintAccessToken } = await import("../src/routes/auth.js");
  // Round 9: bearers carry the stable login-session id challenges bind to.
  return mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
}

async function initiateStepUp(app: any, token: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/step-up/initiate",
    headers: { authorization: `Bearer ${token}` },
    payload: { scope: "user:delete", factor: "webauthn" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.factor, "webauthn");
  assert.ok(body.webauthn?.options?.challenge);
  assert.ok(body.webauthn?.webauthnChallengeToken);
  return body as {
    challengeToken: string;
    webauthn: { options: any; webauthnChallengeToken: string };
  };
}

test(
  "cross-door isolation: a step-up ceremony never mints at the login door, and vice versa",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, authenticator } = await seedUserWithPasskey(db);
    try {
      await withWebauthnEnv(async () => {
        const token = await bearerFor(db, user);
        const init = await initiateStepUp(app, token);
        const assertion = authenticator.signAssertion(init.webauthn.options.challenge, 0);

        // The step-up ceremony token is purpose webauthn-step-up: the
        // PUBLIC login verify door must refuse it outright.
        const loginDoor = await app.inject({
          method: "POST",
          url: "/api/auth/mfa/webauthn/login/verify",
          payload: {
            challengeToken: init.webauthn.webauthnChallengeToken,
            response: assertion,
          },
        });
        assert.equal(loginDoor.statusCode, 400, loginDoor.body);
        assert.equal((loginDoor.json() as any).error, "Challenge expired or invalid");
        const { sessions } = await import("@aivo/db");
        const { eq } = await import("drizzle-orm");
        const minted = await db.select().from(sessions).where(eq(sessions.userId, user.id));
        assert.equal(minted.length, 0, "no session minted from a step-up ceremony");

        // And a LOGIN-purpose ceremony token never completes a step-up.
        const { signWebauthnChallenge } = await import("../src/services/mfa-webauthn.js");
        const loginCeremony = await signWebauthnChallenge({
          userId: user.id,
          challenge: init.webauthn.options.challenge,
          purpose: "login",
        });
        const stepUpDoor = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${token}` },
          payload: {
            challengeToken: init.challengeToken,
            webauthnResponse: assertion,
            webauthnChallengeToken: loginCeremony,
          },
        });
        assert.equal(stepUpDoor.statusCode, 400, stepUpDoor.body);
        assert.equal((stepUpDoor.json() as any).error, "WebAuthn challenge expired");
      });
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "step-up ceremony is one-time: concurrent duplicates yield exactly one step-up token, and a replayed ceremony under a fresh challenge refuses",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, authenticator } = await seedUserWithPasskey(db);
    try {
      await withWebauthnEnv(async () => {
        const token = await bearerFor(db, user);
        const init = await initiateStepUp(app, token);
        // Counter stays 0 — the CAS cannot arbitrate, the jti must.
        const assertion = authenticator.signAssertion(init.webauthn.options.challenge, 0);
        const verifyPayload = {
          challengeToken: init.challengeToken,
          webauthnResponse: assertion,
          webauthnChallengeToken: init.webauthn.webauthnChallengeToken,
        };

        const [a, b] = await Promise.all([
          app.inject({
            method: "POST",
            url: "/api/auth/step-up/verify",
            headers: { authorization: `Bearer ${token}` },
            payload: verifyPayload,
          }),
          app.inject({
            method: "POST",
            url: "/api/auth/step-up/verify",
            headers: { authorization: `Bearer ${token}` },
            payload: verifyPayload,
          }),
        ]);
        const bodies = [a, b].map((r) => ({ status: r.statusCode, json: r.json() as any }));
        const winners = bodies.filter((r) => r.status === 200 && r.json.stepUpToken);
        const losers = bodies.filter((r) => r.status !== 200);
        assert.equal(winners.length, 1, `exactly one step-up token: ${a.body} | ${b.body}`);
        assert.equal(losers.length, 1, "exactly one refusal");

        // Truthful claims (round 7): passkey completion says webauthn and
        // never claims "pwd".
        const { verifyJWT } = await import("@aivo/security");
        const claims = (await verifyJWT(winners[0].json.stepUpToken, { tokenUse: "exchange" })) as any;
        assert.equal(claims.factor, "webauthn");
        // pop, not hwk: attestationType "none" proves possession of a key,
        // not hardware protection (round 8).
        assert.deepEqual(claims.amr, ["pop", "mfa"]);
        assert.equal(claims.acr, "aal2");

        // Same signed assertion under a FRESH step-up challenge: the
        // ceremony jti is already consumed, so it refuses too.
        const init2 = await initiateStepUp(app, token);
        void init2;
        const replay = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${token}` },
          payload: {
            challengeToken: init2.challengeToken,
            webauthnResponse: assertion,
            webauthnChallengeToken: init.webauthn.webauthnChallengeToken,
          },
        });
        assert.equal(replay.statusCode, 400, replay.body);
      });
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "scope substitution refuses: an assertion obtained for scope A never yields a token for scope B, and consumes nothing",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, authenticator } = await seedUserWithPasskey(db);
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      await withWebauthnEnv(async () => {
        const token = await bearerFor(db, user);
        // Two step-up requests: A (lower-risk) and B (destructive).
        const initA = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/initiate",
          headers: { authorization: `Bearer ${token}` },
          payload: { scope: "data:export", factor: "webauthn" },
        });
        assert.equal(initA.statusCode, 200, initA.body);
        const A = initA.json() as any;
        const initB = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/initiate",
          headers: { authorization: `Bearer ${token}` },
          payload: { scope: "tenant:delete", factor: "webauthn" },
        });
        assert.equal(initB.statusCode, 200, initB.body);
        const B = initB.json() as any;

        // The user's gesture happens for A only.
        const assertionA = authenticator.signAssertion(A.webauthn.options.challenge, 0);

        // Attacker pairs A's ceremony/assertion with B's scope challenge.
        const substituted = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${token}` },
          payload: {
            challengeToken: B.challengeToken,
            webauthnResponse: assertionA,
            webauthnChallengeToken: A.webauthn.webauthnChallengeToken,
          },
        });
        assert.equal(substituted.statusCode, 400, substituted.body);
        assert.match(
          (substituted.json() as any).error,
          /does not belong to this step-up request/,
        );
        assert.ok(!(substituted.json() as any).stepUpToken, "no step-up token for scope B");
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(cred.counter), 0, "no counter update on the mismatch");

        // Nothing was consumed before the mismatch was detected: A's own
        // proper completion still succeeds for A's scope.
        const proper = await app.inject({
          method: "POST",
          url: "/api/auth/step-up/verify",
          headers: { authorization: `Bearer ${token}` },
          payload: {
            challengeToken: A.challengeToken,
            webauthnResponse: assertionA,
            webauthnChallengeToken: A.webauthn.webauthnChallengeToken,
          },
        });
        assert.equal(proper.statusCode, 200, proper.body);
        const { verifyJWT } = await import("@aivo/security");
        const claims = (await verifyJWT((proper.json() as any).stepUpToken, { tokenUse: "exchange" })) as any;
        assert.equal(claims.scope, "data:export", "the token carries A's scope, never B's");
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

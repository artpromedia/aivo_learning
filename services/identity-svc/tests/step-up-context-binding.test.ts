/**
 * Step-up bound to the EXACT authorization context (red-team round 8).
 *
 * The step-up challenge and token are bound to the database-derived
 * tenant/role context AND to the sha256 of the exact bearer session:
 *   - a proof initiated under tenant A's bearer never completes under
 *     tenant B's bearer;
 *   - a role switch (same surface) between initiate and verify refuses;
 *   - a membership revoked after issuance refuses;
 *   - an account deactivated after factor verification refuses;
 *   - every context refusal happens BEFORE any factor/challenge
 *     consumption — the same proof completes once the context is restored.
 * One TOTP code is also global across flows: a code that minted a LOGIN
 * session never satisfies a step-up in the same timestep, and vice versa.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42ctx";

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

async function seedTotpUser(db: any, role = "PLATFORM_ADMIN") {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("context-binding-test");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Context Binding ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `context-binding-${stamp()}@example.test`,
      name: "Context Binding Tester",
      role,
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
  const {
    users,
    tenants,
    sessions,
    adminSessions,
    mfaCodes,
    mfaRecoveryCodes,
    consumedStepUpJtis,
    tenantMemberships,
  } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(consumedStepUpJtis).where(inArray(consumedStepUpJtis.userId, userIds));
  await db.delete(tenantMemberships).where(inArray(tenantMemberships.userId, userIds));
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(mfaRecoveryCodes).where(inArray(mfaRecoveryCodes.userId, userIds));
  await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

async function initiateTotp(app: any, bearer: string, scope = "user:delete") {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/step-up/initiate",
    headers: { authorization: `Bearer ${bearer}` },
    payload: { scope, factor: "totp" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json() as any).challengeToken as string;
}

async function verifyTotp(app: any, bearer: string, challengeToken: string, code: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/step-up/verify",
    headers: { authorization: `Bearer ${bearer}` },
    payload: { challengeToken, totpCode: code },
  });
}

test(
  "a proof initiated under one bearer/tenant never completes under another; the untouched proof then completes properly",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    const other = await seedTotpUser(db, "PLATFORM_ADMIN");
    const { tenantMemberships } = await import("@aivo/db");
    try {
      const bearerA = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      // An ACTIVE membership in tenant B so the tenant-B bearer itself is
      // a legitimate context — only the binding must refuse.
      await db.insert(tenantMemberships).values({
        userId: user.id,
        tenantId: other.tenant.id,
        role: "PLATFORM_ADMIN",
        status: "active",
      } as any);
      const bearerB = await mintAccessToken(db, {
        ...user,
        tenantId: other.tenant.id,
      }, "15m", { sid: crypto.randomUUID() });

      const challengeToken = await initiateTotp(app, bearerA);
      const code = await totpCode(base32Secret);

      // Tenant B bearer presents tenant A's proof → refused (session
      // binding + tenant context), nothing consumed.
      const cross = await verifyTotp(app, bearerB, challengeToken, code);
      assert.equal(cross.statusCode, 403, cross.body);

      // The SAME proof still completes under the initiating bearer.
      const proper = await verifyTotp(app, bearerA, challengeToken, code);
      assert.equal(proper.statusCode, 200, proper.body);
      assert.ok((proper.json() as any).stepUpToken);
    } finally {
      await cleanup(db, [user.id, other.user.id], [tenant.id, other.tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a role switch within the same surface between initiate and verify refuses without consuming; restore completes",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    // PLATFORM_ADMIN → SUPPORT: both platform-surface roles.
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const bearer = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      await db.update(users).set({ role: "SUPPORT" }).where(eq(users.id, user.id));
      const switched = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(switched.statusCode, 403, switched.body);
      assert.match((switched.json() as any).error, /context changed/i);

      // Context refusal consumed nothing: restored role, SAME challenge
      // and SAME code complete.
      await db.update(users).set({ role: "PLATFORM_ADMIN" }).where(eq(users.id, user.id));
      const proper = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(proper.statusCode, 200, proper.body);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a membership revoked after challenge issuance refuses the switched-tenant proof",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const other = await seedTotpUser(db, "PLATFORM_ADMIN");
    const { tenantMemberships } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    try {
      await db.insert(tenantMemberships).values({
        userId: user.id,
        tenantId: other.tenant.id,
        role: "PLATFORM_ADMIN",
        status: "active",
      } as any);
      const switchedBearer = await mintAccessToken(db, { ...user, tenantId: other.tenant.id }, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, switchedBearer);
      const code = await totpCode(base32Secret);

      await db
        .update(tenantMemberships)
        .set({ status: "revoked" })
        .where(
          and(
            eq(tenantMemberships.userId, user.id),
            eq(tenantMemberships.tenantId, other.tenant.id),
          ),
        );
      const revoked = await verifyTotp(app, switchedBearer, challengeToken, code);
      assert.equal(revoked.statusCode, 403, revoked.body);
      assert.match((revoked.json() as any).error, /context changed/i);
    } finally {
      await cleanup(db, [user.id, other.user.id], [tenant.id, other.tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "an account deactivated after factor verification refuses with zero consumption; reactivation completes the same proof",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const { users, consumedStepUpJtis } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const bearer = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
      const refused = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(refused.statusCode, 403, refused.body);
      assert.ok(!(refused.json() as any).stepUpToken, "no step-up token");
      const ledger = await db
        .select()
        .from(consumedStepUpJtis)
        .where(eq(consumedStepUpJtis.userId, user.id));
      assert.equal(ledger.length, 0, "no challenge/timestep/ceremony consumption on refusal");

      await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      const proper = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(proper.statusCode, 200, proper.body);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "one TOTP code is global across flows: a code that minted a login session never satisfies a step-up, and vice versa",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    try {
      // Direction 1: LOGIN consumes the code → the SAME code refuses at
      // step-up in the same timestep.
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": "aivo-internal-dev-key" },
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;
      const code = await totpCode(base32Secret);
      const minted = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": "aivo-internal-dev-key" },
        payload: { mfaToken, code },
      });
      assert.equal(minted.statusCode, 200, minted.body);

      const bearer = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const challengeToken = await initiateTotp(app, bearer);
      const crossFlow = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(crossFlow.statusCode, 400, crossFlow.body);

      // Direction 2: a step-up consumes the NEXT timestep's code → the
      // same code then refuses at login.
      const nextCode = await totpCode(base32Secret, Date.now() + 30_000);
      const challenge2 = await initiateTotp(app, bearer);
      const stepUpOk = await verifyTotp(app, bearer, challenge2, nextCode);
      assert.equal(stepUpOk.statusCode, 200, stepUpOk.body);

      const login2 = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": "aivo-internal-dev-key" },
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken: mfaToken2 } = login2.json() as any;
      const loginReplay = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": "aivo-internal-dev-key" },
        payload: { mfaToken: mfaToken2, code: nextCode },
      });
      assert.equal(loginReplay.statusCode, 400, loginReplay.body);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

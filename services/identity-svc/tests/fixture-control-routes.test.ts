/**
 * Staging fixture-control routes (test-helpers.ts):
 *
 *   POST /api/__test__/mint-invite    — mint a district_admin_invites row the
 *                                       public preview + accept flow honors
 *   POST /api/__test__/seed-account   — idempotent CAREGIVER/THERAPIST/TEACHER
 *                                       seed (optionally with a verified address)
 *
 * These sit behind a STRICTER guard than the other __test__ helpers: on top
 * of IDENTITY_TEST_MODE=1 they require FIXTURE_AUTH_TOKEN to be configured
 * and every request to present it in the x-fixture-auth header; a missing or
 * wrong header answers 404 {error:"Not found"} — indistinguishable from the
 * routes not being registered. See src/lib/fixture-auth.ts.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const FIXTURE_TOKEN = "fixture-secret-for-tests";
const HEADER = "x-fixture-auth";
const FIXTURE_TENANT_NAME = "E2E Fixture District";

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function randomEmail(prefix: string): string {
  return `${prefix}+${crypto.randomBytes(5).toString("hex")}@example.com`;
}

/** Clear the durable per-IP buckets so preview assertions are exact. */
async function resetRateLimits(db: any): Promise<void> {
  const { resetInviteRateLimitsForTest } = await import("../src/lib/invite-rate-limit");
  await resetInviteRateLimitsForTest(db);
}

/**
 * Boot an app with the auth routes (invite preview + login) and the __test__
 * helper routes, under controlled fixture env. Pass fixtureToken: undefined
 * to boot with FIXTURE_AUTH_TOKEN unset (routes must stay dark).
 */
async function bootstrap(opts: { fixtureToken?: string } = { fixtureToken: FIXTURE_TOKEN }) {
  const prevMode = process.env.IDENTITY_TEST_MODE;
  const prevToken = process.env.FIXTURE_AUTH_TOKEN;
  process.env.IDENTITY_TEST_MODE = "1";
  if (opts.fixtureToken === undefined) delete process.env.FIXTURE_AUTH_TOKEN;
  else process.env.FIXTURE_AUTH_TOKEN = opts.fixtureToken;

  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();

  const restoreEnv = () => {
    if (prevMode === undefined) delete process.env.IDENTITY_TEST_MODE;
    else process.env.IDENTITY_TEST_MODE = prevMode;
    if (prevToken === undefined) delete process.env.FIXTURE_AUTH_TOKEN;
    else process.env.FIXTURE_AUTH_TOKEN = prevToken;
  };
  return { app, db, restoreEnv };
}

async function teardown(app: any, db: any, restoreEnv: () => void) {
  const { closeDb } = await import("@aivo/db");
  restoreEnv();
  await app.close();
  await closeDb(db);
}

/**
 * Remove mutable rows the fixture routes created. Users and the deterministic
 * fixture tenant are retained (the append-only audit ledger convention the
 * other invite tests follow); every test uses a unique random email so
 * retained rows cannot collide.
 */
async function cleanupFixtureRows(db: any, emails: string[]) {
  const { users, tenants, districtAdminInvites, sessions, passwordHistory } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.name, FIXTURE_TENANT_NAME))
    .limit(1);
  if (tenant) {
    await db
      .delete(districtAdminInvites)
      .where(eq(districtAdminInvites.tenantId, tenant.id));
  }
  for (const email of emails) {
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u) continue;
    await db.delete(passwordHistory).where(eq(passwordHistory.userId, u.id));
    await db.delete(sessions).where(eq(sessions.userId, u.id));
  }
}

function mint(app: any, payload: any, headers: Record<string, string> = { [HEADER]: FIXTURE_TOKEN }) {
  return app.inject({ method: "POST", url: "/api/__test__/mint-invite", payload, headers });
}

function seedAccount(
  app: any,
  payload: any,
  headers: Record<string, string> = { [HEADER]: FIXTURE_TOKEN },
) {
  return app.inject({ method: "POST", url: "/api/__test__/seed-account", payload, headers });
}

function seedClerkCohort(
  app: any,
  payload: any,
  headers: Record<string, string> = { [HEADER]: FIXTURE_TOKEN },
) {
  return app.inject({ method: "POST", url: "/api/__test__/clerk-cohort", payload, headers });
}

// ---------------------------------------------------------------------------
// mint-invite
// ---------------------------------------------------------------------------

test(
  "mint-invite: mints an identity invite the preview endpoint accepts; default TTL 30m in the row",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("mint-invitee");
    try {
      await resetRateLimits(db);
      const before = Date.now();
      const res = await mint(app, { email });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.ok(typeof body.token === "string" && body.token.length >= 16);
      assert.equal(body.kind, "identity");
      assert.ok(typeof body.publicRef === "string" && body.publicRef.length > 0);
      assert.ok(body.expiresAt);

      // The row is exactly what the district staff-invite flow writes: hashed
      // token (never the raw one), open lifecycle, TTL honored (default 30m).
      const { districtAdminInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [row] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, body.publicRef))
        .limit(1);
      assert.ok(row, "invite row exists");
      assert.equal(row.tokenHash, hashToken(body.token));
      assert.notEqual(row.tokenHash, body.token, "raw token is never stored");
      assert.equal(row.email, email.toLowerCase());
      assert.equal(row.acceptedAt, null);
      assert.equal(row.revokedAt, null);
      const ttlMs = new Date(row.expiresAt).getTime() - before;
      assert.ok(
        ttlMs > 29 * 60 * 1000 && ttlMs <= 31 * 60 * 1000,
        `default TTL ~30m, got ${Math.round(ttlMs / 1000)}s`,
      );

      // DDR-0001 preview accepts the fresh token.
      const preview = await app.inject({ method: "GET", url: `/api/auth/invite/${body.token}` });
      assert.equal(preview.statusCode, 200, preview.body);
      const previewBody = preview.json() as any;
      assert.equal(previewBody.invite.email, email.toLowerCase());
      assert.equal(previewBody.invite.districtName, FIXTURE_TENANT_NAME);
    } finally {
      await cleanupFixtureRows(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test("mint-invite: a custom ttlMinutes is honored in the row", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("mint-ttl");
  try {
    const before = Date.now();
    const res = await mint(app, { email, ttlMinutes: 10 });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    const { districtAdminInvites } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.id, body.publicRef))
      .limit(1);
    const ttlMs = new Date(row.expiresAt).getTime() - before;
    assert.ok(
      ttlMs > 9 * 60 * 1000 && ttlMs <= 11 * 60 * 1000,
      `TTL ~10m, got ${Math.round(ttlMs / 1000)}s`,
    );
  } finally {
    await cleanupFixtureRows(db, [email]);
    await teardown(app, db, restoreEnv);
  }
});

test("mint-invite: ttlMinutes above the 60-minute cap is clamped", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("mint-clamp");
  try {
    const before = Date.now();
    const res = await mint(app, { email, ttlMinutes: 240 });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    const { districtAdminInvites } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.id, body.publicRef))
      .limit(1);
    const ttlMs = new Date(row.expiresAt).getTime() - before;
    assert.ok(
      ttlMs > 59 * 60 * 1000 && ttlMs <= 61 * 60 * 1000,
      `TTL clamped to ~60m, got ${Math.round(ttlMs / 1000)}s`,
    );
  } finally {
    await cleanupFixtureRows(db, [email]);
    await teardown(app, db, restoreEnv);
  }
});

test("mint-invite: invalid email or ttlMinutes → 400", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  try {
    for (const payload of [
      {},
      { email: "not-an-email" },
      { email: "still@nodot" },
      { email: randomEmail("bad-ttl"), ttlMinutes: -5 },
      { email: randomEmail("bad-ttl"), ttlMinutes: 0 },
      { email: randomEmail("bad-ttl"), ttlMinutes: "abc" },
      { email: randomEmail("bad-ttl"), ttlMinutes: Number.NaN },
    ]) {
      const res = await mint(app, payload);
      assert.equal(res.statusCode, 400, `payload ${JSON.stringify(payload)} → ${res.body}`);
    }
  } finally {
    await teardown(app, db, restoreEnv);
  }
});

// ---------------------------------------------------------------------------
// seed-account
// ---------------------------------------------------------------------------

test(
  "seed-account: creates (201) → idempotent re-seed (200, same userId) → role mismatch (409)",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("caregiver");
    try {
      const first = await seedAccount(app, {
        email,
        password: "Str0ng-Passw0rd!42xz",
        role: "CAREGIVER",
      });
      assert.equal(first.statusCode, 201, first.body);
      const firstBody = first.json() as any;
      assert.equal(firstBody.created, true);
      assert.ok(firstBody.userId);

      // Same role again (new password): 200, created:false, same account.
      const again = await seedAccount(app, {
        email,
        password: "An0ther-Passw0rd!42xz",
        role: "CAREGIVER",
      });
      assert.equal(again.statusCode, 200, again.body);
      const againBody = again.json() as any;
      assert.equal(againBody.created, false);
      assert.equal(againBody.userId, firstBody.userId);

      // The account signs in on the native email/password path with the
      // latest seeded password (identity-svc's /api/auth/login — the exchange
      // behind the web BFF's POST /api/auth/token).
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password: "An0ther-Passw0rd!42xz" },
      });
      assert.equal(login.statusCode, 200, login.body);
      const loginBody = login.json() as any;
      assert.ok(typeof loginBody.accessToken === "string" && loginBody.accessToken.length > 0);
      assert.equal(loginBody.user.role, "CAREGIVER");
      assert.equal(loginBody.user.id, firstBody.userId);

      // Same email under a different role must NOT silently repurpose it.
      const clash = await seedAccount(app, {
        email,
        password: "Str0ng-Passw0rd!42xz",
        role: "THERAPIST",
      });
      assert.equal(clash.statusCode, 409, clash.body);
    } finally {
      await cleanupFixtureRows(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "seed-account: PARENT only verifies an existing parent; it never creates one or moves its tenant (staging #1251 C4)",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const parentEmail = randomEmail("collab-invitee");
    const newEmail = randomEmail("not-a-parent-yet");
    try {
      const { users, tenants } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [family] = await db
        .insert(tenants)
        .values({ name: `E2E Family ${parentEmail}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({ email: parentEmail, name: "E2E Collab Invitee", role: "PARENT", tenantId: family.id, emailVerified: false } as any)
        .returning();

      // PARENT without verifyEmail is refused: there is nothing else it may do.
      const noVerify = await seedAccount(app, { email: parentEmail, password: "Str0ng-Passw0rd!42xz", role: "PARENT" });
      assert.equal(noVerify.statusCode, 400, noVerify.body);

      // A PARENT is never created here; registration owns that.
      const create = await seedAccount(app, { email: newEmail, password: "Str0ng-Passw0rd!42xz", role: "PARENT", verifyEmail: true });
      assert.equal(create.statusCode, 400, create.body);
      const [none] = await db.select().from(users).where(eq(users.email, newEmail)).limit(1);
      assert.equal(none, undefined);

      // An existing parent is verified in place: same id, role and family tenant.
      const verify = await seedAccount(app, { email: parentEmail, password: "Str0ng-Passw0rd!42xz", role: "PARENT", verifyEmail: true });
      assert.equal(verify.statusCode, 200, verify.body);
      assert.deepEqual(verify.json(), { userId: parent.id, created: false, emailVerified: true });
      const [after] = await db.select().from(users).where(eq(users.id, parent.id)).limit(1);
      assert.equal(after.emailVerified, true);
      assert.equal(after.role, "PARENT");
      assert.equal(after.tenantId, family.id);

      // The other direction still refuses to repurpose an account.
      const asCaregiver = await seedAccount(app, { email: parentEmail, password: "Str0ng-Passw0rd!42xz", role: "CAREGIVER", verifyEmail: true });
      assert.equal(asCaregiver.statusCode, 409, asCaregiver.body);
    } finally {
      await cleanupFixtureRows(db, [parentEmail, newEmail]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test("seed-account: THERAPIST seed signs in with role THERAPIST", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("therapist");
  try {
    const res = await seedAccount(app, {
      email,
      password: "Str0ng-Passw0rd!42xz",
      role: "THERAPIST",
      name: "E2E Therapy Fixture",
    });
    assert.equal(res.statusCode, 201, res.body);
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password: "Str0ng-Passw0rd!42xz" },
    });
    assert.equal(login.statusCode, 200, login.body);
    assert.equal((login.json() as any).user.role, "THERAPIST");
  } finally {
    await cleanupFixtureRows(db, [email]);
    await teardown(app, db, restoreEnv);
  }
});

test("seed-account: invalid body → 400", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  try {
    for (const payload of [
      {},
      { email: "not-an-email", password: "x", role: "CAREGIVER" },
      { email: randomEmail("no-pass"), role: "CAREGIVER" },
      { email: randomEmail("bad-role"), password: "x", role: "PARENT" },
      { email: randomEmail("bad-role"), password: "x", role: "DISTRICT_ADMIN" },
      { email: randomEmail("bad-verify"), password: "x", role: "TEACHER", verifyEmail: "yes" },
    ]) {
      const res = await seedAccount(app, payload);
      assert.equal(res.statusCode, 400, `payload ${JSON.stringify(payload)} → ${res.body}`);
    }
  } finally {
    await teardown(app, db, restoreEnv);
  }
});

test(
  "seed-account: TEACHER seeds signed-in, UNVERIFIED by default; verifyEmail marks the address verified and survives a plain re-seed",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("teacher");
    const password = "Str0ng-Passw0rd!42xz";
    try {
      const { users, userContactMethods } = await import("@aivo/db");
      const { and, eq } = await import("drizzle-orm");
      const stateOf = async (userId: string) => {
        const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        const contacts = await db
          .select()
          .from(userContactMethods)
          .where(and(eq(userContactMethods.userId, userId), eq(userContactMethods.type, "email")));
        return { emailVerified: u.emailVerified === true, verifiedContacts: contacts.filter((c: any) => c.verifiedAt).length };
      };

      // Default: a real TEACHER account that signs in, but whose address is
      // NOT verified — family-svc would mail it a link instead of seating it.
      const plain = await seedAccount(app, { email, password, role: "TEACHER" });
      assert.equal(plain.statusCode, 201, plain.body);
      const plainBody = plain.json() as any;
      assert.equal(plainBody.emailVerified, false);
      assert.deepEqual(await stateOf(plainBody.userId), { emailVerified: false, verifiedContacts: 0 });
      const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
      assert.equal(login.statusCode, 200, login.body);
      assert.equal((login.json() as any).user.role, "TEACHER");

      // verifyEmail on an existing same-role account upgrades it in place.
      const verified = await seedAccount(app, { email, password, role: "TEACHER", verifyEmail: true });
      assert.equal(verified.statusCode, 200, verified.body);
      const verifiedBody = verified.json() as any;
      assert.equal(verifiedBody.userId, plainBody.userId);
      assert.equal(verifiedBody.emailVerified, true);
      assert.deepEqual(await stateOf(plainBody.userId), { emailVerified: true, verifiedContacts: 1 });

      // A later re-seed that does not ask for verification never revokes it,
      // and re-verifying stays idempotent (one contact row).
      const again = await seedAccount(app, { email, password, role: "TEACHER" });
      assert.equal(again.statusCode, 200, again.body);
      assert.equal((again.json() as any).emailVerified, true);
      await seedAccount(app, { email, password, role: "TEACHER", verifyEmail: true });
      assert.deepEqual(await stateOf(plainBody.userId), { emailVerified: true, verifiedContacts: 1 });

      // Created verified in one call, and the role guard still holds.
      const freshEmail = randomEmail("teacher-fresh");
      const fresh = await seedAccount(app, { email: freshEmail, password, role: "TEACHER", verifyEmail: true });
      assert.equal(fresh.statusCode, 201, fresh.body);
      assert.deepEqual(await stateOf((fresh.json() as any).userId), { emailVerified: true, verifiedContacts: 1 });
      const clash = await seedAccount(app, { email: freshEmail, password, role: "THERAPIST", verifyEmail: true });
      assert.equal(clash.statusCode, 409, clash.body);
      await cleanupFixtureRows(db, [freshEmail]);
    } finally {
      await cleanupFixtureRows(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "clerk-cohort platform_prelink: re-seed restores platform role and district-door refusal",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("e2e-clerk-j21-platform-district");
    const password = "E2e-Platform-D00r!42";
    try {
      const first = await seedClerkCohort(app, { kind: "platform_prelink", email });
      assert.equal(first.statusCode, 200, first.body);
      const firstBody = first.json() as { userId: string; tenantId: string };

      const { users } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      await db
        .update(users)
        .set({ role: "PARENT" as any, emailVerified: false, mfaEnabled: true, deactivatedAt: new Date() } as any)
        .where(eq(users.id, firstBody.userId));

      const reseeded = await seedClerkCohort(app, {
        kind: "platform_prelink",
        email,
        password,
      });
      assert.equal(reseeded.statusCode, 200, reseeded.body);
      assert.equal((reseeded.json() as { userId: string }).userId, firstBody.userId);

      const [user] = await db.select().from(users).where(eq(users.id, firstBody.userId)).limit(1);
      assert.equal(user.role, "PLATFORM_ADMIN");
      assert.equal(user.tenantId, firstBody.tenantId);
      assert.equal(user.emailVerified, true);
      assert.equal(user.mfaEnabled, false);
      assert.equal(user.deactivatedAt, null);

      const login = await app.inject({
        method: "POST",
        url: "/api/auth/district-login",
        payload: { email, password },
      });
      assert.equal(login.statusCode, 403, login.body);
      assert.equal(login.json().error, "platform_surface_required");
    } finally {
      await cleanupFixtureRows(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

// ---------------------------------------------------------------------------
// Guard: x-fixture-auth header + FIXTURE_AUTH_TOKEN registration gate
// ---------------------------------------------------------------------------

test(
  "fixture routes: missing or wrong x-fixture-auth → 404 identical to not-registered, no side effects",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("guarded");
    try {
      for (const headers of [{}, { [HEADER]: "wrong-value" }, { [HEADER]: "" }]) {
        const mintRes = await mint(app, { email }, headers as any);
        assert.equal(mintRes.statusCode, 404, mintRes.body);
        assert.deepEqual(mintRes.json(), { error: "Not found" });
        const seedRes = await seedAccount(
          app,
          { email, password: "Str0ng-Passw0rd!42xz", role: "CAREGIVER" },
          headers as any,
        );
        assert.equal(seedRes.statusCode, 404, seedRes.body);
        assert.deepEqual(seedRes.json(), { error: "Not found" });
      }
      // Nothing was written for the rejected calls.
      const { districtAdminInvites, users } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const invites = await db
        .select({ id: districtAdminInvites.id })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.email, email.toLowerCase()));
      assert.equal(invites.length, 0);
      const seeded = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email.toLowerCase()));
      assert.equal(seeded.length, 0);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "fixture routes: absent when FIXTURE_AUTH_TOKEN is unset (other __test__ helpers unaffected)",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap({ fixtureToken: undefined });
    try {
      // Even a caller presenting some header value gets 404 — the routes were
      // never registered.
      const mintRes = await mint(app, { email: randomEmail("dark") }, { [HEADER]: "anything" });
      assert.equal(mintRes.statusCode, 404);
      const seedRes = await seedAccount(
        app,
        { email: randomEmail("dark"), password: "x", role: "CAREGIVER" },
        { [HEADER]: "anything" },
      );
      assert.equal(seedRes.statusCode, 404);
      // The pre-existing helper surface keeps its own (looser) guard.
      const health = await app.inject({ method: "GET", url: "/api/__test__/health" });
      assert.equal(health.statusCode, 200);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "fixture routes: empty-string FIXTURE_AUTH_TOKEN also keeps them dark",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap({ fixtureToken: "" });
    try {
      const mintRes = await mint(app, { email: randomEmail("dark2") }, { [HEADER]: "" });
      assert.equal(mintRes.statusCode, 404);
      const seedRes = await seedAccount(
        app,
        { email: randomEmail("dark2"), password: "x", role: "THERAPIST" },
        { [HEADER]: "" },
      );
      assert.equal(seedRes.statusCode, 404);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  },
);

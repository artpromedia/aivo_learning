/**
 * R7 — per-request access-token authority (packages/db platform-authority.ts,
 * installed by identity-svc, admin-svc and billing-svc at boot) against the
 * real identity routes and real Postgres.
 *
 * Every token shape main mints is exercised through the function its doors
 * use (mintAccessToken / buildAccessTokenClaims) or through the door itself
 * (password login, learner PIN login, workspace switch, admin SSO exchange):
 *
 *   native session (uuid sid)  accepted while the sessions row is live; refused
 *                              once it is deleted or expired, the account is
 *                              deactivated, its role changes or it moves tenant
 *   switched workspace         accepted while the membership is active with the
 *                              claimed role; refused once revoked or re-roled
 *   availableRoles             narrowed to current user_roles in the token's
 *                              tenant on the same plane; never widened
 *   Clerk session (clerk:<id>) account check only; platform roles refused
 *   learner PIN                accepted (incl. a legacy tenant-less learner
 *                              user); refused after the session is deleted
 *   session-less user token    account check; an unknown subject is refused
 *   impersonation (imp)        documented pass-through for customer roles;
 *                              platform-role imp refused
 *   service token (non-uuid)   documented pass-through for customer roles;
 *                              platform roles refused
 *   platform staff             requires a live native session (no sid, a
 *                              random sid or a Clerk sid is refused)
 *   unknown sid format         refused
 *   store unreachable          user tokens refused (fail closed); service
 *                              tokens unaffected
 *
 * End to end: a legacy DELETE /api/admin/users/:id deactivation (R1) deletes
 * the target's sessions and the target's bearer is refused on the very next
 * request; GET /api/auth/platform/session answers 200 / 401 / 403; the
 * workforce admin SSO exchange verifies the raw IdP assertion and its token
 * is backed by a revocable 'workforce-sso' sessions row; the legacy
 * /api/admin/impersonate(+/end) doors answer only the 410 retirement.
 *
 * Skips without DATABASE_URL, like the other identity-svc DB suites.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42authority";
const PIN = "4826";
const SERVICE_TOKEN = "r7-authority-service-token";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

let ctxPromise: Promise<Awaited<ReturnType<typeof bootstrap>>> | null = null;

async function bootstrap() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const security = await import("@aivo/security");
  const { registerAuthRoutes, mintAccessToken, buildAccessTokenClaims } = await import("../src/routes/auth.js");
  const { registerAdminRoutes } = await import("../src/routes/admin.js");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const { registerPlatformSessionRoute } = await import("../src/routes/platform-session.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const restore = dbm.installPlatformAuthority(db);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerAdminRoutes(app);
  await registerUserRoutes(app);
  registerPlatformSessionRoute(app);
  await app.ready();

  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `R7 Authority Home ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [otherTenant] = await db
    .insert(dbm.tenants)
    .values({ name: `R7 Authority Other ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (role: string, opts: { tenantId?: string | null } = {}) => {
    const [u] = await db
      .insert(dbm.users)
      .values({
        email: `r7-${role.toLowerCase()}-${stamp()}@example.test`,
        name: `R7 ${role}`,
        role,
        tenantId: opts.tenantId === undefined ? tenant.id : opts.tenantId,
        emailVerified: true,
        passwordHash: await argon2.hash(PASSWORD),
        passwordChangedAt: new Date(),
      } as any)
      .returning();
    return u;
  };
  const mkSession = async (userId: string, ttlMs = 3_600_000) => {
    const [s] = await db
      .insert(dbm.sessions)
      .values({
        userId,
        refreshToken: crypto.randomBytes(24).toString("hex"),
        expiresAt: new Date(Date.now() + ttlMs),
      } as any)
      .returning();
    return s.id as string;
  };
  /** A token exactly as the native doors mint it, bound to a live sessions row. */
  const nativeToken = async (u: any, overrides: Record<string, unknown> = {}) => {
    const sid = await mkSession(u.id);
    const token = await mintAccessToken(db, { ...u, ...overrides } as any, "15m", { sid, amr: ["pwd"], acr: "aal1", authTime: new Date() });
    return { sid, token };
  };
  const setUser = (id: string, patch: Record<string, unknown>) =>
    db.update(dbm.users).set(patch as any).where(orm.eq(dbm.users.id, id));
  const verify = (token: string) => security.verifyJWT<any>(token);
  const me = (token: string) =>
    app.inject({ method: "GET", url: "/api/users/me", headers: { authorization: `Bearer ${token}` } });

  return {
    app, db, dbm, orm, security, restore, tenant, otherTenant, mkUser, mkSession, nativeToken, setUser,
    verify, me, buildAccessTokenClaims,
  };
}

function ctx() {
  ctxPromise ??= bootstrap();
  return ctxPromise;
}

after(async () => {
  if (!ctxPromise) return;
  const c = await ctxPromise;
  c.restore();
  await c.app.close();
  await c.dbm.closeDb(c.db);
});

test("native session: accepted while live; refused after session delete, expiry, deactivation, role change or tenant move", { skip: SKIP }, async () => {
  const c = await ctx();
  const { dbm, orm } = c;

  const parent = await c.mkUser("PARENT");
  const live = await c.nativeToken(parent);
  assert.equal((await c.me(live.token)).statusCode, 200);
  await c.db.delete(dbm.sessions).where(orm.eq(dbm.sessions.id, live.sid));
  assert.equal((await c.me(live.token)).statusCode, 401, "deleted session: refused on the next request");
  await assert.rejects(c.verify(live.token), (e: any) => e.reason === "session_revoked");

  const expiring = await c.mkUser("PARENT");
  const exp = await c.nativeToken(expiring);
  await c.db.update(dbm.sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(orm.eq(dbm.sessions.id, exp.sid));
  await assert.rejects(c.verify(exp.token), (e: any) => e.reason === "session_revoked");

  const deact = await c.mkUser("TEACHER");
  const d = await c.nativeToken(deact);
  assert.equal((await c.me(d.token)).statusCode, 200);
  await c.setUser(deact.id, { deactivatedAt: new Date() });
  assert.equal((await c.me(d.token)).statusCode, 401);
  await assert.rejects(c.verify(d.token), (e: any) => e.reason === "account_deactivated");

  const reroled = await c.mkUser("DISTRICT_ADMIN");
  const r = await c.nativeToken(reroled);
  await c.verify(r.token);
  await c.setUser(reroled.id, { role: "TEACHER" });
  await assert.rejects(c.verify(r.token), (e: any) => e.reason === "role_changed");

  const moved = await c.mkUser("TEACHER");
  const m = await c.nativeToken(moved);
  await c.verify(m.token);
  await c.setUser(moved.id, { tenantId: c.otherTenant.id });
  await assert.rejects(c.verify(m.token), (e: any) => e.reason === "membership_revoked");
});

test("password login door: its token verifies, and a sign-out (session delete) refuses it at once", { skip: SKIP }, async () => {
  const c = await ctx();
  const teacher = await c.mkUser("TEACHER");
  const login = await c.app.inject({ method: "POST", url: "/api/auth/login", payload: { email: teacher.email, password: PASSWORD } });
  assert.equal(login.statusCode, 200, login.body);
  const token = login.json().accessToken as string;
  const claims = await c.verify(token);
  assert.match(claims.sid, /^[0-9a-f-]{36}$/);
  assert.equal((await c.me(token)).statusCode, 200);
  await c.db.delete(c.dbm.sessions).where(c.orm.eq(c.dbm.sessions.userId, teacher.id));
  assert.equal((await c.me(token)).statusCode, 401);
});

test("switched workspace: accepted while the membership is active with the claimed role; refused once revoked or re-roled", { skip: SKIP }, async () => {
  const c = await ctx();
  const { dbm, orm } = c;
  const admin = await c.mkUser("DISTRICT_ADMIN");
  const [membership] = await c.db
    .insert(dbm.tenantMemberships)
    .values({ userId: admin.id, tenantId: c.otherTenant.id, role: "DISTRICT_ADMIN", status: "active" } as any)
    .returning();
  // District admins sign in through MFA; the home token here is minted
  // exactly as that door mints it (mintAccessToken, live sessions row).
  const home = await c.nativeToken(admin);
  const sw = await c.app.inject({
    method: "POST",
    url: "/api/auth/switch-workspace",
    headers: { authorization: `Bearer ${home.token}` },
    payload: { tenantId: c.otherTenant.id },
  });
  assert.equal(sw.statusCode, 200, sw.body);
  const switched = sw.json().token as string;
  const claims = await c.verify(switched);
  assert.equal(claims.tenantId, c.otherTenant.id);
  assert.equal(claims.sid, home.sid, "the switch keeps the login sid");

  await c.db.update(dbm.tenantMemberships).set({ role: "SCHOOL_ADMIN" }).where(orm.eq(dbm.tenantMemberships.id, membership.id));
  await assert.rejects(c.verify(switched), (e: any) => e.reason === "membership_revoked");
  await c.db.update(dbm.tenantMemberships).set({ role: "DISTRICT_ADMIN" }).where(orm.eq(dbm.tenantMemberships.id, membership.id));
  await c.verify(switched);
  await c.db.update(dbm.tenantMemberships).set({ status: "revoked" }).where(orm.eq(dbm.tenantMemberships.id, membership.id));
  await assert.rejects(c.verify(switched), (e: any) => e.reason === "membership_revoked");
  // The home-tenant token of the same login is unaffected by the membership.
  await c.verify(home.token);
});

test("availableRoles: narrowed to current user_roles in the token's tenant on the same plane, never widened", { skip: SKIP }, async () => {
  const c = await ctx();
  const { dbm, orm } = c;
  const parent = await c.mkUser("PARENT");
  await c.db.insert(dbm.userRoles).values({ userId: parent.id, tenantId: c.tenant.id, role: "TEACHER" } as any);
  const { token } = await c.nativeToken(parent);
  assert.deepEqual((await c.verify(token)).availableRoles, ["PARENT", "TEACHER"]);

  // A grant made after the mint never reaches the old bearer.
  await c.db.insert(dbm.userRoles).values({ userId: parent.id, tenantId: c.tenant.id, role: "THERAPIST" } as any);
  assert.deepEqual((await c.verify(token)).availableRoles, ["PARENT", "TEACHER"]);

  // A revoked grant leaves the bearer at once.
  await c.db.delete(dbm.userRoles).where(orm.and(orm.eq(dbm.userRoles.userId, parent.id), orm.eq(dbm.userRoles.role, "TEACHER")));
  assert.deepEqual((await c.verify(token)).availableRoles, ["PARENT"]);

  // A historical staff-plane row never rides on a customer bearer.
  const signed = await c.security.signJWT({
    sub: parent.id, tenantId: c.tenant.id, role: "PARENT", token_use: "access",
    sid: await c.mkSession(parent.id), availableRoles: ["PARENT", "SUPPORT"],
  } as any);
  await c.db.insert(dbm.userRoles).values({ userId: parent.id, tenantId: c.tenant.id, role: "SUPPORT" } as any);
  assert.deepEqual((await c.verify(signed)).availableRoles, ["PARENT"]);
});

test("Clerk session tokens: account check applies without a sessions row; platform roles are refused", { skip: SKIP }, async () => {
  const c = await ctx();
  const teacher = await c.mkUser("TEACHER");
  const claims = await c.buildAccessTokenClaims(c.db, teacher as any, {
    sid: `clerk:sess_${crypto.randomBytes(6).toString("hex")}`, amr: ["clerk"], acr: "aal1", authTime: Date.now(),
  });
  const token = await c.security.signJWT(claims as any, "900s");
  assert.equal((await c.me(token)).statusCode, 200);
  await c.setUser(teacher.id, { deactivatedAt: new Date() });
  assert.equal((await c.me(token)).statusCode, 401, "a deactivated Clerk-linked account is refused at once");

  const staff = await c.mkUser("SUPPORT", { tenantId: null });
  const staffClaims = await c.buildAccessTokenClaims(c.db, { ...staff, tenantId: null } as any, { sid: "clerk:sess_staff" });
  await assert.rejects(c.verify(await c.security.signJWT(staffClaims as any)), (e: any) => e.reason === "unsupported_token_shape");
});

test("learner PIN door: accepted; refused once its session is deleted; a legacy tenant-less learner user resolves through the learner row", { skip: SKIP }, async () => {
  const c = await ctx();
  const { dbm, orm } = c;
  const { setLearnerPin } = await import("../src/services/learner-pin.js");
  const parent = await c.mkUser("PARENT");
  const [lu] = await c.db.insert(dbm.users).values({ tenantId: c.tenant.id, name: "R7 Kid", role: "LEARNER" } as any).returning();
  const [learner] = await c.db
    .insert(dbm.learners)
    .values({ tenantId: c.tenant.id, userId: lu.id, parentId: parent.id, name: "R7 Kid" } as any)
    .returning();
  await setLearnerPin(c.db, lu.id, PIN);
  const pin = await c.app.inject({ method: "POST", url: "/api/auth/pin-login", payload: { parentId: parent.id, learnerId: learner.id, pin: PIN } });
  assert.equal(pin.statusCode, 200, pin.body);
  const token = pin.json().accessToken as string;
  const claims = await c.verify(token);
  assert.equal(claims.learnerId, learner.id);

  // Legacy row shape: users.tenant_id NULL; pin login minted the learner's tenant.
  await c.setUser(lu.id, { tenantId: null });
  await c.verify(token);
  await c.db.delete(dbm.sessions).where(orm.eq(dbm.sessions.userId, lu.id));
  await assert.rejects(c.verify(token), (e: any) => e.reason === "session_revoked");

  // Web BFF stand-in for a PIN session (internal PIN verify, no identity
  // token): no sid and no learnerId claim. The legacy tenant-less learner
  // user still resolves through its learner row in the claimed tenant, and
  // only that tenant.
  const standIn = (tenantId: string) =>
    c.security.signJWT({ sub: lu.id, tenantId, role: "LEARNER", availableRoles: ["LEARNER"], token_use: "access" } as any);
  await c.verify(await standIn(c.tenant.id));
  await assert.rejects(c.verify(await standIn(c.otherTenant.id)), (e: any) => e.reason === "membership_revoked");
});

test("session-less, impersonation and service tokens are handled deliberately", { skip: SKIP }, async () => {
  const c = await ctx();
  const teacher = await c.mkUser("TEACHER");
  const sign = (p: Record<string, unknown>) => c.security.signJWT(p as any);

  // Session-less user token (legacy /api/admin/impersonate shape): account
  // check on the subject, plus the operator behind it.
  const operator = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const legacy = await sign({ sub: teacher.id, tenantId: teacher.tenantId, role: "TEACHER", impersonatedBy: operator.id });
  await c.verify(legacy);
  await assert.rejects(
    c.verify(await sign({ sub: teacher.id, tenantId: teacher.tenantId, role: "TEACHER", impersonatedBy: crypto.randomUUID() })),
    (e: any) => e.reason === "impersonator_revoked",
    "an impersonation token naming no real operator is refused",
  );
  await assert.rejects(c.verify(await sign({ sub: teacher.id, tenantId: teacher.tenantId, role: "DISTRICT_ADMIN" })), (e: any) => e.reason === "role_changed");
  await assert.rejects(c.verify(await sign({ sub: crypto.randomUUID(), tenantId: teacher.tenantId, role: "TEACHER" })), (e: any) => e.reason === "account_missing");

  // Support access / View-As: its own durable validator; customer roles pass through here.
  const imp = await sign({
    sub: teacher.id, tenantId: teacher.tenantId, role: "TEACHER", imp: true,
    imp_exp: Math.floor(Date.now() / 1000) + 600, act: crypto.randomUUID(), imp_sid: crypto.randomUUID(), sid: crypto.randomUUID(),
  });
  await c.verify(imp);
  await assert.rejects(
    c.verify(await sign({ sub: teacher.id, role: "PLATFORM_ADMIN", imp: true, imp_exp: Math.floor(Date.now() / 1000) + 600, act: "x", imp_sid: "y" })),
    (e: any) => e.reason === "unsupported_token_shape",
  );

  // Service token (integration-svc Ed-Fi export reader shape): no user session to check.
  await c.verify(await sign({ sub: "system:integration-svc:edfi-sedm-61", tenantId: c.tenant.id, role: "DISTRICT_ADMIN" }));
  await assert.rejects(c.verify(await sign({ sub: "system:ops", role: "PLATFORM_ADMIN" })), (e: any) => e.reason === "unsupported_token_shape");

  // Unknown sid formats are refused, never silently accepted.
  await assert.rejects(
    c.verify(await sign({ sub: teacher.id, tenantId: teacher.tenantId, role: "TEACHER", sid: "sso:legacy" })),
    (e: any) => e.reason === "unsupported_token_shape",
  );
});

test("platform staff: only a live native session is accepted; the platform session probe answers 200 / 401 / 403", { skip: SKIP }, async () => {
  const c = await ctx();
  const op = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const probe = (token?: string) =>
    c.app.inject({ method: "GET", url: "/api/auth/platform/session", headers: token ? { authorization: `Bearer ${token}` } : {} });

  const live = await c.nativeToken(op);
  const ok = await probe(live.token);
  assert.equal(ok.statusCode, 200, ok.body);
  assert.deepEqual(ok.json(), { active: true });
  assert.equal(ok.headers["cache-control"], "no-store");

  const sign = (p: Record<string, unknown>) => c.security.signJWT(p as any);
  assert.equal((await probe(await sign({ sub: op.id, role: "PLATFORM_ADMIN", token_use: "access" }))).statusCode, 401, "no sid");
  assert.equal((await probe(await sign({ sub: op.id, role: "PLATFORM_ADMIN", sid: crypto.randomUUID() }))).statusCode, 401, "sid with no row");
  assert.equal((await probe(await sign({ sub: op.id, role: "PLATFORM_ADMIN", sid: live.sid, tenantId: c.tenant.id }))).statusCode, 401, "tenant claim mismatch");
  assert.equal((await probe()).statusCode, 401);

  const customer = await c.mkUser("PARENT");
  const customerProbe = await probe((await c.nativeToken(customer)).token);
  assert.equal(customerProbe.statusCode, 403);
  assert.deepEqual(customerProbe.json(), { error: "platform_role_required" });

  await c.db.delete(c.dbm.sessions).where(c.orm.eq(c.dbm.sessions.id, live.sid));
  const revoked = await probe(live.token);
  assert.equal(revoked.statusCode, 401);
  assert.deepEqual(revoked.json(), { error: "session_revoked" });
});

test("end to end (R1): a legacy DELETE /api/admin/users/:id refuses the target's bearer on its very next request", { skip: SKIP }, async () => {
  const c = await ctx();
  const op = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const opToken = (await c.nativeToken(op)).token;
  const teacher = await c.mkUser("TEACHER");
  const { token } = await c.nativeToken(teacher);
  assert.equal((await c.me(token)).statusCode, 200);

  const del = await c.app.inject({ method: "DELETE", url: `/api/admin/users/${teacher.id}`, headers: { authorization: `Bearer ${opToken}` } });
  assert.equal(del.statusCode, 200, del.body);
  const after = await c.me(token);
  assert.equal(after.statusCode, 401, "the access token dies with its session, not at its 15-minute expiry");
});

test("admin SSO exchange (workforce door): identity rechecks the signed IdP assertion; the token is backed by a revocable workforce session row", { skip: SKIP }, async () => {
  // Workforce authority drop: the exchange no longer trusts a BFF-asserted
  // email. It takes { idToken, nonce }, verifies the raw IdP assertion
  // end-to-end (JWKS signature, issuer, audience, nonce, phishing-resistant
  // ACR, fresh auth_time, verified mailbox), requires a pre-provisioned
  // workforce identity + live assignment, and mints a workforce-realm access
  // token backed by a revocable 'workforce-sso' sessions row.
  const c = await ctx();
  const jose = await import("jose");
  const { sql } = await import("drizzle-orm");
  const op = await c.mkUser("SECURITY", { tenantId: null });

  const issuer = "https://idp.aivo.test";
  const clientId = "aivo-staff-console";
  const acr = "urn:aivo:acr:webauthn";
  const envKeys: Record<string, string> = {
    PLATFORM_SSO_ISSUER: issuer,
    PLATFORM_SSO_CLIENT_ID: clientId,
    PLATFORM_SSO_JWKS_URL: `${issuer}/jwks.json`,
    WORKFORCE_PHISHING_RESISTANT_ACR: acr,
  };
  const prevEnv: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(envKeys)) {
    prevEnv[k] = process.env[k];
    process.env[k] = v;
  }
  const { privateKey, publicKey } = await jose.generateKeyPair("RS256");
  const jwk: any = await jose.exportJWK(publicKey);
  jwk.kid = "idp-test";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) => {
    if (String(url instanceof Request ? url.url : url).startsWith(`${issuer}/jwks.json`)) {
      return Response.json({ keys: [jwk] });
    }
    return realFetch(url as any, init);
  }) as typeof fetch;
  try {
    const subject = `op-${crypto.randomBytes(4).toString("hex")}`;
    // Enrollment happens ahead of sign-in — the exchange never JIT-provisions.
    await c.db.execute(
      sql`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${op.id}::uuid,${issuer},${subject},now())`,
    );
    await c.db.execute(
      sql`INSERT INTO workforce_assignments(staff_id,role_id,kind,scope_keys,permissions,starts_at) VALUES(${op.id}::uuid,'sys','permanent',ARRAY['platform'],ARRAY['sessions.view'],now())`,
    );
    const now = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomBytes(16).toString("hex");
    const idToken = await new jose.SignJWT({
      nonce,
      auth_time: now - 5,
      acr,
      email: op.email,
      email_verified: true,
    })
      .setProtectedHeader({ alg: "RS256", kid: "idp-test" })
      .setIssuer(issuer)
      .setAudience(clientId)
      .setSubject(subject)
      .setIssuedAt(now - 5)
      .setExpirationTime(now + 600)
      .sign(privateKey);
    const exchange = (payload: Record<string, unknown>) =>
      c.app.inject({
        method: "POST",
        url: "/api/auth/admin-sso-exchange",
        headers: { "x-internal-key": SERVICE_TOKEN },
        payload,
      });

    // The legacy BFF-asserted-email body is refused at the schema wall.
    assert.equal((await exchange({ email: op.email })).statusCode, 400);

    const x = await exchange({ idToken, nonce });
    assert.equal(x.statusCode, 200, x.body);
    const token = x.json().accessToken as string;
    const claims = await c.security.verifyJWT<any>(token, { acceptWorkforceAccess: true });
    assert.equal(claims.aud, "aivo:workforce");
    assert.equal(claims.workforceRealm, "workforce.v1");
    // A workforce access token is refused by ordinary bearer validators.
    await assert.rejects(c.verify(token));
    const rows = await c.db.select().from(c.dbm.sessions).where(c.orm.eq(c.dbm.sessions.id, claims.sid));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].userId, op.id);
    assert.equal(rows[0].provider, "workforce-sso");

    // The exact assertion cannot be replayed into a second session.
    const replay = await exchange({ idToken, nonce });
    assert.equal(replay.statusCode, 403, replay.body);
    assert.equal(replay.json().error, "workforce_sso_refused");

    // Revoking the operator's sessions ends the exchanged token at once.
    await c.db.delete(c.dbm.sessions).where(c.orm.eq(c.dbm.sessions.userId, op.id));
    await assert.rejects(
      c.security.verifyJWT(token, { acceptWorkforceAccess: true }),
      (e: any) => e.reason === "session_revoked",
    );
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("legacy impersonation start/end doors are retired: a stable 410 recovery, never a replacement token", { skip: SKIP }, async () => {
  // Workforce authority drop: /api/admin/impersonate and its /end companion
  // are tombstoned (LEGACY_IMPERSONATION_RETIRED). The door that used to hand
  // the operator a fresh token must now hand back only the recovery action —
  // whatever token shape is presented, live operator session or not. The
  // authority-side enforcement on OUTSTANDING legacy impersonation tokens
  // stays covered by the next test.
  const c = await ctx();
  const op = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const opSession = await c.nativeToken(op);
  const sign = (p: Record<string, unknown>) => c.security.signJWT(p as any);
  const target = await c.mkUser("PARENT");
  const impersonation = (sid?: string) =>
    sign({
      sub: target.id, tenantId: target.tenantId, role: "PARENT", impersonatedBy: op.id,
      impersonationStartedAt: Date.now(), ...(sid ? { impersonatorSid: sid } : {}),
    });
  const call = async (url: string, token?: string) =>
    c.app.inject({
      method: "POST",
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(url.endsWith("/end") ? {} : { payload: { userId: target.id } }),
    });

  for (const attempt of [
    await call("/api/admin/impersonate/end", await impersonation(opSession.sid)),
    await call("/api/admin/impersonate/end", await impersonation()),
    await call("/api/admin/impersonate/end"),
    await call("/api/admin/impersonate", opSession.token),
    await call("/api/admin/impersonate"),
  ]) {
    assert.equal(attempt.statusCode, 410, attempt.body);
    assert.deepEqual(attempt.json(), {
      code: "LEGACY_IMPERSONATION_RETIRED",
      recovery: "return_to_staff_sign_in",
    });
    assert.equal("accessToken" in attempt.json(), false, "never a replacement token");
  }
});

test("legacy impersonation token: refused once the operator's session ends, the operator is deactivated or loses the platform role", { skip: SKIP }, async () => {
  const c = await ctx();
  const target = await c.mkUser("DISTRICT_ADMIN");
  const sign = (p: Record<string, unknown>) => c.security.signJWT(p as any);
  const impersonating = async (op: any, sid?: string) =>
    sign({
      sub: target.id, tenantId: target.tenantId, role: "DISTRICT_ADMIN", impersonatedBy: op.id,
      impersonationStartedAt: Date.now(), ...(sid ? { impersonatorSid: sid } : {}),
    });

  // Operator session ended (sign-out, R1-R6 session revocation).
  const op1 = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const s1 = await c.nativeToken(op1);
  const t1 = await impersonating(op1, s1.sid);
  assert.equal((await c.me(t1)).statusCode, 200, "a live operator session keeps the impersonation usable");
  await c.db.delete(c.dbm.sessions).where(c.orm.eq(c.dbm.sessions.id, s1.sid));
  assert.equal((await c.me(t1)).statusCode, 401);
  await assert.rejects(c.verify(t1), (e: any) => e.reason === "impersonator_revoked");

  // Operator deactivated (also covers a token minted before impersonatorSid existed).
  const op2 = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const t2 = await impersonating(op2);
  await c.verify(t2);
  await c.setUser(op2.id, { deactivatedAt: new Date() });
  await assert.rejects(c.verify(t2), (e: any) => e.reason === "impersonator_revoked");

  // Operator moved off the platform plane.
  const op3 = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
  const t3 = await impersonating(op3, (await c.nativeToken(op3)).sid);
  await c.verify(t3);
  await c.setUser(op3.id, { role: "TEACHER", tenantId: c.tenant.id });
  await assert.rejects(c.verify(t3), (e: any) => e.reason === "impersonator_revoked");

  // Malformed attribution is never silently accepted.
  await assert.rejects(
    c.verify(await sign({ sub: target.id, tenantId: target.tenantId, role: "DISTRICT_ADMIN", impersonatedBy: "op-1" })),
    (e: any) => e.reason === "unsupported_token_shape",
  );
  await assert.rejects(
    c.verify(await sign({ sub: target.id, tenantId: target.tenantId, role: "DISTRICT_ADMIN", impersonatorSid: crypto.randomUUID() })),
    (e: any) => e.reason === "unsupported_token_shape",
  );
});

test("store unreachable: user tokens fail closed, service tokens are unaffected", { skip: SKIP }, async () => {
  const c = await ctx();
  const dead = c.dbm.createDb("postgres://aivo:aivo@127.0.0.1:59999/r7_unreachable", { max: 1 });
  const restoreDead = c.dbm.installPlatformAuthority(dead);
  try {
    const teacher = await c.mkUser("TEACHER");
    const token = await c.security.signJWT({ sub: teacher.id, tenantId: teacher.tenantId, role: "TEACHER", sid: crypto.randomUUID() } as any);
    await assert.rejects(c.verify(token), (e: any) => e instanceof c.dbm.AccessTokenAuthorityUnavailable && !/select|59999/i.test(e.message));
    await c.verify(await c.security.signJWT({ sub: "system:integration-svc:edfi-sedm-61", tenantId: c.tenant.id, role: "DISTRICT_ADMIN" } as any));
    const op = await c.mkUser("PLATFORM_ADMIN", { tenantId: null });
    const probe = await c.app.inject({
      method: "GET",
      url: "/api/auth/platform/session",
      headers: { authorization: `Bearer ${await c.security.signJWT({ sub: op.id, role: "PLATFORM_ADMIN", sid: crypto.randomUUID() } as any)}` },
    });
    assert.equal(probe.statusCode, 503);
  } finally {
    restoreDead();
    await c.dbm.closeDb(dead);
  }
});

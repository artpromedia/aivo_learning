/**
 * Round 2 — tenant suspension enforced at every identity-svc session door,
 * through ONE shared decision (`decideTenantSessionAccess` in
 * src/lib/released-family.ts). Against a real Postgres via Fastify.inject.
 *
 * For each door: a suspended tenant's user is refused 403
 * `{ error: "tenant_suspended" }` and nothing is minted; the released family
 * (a parent whose every child there is released, a released learner's own
 * account) keeps working; an active tenant is unaffected; a session or grant
 * issued BEFORE the suspension is not renewed.
 *
 * Doors: password login (no MFA), district login (TOTP), refresh, learner PIN
 * (public and internal), workspace switch, password invite acceptance,
 * join-organization, Google, OIDC provider (code + refresh grants), legacy
 * admin impersonation, durable impersonation (DB-backed resolvers) and the
 * LMS launch link-user. The Clerk exchange, Clerk accept-invite, MFA final
 * mint and step-up context are covered in clerk-exchange.test.ts,
 * mfa-mint-boundary.test.ts and r-learner-release.test.ts.
 *
 * Set R2_SUSPENSION_FIXTURE_DIR to capture server-produced payloads.
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42susp";
const PIN = "4826";
// Dev fallback accepted outside production (see @aivo/security).
const INTERNAL_KEY = "aivo-internal-dev-key";
const SERVICE_TOKEN = "r2-suspension-service-token";
const GOOGLE_CLIENT_ID = "r2-suspension.apps.googleusercontent.com";
const REFUSAL = { error: "tenant_suspended" };

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function capture(name: string, res: { statusCode: number; body: string; headers: any }) {
  const dir = process.env.R2_SUSPENSION_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  let body: unknown = res.body;
  try {
    body = JSON.parse(res.body);
  } catch {
    /* keep text */
  }
  writeFileSync(
    join(dir, `${name}.json`),
    JSON.stringify(
      { status: res.statusCode, contentType: res.headers["content-type"] ?? null, body },
      null,
      2,
    ),
  );
}

async function bootstrap() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const dbm = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const { registerAdminRoutes } = await import("../src/routes/admin.js");
  const { registerOidcProviderRoutes } = await import("../src/routes/oidc-provider.js");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster.js");
  const { registerInternalLmsRoutes } = await import("../src/routes/internal-lms.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerAdminRoutes(app);
  await registerOidcProviderRoutes(app);
  registerInternalRosterRoutes(app, db);
  registerInternalLmsRoutes(app, db);
  await app.ready();
  return { app, db, dbm, orm: await import("drizzle-orm") };
}

type Ctx = Awaited<ReturnType<typeof bootstrap>>;

async function teardown(ctx: Ctx) {
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
}

async function seedTenant(ctx: Ctx, type = "B2B_DISTRICT") {
  const [t] = await ctx.db
    .insert(ctx.dbm.tenants)
    .values({ name: `R2 Suspension ${type} ${stamp()}`, type } as any)
    .returning();
  return t;
}

async function setStatus(ctx: Ctx, tenantId: string, status: string) {
  await ctx.db
    .update(ctx.dbm.tenants)
    .set({ status })
    .where(ctx.orm.eq(ctx.dbm.tenants.id, tenantId));
}

async function seedAdult(ctx: Ctx, tenantId: string, role: string, extra: Record<string, unknown> = {}) {
  const [u] = await ctx.db
    .insert(ctx.dbm.users)
    .values({
      tenantId,
      email: `r2-susp-${role.toLowerCase()}-${stamp()}@example.test`,
      name: `R2 ${role}`,
      role,
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      ...extra,
    } as any)
    .returning();
  return u;
}

/** A learner account + learners row under `parentId`, with a PIN set. */
async function seedLearner(ctx: Ctx, tenantId: string, parentId: string, released: boolean) {
  const { setLearnerPin } = await import("../src/services/learner-pin.js");
  const [lu] = await ctx.db
    .insert(ctx.dbm.users)
    .values({ tenantId, name: "R2 Kid", role: "LEARNER" } as any)
    .returning();
  const [learner] = await ctx.db
    .insert(ctx.dbm.learners)
    .values({
      tenantId,
      userId: lu.id,
      parentId,
      name: "R2 Kid",
      districtReleasedAt: released ? new Date() : null,
    } as any)
    .returning();
  await setLearnerPin(ctx.db, lu.id, PIN);
  return { learnerUser: lu, learner };
}

/** A district with an enrolled family, a released family and a teacher. */
async function seedDistrict(ctx: Ctx) {
  const tenant = await seedTenant(ctx);
  const enrolledParent = await seedAdult(ctx, tenant.id, "PARENT");
  const enrolledKid = await seedLearner(ctx, tenant.id, enrolledParent.id, false);
  const releasedParent = await seedAdult(ctx, tenant.id, "PARENT");
  const releasedKid = await seedLearner(ctx, tenant.id, releasedParent.id, true);
  const teacher = await seedAdult(ctx, tenant.id, "TEACHER");
  return { tenant, enrolledParent, enrolledKid, releasedParent, releasedKid, teacher };
}

function login(ctx: Ctx, email: string) {
  return ctx.app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: PASSWORD } });
}

function refreshCookie(res: any): string {
  const raw = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("refreshToken="));
  assert.ok(raw, "a refresh cookie was set");
  return raw!.split(";")[0]!.slice("refreshToken=".length);
}

function refresh(ctx: Ctx, token: string) {
  return ctx.app.inject({ method: "POST", url: "/api/auth/refresh", cookies: { refreshToken: token } });
}

async function sessionCount(ctx: Ctx, userId: string): Promise<number> {
  const rows = await ctx.db
    .select({ id: ctx.dbm.sessions.id })
    .from(ctx.dbm.sessions)
    .where(ctx.orm.eq(ctx.dbm.sessions.userId, userId));
  return rows.length;
}

/** The typed refusal, exactly, and nothing minted on the response. */
function assertRefused(res: any, extra: Record<string, unknown> = {}) {
  assert.equal(res.statusCode, 403, res.body);
  assert.deepEqual(res.json(), { ...extra, ...REFUSAL });
  assert.ok(
    !String(res.headers["set-cookie"] ?? "").includes("refreshToken="),
    "no refresh cookie on a refusal",
  );
}

// ---------------------------------------------------------------------------

test(
  "password login without MFA: suspended → 403 tenant_suspended, nothing minted; released family signs in; active unaffected",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const d = await seedDistrict(ctx);
      const active = await login(ctx, d.enrolledParent.email);
      assert.equal(active.statusCode, 200, active.body);
      assert.ok((active.json() as any).accessToken, "active tenant: unchanged response shape");
      assert.deepEqual(
        Object.keys(active.json() as any).sort(),
        ["accessToken", "mustChangePassword", "user"],
      );
      const sessionsBefore = await sessionCount(ctx, d.enrolledParent.id);

      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await login(ctx, d.enrolledParent.email);
      capture("password-login-suspended", refused);
      assertRefused(refused);
      assert.equal(await sessionCount(ctx, d.enrolledParent.id), sessionsBefore, "no session row");
      assertRefused(await login(ctx, d.teacher.email));

      const released = await login(ctx, d.releasedParent.email);
      assert.equal(released.statusCode, 200, released.body);
      assert.ok((released.json() as any).accessToken);

      // A wrong password stays a plain 401: the suspension is disclosed only
      // to a caller who proved the credential.
      const wrong = await ctx.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: d.enrolledParent.email, password: "Wrong-Passw0rd!42" },
      });
      assert.equal(wrong.statusCode, 401);
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "district login (TOTP admin): suspended → 403 before any MFA challenge; active → challenge as before",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { encryptSecret } = await import("@aivo/security");
    const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
    try {
      const tenant = await seedTenant(ctx);
      const { base32Secret } = generateTotpSecret("r2-suspension");
      const admin = await seedAdult(ctx, tenant.id, "DISTRICT_ADMIN", {
        mfaEnabled: true,
        mfaMethod: "totp",
        totpSecretEncrypted: encryptSecret(base32Secret),
      });
      const districtLogin = () =>
        ctx.app.inject({
          method: "POST",
          url: "/api/auth/district-login",
          payload: { email: admin.email, password: PASSWORD },
        });
      const active = await districtLogin();
      assert.equal(active.statusCode, 200, active.body);
      assert.equal((active.json() as any).mfaPending, true);

      await setStatus(ctx, tenant.id, "suspended");
      const refused = await districtLogin();
      capture("district-login-suspended", refused);
      assertRefused(refused);
      const [audit] = await ctx.db
        .select({ details: ctx.dbm.auditEvents.details })
        .from(ctx.dbm.auditEvents)
        .where(
          ctx.orm.and(
            ctx.orm.eq(ctx.dbm.auditEvents.userId, admin.id),
            ctx.orm.eq(ctx.dbm.auditEvents.eventType, "ADMIN_LOGIN_FAILURE"),
          ),
        )
        .limit(1);
      assert.equal((audit?.details as any)?.reason, "tenant_suspended", "refusal audited");
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "refresh: a session issued before the suspension is not renewed (row kept), renews after reactivation; released family keeps refreshing",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const d = await seedDistrict(ctx);
      const enrolledRt = refreshCookie(await login(ctx, d.enrolledParent.email));
      const releasedRt = refreshCookie(await login(ctx, d.releasedParent.email));
      const ok = await refresh(ctx, enrolledRt);
      assert.equal(ok.statusCode, 200, ok.body);
      assert.deepEqual(Object.keys(ok.json() as any).sort(), [
        "accessToken",
        "mustChangePassword",
        "passwordRotationDue",
      ]);

      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await refresh(ctx, enrolledRt);
      capture("refresh-suspended", refused);
      assertRefused(refused);
      assert.equal(await sessionCount(ctx, d.enrolledParent.id), 1, "the session row is kept");

      const releasedOk = await refresh(ctx, releasedRt);
      assert.equal(releasedOk.statusCode, 200, releasedOk.body);

      await setStatus(ctx, d.tenant.id, "active");
      const renewed = await refresh(ctx, enrolledRt);
      assert.equal(renewed.statusCode, 200, renewed.body);
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "learner PIN (public): suspended → 403 for an enrolled learner, released learner signs in and refreshes; active unaffected",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const pinLogin = (parentId: string, learnerId: string) =>
      ctx.app.inject({
        method: "POST",
        url: "/api/auth/pin-login",
        payload: { parentId, learnerId, pin: PIN },
      });
    try {
      const d = await seedDistrict(ctx);
      const active = await pinLogin(d.enrolledParent.id, d.enrolledKid.learner.id);
      assert.equal(active.statusCode, 200, active.body);
      const enrolledRt = refreshCookie(active);

      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await pinLogin(d.enrolledParent.id, d.enrolledKid.learner.id);
      capture("pin-login-suspended", refused);
      assertRefused(refused);
      assert.equal(await sessionCount(ctx, d.enrolledKid.learnerUser.id), 1, "only the pre-suspension session");
      assertRefused(await refresh(ctx, enrolledRt));

      const released = await pinLogin(d.releasedParent.id, d.releasedKid.learner.id);
      assert.equal(released.statusCode, 200, released.body);
      const renewed = await refresh(ctx, refreshCookie(released));
      assert.equal(renewed.statusCode, 200, renewed.body);
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "learner PIN (internal, web BFF): suspended → 403 { ok:false, error:tenant_suspended }; released learner ok",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const internalPin = (learnerId: string) =>
      ctx.app.inject({
        method: "POST",
        url: "/api/auth/internal/learner-pin-login",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { learnerId, pin: PIN },
      });
    try {
      const d = await seedDistrict(ctx);
      const active = await internalPin(d.enrolledKid.learner.id);
      assert.equal(active.statusCode, 200, active.body);
      assert.equal((active.json() as any).ok, true);

      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await internalPin(d.enrolledKid.learner.id);
      capture("internal-pin-login-suspended", refused);
      assertRefused(refused, { ok: false });

      const released = await internalPin(d.releasedKid.learner.id);
      assert.equal(released.statusCode, 200, released.body);
      assert.equal((released.json() as any).learner.id, d.releasedKid.learner.id);
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "workspace switch: into a suspended membership tenant → 403 tenant_suspended; back home and active targets unaffected",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const home = await seedTenant(ctx, "B2B_SCHOOL");
      const other = await seedTenant(ctx);
      const user = await seedAdult(ctx, home.id, "TEACHER");
      await ctx.db
        .insert(ctx.dbm.tenantMemberships)
        .values({ userId: user.id, tenantId: other.id, role: "TEACHER", status: "active" } as any);
      const token = (await login(ctx, user.email)).json() as any;
      const sw = (tenantId: string) =>
        ctx.app.inject({
          method: "POST",
          url: "/api/auth/switch-workspace",
          headers: { authorization: `Bearer ${token.accessToken}` },
          payload: { tenantId },
        });
      assert.equal((await sw(other.id)).statusCode, 200);

      await setStatus(ctx, other.id, "suspended");
      const refused = await sw(other.id);
      capture("switch-workspace-suspended", refused);
      assertRefused(refused);
      assert.equal((await sw(home.id)).statusCode, 200, "home stays reachable");
    } finally {
      await teardown(ctx);
    }
  },
);

/** A pending invite into `tenantId`; returns the raw token. */
async function seedInvite(ctx: Ctx, tenantId: string, inviterId: string, role: string, email: string) {
  const raw = crypto.randomBytes(32).toString("base64url");
  const [invite] = await ctx.db
    .insert(ctx.dbm.districtAdminInvites)
    .values({
      tenantId,
      email,
      name: "R2 Invitee",
      role,
      invitedBy: inviterId,
      tokenHash: crypto.createHash("sha256").update(raw).digest("hex"),
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
    } as any)
    .returning();
  return { invite, raw };
}

async function inviteRow(ctx: Ctx, id: string) {
  const [row] = await ctx.db
    .select()
    .from(ctx.dbm.districtAdminInvites)
    .where(ctx.orm.eq(ctx.dbm.districtAdminInvites.id, id))
    .limit(1);
  return row;
}

test(
  "password invite acceptance: suspended → 403 before the invite is claimed or an account created; reactivated it accepts",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const tenant = await seedTenant(ctx);
      const inviter = await seedAdult(ctx, tenant.id, "DISTRICT_ADMIN");
      const email = `r2-susp-invitee-${stamp()}@example.test`;
      const { invite, raw } = await seedInvite(ctx, tenant.id, inviter.id, "TEACHER", email);
      const accept = () =>
        ctx.app.inject({
          method: "POST",
          url: "/api/auth/accept-invite",
          payload: { token: raw, password: PASSWORD },
        });
      await setStatus(ctx, tenant.id, "suspended");
      const refused = await accept();
      capture("accept-invite-suspended", refused);
      assertRefused(refused);
      assert.equal((await inviteRow(ctx, invite.id)).acceptedAt, null, "invite not claimed");
      const created = await ctx.db
        .select({ id: ctx.dbm.users.id })
        .from(ctx.dbm.users)
        .where(ctx.orm.eq(ctx.dbm.users.email, email));
      assert.equal(created.length, 0, "no account created");

      await setStatus(ctx, tenant.id, "active");
      const ok = await accept();
      assert.equal(ok.statusCode, 200, ok.body);
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "join-organization: a suspended inviting workspace → 403, the account is not moved",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const org = await seedTenant(ctx);
      const inviter = await seedAdult(ctx, org.id, "DISTRICT_ADMIN");
      const own = await seedTenant(ctx, "B2B_SCHOOL");
      const staff = await seedAdult(ctx, own.id, "TEACHER");
      const { invite, raw } = await seedInvite(ctx, org.id, inviter.id, "TEACHER", staff.email);
      const token = ((await login(ctx, staff.email)).json() as any).accessToken;
      await setStatus(ctx, org.id, "suspended");
      const refused = await ctx.app.inject({
        method: "POST",
        url: "/api/auth/join-organization",
        headers: { authorization: `Bearer ${token}` },
        payload: { code: raw },
      });
      capture("join-organization-suspended", refused);
      assertRefused(refused);
      const [after] = await ctx.db
        .select({ tenantId: ctx.dbm.users.tenantId })
        .from(ctx.dbm.users)
        .where(ctx.orm.eq(ctx.dbm.users.id, staff.id));
      assert.equal(after.tenantId, own.id, "account stays home");
      assert.equal((await inviteRow(ctx, invite.id)).acceptedAt, null);
    } finally {
      await teardown(ctx);
    }
  },
);

function stubGoogle(identity: { email: string; sub: string }): () => void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return new Response(
        JSON.stringify({
          aud: GOOGLE_CLIENT_ID,
          iss: "https://accounts.google.com",
          email: identity.email,
          email_verified: "true",
          name: "Google Parent",
          sub: identity.sub,
          exp: String(Math.floor(Date.now() / 1000) + 600),
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return realFetch(input, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = realFetch;
  };
}

test(
  "Google sign-in: a deactivated account is refused (403 account_deactivated) and its Google id is NOT linked",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const prior = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID;
    try {
      const d = await seedDistrict(ctx);
      await ctx.db
        .update(ctx.dbm.users)
        .set({ deactivatedAt: new Date() })
        .where(ctx.orm.eq(ctx.dbm.users.id, d.enrolledParent.id));
      const restore = stubGoogle({ email: d.enrolledParent.email, sub: `g-${stamp()}` });
      let res;
      try {
        res = await ctx.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "stub-id-token" } });
      } finally {
        restore();
      }
      assert.equal(res.statusCode, 403, res.body);
      assert.equal((res.json() as any).code, "account_deactivated");
      const [row] = await ctx.db
        .select({ googleId: ctx.dbm.users.googleId })
        .from(ctx.dbm.users)
        .where(ctx.orm.eq(ctx.dbm.users.id, d.enrolledParent.id));
      assert.equal(row.googleId, null, "no Google identity linked to a deactivated account");
    } finally {
      if (prior === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prior;
      await teardown(ctx);
    }
  },
);

test(
  "Google sign-in: suspended → 403 and the Google id is NOT linked; released parent signs in",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const prior = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID;
    try {
      const d = await seedDistrict(ctx);
      await setStatus(ctx, d.tenant.id, "suspended");
      const google = async (email: string) => {
        const restore = stubGoogle({ email, sub: `g-${stamp()}` });
        try {
          return await ctx.app.inject({
            method: "POST",
            url: "/api/auth/google",
            payload: { idToken: "stub-id-token" },
          });
        } finally {
          restore();
        }
      };
      const refused = await google(d.enrolledParent.email);
      capture("google-suspended", refused);
      assertRefused(refused);
      const [row] = await ctx.db
        .select({ googleId: ctx.dbm.users.googleId })
        .from(ctx.dbm.users)
        .where(ctx.orm.eq(ctx.dbm.users.id, d.enrolledParent.id));
      assert.equal(row.googleId, null, "no Google identity linked under suspension");

      const released = await google(d.releasedParent.email);
      assert.equal(released.statusCode, 200, released.body);
      assert.ok((released.json() as any).accessToken);
    } finally {
      if (prior === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prior;
      await teardown(ctx);
    }
  },
);

test(
  "OIDC provider: code grant refused for a suspended tenant's user, refresh grant issued before the suspension not renewed; released family and active unaffected",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    const redirectUri = "https://tool.example.test/cb";
    const priorClients = process.env.OIDC_PROVIDER_CLIENTS;
    process.env.OIDC_PROVIDER_CLIENTS = JSON.stringify([{ clientId: "r2-tool", redirectUris: [redirectUri] }]);
    const { signJWT } = await import("@aivo/security");
    const codeFor = async (userId: string) => {
      // The provider authenticates the end user by a verified access token.
      const bearer = await signJWT({ sub: userId, role: "PARENT" } as never);
      const res = await ctx.app.inject({
        method: "GET",
        url: `/oidc/authorize?response_type=code&client_id=r2-tool&redirect_uri=${encodeURIComponent(redirectUri)}&code_challenge=${challenge}&code_challenge_method=S256`,
        headers: { authorization: `Bearer ${bearer}` },
      });
      assert.equal(res.statusCode, 302, res.body);
      return new URL(String(res.headers.location)).searchParams.get("code")!;
    };
    const tokenFor = async (code: string) =>
      ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: {
          grant_type: "authorization_code",
          code,
          client_id: "r2-tool",
          redirect_uri: redirectUri,
          code_verifier: verifier,
        },
      });
    const refreshGrant = (refreshToken: string) =>
      ctx.app.inject({
        method: "POST",
        url: "/oidc/token",
        payload: { grant_type: "refresh_token", refresh_token: refreshToken, client_id: "r2-tool" },
      });
    try {
      const d = await seedDistrict(ctx);
      const active = await tokenFor(await codeFor(d.enrolledParent.id));
      assert.equal(active.statusCode, 200, active.body);
      const preSuspensionRefresh = (active.json() as any).refresh_token;
      const pendingCode = await codeFor(d.enrolledParent.id);

      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await tokenFor(pendingCode);
      capture("oidc-provider-token-suspended", refused);
      assertRefused(refused);
      assertRefused(await refreshGrant(preSuspensionRefresh));

      const released = await tokenFor(await codeFor(d.releasedParent.id));
      assert.equal(released.statusCode, 200, released.body);
      assert.ok((released.json() as any).id_token);

      await setStatus(ctx, d.tenant.id, "active");
      assert.equal((await refreshGrant(preSuspensionRefresh)).statusCode, 200);
    } finally {
      if (priorClients === undefined) delete process.env.OIDC_PROVIDER_CLIENTS;
      else process.env.OIDC_PROVIDER_CLIENTS = priorClients;
      await teardown(ctx);
    }
  },
);

test(
  "legacy admin impersonation is retired: no token is ever minted AS anyone — suspended, released or active",
  { skip: SKIP },
  async () => {
    // Workforce authority drop: the sessionless /api/admin/impersonate door
    // is permanently retired (a normal customer credential cannot represent a
    // scoped staff view session). Suspension enforcement for support access
    // now lives on /api/impersonation/start's durable, workforce-case-scoped
    // path (covered below in the durable-impersonation test). This door must
    // answer the stable 410 recovery contract for EVERY caller and tenant
    // state, and must mint nothing.
    const ctx = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const platformTenant = await seedTenant(ctx, "B2C_FAMILY");
      const operator = await seedAdult(ctx, platformTenant.id, "PLATFORM_ADMIN");
      const bearer = await signJWT({
        sub: operator.id,
        tenantId: platformTenant.id,
        role: "PLATFORM_ADMIN",
        email: operator.email,
        token_use: "access",
      } as any);
      const d = await seedDistrict(ctx);
      const impersonate = (userId: string) =>
        ctx.app.inject({
          method: "POST",
          url: "/api/admin/impersonate",
          headers: { authorization: `Bearer ${bearer}` },
          payload: { userId },
        });
      for (const state of ["active", "suspended"] as const) {
        if (state === "suspended") await setStatus(ctx, d.tenant.id, "suspended");
        for (const target of [d.enrolledParent.id, d.releasedParent.id]) {
          const res = await impersonate(target);
          if (state === "suspended" && target === d.enrolledParent.id) {
            capture("admin-impersonate-suspended", res);
          }
          assert.equal(res.statusCode, 410, res.body);
          assert.deepEqual(res.json(), {
            code: "LEGACY_IMPERSONATION_RETIRED",
            recovery: "return_to_staff_sign_in",
          });
          assert.equal("accessToken" in res.json(), false, "no token is ever handed out");
        }
      }

      // Platform staff are not tenant members: suspending the operator's
      // own home tenant does not lock the operator out of the shared
      // tenant-session decision the durable path consults.
      await setStatus(ctx, platformTenant.id, "suspended");
      const { decideTenantSessionAccess } = await import("../src/lib/released-family.js");
      assert.deepEqual(await decideTenantSessionAccess(ctx.db, operator), {
        allowed: true,
        basis: "platform_staff",
      });
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "durable impersonation: the DB-backed resolver refuses a suspended subject (audited), admits a released family",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const Fastify = (await import("fastify")).default;
    const { signJWT } = await import("@aivo/security");
    const { registerImpersonationRoutes } = await import("../src/routes/impersonation.js");
    const { buildImpersonationDeps } = await import("../src/lib/impersonation-wiring.js");
    const { createInMemoryImpersonationStore } = await import("../src/lib/impersonation-store.js");
    const app = Fastify();
    try {
      const d = await seedDistrict(ctx);
      const real = buildImpersonationDeps(ctx.db);
      const audited: any[] = [];
      // Workforce authority drop: a PLATFORM impersonator is refused up front
      // unless it presents a verified workforce bearer against the durable,
      // case-scoped store — so the route-level suspension decision is proven
      // here on the customer (district-admin) path, with the REAL
      // resolveTenantAccess. users rows carry no district column, so the
      // district scope rides on the claims/subject pair.
      const districtScope = "dist-r2-suspension";
      registerImpersonationRoutes(app, {
        store: createInMemoryImpersonationStore(),
        resolveSubject: async (id) => {
          const subject = await real.resolveSubject(id);
          return subject ? { ...subject, districtId: districtScope } : subject;
        },
        resolveTenantAccess: real.resolveTenantAccess,
        resolveTenantSettings: async () => ({ enabled: true }),
        resolveConsent: async () => ({
          hasSubjectConsent: true,
          hasGuardianConsent: true,
          justificationTicketId: null,
          platformOverride: true,
          breakGlassCode: null,
          hasOpenIncident: false,
        }),
        audit: (e) => {
          audited.push(e);
        },
      });
      await app.ready();
      const bearer = await signJWT({
        sub: crypto.randomUUID(),
        tenantId: d.tenant.id,
        districtId: districtScope,
        role: "DISTRICT_ADMIN",
        token_use: "access",
      } as any);
      const start = (subjectId: string) =>
        app.inject({
          method: "POST",
          url: "/api/impersonation/start",
          headers: { authorization: `Bearer ${bearer}`, "x-step-up-token": "ok" },
          payload: { subject_user_id: subjectId, reason: "support ticket 42", subject_consent: true },
        });
      await setStatus(ctx, d.tenant.id, "suspended");
      const refused = await start(d.enrolledParent.id);
      capture("impersonation-start-suspended", refused);
      assertRefused(refused);
      assert.ok(
        audited.some((e) => e.action === "auth.impersonation.refused" && e.details?.code === "tenant_suspended"),
        "refusal audited",
      );
      const released = await start(d.releasedParent.id);
      assert.equal(released.statusCode, 201, released.body);
    } finally {
      await app.close();
      await teardown(ctx);
    }
  },
);

test(
  "LMS launch link-user: a suspended district refuses before any lookup or write; active unaffected",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    try {
      const tenant = await seedTenant(ctx);
      const linkUser = (externalUserId: string) =>
        ctx.app.inject({
          method: "POST",
          url: "/internal/lms/link-user",
          headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
          payload: {
            tenantId: tenant.id,
            provider: "lti",
            issuer: "https://canvas.r2.test",
            externalUserId,
            role: "TEACHER",
            email: `r2-lti-${stamp()}@example.test`,
            name: "LTI Teacher",
          },
        });
      const active = await linkUser(`ext-${stamp()}`);
      assert.equal(active.statusCode, 200, active.body);

      await setStatus(ctx, tenant.id, "suspended");
      const ext = `ext-${stamp()}`;
      const refused = await linkUser(ext);
      capture("lms-link-user-suspended", refused);
      assertRefused(refused);
      const links = await ctx.db
        .select({ id: ctx.dbm.lmsUserLinks.id })
        .from(ctx.dbm.lmsUserLinks)
        .where(ctx.orm.eq(ctx.dbm.lmsUserLinks.externalUserId, ext));
      assert.equal(links.length, 0, "nothing linked or created");
    } finally {
      await teardown(ctx);
    }
  },
);

test(
  "the shared decision: every non-active state refuses with ONE code; exemptions are home-tenant only",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { decideTenantSessionAccess } = await import("../src/lib/released-family.js");
    try {
      const d = await seedDistrict(ctx);
      const other = await seedTenant(ctx);
      const decide = (u: any, opts?: any) => decideTenantSessionAccess(ctx.db, u, opts);
      assert.deepEqual(await decide(d.enrolledParent), { allowed: true, basis: "active" });
      assert.deepEqual(await decide({ id: null, role: "TEACHER", tenantId: null }), {
        allowed: true,
        basis: "no_tenant",
      });

      await setStatus(ctx, d.tenant.id, "suspended");
      const refusal = {
        allowed: false,
        status: 403,
        code: "tenant_suspended",
        tenantStatus: "suspended",
      };
      assert.deepEqual(await decide(d.enrolledParent), refusal);
      assert.deepEqual(await decide(d.teacher), refusal);
      assert.deepEqual(
        await decide({ id: d.enrolledKid.learnerUser.id, role: "LEARNER", tenantId: d.tenant.id }),
        refusal,
      );
      // SAML/OIDC JIT and invite shapes: no account yet ⇒ never exempt.
      assert.deepEqual(await decide({ id: null, role: "TEACHER", tenantId: d.tenant.id }), refusal);
      assert.deepEqual(await decide(d.releasedParent), { allowed: true, basis: "released_family" });
      assert.deepEqual(
        await decide({ id: d.releasedKid.learnerUser.id, role: "LEARNER", tenantId: d.tenant.id }),
        { allowed: true, basis: "released_family" },
      );
      // The exemption never follows the user into another tenant, and a
      // platform role acting in a CUSTOMER tenant is gated like anyone.
      await setStatus(ctx, other.id, "suspended");
      assert.equal(
        (await decide(d.releasedParent, { actingTenantId: other.id })).allowed,
        false,
      );
      assert.equal(
        (await decide({ id: d.teacher.id, role: "PLATFORM_ADMIN", tenantId: d.tenant.id }, { actingTenantId: other.id })).allowed,
        false,
      );

      // Any other non-active state refuses with the same code; NULL is active.
      for (const status of ["pending_delete", "deleted", "cancelled", "provisioning"]) {
        await setStatus(ctx, d.tenant.id, status);
        assert.deepEqual(await decide(d.releasedParent), { ...refusal, tenantStatus: status });
      }
      await ctx.db
        .update(ctx.dbm.tenants)
        .set({ status: null } as any)
        .where(ctx.orm.eq(ctx.dbm.tenants.id, d.tenant.id));
      assert.deepEqual(await decide(d.enrolledParent), { allowed: true, basis: "active" });
    } finally {
      await teardown(ctx);
    }
  },
);

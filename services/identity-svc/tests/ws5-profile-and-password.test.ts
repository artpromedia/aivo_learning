/**
 * Redesign addendum C8 (WS5 mobile) — identity-svc, real Postgres.
 *
 *   - GET /api/users/me/profile: the session's own name + email for any role
 *     (staff and caregiver), typed 401 / 404 / 503.
 *   - PUT /api/auth/password: a wrong current password is the stable code
 *     `current_password_incorrect` (and the policy refusal is
 *     `password_policy_violation`); the existing `error` strings are kept.
 *
 * WS5_FIXTURES=1 prints the captured payloads for docs/redesign/addendum/ws5-mobile.md.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42ws5mobile";
const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

let app: any;
let brokenApp: any;
let db: any;

function failingOn(real: any, tables: unknown[]): any {
  const wrapBuilder = (builder: any) =>
    new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "from") {
          return (table: unknown, ...rest: unknown[]) => {
            if (tables.includes(table)) throw new Error("simulated read outage");
            return value.call(target, table, ...rest);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select") return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function build(handle: any) {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const a = Fastify({ logger: false });
  await a.register(cookie);
  (a as any).db = handle;
  await registerAuthRoutes(a);
  await registerUserRoutes(a);
  await a.ready();
  return a;
}

async function seedUser(role: string, name: string | null) {
  const { tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tag = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db.insert(tenants).values({ name: `WS5 ${tag}`, type: "B2B_DISTRICT" } as any).returning();
  const [user] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name, email: `ws5-${tag}@example.test`, role, emailVerified: true, passwordHash: await argon2.hash(PASSWORD) } as any)
    .returning();
  return { user, jwt: await signJWT({ sub: user.id, tenantId: tenant.id, role }, "10m") };
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { createDb, users } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  app = await build(db);
  brokenApp = await build(failingOn(db, [users]));
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await brokenApp?.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

test("GET /api/users/me/profile: staff and caregiver read their own name + email; typed failures", { skip: SKIP }, async () => {
  for (const role of ["TEACHER", "THERAPIST", "CAREGIVER", "SCHOOL_ADMIN"]) {
    const { user, jwt } = await seedUser(role, `WS5 ${role}`);
    const res = await app.inject({ method: "GET", url: "/api/users/me/profile", headers: { authorization: `Bearer ${jwt}` } });
    assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
    const body = res.json();
    assert.equal(body.profile.id, user.id);
    assert.equal(body.profile.name, `WS5 ${role}`);
    assert.equal(body.profile.email, user.email);
    assert.equal(body.profile.role, role);
    assert.ok(Date.parse(body.readAt));
    assert.equal(res.headers["cache-control"], "private, no-store");
    assert.equal(JSON.stringify(body).includes("passwordHash"), false);
    if (role === "TEACHER") fx("me-profile.200", body);
  }

  const unnamed = await seedUser("CAREGIVER", "   ");
  const blank = await app.inject({ method: "GET", url: "/api/users/me/profile", headers: { authorization: `Bearer ${unnamed.jwt}` } });
  assert.equal(blank.json().profile.name, null, "no name is null, never the email");

  const anon = await app.inject({ method: "GET", url: "/api/users/me/profile" });
  assert.equal(anon.statusCode, 401);
  assert.equal(anon.json().code, "unauthenticated");

  const { signJWT } = await import("@aivo/security");
  const ghost = await signJWT({ sub: crypto.randomUUID(), tenantId: crypto.randomUUID(), role: "TEACHER" }, "10m");
  const gone = await app.inject({ method: "GET", url: "/api/users/me/profile", headers: { authorization: `Bearer ${ghost}` } });
  assert.equal(gone.statusCode, 404);
  assert.equal(gone.json().code, "account_not_found");
  fx("me-profile.404", gone.json());

  const { jwt } = await seedUser("TEACHER", "Down");
  const down = await brokenApp.inject({ method: "GET", url: "/api/users/me/profile", headers: { authorization: `Bearer ${jwt}` } });
  assert.equal(down.statusCode, 503);
  assert.deepEqual(down.json(), { error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
  fx("me-profile.503", down.json());
});

test("PUT /api/auth/password: typed current_password_incorrect and password_policy_violation", { skip: SKIP }, async () => {
  const { jwt } = await seedUser("TEACHER", "Pw Teacher");
  const wrong = await app.inject({
    method: "PUT",
    url: "/api/auth/password",
    headers: { authorization: `Bearer ${jwt}` },
    payload: { currentPassword: "not-the-password-1!", newPassword: "An0ther-Str0ng-Passw0rd!77" },
  });
  assert.equal(wrong.statusCode, 400);
  assert.deepEqual(wrong.json(), {
    error: "Current password is incorrect",
    code: "current_password_incorrect",
    field: "currentPassword",
    retryable: false,
  });
  fx("change-password.400", wrong.json());

  const weak = await app.inject({
    method: "PUT",
    url: "/api/auth/password",
    headers: { authorization: `Bearer ${jwt}` },
    payload: { currentPassword: PASSWORD, newPassword: "password" },
  });
  assert.equal(weak.statusCode, 400);
  assert.equal(weak.json().code, "password_policy_violation");
  assert.equal(weak.json().field, "newPassword");

  const ok = await app.inject({
    method: "PUT",
    url: "/api/auth/password",
    headers: { authorization: `Bearer ${jwt}` },
    payload: { currentPassword: PASSWORD, newPassword: "An0ther-Str0ng-Passw0rd!77" },
  });
  assert.equal(ok.statusCode, 200, ok.body);

  const anon = await app.inject({ method: "PUT", url: "/api/auth/password", payload: { currentPassword: "x", newPassword: "yyyyyyyyyy" } });
  assert.equal(anon.statusCode, 401);
  assert.equal(anon.json().code, "unauthenticated");
});

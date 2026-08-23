/**
 * Legacy password-door gating tests (ADR 0022, Phase 13 — backend
 * "legacy gate").
 *
 * A tenant cut over to Clerk (tenants.auth_provider = 'clerk') refuses the
 * legacy password login for its adults — but ONLY while the global
 * AUTH_PROVIDER is not 'legacy' (a stray column value can never lock anyone
 * out) and only AFTER the credential is verified (enumeration order
 * preserved). Platform staff never reach the clerk wall at all any more:
 * the district door refuses them with platform_surface_required before it
 * (red-team close-out — the old break-glass exemption minted a customer
 * session for a control-plane role; the real break-glass is admin-login on
 * the isolated platform app).
 *
 * Only registerAuthRoutes is mounted: the gate lives entirely in the legacy
 * routes. No Clerk configuration is needed — the gate keys off
 * AUTH_PROVIDER + the tenant column alone.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function withAuthProvider(mode: string, fn: () => Promise<void>): Promise<void> {
  const prior = process.env.AUTH_PROVIDER;
  try {
    process.env.AUTH_PROVIDER = mode;
    await fn();
  } finally {
    if (prior === undefined) delete process.env.AUTH_PROVIDER;
    else process.env.AUTH_PROVIDER = prior;
  }
}

const PASSWORD = "Str0ng-Passw0rd!42gate";

async function seed(
  db: any,
  input: { tenantType?: string; authProvider?: string; role?: string; mfaTotp?: boolean } = {},
) {
  const { tenants, users } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Clerk Gate ${stamp()}`,
      type: input.tenantType ?? "B2C_FAMILY",
      authProvider: input.authProvider ?? "clerk",
    } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `clerk-gate-${stamp()}@example.test`,
      name: "Gate Tester",
      role: input.role ?? "PARENT",
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      // TOTP keeps MFA'd logins deterministic (no email dispatch dependency).
      ...(input.mfaTotp ? { mfaEnabled: true, mfaMethod: "totp" } : {}),
    } as any)
    .returning();
  return { tenant, user };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, mfaCodes } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

test(
  "public login, clerk-pinned tenant: 403 clerk_required only AFTER a correct password",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seed(db); // B2C, auth_provider=clerk, PARENT
    try {
      await withAuthProvider("dual", async () => {
        // Enumeration order: a WRONG password stays a generic 401 — the
        // clerk_required policy must never confirm an account's existence.
        const wrong = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: "wrong-password-42!" },
        });
        assert.equal(wrong.statusCode, 401, wrong.body);
        assert.equal((wrong.json() as any).error, "Invalid credentials");

        const unknown = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: `nobody-${stamp()}@example.test`, password: PASSWORD },
        });
        assert.equal(unknown.statusCode, 401, unknown.body);
        assert.equal((unknown.json() as any).error, "Invalid credentials");

        // Correct credential → the policy refusal, with no token minted.
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(res.statusCode, 403, res.body);
        const body = res.json() as any;
        assert.equal(body.error, "clerk_required");
        assert.equal(body.org, tenant.name, "org named only after the credential check");
        assert.ok(!("accessToken" in body), "no token alongside the refusal");
        assert.equal(res.headers["set-cookie"], undefined, "no session cookie either");
      });

      // Global 'clerk' mode enforces the same tenant policy.
      await withAuthProvider("clerk", async () => {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(res.statusCode, 403, res.body);
        assert.equal((res.json() as any).error, "clerk_required");
      });
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "district login, clerk-pinned district: 403 clerk_required after credential check + audited",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const { tenant, user } = await seed(db, {
      tenantType: "B2B_DISTRICT",
      role: "DISTRICT_ADMIN",
    });
    try {
      await withAuthProvider("dual", async () => {
        const wrong = await app.inject({
          method: "POST",
          url: "/api/auth/district-login",
          payload: { email: user.email, password: "wrong-password-42!" },
        });
        assert.equal(wrong.statusCode, 401, wrong.body);

        const res = await app.inject({
          method: "POST",
          url: "/api/auth/district-login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(res.statusCode, 403, res.body);
        // WS-5: post-credential-check the response names the org for the
        // "right password, wrong door" screen — and nothing else.
        assert.deepEqual(res.json(), { error: "clerk_required", org: tenant.name });
      });

      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "ADMIN_LOGIN_FAILURE"),
            eq(auditEvents.resourceId, user.id),
          ),
        );
      assert.ok(
        audits.some((a: any) => (a.details as any).reason === "clerk_required"),
        "refusal audited with the clerk_required reason",
      );
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform staff never mint a customer session here: district door answers platform_surface_required (red-team close-out)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    // Same clerk-pinned district; PLATFORM_ADMIN with valid credentials and
    // TOTP enrolled — the point is that MFA must never even START on this
    // surface. The old "break-glass" allowance minted a CUSTOMER session for
    // a control-plane role; the control plane's real break-glass is
    // /api/auth/admin-login on the isolated platform app.
    const { tenant, user } = await seed(db, {
      tenantType: "B2B_DISTRICT",
      role: "PLATFORM_ADMIN",
      mfaTotp: true,
    });
    try {
      await withAuthProvider("dual", async () => {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/district-login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(res.statusCode, 403, res.body);
        const body = res.json() as any;
        assert.equal(body.error, "platform_surface_required");
        assert.equal(body.next, "https://admin.aivolearning.com/login");
        assert.ok(!("mfaPending" in body), "MFA never starts on the customer surface");
        assert.ok(!("accessToken" in body) && !("user" in body), "nothing minted");

        // The consumer surface answers the SAME typed contract as the
        // district door (red-team round 3: one shape on every customer
        // door) — a SURFACE refusal, never the clerk policy.
        const consumer = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(consumer.statusCode, 403, consumer.body);
        const consumerBody = consumer.json() as any;
        assert.equal(consumerBody.error, "platform_surface_required");
        assert.equal(consumerBody.next, "https://admin.aivolearning.com/login");
        assert.ok(!("mfaPending" in consumerBody), "MFA never starts on the customer surface");
        assert.ok(
          !("accessToken" in consumerBody) && !("user" in consumerBody),
          "nothing minted",
        );
      });

      // The refusal is audited with its own reason.
      const { auditEvents } = await import("@aivo/db");
      const { eq, and } = await import("drizzle-orm");
      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(eq(auditEvents.eventType, "ADMIN_LOGIN_FAILURE"), eq(auditEvents.resourceId, user.id)),
        );
      assert.ok(
        audits.some((a: any) => (a.details as any).reason === "platform_surface"),
        "refusal audited with the platform_surface reason",
      );
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "AUTH_PROVIDER=legacy: the tenant's clerk pin is inert — password login works",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seed(db); // auth_provider=clerk, PARENT
    try {
      await withAuthProvider("legacy", async () => {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: PASSWORD },
        });
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json() as any;
        assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
        const claims = JSON.parse(
          Buffer.from((body.accessToken as string).split(".")[1]!, "base64url").toString(),
        );
        assert.equal(claims.sub, user.id);
        assert.equal(claims.role, "PARENT");
      });
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

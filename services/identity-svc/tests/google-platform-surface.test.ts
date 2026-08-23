/**
 * Google sign-in wrong-surface containment (red-team round 3).
 *
 * /api/auth/google is a CUSTOMER door. When the Google-verified email (or an
 * already-linked googleId) resolves to a platform-plane account, the door
 * must answer the same typed contract as every other customer surface —
 * 403 { error: "platform_surface_required", next: <control-plane login> } —
 * with no googleId link written, no MFA challenge started, and no session
 * minted. Google verified the caller controls the address, so naming the
 * control plane discloses nothing they haven't proven (§17 carve-out).
 *
 * Google's tokeninfo endpoint is stubbed via globalThis.fetch (scoped to the
 * tokeninfo URL only); everything else is the real route against the real DB.
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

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

const CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";

/**
 * Answer tokeninfo lookups for the given identity; pass every other URL to
 * the real fetch. Returns a restore function.
 */
function stubTokeninfo(identity: { email: string; sub: string }): () => void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return new Response(
        JSON.stringify({
          aud: CLIENT_ID,
          iss: "https://accounts.google.com",
          email: identity.email,
          email_verified: "true",
          name: "Google Tester",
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

async function seedPlatformUser(db: any, input: { email: string; googleId?: string }) {
  const { tenants, users } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Google Surface ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: input.email,
      name: "Platform Operator",
      role: "PLATFORM_ADMIN",
      emailVerified: true,
      ...(input.googleId ? { googleId: input.googleId } : {}),
    } as any)
    .returning();
  return { tenant, user };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

function assertTypedRefusal(res: { statusCode: number; body: string; json(): unknown; headers: any }) {
  assert.equal(res.statusCode, 403, res.body);
  const body = res.json() as any;
  assert.equal(body.error, "platform_surface_required");
  assert.equal(body.next, "https://admin.aivolearning.com/login");
  assert.ok(!("mfaPending" in body), "MFA never starts on the customer surface");
  assert.ok(!("accessToken" in body) && !("user" in body), "nothing minted");
  assert.ok(
    !String(res.headers["set-cookie"] ?? "").includes("refreshToken="),
    "no refresh cookie",
  );
}

test(
  "google door: an email match on a platform account gets the typed contract — and never a googleId link",
  { skip: SKIP },
  async () => {
    const email = `google-surface-${stamp()}@example.test`;
    const sub = `sub-${stamp()}`;
    const priorClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    const restoreFetch = stubTokeninfo({ email, sub });
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedPlatformUser(db, { email });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/google",
        payload: { idToken: "stubbed-by-test" },
      });
      assertTypedRefusal(res);

      // The customer door must not have linked the Google identity onto the
      // platform account.
      const { users, auditEvents } = await import("@aivo/db");
      const { eq, and } = await import("drizzle-orm");
      const [row] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(row.googleId, null, "googleId stays unlinked");

      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(eq(auditEvents.eventType, "ADMIN_LOGIN_FAILURE"), eq(auditEvents.resourceId, user.id)),
        );
      assert.ok(
        audits.some(
          (a: any) =>
            (a.details as any).reason === "platform_surface" &&
            (a.details as any).surface === "google",
        ),
        "refusal audited with the platform_surface reason on the google surface",
      );
    } finally {
      restoreFetch();
      if (priorClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = priorClientId;
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "google door: an already-linked platform account is refused the same way",
  { skip: SKIP },
  async () => {
    const email = `google-linked-${stamp()}@example.test`;
    const sub = `sub-${stamp()}`;
    const priorClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    const restoreFetch = stubTokeninfo({ email, sub });
    const { app, db } = await bootstrap();
    // Pre-linked googleId: the lookup takes the existingByGoogleId path.
    const { tenant, user } = await seedPlatformUser(db, { email, googleId: sub });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/google",
        payload: { idToken: "stubbed-by-test" },
      });
      assertTypedRefusal(res);
    } finally {
      restoreFetch();
      if (priorClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = priorClientId;
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

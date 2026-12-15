/**
 * D20 N1 (finding IN-1): the district learner "instant login" is closed.
 *
 * POST /api/sso/instant/:provider/login used to mint a learner session from a
 * tenantId plus an email or externalId in the request body, with no assertion
 * from Clever, ClassLink or Google. Anyone who knew a district's tenant id and
 * a rostered learner's email or external id could sign in as that child.
 *
 * Pinned here:
 *   1. every request is refused with 403 provider_assertion_required, whatever
 *      the provider or the body, and the route never reads the database
 *      (runs without DATABASE_URL);
 *   2. the refusal comes before Fastify parses the body, so malformed JSON, an
 *      empty JSON body, an unsupported content type and an oversized body get
 *      the same 403 and never a parser error (400, 413 or 415);
 *   3. against Postgres, a correct tenant id and the email or external id of a
 *      real rostered learner still mint no session, set no cookie and do not
 *      touch the learner's account.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP_DB = !process.env.DATABASE_URL;
const ROUTE = (provider: string) => `/api/sso/instant/${provider}/login`;

function assertRefused(res: { statusCode: number; headers: Record<string, unknown>; body: string }) {
  assert.equal(res.statusCode, 403, res.body);
  const body = JSON.parse(res.body);
  assert.equal(body.error, "provider_assertion_required");
  assert.equal(body.accessToken, undefined);
  assert.equal(body.sessionId, undefined);
  assert.equal(body.learner, undefined);
  assert.equal(res.headers["set-cookie"], undefined, "no cookie may be set");
  assert.equal(res.headers["cache-control"], "no-store");
}

test("instant login refuses every request and never reads the database", async () => {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerLearnerSsoRoutes } = await import("../src/routes/learner-sso");
  const touched: string[] = [];
  const poisonDb = new Proxy(
    {},
    {
      get(_target, prop) {
        touched.push(String(prop));
        throw new Error(`instant login must not touch the database (db.${String(prop)})`);
      },
    },
  );
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = poisonDb;
  await registerLearnerSsoRoutes(app);
  await app.ready();
  try {
    const tenantId = crypto.randomUUID();
    const bodies = [
      { tenantId, email: "student@district.example" },
      { tenantId, externalId: "clever-student-123" },
      { tenantId, email: "student@district.example", externalId: "clever-student-123" },
      {},
    ];
    for (const provider of ["clever", "classlink", "google", "unknown"]) {
      for (const payload of bodies) {
        assertRefused(await app.inject({ method: "POST", url: ROUTE(provider), payload }));
      }
    }
    assert.deepEqual(touched, []);
  } finally {
    await app.close();
  }
});

test("instant login refuses before the body is parsed, whatever the body or content type", async () => {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerLearnerSsoRoutes } = await import("../src/routes/learner-sso");
  const touched: string[] = [];
  const poisonDb = new Proxy(
    {},
    {
      get(_target, prop) {
        touched.push(String(prop));
        throw new Error(`instant login must not touch the database (db.${String(prop)})`);
      },
    },
  );
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = poisonDb;
  await registerLearnerSsoRoutes(app);
  await app.ready();
  try {
    const tenantId = crypto.randomUUID();
    const json = JSON.stringify({ tenantId, email: "student@district.example" });
    // Without the onRequest refusal Fastify's body parser answers these first:
    // 400 for malformed or empty JSON, 415 for a content type it has no parser
    // for, 413 for a body over the limit (1 MiB by default).
    const cases: Array<{ name: string; headers?: Record<string, string>; payload?: string }> = [
      { name: "malformed JSON", headers: { "content-type": "application/json" }, payload: "{" },
      { name: "empty JSON body", headers: { "content-type": "application/json" }, payload: "" },
      { name: "JSON that is not an object", headers: { "content-type": "application/json" }, payload: "null" },
      { name: "XML", headers: { "content-type": "application/xml" }, payload: "<login/>" },
      { name: "form encoded", headers: { "content-type": "application/x-www-form-urlencoded" }, payload: `tenantId=${tenantId}&email=student%40district.example` },
      { name: "multipart", headers: { "content-type": "multipart/form-data; boundary=x" }, payload: "--x--\r\n" },
      { name: "plain text", headers: { "content-type": "text/plain" }, payload: json },
      { name: "unknown content type", headers: { "content-type": "application/x-unknown" }, payload: json },
      { name: "oversized JSON", headers: { "content-type": "application/json" }, payload: JSON.stringify({ tenantId, email: "a".repeat(2 * 1024 * 1024) }) },
      { name: "no body and no content type" },
    ];
    for (const provider of ["clever", "classlink", "google", "unknown"]) {
      for (const c of cases) {
        const res = await app.inject({ method: "POST", url: ROUTE(provider), headers: c.headers, payload: c.payload });
        try {
          assertRefused(res);
        } catch (err) {
          throw new Error(`${provider}, ${c.name}: ${(err as Error).message}`);
        }
      }
    }
    assert.deepEqual(touched, []);
  } finally {
    await app.close();
  }
});

test(
  "instant login mints no session for a real rostered learner (Postgres)",
  { skip: SKIP_DB },
  async () => {
    const Fastify = (await import("fastify")).default;
    const cookie = (await import("@fastify/cookie")).default;
    const { createDb, closeDb, tenants, users, learners, sessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { registerLearnerSsoRoutes } = await import("../src/routes/learner-sso");
    const db = createDb(process.env.DATABASE_URL!);
    const app = Fastify();
    await app.register(cookie);
    (app as any).db = db;
    await registerLearnerSsoRoutes(app);
    await app.ready();

    const suffix = crypto.randomBytes(4).toString("hex");
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Instant SSO Closed ${Date.now()}-${suffix}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parentUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `guardian+${suffix}@example.com`, name: "Guardian", role: "PARENT" } as any)
      .returning();
    const learnerEmail = `rostered+${suffix}@district.example`;
    const externalId = `clever-${suffix}`;
    const [learnerUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: learnerEmail,
        name: "Rostered Learner",
        role: "LEARNER",
        externalId,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parentUser.id, name: "Rostered Learner" } as any)
      .returning();

    try {
      for (const payload of [
        { tenantId: tenant.id, email: learnerEmail },
        { tenantId: tenant.id, externalId },
      ]) {
        assertRefused(await app.inject({ method: "POST", url: ROUTE("clever"), payload }));
      }
      const minted = await db.select().from(sessions).where(eq(sessions.userId, learnerUser.id));
      assert.equal(minted.length, 0, "no session row may exist for the learner");
      const [after] = await db.select().from(users).where(eq(users.id, learnerUser.id));
      assert.equal(after.lastLoginAt ?? null, null, "the learner's last sign-in must not change");
      assert.equal(after.provisionedBy ?? null, learnerUser.provisionedBy ?? null);
    } finally {
      await db.delete(sessions).where(eq(sessions.userId, learnerUser.id));
      await db.delete(learners).where(eq(learners.id, learner.id));
      await app.close();
      await closeDb(db);
    }
  },
);

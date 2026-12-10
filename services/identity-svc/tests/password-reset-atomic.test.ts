import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { assertCheckEmail, proveRegistration } from "./helpers/public-registration.js";

test("password recovery commits one password, one history entry and one receipt", {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const { default: Fastify } = await import("fastify");
  const { default: cookie } = await import("@fastify/cookie");
  const { createDb, closeDb, users, sessions, passwordHistory, passwordResetTokens, auditEvents } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  app.decorate("db", db);
  await registerAuthRoutes(app);
  try {
    const email = "reset-" + randomUUID() + "@example.test";
    const password = "River*Orange75Waves";
    const post = (path: string, payload: Record<string, string>) =>
      app.inject({ method: "POST", url: "/api/auth/" + path, payload });
    assertCheckEmail(await post("register", { email, password, role: "PARENT", name: "Local Family" }));
    await proveRegistration(app, email);
    const [owner] = await db.select().from(users).where(eq(users.email, email));
    assert.ok(owner);
    const ownerId = owner.id;
    const login = (candidate: string) => post("login", { email, password: candidate });
    assert.equal((await login(password)).statusCode, 200);
    async function issue(ttl = 60000) {
      const token = randomUUID();
      const [row] = await db.insert(passwordResetTokens).values({
        userId: ownerId, tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + ttl),
      }).returning();
      assert.ok(row);
      return { token, id: row.id };
    }
    const reset = (token: string, newPassword: string) => post("reset-password", { token, newPassword });
    const snapshot = async () => ({
      history: (await db.select().from(passwordHistory).where(eq(passwordHistory.userId, ownerId))).length,
      sessions: (await db.select().from(sessions).where(eq(sessions.userId, ownerId))).length,
      receipts: (await db.select().from(auditEvents).where(and(eq(auditEvents.userId, ownerId),
        eq(auditEvents.eventType, "PASSWORD_RESET_COMPLETED")))).length,
      hash: (await db.select().from(users).where(eq(users.id, ownerId)))[0]!.passwordHash,
    });
    const next = ["Orange*Piano94Swan", "9Canoe!Strong3Bird"];
    const before = await snapshot();
    await t.test("expired and weak requests cannot consume a usable reset", async () => {
      const expired = await issue(-1000);
      assert.equal((await reset(expired.token, next[0]!)).statusCode, 400);
      const valid = await issue();
      assert.equal((await reset(valid.token, "password")).statusCode, 400);
      const [after] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.id, valid.id));
      assert.equal(after?.usedAt, null);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("a failed revocation rolls back the password, history and token", async () => {
      const link = await issue();
      // Inject one transaction failure at session revocation on this test connection.
      const original = db.transaction.bind(db);
      const failing = new Proxy(db, {
        get(target, key) {
          if (key !== "transaction") return Reflect.get(target, key);
          return (run: Parameters<typeof original>[0]) => original(tx => run(new Proxy(tx, {
            get(inner, prop) {
              if (prop === "delete") return () => { throw new Error("revocation unavailable"); };
              return Reflect.get(inner, prop);
            },
          })));
        },
      });
      Object.assign(app, { db: failing });
      try {
        assert.equal((await reset(link.token, next[0]!)).statusCode, 500);
      } finally {
        Object.assign(app, { db });
      }
      assert.deepEqual(await snapshot(), before);
      const [after] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.id, link.id));
      assert.equal(after?.usedAt, null);
    });
    await t.test("simultaneous requests can redeem the same link once", async () => {
      const link = await issue();
      const results = await Promise.all(next.map(candidate => reset(link.token, candidate)));
      assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 400]);
      const winner = results.findIndex(r => r.statusCode === 200);
      const after = await snapshot();
      assert.equal(after.sessions, 0);
      assert.equal(after.history, before.history + 1);
      assert.equal(after.receipts, before.receipts + 1);
      assert.equal((await reset(link.token, "More!Apples34Star")).statusCode, 400);
      assert.equal((await login(password)).statusCode, 401);
      assert.equal((await login(next[1 - winner]!)).statusCode, 401);
      assert.equal((await login(next[winner]!)).statusCode, 200);
    });
  } finally {
    await app.close();
    await closeDb(db);
  }
});

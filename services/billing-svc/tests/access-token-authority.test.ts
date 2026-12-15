/**
 * R7 end to end in billing-svc: buildApp installs the per-request
 * access-token authority (packages/db platform-authority.ts), so the session
 * deletions and deactivations identity-svc's account mutations make (R1-R6)
 * refuse a finance operator's bearer on its very next billing-svc request
 * instead of at its 15-minute expiry.
 *
 * The mutation is POST /api/billing/admin/coupons on the real buildApp
 * against real Postgres: with a live session the coupon is created (201);
 * after the session is deleted, the account deactivated or its role changed,
 * the same bearer is a 401 and no coupon is written.
 *
 * Skips without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

const SKIP = !process.env.DATABASE_URL;

let identityStub: http.Server | null = null;
const prevIdentityUrl = process.env.IDENTITY_SVC_URL;
before(async () => {
  if (SKIP) return;
  identityStub = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const valid = body.token === "valid-step-up" && body.scope === "config:update";
      res.writeHead(valid ? 200 : 401, { "content-type": "application/json" });
      res.end(JSON.stringify(valid ? { valid: true, jti: crypto.randomUUID(), scope: body.scope } : { valid: false, reason: "missing_or_invalid" }));
    });
  });
  await new Promise<void>((resolve) => identityStub!.listen(0, "127.0.0.1", resolve));
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${(identityStub.address() as AddressInfo).port}`;
});
after(async () => {
  if (identityStub) await new Promise<void>((resolve) => identityStub!.close(() => resolve()));
  if (prevIdentityUrl === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = prevIdentityUrl;
});

test("billing-svc: a revoked, deactivated or re-roled finance operator's bearer is refused on the next mutation", { skip: SKIP }, async () => {
  const { buildApp } = await import("../src/index.js");
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const { signJWT, accessTokenAuthorityInstalled } = await import("@aivo/security");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = await buildApp({}, db as never);
  try {
    await app.ready();
    assert.equal(accessTokenAuthorityInstalled(), true, "buildApp installs the authority check");

    const operator = async () => {
      const [u] = await db
        .insert(dbm.users)
        .values({
          email: `r7-billing-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.test`,
          name: "R7 Finance",
          role: "FINANCE",
          tenantId: null,
          passwordHash: "argon2-placeholder-never-verified",
        } as never)
        .returning();
      const [s] = await db
        .insert(dbm.sessions)
        .values({ userId: u.id, refreshToken: crypto.randomBytes(24).toString("hex"), expiresAt: new Date(Date.now() + 3_600_000) } as never)
        .returning();
      const token = await signJWT({
        sub: u.id, role: "FINANCE", email: u.email, token_use: "access", sid: s.id, availableRoles: ["FINANCE"],
      } as never);
      return { user: u, sid: s.id as string, auth: `Bearer ${token}` };
    };
    const createCoupon = (auth: string, code: string) =>
      app.inject({
        method: "POST",
        url: "/api/billing/admin/coupons",
        headers: {
          authorization: auth,
          "content-type": "application/json",
          "idempotency-key": `r7-billing-${crypto.randomUUID()}`,
          "x-step-up-token": "valid-step-up",
        },
        payload: JSON.stringify({ code, couponType: "DISCOUNT", discountPct: 10 }),
      });
    const couponExists = async (code: string) => {
      const res: any = await db.execute(orm.sql`SELECT 1 FROM billing_coupons WHERE code = ${code}`);
      return (Array.isArray(res) ? res : res.rows).length === 1;
    };

    const revocations: Array<[string, (op: Awaited<ReturnType<typeof operator>>) => Promise<unknown>]> = [
      ["session deleted (sign-out / R1-R6 session revocation)", (op) => db.delete(dbm.sessions).where(orm.eq(dbm.sessions.id, op.sid))],
      ["account deactivated", (op) => db.update(dbm.users).set({ deactivatedAt: new Date() } as never).where(orm.eq(dbm.users.id, op.user.id))],
      ["role changed", (op) => db.update(dbm.users).set({ role: "SUPPORT" } as never).where(orm.eq(dbm.users.id, op.user.id))],
    ];
    for (const [label, revoke] of revocations) {
      const op = await operator();
      const tag = crypto.randomBytes(4).toString("hex").toUpperCase();
      const allowed = await createCoupon(op.auth, `R7_OK_${tag}`);
      assert.equal(allowed.statusCode, 201, `${label}: ${allowed.body}`);
      assert.equal(await couponExists(`R7_OK_${tag}`), true);

      await revoke(op);
      const refused = await createCoupon(op.auth, `R7_NO_${tag}`);
      assert.equal(refused.statusCode, 401, `${label}: ${refused.body}`);
      assert.deepEqual(refused.json(), { error: "invalid_token" });
      assert.equal(await couponExists(`R7_NO_${tag}`), false, `${label}: nothing is written for the refused bearer`);
    }
  } finally {
    await app.close();
    await dbm.closeDb(db);
  }
});

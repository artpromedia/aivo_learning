/**
 * Step-up email OTP single-use guarantee (red-team round 6).
 *
 * verifyEmailOtpForUser used to verify with a select and then consume with
 * an UNCHECKED delete — two concurrent verifies of the same code could
 * both return true (two step-up tokens from one emailed code). The consume
 * is now the guarded DELETE itself (RETURNING-checked), so exactly one
 * concurrent caller wins and exactly one row is consumed.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42step";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function seedUser(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `StepUp OTP ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `stepup-otp-${stamp()}@example.test`,
      name: "StepUp OTP Tester",
      role: "DISTRICT_ADMIN",
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
    } as any)
    .returning();
  return { tenant, user };
}

async function seedStepUpCode(db: any, userId: string, code: string) {
  const { mfaCodes } = await import("@aivo/db");
  const { hashOtpCode } = await import("@aivo/security");
  const [row] = await db
    .insert(mfaCodes)
    .values({
      userId,
      codeHash: hashOtpCode(code),
      purpose: "step-up",
      used: false,
      attempts: 0,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    } as any)
    .returning();
  return row;
}

async function cleanup(db: any, userId: string, tenantId: string) {
  const { users, tenants, mfaCodes } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(mfaCodes).where(eq(mfaCodes.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
}

test(
  "two concurrent verifies of the same step-up email OTP: exactly one wins, one consumption",
  { skip: SKIP },
  async () => {
    const { createDb, closeDb, mfaCodes } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { verifyEmailOtpForUser } = await import("../src/services/step-up.js");
    const db = createDb(process.env.DATABASE_URL!);
    const { tenant, user } = await seedUser(db);
    try {
      const row = await seedStepUpCode(db, user.id, "654321");

      const results = await Promise.all([
        verifyEmailOtpForUser(db, user.id, "654321"),
        verifyEmailOtpForUser(db, user.id, "654321"),
      ]);
      assert.deepEqual(
        [...results].sort(),
        [false, true],
        `exactly one winner, got ${JSON.stringify(results)}`,
      );

      const remaining = await db.select().from(mfaCodes).where(eq(mfaCodes.id, row.id));
      assert.equal(remaining.length, 0, "the code row was consumed exactly once");

      // A later replay of the consumed code also refuses.
      assert.equal(await verifyEmailOtpForUser(db, user.id, "654321"), false);
    } finally {
      await cleanup(db, user.id, tenant.id);
      await closeDb(db);
    }
  },
);

test(
  "a single verify still succeeds and consumes the code",
  { skip: SKIP },
  async () => {
    const { createDb, closeDb, mfaCodes } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { verifyEmailOtpForUser } = await import("../src/services/step-up.js");
    const db = createDb(process.env.DATABASE_URL!);
    const { tenant, user } = await seedUser(db);
    try {
      const row = await seedStepUpCode(db, user.id, "112233");
      assert.equal(await verifyEmailOtpForUser(db, user.id, "112233"), true);
      const remaining = await db.select().from(mfaCodes).where(eq(mfaCodes.id, row.id));
      assert.equal(remaining.length, 0, "consumed");
      assert.equal(await verifyEmailOtpForUser(db, user.id, "112233"), false, "single-use");
    } finally {
      await cleanup(db, user.id, tenant.id);
      await closeDb(db);
    }
  },
);

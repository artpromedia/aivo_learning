/**
 * B15 (G-049): the daily `billing.addon-grace-expiry` job flips tutor add-on
 * rows whose grace has ended to `expired`, leaves live grace and active rows
 * alone, audits per tenant, and is idempotent. (The read-time
 * grace_ends_at check is covered in @aivo/billing-entitlements
 * tests/grace-and-unmapped.test.ts.) Postgres-backed; skips without
 * DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP)
  throw new Error("add-on grace expiry tests require real Postgres");

let db: any;
let schema: any;
let runAddonGraceExpiry: typeof import("../src/jobs/addon-grace-expiry.js").runAddonGraceExpiry;

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  ({ runAddonGraceExpiry } = await import("../src/jobs/addon-grace-expiry.js"));
});

after(async () => {
  if (db) await schema.closeDb(db);
});

async function seed() {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `b15-grace-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Grace parent", email: `grace-${suffix}@b15.test`, role: "PARENT" })
    .returning();
  const now = Date.now();
  const rows = await db
    .insert(schema.tutorSubscriptions)
    .values([
      {
        tenantId: tenant.id,
        userId: parent.id,
        tutorSku: "ADDON_TUTOR_CODING",
        status: "grace_period",
        graceEndsAt: new Date(now - 60_000),
      },
      {
        tenantId: tenant.id,
        userId: parent.id,
        tutorSku: "ADDON_TUTOR_SCIENCE",
        status: "grace_period",
        graceEndsAt: new Date(now + 3 * 86_400_000),
      },
      { tenantId: tenant.id, userId: parent.id, tutorSku: "ADDON_TUTOR_SEL", status: "active" },
    ])
    .returning();
  return { tenantId: tenant.id, rows };
}

async function statuses(tenantId: string) {
  const rows = await db
    .select()
    .from(schema.tutorSubscriptions)
    .where(eq(schema.tutorSubscriptions.tenantId, tenantId));
  return Object.fromEntries(rows.map((r: any) => [r.tutorSku, r.status]));
}

test("expired grace → expired; live grace and active untouched; idempotent; audited", { skip: SKIP }, async () => {
  const { tenantId } = await seed();
  const first = await runAddonGraceExpiry(db);
  assert.ok(first.expired >= 1);
  assert.deepEqual(await statuses(tenantId), {
    ADDON_TUTOR_CODING: "expired",
    ADDON_TUTOR_SCIENCE: "grace_period",
    ADDON_TUTOR_SEL: "active",
  });
  const audits = await db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.eventType, "billing.addon.grace_expired"), eq(schema.auditEvents.tenantId, tenantId)));
  assert.equal(audits.length, 1);
  assert.deepEqual(audits[0].details.tutorSkus, ["ADDON_TUTOR_CODING"]);

  await runAddonGraceExpiry(db);
  assert.equal((await statuses(tenantId)).ADDON_TUTOR_CODING, "expired");
  const again = await db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.eventType, "billing.addon.grace_expired"), eq(schema.auditEvents.tenantId, tenantId)));
  assert.equal(again.length, 1, "a second run must not re-audit");

  // Clock past the remaining grace: the live one expires too.
  await runAddonGraceExpiry(db, { now: new Date(Date.now() + 4 * 86_400_000) });
  assert.equal((await statuses(tenantId)).ADDON_TUTOR_SCIENCE, "expired");
  assert.equal((await statuses(tenantId)).ADDON_TUTOR_SEL, "active");
});

test("the expired grace row frees the live-slot unique for a re-purchase", { skip: SKIP }, async () => {
  const { tenantId, rows } = await seed();
  await runAddonGraceExpiry(db);
  // tutor_subs_user_sku_unique covers only active/grace_period rows.
  await db.insert(schema.tutorSubscriptions).values({
    tenantId,
    userId: rows[0].userId,
    tutorSku: "ADDON_TUTOR_CODING",
    status: "active",
  });
  const coding = await db
    .select()
    .from(schema.tutorSubscriptions)
    .where(
      and(eq(schema.tutorSubscriptions.tenantId, tenantId), eq(schema.tutorSubscriptions.tutorSku, "ADDON_TUTOR_CODING")),
    );
  assert.deepEqual(coding.map((r: any) => r.status).sort(), ["active", "expired"]);
});

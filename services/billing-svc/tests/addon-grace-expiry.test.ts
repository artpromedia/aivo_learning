/**
 * G-049 / B15: a tutor add-on in `grace_period` stops granting at its
 * `grace_ends_at`.
 *
 *   - write time: the daily `billing.addon-grace-expiry` job flips
 *     `grace_period` rows whose `grace_ends_at` has been reached
 *     (`<= now`) to `expired`, leaves live grace, active and legacy
 *     NULL-end grace rows alone, writes one audit event per tenant with only
 *     that tenant's rows, and is idempotent;
 *   - read time: GET /api/billing/entitlements/:tenantId stops listing an
 *     add-on whose grace ended even while the row still reads `grace_period`.
 *
 * Real migrated Postgres; skipped when DATABASE_URL is unset. The job is
 * global by design, so the clock is only ever injected at or before a time
 * this file seeded (never in the future), and every assertion reads only this
 * file's own synthetic tenants.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) {
  throw new Error("tutor add-on grace expiry tests require real Postgres");
}

const HOUR = 3_600_000;

let db: any;
let schema: any;
let job: typeof import("../src/jobs/addon-grace-expiry.js");

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  job = await import("../src/jobs/addon-grace-expiry.js");
});

after(async () => {
  if (db) await schema.closeDb(db);
});

async function seedTenant(
  label: string,
  addons: Array<{ tutorSku: string; status: string; graceEndsAt?: Date | null }>,
) {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `g049-${label}-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "Grace Parent",
      email: `g049-${label}-${suffix}@grace.test.local`,
      role: "PARENT",
    } as any)
    .returning();
  if (addons.length) {
    await db.insert(schema.tutorSubscriptions).values(
      addons.map((a) => ({
        tenantId: tenant.id,
        userId: parent.id,
        tutorSku: a.tutorSku,
        status: a.status,
        graceEndsAt: a.graceEndsAt ?? null,
        deactivatedAt: a.status === "grace_period" ? new Date(Date.now() - 7 * 24 * HOUR) : null,
      })),
    );
  }
  return { tenantId: tenant.id as string, parentId: parent.id as string };
}

async function statuses(tenantId: string): Promise<Record<string, string>> {
  const rows = await db
    .select()
    .from(schema.tutorSubscriptions)
    .where(eq(schema.tutorSubscriptions.tenantId, tenantId));
  return Object.fromEntries(rows.map((r: any) => [r.tutorSku, r.status]));
}

async function graceAudits(tenantId: string) {
  return db
    .select()
    .from(schema.auditEvents)
    .where(
      and(
        eq(schema.auditEvents.eventType, "billing.addon.grace_expired"),
        eq(schema.auditEvents.tenantId, tenantId),
      ),
    );
}

test(
  "the job flips a grace row at its end, not 1 ms before; live, active and NULL-end rows stay",
  { skip: SKIP },
  async () => {
    // A fixed end well in the past, so injecting it as `now` never runs the
    // global job ahead of real time.
    const end = new Date(Math.floor((Date.now() - 2 * HOUR) / 1000) * 1000);
    const { tenantId } = await seedTenant("boundary", [
      { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: end },
      { tutorSku: "ADDON_TUTOR_SCIENCE", status: "grace_period", graceEndsAt: new Date(Date.now() + 3 * 24 * HOUR) },
      { tutorSku: "ADDON_TUTOR_SEL", status: "active" },
      { tutorSku: "ADDON_TUTOR_SPEECH", status: "grace_period", graceEndsAt: null },
    ]);

    // 1 ms before the end: still in grace.
    await job.runAddonGraceExpiry(db, { now: new Date(end.getTime() - 1) });
    assert.equal((await statuses(tenantId)).ADDON_TUTOR_CODING, "grace_period");
    assert.equal((await graceAudits(tenantId)).length, 0);

    // Exactly at the end: grace is over.
    const first = await job.runAddonGraceExpiry(db, { now: end });
    assert.ok(first.expired >= 1);
    assert.equal(first.failedTenants, 0);
    assert.deepEqual(await statuses(tenantId), {
      ADDON_TUTOR_CODING: "expired",
      ADDON_TUTOR_SCIENCE: "grace_period",
      ADDON_TUTOR_SEL: "active",
      // A legacy grace row with no end date is never expired by the job.
      ADDON_TUTOR_SPEECH: "grace_period",
    });

    // The grace start stamp is kept; the audit carries the expiry.
    const [coding] = await db
      .select()
      .from(schema.tutorSubscriptions)
      .where(
        and(
          eq(schema.tutorSubscriptions.tenantId, tenantId),
          eq(schema.tutorSubscriptions.tutorSku, "ADDON_TUTOR_CODING"),
        ),
      );
    assert.ok(coding.deactivatedAt instanceof Date);
    assert.ok(coding.deactivatedAt.getTime() < end.getTime());

    const audits = await graceAudits(tenantId);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].resourceType, "billing");
    assert.deepEqual(audits[0].details.tutorSkus, ["ADDON_TUTOR_CODING"]);
    assert.equal(audits[0].details.expired, 1);
    assert.equal(audits[0].details.expiredAt, end.toISOString());

    // Idempotent: a later run (real clock) neither re-flips nor re-audits.
    await job.runAddonGraceExpiry(db);
    assert.equal((await statuses(tenantId)).ADDON_TUTOR_CODING, "expired");
    assert.equal((await statuses(tenantId)).ADDON_TUTOR_SCIENCE, "grace_period");
    assert.equal((await graceAudits(tenantId)).length, 1, "a second run must not re-audit");
  },
);

test("tenant isolation: each tenant's audit names only its own rows", { skip: SKIP }, async () => {
  const ended = new Date(Date.now() - HOUR);
  const a = await seedTenant("iso-a", [
    { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: ended },
    { tutorSku: "ADDON_TUTOR_ARTS", status: "grace_period", graceEndsAt: ended },
  ]);
  const b = await seedTenant("iso-b", [
    { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: new Date(Date.now() + HOUR) },
    { tutorSku: "ADDON_TUTOR_SEL", status: "active" },
  ]);
  const c = await seedTenant("iso-c", [
    { tutorSku: "ADDON_TUTOR_SCIENCE", status: "grace_period", graceEndsAt: ended },
  ]);

  await job.runAddonGraceExpiry(db);

  assert.deepEqual(await statuses(a.tenantId), {
    ADDON_TUTOR_CODING: "expired",
    ADDON_TUTOR_ARTS: "expired",
  });
  assert.deepEqual(await statuses(b.tenantId), {
    ADDON_TUTOR_CODING: "grace_period",
    ADDON_TUTOR_SEL: "active",
  });
  assert.deepEqual(await statuses(c.tenantId), { ADDON_TUTOR_SCIENCE: "expired" });

  const auditsA = await graceAudits(a.tenantId);
  const auditsC = await graceAudits(c.tenantId);
  assert.equal(auditsA.length, 1);
  assert.deepEqual(auditsA[0].details.tutorSkus, ["ADDON_TUTOR_ARTS", "ADDON_TUTOR_CODING"]);
  assert.equal(auditsA[0].resourceId, a.tenantId);
  assert.equal(auditsC.length, 1);
  assert.deepEqual(auditsC[0].details.tutorSkus, ["ADDON_TUTOR_SCIENCE"]);
  assert.equal((await graceAudits(b.tenantId)).length, 0);
});

test("a tenant whose flip + audit transaction fails is left untouched; others proceed", { skip: SKIP }, async () => {
  const ended = new Date(Date.now() - HOUR);
  const bad = await seedTenant("fail", [
    { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: ended },
  ]);
  const good = await seedTenant("ok", [
    { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: ended },
  ]);
  // Wrap the real db: the audit insert inside the bad tenant's transaction
  // throws, so its UPDATE must roll back with it.
  const wrapped = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== "transaction") return Reflect.get(target, prop, receiver);
      return (fn: (tx: any) => Promise<unknown>) =>
        target.transaction(async (tx: any) => {
          const result: any = await fn(
            new Proxy(tx, {
              get(t, p, r) {
                if (p !== "transaction") return Reflect.get(t, p, r);
                return async (inner: (x: any) => Promise<unknown>) => {
                  const [row] = await t
                    .select({ tenantId: schema.tutorSubscriptions.tenantId })
                    .from(schema.tutorSubscriptions)
                    .where(
                      and(
                        eq(schema.tutorSubscriptions.tenantId, bad.tenantId),
                        eq(schema.tutorSubscriptions.status, "expired"),
                      ),
                    );
                  if (row) throw new Error("synthetic audit failure");
                  return t.transaction(inner);
                };
              },
            }),
          );
          return result;
        });
    },
  });

  const result = await job.runAddonGraceExpiry(wrapped);
  assert.ok(result.failedTenants >= 1);
  assert.equal((await statuses(bad.tenantId)).ADDON_TUTOR_CODING, "grace_period");
  assert.equal((await graceAudits(bad.tenantId)).length, 0);
  assert.equal((await statuses(good.tenantId)).ADDON_TUTOR_CODING, "expired");
  assert.equal((await graceAudits(good.tenantId)).length, 1);

  // The next (healthy) run finishes the job for the failed tenant.
  await job.runAddonGraceExpiry(db);
  assert.equal((await statuses(bad.tenantId)).ADDON_TUTOR_CODING, "expired");
  assert.equal((await graceAudits(bad.tenantId)).length, 1);
});

test("GET /api/billing/entitlements stops counting an ended grace add-on before the job runs", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  // Seeded with the end already passed; the job is NOT run in this test.
  const { tenantId, parentId } = await seedTenant("read", [
    { tutorSku: "ADDON_TUTOR_CODING", status: "grace_period", graceEndsAt: new Date(Date.now() - 60_000) },
    { tutorSku: "ADDON_TUTOR_SCIENCE", status: "grace_period", graceEndsAt: new Date(Date.now() + HOUR) },
    { tutorSku: "ADDON_TUTOR_SPEECH", status: "grace_period", graceEndsAt: null },
    { tutorSku: "ADDON_TUTOR_ARTS", status: "expired" },
    { tutorSku: "ADDON_TUTOR_SEL", status: "active" },
  ]);
  const app = Fastify();
  registerPlanRoutes(app as any, db);
  await app.ready();
  try {
    const token = await signJWT({
      sub: parentId,
      role: "PARENT",
      email: "grace-parent@grace.test.local",
      tenantId,
      name: "Grace Parent",
    } as any);
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/entitlements/${tenantId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.deepEqual([...body.purchasedTutorSkus].sort(), [
      "ADDON_TUTOR_SCIENCE",
      "ADDON_TUTOR_SEL",
      "ADDON_TUTOR_SPEECH",
    ]);
    for (const sku of ["ADDON_TUTOR_SCIENCE", "ADDON_TUTOR_SEL", "ADDON_TUTOR_SPEECH"]) {
      assert.ok(body.effectiveTutorSkus.includes(sku), `${sku} should be effective`);
    }
    assert.equal(body.effectiveTutorSkus.includes("ADDON_TUTOR_CODING"), false);
    assert.equal(body.effectiveTutorSkus.includes("ADDON_TUTOR_ARTS"), false);
    // The row is untouched by the read.
    assert.equal((await statuses(tenantId)).ADDON_TUTOR_CODING, "grace_period");
  } finally {
    await app.close();
  }
});

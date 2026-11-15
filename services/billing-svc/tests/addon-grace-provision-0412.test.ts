/**
 * Migration 0412_tutor_addon_grace_provision (P14 + O21) against REAL
 * Postgres, running the statement text read from the migration file itself
 * (packages/db/drizzle/0412_tutor_addon_grace_provision.sql), not a copy.
 *
 * Pinned:
 *   - a grace row whose end passed (seven days ago, one second ago) or that
 *     has no end gets exactly (provision time + 7 days); so does a hand-edited
 *     ` Grace_Period ` spelling that the readers treat as grace;
 *   - a grace with time left (one hour, six days), an active, an expired and a
 *     canceled row are byte-for-byte unchanged; only tutor_subscriptions is
 *     written, and only its grace_ends_at;
 *   - the NOTICE reports the rows and tenants actually changed;
 *   - isTutorAddonGranting grants the provisioned rows now and stops one
 *     second after the new end; the expiry job run now expires none of them,
 *     and at the new end plus one second expires exactly them, one audit
 *     event per tenant;
 *   - a second run changes nothing until a grace lapses again;
 *   - the result does not depend on the session TimeZone (the column is
 *     timestamp WITHOUT time zone holding UTC wall time);
 *   - an empty table is safe.
 *
 * Isolation: the provision and the expiry job are global by design, and other
 * suites in this service seed grace rows concurrently. Every case therefore
 * runs inside ONE transaction that is rolled back at the end: it locks
 * tutor_subscriptions against concurrent writes (SHARE ROW EXCLUSIVE; reads
 * continue) so the counts are exact, and nothing it does (including running
 * the job with a future clock) is ever committed.
 *
 * Skipped when DATABASE_URL is unset; AIVO_REQUIRE_REAL_DB=1 makes that fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq, inArray, sql } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) {
  throw new Error("0412 tutor add-on grace provision tests require real Postgres");
}

const SECOND = 1000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MIGRATION_TAG = "0412_tutor_addon_grace_provision";
const MIGRATION_SQL = readFileSync(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../packages/db/drizzle",
    `${MIGRATION_TAG}.sql`,
  ),
  "utf8",
);

let client: ReturnType<typeof postgres>;
let db: any;
let schema: any;
let status: typeof import("@aivo/billing-entitlements");
let job: typeof import("../src/jobs/addon-grace-expiry.js");
const notices: string[] = [];

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  status = await import("@aivo/billing-entitlements");
  job = await import("../src/jobs/addon-grace-expiry.js");
  client = postgres(process.env.DATABASE_URL!, {
    max: 1,
    onnotice: (n: any) => {
      if (typeof n?.message === "string") notices.push(n.message);
    },
  });
  db = drizzle(client);
});

after(async () => {
  await client?.end({ timeout: 5 });
});

const ROLLBACK = new Error("rollback (test)");
async function rolledBack(fn: (tx: any) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx: any) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

/** Run the migration file's statement and return the counts its NOTICE printed. */
async function provision(tx: any): Promise<{ rows: number; tenants: number; noncanonical: number }> {
  notices.length = 0;
  await tx.execute(sql.raw(MIGRATION_SQL));
  const line = notices.find((m) => m.startsWith(`${MIGRATION_TAG}:`));
  assert.ok(line, `0412 printed no NOTICE (got ${JSON.stringify(notices)})`);
  const m =
    /: (\d+) tutor add-on row\(s\) across (\d+) tenant\(s\) given seven days of grace, until .+ UTC \((\d+) with a non-canonical status spelling\)$/.exec(
      line,
    );
  assert.ok(m, `unexpected NOTICE: ${line}`);
  return { rows: Number(m[1]), tenants: Number(m[2]), noncanonical: Number(m[3]) };
}

/** Every tutor_subscriptions row as its full JSON text, keyed by id. */
async function snapshot(tx: any): Promise<Map<string, { json: string; tenantId: string; status: string | null }>> {
  const rows = await tx.execute(
    sql`SELECT id::text AS id, tenant_id::text AS tenant_id, status, row_to_json(t)::text AS json FROM tutor_subscriptions t`,
  );
  return new Map(
    (rows as any[]).map((r) => [r.id, { json: r.json, tenantId: r.tenant_id, status: r.status }]),
  );
}

/** Rows inserted/updated/deleted per table so far in this transaction. */
async function writesByTable(tx: any): Promise<Map<string, number>> {
  const rows = await tx.execute(
    sql`SELECT relname, (n_tup_ins + n_tup_upd + n_tup_del)::int AS n FROM pg_stat_xact_user_tables`,
  );
  return new Map((rows as any[]).map((r) => [r.relname, Number(r.n)]));
}

async function seedTenant(label: string) {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `p0412-${label}-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "Provision Parent",
      email: `p0412-${label}-${suffix}@grace.test.local`,
      role: "PARENT",
    } as any)
    .returning();
  return { tenantId: tenant.id as string, userId: parent.id as string };
}

async function seedUser(tenantId: string, label: string) {
  const suffix = randomUUID().slice(0, 8);
  const [user] = await db
    .insert(schema.users)
    .values({
      tenantId,
      name: "Provision Parent",
      email: `p0412-${label}-${suffix}@grace.test.local`,
      role: "PARENT",
    } as any)
    .returning();
  return { tenantId, userId: user.id as string };
}

async function addAddon(
  tx: any,
  owner: { tenantId: string; userId: string },
  tutorSku: string,
  rowStatus: string,
  graceEndsAt: Date | null,
): Promise<string> {
  const [row] = await tx
    .insert(schema.tutorSubscriptions)
    .values({
      tenantId: owner.tenantId,
      userId: owner.userId,
      tutorSku,
      status: rowStatus,
      graceEndsAt,
      deactivatedAt: rowStatus === "active" ? null : new Date(Date.now() - 14 * DAY),
    })
    .returning({ id: schema.tutorSubscriptions.id });
  return row.id as string;
}

async function graceAudits(tx: any, tenantId: string) {
  return tx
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
  "0412 gives lapsed and end-less grace rows seven days, leaves every other row alone, and the rule and job end them",
  { skip: SKIP },
  async () => {
    // Tenants and users are committed (the job's audit references them);
    // every add-on row is created inside the rolled-back transaction.
    const a = await seedTenant("a");
    const b = await seedTenant("b");
    // Own users for the whitespace-spelling rows, so they cannot collide
    // with tenant a's rows of the same SKU.
    const aNbsp = await seedUser(a.tenantId, "nbsp");
    const aVt = await seedUser(a.tenantId, "vt");
    const aV = await seedUser(a.tenantId, "v");

    await rolledBack(async (tx) => {
      // A session TimeZone far from UTC: a statement that used the session
      // zone instead of UTC would be 14 hours off.
      await tx.execute(sql`SET LOCAL TimeZone = 'Pacific/Kiritimati'`);
      await tx.execute(sql`LOCK TABLE tutor_subscriptions IN SHARE ROW EXCLUSIVE MODE`);

      const t0 = Date.now();
      const ids = {
        sevenDaysPast: await addAddon(tx, a, "ADDON_TUTOR_CODING", "grace_period", new Date(t0 - 7 * DAY)),
        oneSecondPast: await addAddon(tx, a, "ADDON_TUTOR_SCIENCE", "grace_period", new Date(t0 - SECOND)),
        noEnd: await addAddon(tx, a, "ADDON_TUTOR_SPEECH", "grace_period", null),
        variantNoEnd: await addAddon(tx, a, "ADDON_TUTOR_HISTORY", " Grace_Period ", null),
        // Whitespace the readers' String.prototype.trim() strips but an
        // ASCII-only SQL trim does not: they read as grace and, with no end,
        // would grant for ever unless 0412 provisions them.
        nbspNoEnd: await addAddon(tx, aNbsp, "ADDON_TUTOR_HISTORY", " grace_period　", null),
        vtNoEnd: await addAddon(tx, aVt, "ADDON_TUTOR_HISTORY", "\u000bgrace_period﻿", null),
        // The letter v is not whitespace: the readers read this row as
        // `inactive`, so 0412 must not touch it.
        letterV: await addAddon(tx, aV, "ADDON_TUTOR_HISTORY", "vgrace_periodv", null),
        oneHourLeft: await addAddon(tx, a, "ADDON_TUTOR_ARTS", "grace_period", new Date(t0 + HOUR)),
        sixDaysLeft: await addAddon(tx, a, "ADDON_TUTOR_SEL", "grace_period", new Date(t0 + 6 * DAY)),
        active: await addAddon(tx, a, "ADDON_TUTOR_MATH", "active", null),
        expired: await addAddon(tx, a, "ADDON_TUTOR_ELA", "expired", new Date(t0 - 7 * DAY)),
        canceled: await addAddon(tx, a, "ADDON_TUTOR_ELA", "canceled", null),
        otherTenantPast: await addAddon(tx, b, "ADDON_TUTOR_CODING", "grace_period", new Date(t0 - 2 * DAY)),
        otherTenantActive: await addAddon(tx, b, "ADDON_TUTOR_MATH", "active", null),
      };
      const provisioned = [
        ids.sevenDaysPast,
        ids.oneSecondPast,
        ids.noEnd,
        ids.variantNoEnd,
        ids.nbspNoEnd,
        ids.vtNoEnd,
        ids.otherTenantPast,
      ];
      const noncanonicalIds = [ids.variantNoEnd, ids.nbspNoEnd, ids.vtNoEnd];
      const canonicalProvisioned = provisioned.filter((id) => !noncanonicalIds.includes(id));
      const untouched = [
        ids.letterV,
        ids.oneHourLeft,
        ids.sixDaysLeft,
        ids.active,
        ids.expired,
        ids.canceled,
        ids.otherTenantActive,
      ];

      const before = await snapshot(tx);
      const writesBefore = await writesByTable(tx);
      const counts = await provision(tx);
      const writesAfter = await writesByTable(tx);
      const afterRun = await snapshot(tx);

      // What changed, over the WHOLE table (other suites' rows included).
      const changed = [...afterRun.keys()].filter((id) => afterRun.get(id)!.json !== before.get(id)!.json);
      assert.equal(before.size, afterRun.size, "no row was added or removed");
      for (const id of provisioned) assert.ok(changed.includes(id), `row ${id} must be provisioned`);
      for (const id of untouched) {
        assert.equal(afterRun.get(id)!.json, before.get(id)!.json, `row ${id} must be byte-for-byte unchanged`);
      }
      for (const id of changed) {
        // Only rows in grace, and only their grace_ends_at.
        assert.equal(before.get(id)!.status?.trim().toLowerCase(), "grace_period");
        const was = JSON.parse(before.get(id)!.json);
        const now = JSON.parse(afterRun.get(id)!.json);
        delete was.grace_ends_at;
        delete now.grace_ends_at;
        assert.deepEqual(now, was, `row ${id}: only grace_ends_at may change`);
      }
      // The NOTICE reports exactly what changed.
      assert.equal(counts.rows, changed.length);
      assert.equal(counts.tenants, new Set(changed.map((id) => afterRun.get(id)!.tenantId)).size);
      assert.equal(
        counts.noncanonical,
        changed.filter((id) => afterRun.get(id)!.status !== "grace_period").length,
      );
      assert.ok(counts.rows >= 7 && counts.tenants >= 2 && counts.noncanonical >= 3);
      // No other table was written.
      for (const [rel, n] of writesAfter) {
        const delta = n - (writesBefore.get(rel) ?? 0);
        if (rel === "tutor_subscriptions") assert.equal(delta, changed.length);
        else assert.equal(delta, 0, `0412 wrote to ${rel}`);
      }

      // The new end is exactly the provision time (transaction start, UTC
      // wall time) plus seven days, and close to the wall clock + 7 days.
      const [exact] = await tx.execute(
        sql`SELECT count(*)::int AS n FROM tutor_subscriptions
             WHERE id IN (${sql.join(provisioned.map((id) => sql`${id}::uuid`), sql`, `)})
               AND grace_ends_at = (now() AT TIME ZONE 'UTC') + interval '7 days'`,
      );
      assert.equal(exact.n, provisioned.length);
      const rows: any[] = await tx
        .select()
        .from(schema.tutorSubscriptions)
        .where(inArray(schema.tutorSubscriptions.id, provisioned));
      const newEnd = rows[0].graceEndsAt as Date;
      for (const r of rows) {
        assert.equal((r.graceEndsAt as Date).getTime(), newEnd.getTime());
        assert.ok(
          Math.abs(r.graceEndsAt.getTime() - (t0 + 7 * DAY)) < 60 * SECOND,
          `end ${r.graceEndsAt.toISOString()} is not seven days from ${new Date(t0).toISOString()}`,
        );
      }

      // Read time: the one predicate grants them now, and stops one second
      // after the new end (the variant spelling through the readers'
      // normalization).
      const realNow = new Date();
      for (const r of rows) {
        const reading = { status: status.normalizeTutorSubscriptionStatus(r.status), graceEndsAt: r.graceEndsAt };
        assert.equal(status.isTutorAddonGranting(reading, realNow), true, `${r.tutorSku} grants now`);
        assert.equal(
          status.isTutorAddonGranting(reading, new Date(newEnd.getTime() + SECOND)),
          false,
          `${r.tutorSku} stops one second after the new end`,
        );
      }

      // A second run changes nothing (nothing has lapsed since).
      const second = await provision(tx);
      assert.deepEqual(second, { rows: 0, tenants: 0, noncanonical: 0 });
      const afterSecond = await snapshot(tx);
      for (const [id, v] of afterRun) assert.equal(afterSecond.get(id)!.json, v.json);

      // Write time. The job at the real clock expires none of them.
      await job.runAddonGraceExpiry(tx, { now: realNow });
      const statusOf = async (id: string) => {
        const [r] = await tx
          .select({ status: schema.tutorSubscriptions.status })
          .from(schema.tutorSubscriptions)
          .where(eq(schema.tutorSubscriptions.id, id));
        return r.status as string;
      };
      for (const id of canonicalProvisioned) assert.equal(await statusOf(id), "grace_period");
      assert.equal((await graceAudits(tx, a.tenantId)).length, 0);
      assert.equal((await graceAudits(tx, b.tenantId)).length, 0);

      // One millisecond before the new end: the rows with their own (earlier)
      // ends lapse; none of the provisioned rows does.
      await job.runAddonGraceExpiry(tx, { now: new Date(newEnd.getTime() - 1) });
      assert.equal(await statusOf(ids.oneHourLeft), "expired");
      assert.equal(await statusOf(ids.sixDaysLeft), "expired");
      for (const id of canonicalProvisioned) assert.equal(await statusOf(id), "grace_period");
      const auditsA1 = await graceAudits(tx, a.tenantId);
      assert.equal(auditsA1.length, 1);
      assert.deepEqual(auditsA1[0].details.tutorSkus, ["ADDON_TUTOR_ARTS", "ADDON_TUTOR_SEL"]);
      assert.equal((await graceAudits(tx, b.tenantId)).length, 0);

      // Seven days and one second after the provision: exactly the
      // provisioned rows expire, one audit event per tenant naming them.
      await job.runAddonGraceExpiry(tx, { now: new Date(newEnd.getTime() + SECOND) });
      for (const id of canonicalProvisioned) assert.equal(await statusOf(id), "expired");
      // The variant spelling is not the job's (exact) match; the readers
      // already stopped granting it at the end (asserted above).
      assert.equal(await statusOf(ids.variantNoEnd), " Grace_Period ");
      assert.equal(await statusOf(ids.nbspNoEnd), "\u00a0grace_period\u3000");
      assert.equal(await statusOf(ids.letterV), "vgrace_periodv");
      assert.equal(await statusOf(ids.active), "active");
      assert.equal(await statusOf(ids.otherTenantActive), "active");
      assert.equal(await statusOf(ids.canceled), "canceled");
      const auditsA = await graceAudits(tx, a.tenantId);
      const auditsB = await graceAudits(tx, b.tenantId);
      assert.equal(auditsA.length, 2, "tenant a: one event for this run (plus the earlier run's)");
      const lastA = auditsA.find((e: any) => e.details.tutorSkus.includes("ADDON_TUTOR_CODING"));
      assert.deepEqual(lastA.details.tutorSkus, ["ADDON_TUTOR_CODING", "ADDON_TUTOR_SCIENCE", "ADDON_TUTOR_SPEECH"]);
      assert.deepEqual(
        [...lastA.details.tutorSubscriptionIds].sort(),
        [ids.sevenDaysPast, ids.oneSecondPast, ids.noEnd].sort(),
      );
      assert.equal(auditsB.length, 1);
      assert.deepEqual(auditsB[0].details.tutorSubscriptionIds, [ids.otherTenantPast]);

      // The expired rows are never revived by a later run, and a grace that
      // lapses again is provisioned again (and only it).
      await tx
        .update(schema.tutorSubscriptions)
        .set({ graceEndsAt: new Date(Date.now() - HOUR) })
        .where(eq(schema.tutorSubscriptions.id, ids.variantNoEnd));
      const beforeThird = await snapshot(tx);
      const third = await provision(tx);
      const afterThird = await snapshot(tx);
      const changedThird = [...afterThird.keys()].filter(
        (id) => afterThird.get(id)!.json !== beforeThird.get(id)!.json,
      );
      assert.deepEqual(changedThird, [ids.variantNoEnd]);
      assert.deepEqual(third, { rows: 1, tenants: 1, noncanonical: 1 });
      for (const id of [...canonicalProvisioned, ids.expired, ids.oneHourLeft, ids.sixDaysLeft]) {
        assert.equal(await statusOf(id), "expired");
      }
    });

    // Rolled back: nothing of this test is left in the table.
    const [left] = await db.execute(
      sql`SELECT count(*)::int AS n FROM tutor_subscriptions WHERE tenant_id IN (${a.tenantId}::uuid, ${b.tenantId}::uuid)`,
    );
    assert.equal(left.n, 0);
  },
);

test("0412 is safe on an empty tutor_subscriptions table", { skip: SKIP }, async () => {
  await rolledBack(async (tx) => {
    // A temporary table of the same shape shadows public.tutor_subscriptions
    // for this transaction only (pg_temp is searched first), so the
    // migration's unqualified statement runs against an empty table.
    await tx.execute(
      sql`CREATE TEMP TABLE tutor_subscriptions (LIKE public.tutor_subscriptions INCLUDING ALL) ON COMMIT DROP`,
    );
    assert.deepEqual(await provision(tx), { rows: 0, tenants: 0, noncanonical: 0 });
  });
});

test("0412's trim set is exactly the characters the readers' String.prototype.trim() strips", () => {
  // normalizeTutorSubscriptionStatus trims with String.prototype.trim(); a
  // character it strips that 0412 does not would leave a grace row the
  // readers grant (for ever, with a NULL end) unprovisioned, and a character
  // 0412 strips that the readers keep would touch a row they read as
  // `inactive`.
  const jsTrim: number[] = [];
  for (let c = 0; c <= 0xffff; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    if (` ${String.fromCharCode(c)} `.trim() === "") jsTrim.push(c);
  }
  const body = MIGRATION_SQL.replace(/^\s*--.*$/gm, "");
  const sqlTrim = [...body.matchAll(/chr\((\d+)\)/g)].map((m) => Number(m[1])).sort((x, y) => x - y);
  assert.deepEqual(sqlTrim, jsTrim);
  assert.ok(!/E'[^']*\\v/.test(body), "E'\\v' is the letter v in PostgreSQL, not a vertical tab");
});

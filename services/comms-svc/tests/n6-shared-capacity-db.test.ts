/** SQL integration, not multi-process inference qualification. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createDb } from "@aivo/db";
import { sql } from "drizzle-orm";
const skip = !process.env.DATABASE_URL;
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N6 requires DATABASE_URL");
test(
  "T16–T17 independent callers share pool, tenant, background and queue ceilings; policy drift refuses",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    // Normal CI applies the migration first. The embedded local engine loads
    // table schemas only, so install precisely the same production function.
    const migration = await readFile(
      new URL(
        "../../../packages/db/drizzle/0324_shared_gateway_capacity.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const fn = migration.slice(migration.indexOf("CREATE FUNCTION"));
    await db.execute(
      sql.raw(fn.replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION")),
    );
    const pool = `synthetic-${randomUUID()}`;
    const policy = {
      pool_slots: 3,
      tenant_slots: 1,
      background_slots: 1,
      max_queued: 5,
      tenant_queued: 1,
      lease_seconds: 120,
    };
    const enter = async (
      id: string,
      tenant: string,
      work = "interactive",
      p = policy,
    ) => {
      const r: any = await db.execute(
        sql`SELECT aivo_capacity_enter(${id}::uuid,${pool},${tenant},${work},${JSON.stringify(p)}::jsonb,30) AS state`,
      );
      return (Array.isArray(r) ? r[0] : r.rows[0]).state;
    };
    const busy = randomUUID();
    const noisy = randomUUID();
    const background = randomUUID();
    const bulk = randomUUID();
    const other = randomUUID();
    assert.equal(await enter(busy, "school-a"), "active");
    assert.equal(await enter(noisy, "school-a"), "queued");
    assert.equal(await enter(randomUUID(), "school-a"), "tenant_queue_full");
    assert.equal(await enter(background, "school-b", "background"), "active");
    assert.equal(await enter(bulk, "school-c", "background"), "queued");
    assert.equal(await enter(other, "school-d"), "active"); // interactive reserve survives bulk demand
    assert.equal(
      await enter(randomUUID(), "school-e", "interactive", {
        ...policy,
        pool_slots: 4,
      }),
      "policy_mismatch",
    );
    await db.execute(
      sql`UPDATE model_serving_capacity_requests SET state='released' WHERE id=${busy}::uuid`,
    );
    assert.equal(await enter(noisy, "school-a"), "active");
    await db.execute(
      sql`UPDATE model_serving_capacity_requests SET lease_until=now()-interval '1 second' WHERE id=${background}::uuid`,
    );
    assert.equal(await enter(bulk, "school-c", "background"), "active");
    await (db as any).$client?.end?.();
  },
);

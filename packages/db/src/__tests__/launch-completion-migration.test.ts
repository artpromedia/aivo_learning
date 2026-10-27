import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createDb } from "../index.js";
import { sql } from "drizzle-orm";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test(
  "0353 down/up restores durable operations and erasure fences",
  { skip: !db },
  async () => {
    const up = await readFile(
      new URL(
        "../../drizzle/0353_launch_completion_operations.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const down = await readFile(
      new URL(
        "../../drizzle/down/0353_launch_completion_operations.down.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db!.transaction(async (tx) => {
      const count = () =>
        tx.execute(
          sql`SELECT count(*)::int n FROM pg_trigger WHERE tgname='aivo_privacy_erasure_fence'`,
        );
      const before = Number((await count())[0].n);
      assert.ok(before > 100);
      await tx.execute(sql.raw(down));
      assert.equal(Number((await count())[0].n), 0);
      assert.equal(
        (
          await tx.execute(
            sql`SELECT to_regclass('public.privacy_execution_jobs') name`,
          )
        )[0].name,
        null,
      );
      await tx.execute(sql.raw(up));
      assert.equal(Number((await count())[0].n), before);
    });
  },
);

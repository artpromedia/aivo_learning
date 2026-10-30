import { afterAll, test } from "vitest";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createDb } from "../index.js";
import { sql } from "drizzle-orm";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
afterAll(async () => {
  await (db as any)?.$client?.end?.();
});
test.skipIf(!db)(
  "0366 down/up restores erasure fences on the integrated subject tables",
  async () => {
    const tables = [
      "homework_artifacts",
      "learner_theme_uses",
      "lesson_preparation_requests",
      "lesson_readiness_subscriptions",
      "lesson_representation_requests",
      "speech_eval_attempts",
      "tutor_surface_operations",
    ];
    const up = await readFile(
      new URL(
        "../../drizzle/0366_integrated_subject_erasure_fences.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const down = await readFile(
      new URL(
        "../../drizzle/down/0366_integrated_subject_erasure_fences.down.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db!.transaction(async (tx) => {
      const fenced = async () => {
        const rows = await tx.execute(sql`
          SELECT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
          JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname='public' AND t.tgname='aivo_privacy_erasure_fence'
            AND t.tgenabled='O' AND NOT t.tgisinternal
            AND t.tgfoid='public.aivo_check_privacy_fence()'::regprocedure
            AND c.relname IN (${sql.join(
              tables.map((name) => sql`${name}`),
              sql`, `,
            )})
          ORDER BY c.relname
        `);
        return rows.map((row) => row.relname);
      };
      assert.deepEqual(await fenced(), tables);
      await tx.execute(sql.raw(down));
      assert.deepEqual(await fenced(), []);
      await tx.execute(sql.raw(up));
      assert.deepEqual(await fenced(), tables);
      await tx.execute(sql.raw(up));
      assert.deepEqual(await fenced(), tables);
    });
  },
);
test.skipIf(!db)(
  "0353 down/up restores durable operations and erasure fences",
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

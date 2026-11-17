import { afterAll, test } from "vitest";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createDb } from "../index.js";
import { sql } from "drizzle-orm";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
afterAll(async () => {
  await (db as any)?.$client?.end?.();
});
test("0418 references the canonical 0415 migration hash", async () => {
  const consent = await readFile(new URL("../../drizzle/0415_prek_observation_consent.sql", import.meta.url));
  const reconciliation = await readFile(new URL("../../drizzle/0418_reconcile_prek_observation_consent.sql", import.meta.url), "utf8");
  assert.ok(reconciliation.includes(createHash("sha256").update(consent).digest("hex")));
});
test.skipIf(!db)("0418 restores missing observation consent columns idempotently", async () => {
  const up = await readFile(new URL("../../drizzle/0418_reconcile_prek_observation_consent.sql", import.meta.url), "utf8");
  await db!.transaction(async (tx) => {
    await tx.execute(sql`CREATE TEMP TABLE prek_observation_evidence (id integer) ON COMMIT DROP`);
    await tx.execute(sql.raw(up));
    await tx.execute(sql.raw(up));
    const columns = await tx.execute(sql`
      SELECT attname, format_type(atttypid, atttypmod) AS column_type, attnotnull
      FROM pg_attribute
      WHERE attrelid = 'pg_temp.prek_observation_evidence'::regclass
        AND attname IN ('protocol_revision', 'consent_basis_ref')
        AND NOT attisdropped
      ORDER BY attname
    `);
    assert.deepEqual(columns.map((row) => ({
      name: row.attname,
      type: row.column_type,
      notNull: row.attnotnull,
    })), [
      { name: "consent_basis_ref", type: "character varying(160)", notNull: false },
      { name: "protocol_revision", type: "character varying(64)", notNull: false },
    ]);
  });
});
test.skipIf(!db)("0417 down/up restores recognition erasure fences idempotently", async () => {
  const up = await readFile(new URL("../../drizzle/0417_recognition_privacy_erasure_fences.sql", import.meta.url), "utf8");
  const down = await readFile(new URL("../../drizzle/down/0417_recognition_privacy_erasure_fences.down.sql", import.meta.url), "utf8");
  const tables = ["learner_knowledge_cards", "learner_recognition_grants", "learner_recognition_stamps"];
  await db!.transaction(async (tx) => {
    const fenced = async () => (await tx.execute(sql`
      SELECT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND t.tgname='aivo_privacy_erasure_fence'
        AND t.tgenabled='O' AND NOT t.tgisinternal
        AND t.tgfoid='public.aivo_check_privacy_fence()'::regprocedure
        AND c.relname IN (${sql.join(tables.map((name) => sql`${name}`), sql`, `)})
      ORDER BY c.relname`)).map((row) => row.relname);
    assert.deepEqual(await fenced(), tables);
    await tx.execute(sql.raw(down));
    assert.deepEqual(await fenced(), []);
    await tx.execute(sql.raw(up));
    assert.deepEqual(await fenced(), tables);
    await tx.execute(sql.raw(up));
    assert.deepEqual(await fenced(), tables);
  });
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
        "../../drizzle/0366_privacy_erasure_fence_backfill.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const down = await readFile(
      new URL(
        "../../drizzle/down/0366_privacy_erasure_fence_backfill.down.sql",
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
test.skipIf(!db)(
  "every subject-keyed table carries the erasure fence",
  async () => {
    // Same selection as 0353's fence loop: a table added later without the
    // trigger silently accepts writes for subjects under erasure.
    const unfenced = await db!.execute(sql`
      SELECT DISTINCT c.table_name name
        FROM information_schema.columns c
        JOIN information_schema.tables tbl
          ON tbl.table_schema = c.table_schema AND tbl.table_name = c.table_name AND tbl.table_type = 'BASE TABLE'
       WHERE c.table_schema = 'public'
         AND (c.column_name IN ('learner_id','user_id','child_id','subject_id','learner_ids')
              OR (c.table_name IN ('users','learners') AND c.column_name = 'id'))
         AND c.table_name NOT IN ('audit_events','admin_audit_log','dsar_events','privacy_execution_jobs','privacy_erasure_fences')
         AND NOT EXISTS (
           SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
            WHERE g.tgname = 'aivo_privacy_erasure_fence' AND n.nspname = c.table_schema AND r.relname = c.table_name)
       ORDER BY 1`);
    assert.deepEqual(
      unfenced.map((r: any) => r.name),
      [],
    );
  },
);

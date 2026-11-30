import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import postgres from "postgres";

const repair = readFileSync(new URL("../repair-staging-learner-district.sql", import.meta.url), "utf8");
let container;
let sql;
const fixtureId = "11111111-1111-4111-8111-111111111111";

before(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine")
    .withDatabase("aivo_staging")
    .start();
  sql = postgres(container.getConnectionUri(), { max: 1, onnotice: () => {} });
});

after(async () => {
  try {
    if (sql) await sql.end({ timeout: 5 });
  } finally {
    if (container) await container.stop();
  }
});

beforeEach(async () => {
  await sql.unsafe(`
    ROLLBACK;
    DROP VIEW IF EXISTS learner_district_view;
    DROP TABLE IF EXISTS learners, school_districts, parents;
    CREATE TABLE school_districts (id uuid PRIMARY KEY);
    CREATE TABLE parents (id uuid PRIMARY KEY);
    CREATE TABLE learners (
      id uuid PRIMARY KEY,
      district_id uuid CONSTRAINT learners_district_id_fkey
        REFERENCES school_districts(id) ON DELETE SET NULL,
      parent_id uuid REFERENCES parents(id)
    );
    INSERT INTO learners(id) VALUES ('${fixtureId}');
    CREATE SCHEMA IF NOT EXISTS drizzle;
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id integer, created_at bigint);
    TRUNCATE drizzle.__drizzle_migrations;
    INSERT INTO drizzle.__drizzle_migrations VALUES (340, 1792526401410);
  `);
});

async function columnType() {
  const [row] = await sql`
    SELECT format_type(atttypid, atttypmod) AS type FROM pg_attribute
    WHERE attrelid = 'public.learners'::regclass AND attname = 'district_id'`;
  return row.type;
}

test("restores the empty legacy column, preserves learners, other FKs and journal; retry is safe", async () => {
  const journal = await sql`SELECT * FROM drizzle.__drizzle_migrations`;
  await sql.unsafe(repair);
  assert.equal(await columnType(), "character varying(100)");
  assert.deepEqual([...await sql`SELECT id, district_id FROM learners`], [{ id: fixtureId, district_id: null }]);
  assert.deepEqual(await sql`SELECT * FROM drizzle.__drizzle_migrations`, journal);
  assert.deepEqual(
    [...await sql`SELECT conname FROM pg_constraint WHERE conrelid='learners'::regclass AND contype='f'`],
    [{ conname: "learners_parent_id_fkey" }],
  );
  await sql`UPDATE learners SET district_id = '4823640'`;
  await sql.unsafe(repair);
  assert.equal((await sql`SELECT district_id FROM learners`)[0].district_id, "4823640");
});

test("refuses existing district associations and leaves the legacy schema intact", async () => {
  await sql`INSERT INTO school_districts(id) VALUES (${fixtureId})`;
  await sql`UPDATE learners SET district_id=${fixtureId}`;
  await assert.rejects(sql.unsafe(repair), /district associations exist/);
  await sql.unsafe("ROLLBACK");
  assert.equal(await columnType(), "uuid");
  assert.equal((await sql`SELECT district_id FROM learners`)[0].district_id, fixtureId);
  assert.equal((await sql`SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid='learners'::regclass AND conname='learners_district_id_fkey'`)[0].n, 1);
});

test("refuses an unexpected foreign key without removing it", async () => {
  await sql.unsafe(`
    ALTER TABLE learners DROP CONSTRAINT learners_district_id_fkey;
    ALTER TABLE learners ADD CONSTRAINT learners_district_id_fkey
      FOREIGN KEY(district_id) REFERENCES school_districts(id) ON DELETE CASCADE;
  `);
  await assert.rejects(sql.unsafe(repair), /does not match the reviewed staging shape/);
  await sql.unsafe("ROLLBACK");
  assert.equal(await columnType(), "uuid");
  assert.equal((await sql`SELECT confdeltype FROM pg_constraint WHERE conrelid='learners'::regclass AND conname='learners_district_id_fkey'`)[0].confdeltype, "c");
});

test("refuses an unexpected column type", async () => {
  await sql.unsafe(`
    ALTER TABLE learners DROP CONSTRAINT learners_district_id_fkey;
    ALTER TABLE learners ALTER COLUMN district_id TYPE text USING district_id::text;
  `);
  await assert.rejects(sql.unsafe(repair), /unexpected learners.district_id type/);
  await sql.unsafe("ROLLBACK");
  assert.equal(await columnType(), "text");
});

test("rolls back the foreign-key removal if a dependent view blocks the type change", async () => {
  await sql.unsafe("CREATE VIEW learner_district_view AS SELECT district_id FROM learners");
  await assert.rejects(sql.unsafe(repair), /cannot alter type of a column used by a view/);
  await sql.unsafe("ROLLBACK");
  assert.equal(await columnType(), "uuid");
  assert.equal((await sql`SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid='learners'::regclass AND conname='learners_district_id_fkey'`)[0].n, 1);
});

test("refuses every other database, including production", async () => {
  await sql.unsafe("CREATE DATABASE aivo_prod");
  const url = new URL(container.getConnectionUri());
  url.pathname = "/aivo_prod";
  const other = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    await assert.rejects(other.unsafe(repair), /restricted to aivo_staging/);
  } finally {
    await other.end({ timeout: 5 });
  }
});

test("refuses while the migration advisory lock is held", async () => {
  const holder = postgres(container.getConnectionUri(), { max: 1, onnotice: () => {} });
  try {
    await holder.unsafe("BEGIN; SELECT pg_advisory_xact_lock(4242042042::bigint)");
    await assert.rejects(sql.unsafe(repair), /another migration or schema repair/);
    await sql.unsafe("ROLLBACK");
    assert.equal(await columnType(), "uuid");
  } finally {
    await holder.unsafe("ROLLBACK");
    await holder.end({ timeout: 5 });
  }
});

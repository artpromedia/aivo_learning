import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { learnerGoals, learnerReflections } from "../schema/learner-voice.js";
import { splitSqlStatements } from "../sql-statements.js";

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const up = readFileSync(path.join(DB_ROOT, "drizzle/0329_learner_voice.sql"), "utf8");
const down = readFileSync(path.join(DB_ROOT, "drizzle/down/0329_learner_voice.down.sql"), "utf8");
const districtTag = "0349_bx10_district_id_aliases";
const districtUp = readFileSync(path.join(DB_ROOT, `drizzle/${districtTag}.sql`), "utf8");
const districtDown = readFileSync(path.join(DB_ROOT, `drizzle/down/${districtTag}.down.sql`), "utf8");
let container: StartedPostgreSqlContainer | undefined;
let admin: Sql;
let client: Sql;
let databaseName: string;
let databaseUrl: string;
let harness: string | undefined;

// Each case gets a throwaway database on a Postgres server. With a database
// URL in the environment (the certification legs, and any machine without
// Docker), the cases use that URL's server, whose role needs CREATEDB; the
// URL's own database is never touched. Without one (the workspace shard on a
// CI runner), a Postgres 16 container is started instead.
const serverUrl = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;

beforeAll(async () => {
  if (!serverUrl) container = await new PostgreSqlContainer("postgres:16").start();
  admin = postgres(serverUrl ?? container!.getConnectionUri(), { max: 1, onnotice: () => {} });
}, 120_000);

beforeEach(async () => {
  databaseName = `migration_compat_${randomUUID().replaceAll("-", "")}`;
  await admin`CREATE DATABASE ${admin(databaseName)}`;
  const url = new URL(serverUrl ?? container!.getConnectionUri());
  url.pathname = `/${databaseName}`;
  databaseUrl = url.toString();
  client = postgres(databaseUrl, { max: 1, onnotice: () => {} });
});

afterEach(async () => {
  await client?.end();
  if (databaseName) await admin`DROP DATABASE ${admin(databaseName)}`;
  if (harness) rmSync(harness, { recursive: true, force: true });
  harness = undefined;
});

afterAll(async () => {
  await admin?.end();
  await container?.stop();
});

async function runSql(source: string) {
  await client.begin(async (tx) => {
    for (const statement of splitSqlStatements(source)) await tx.unsafe(statement);
  });
}

async function legacySnapshot() {
  return {
    goals: await client`SELECT * FROM learner_goals ORDER BY id`,
    progress: await client`SELECT * FROM goal_progress_entries ORDER BY id`,
    columns: await client`
      SELECT column_name, data_type, udt_name, is_nullable, column_default
      FROM information_schema.columns WHERE table_name='learner_goals'
      ORDER BY ordinal_position`,
    indexes: await client`
      SELECT indexname, indexdef FROM pg_indexes WHERE tablename='learner_goals'
      ORDER BY indexname`,
    foreignKeys: await client`
      SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE confrelid='learner_goals'::regclass ORDER BY conname`,
  };
}

it("0329 preserves populated legacy goals and foreign keys across up/down/up", async () => {
  await runSql(`
    CREATE TYPE goal_status AS ENUM ('active','paused','completed');
    CREATE TABLE users (id uuid PRIMARY KEY);
    CREATE TABLE learner_goals (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id text NOT NULL,
      learner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL, description text, status goal_status NOT NULL DEFAULT 'active',
      current_value numeric NOT NULL DEFAULT 0
    );
    CREATE INDEX learner_goals_learner_idx ON learner_goals(learner_id);
    CREATE TABLE goal_progress_entries (
      id uuid PRIMARY KEY, goal_id uuid REFERENCES learner_goals(id) ON DELETE CASCADE,
      value numeric NOT NULL
    );
  `);
  const learnerId = randomUUID();
  const legacyGoalId = randomUUID();
  await client`INSERT INTO users VALUES (${learnerId})`;
  await client`INSERT INTO learner_goals(id,tenant_id,learner_id,title)
    VALUES (${legacyGoalId},'legacy-tenant',${learnerId},'Keep my existing goal')`;
  await client`INSERT INTO goal_progress_entries VALUES (${randomUUID()},${legacyGoalId},3)`;
  const before = await legacySnapshot();

  await runSql(up);
  expect(await legacySnapshot()).toEqual(before);
  const db = drizzle(client);
  const [voiceGoal] = await db.insert(learnerGoals).values({
    tenantId: randomUUID(), learnerId, statement: { mode: "text", value: "Read together" },
    contributorKind: "learner", contributorUserId: learnerId,
    status: "active", clientRequestId: "voice-goal-1",
  }).returning();
  await db.insert(learnerReflections).values({
    tenantId: voiceGoal.tenantId, learnerId, goalId: voiceGoal.id,
    responses: {}, contributorKind: "learner", contributorUserId: learnerId,
    clientRequestId: "voice-reflection-1",
  });
  expect((await db.select().from(learnerGoals))[0].id).toBe(voiceGoal.id);
  const exports = JSON.parse(readFileSync(path.join(DB_ROOT, "drizzle/down/destructive-exports.json"), "utf8"));
  const tables = exports["0329_learner_voice"].map((entry: { table: string }) => entry.table);
  expect(tables).toContain("learner_voice_goals");
  expect(tables).not.toContain("learner_goals");

  await runSql(down);
  expect(await legacySnapshot()).toEqual(before);
  expect((await client`SELECT to_regclass('learner_voice_goals') AS name`)[0].name).toBeNull();
  await runSql(up);
  expect(await legacySnapshot()).toEqual(before);
  expect(await db.select().from(learnerGoals)).toEqual([]);
});

it("0329 also creates and rolls back the voice model on a fresh database", async () => {
  await runSql(up);
  expect((await client`SELECT to_regclass('learner_voice_goals') AS name`)[0].name).toBe("learner_voice_goals");
  expect((await client`SELECT to_regclass('learner_goals') AS name`)[0].name).toBeNull();
  await runSql(down);
  expect((await client`SELECT to_regclass('learner_voice_goals') AS name`)[0].name).toBeNull();
});

function prepareBackfillJournal(tag = "0320_adaptive_teaching_loop") {
  harness = mkdtempSync(path.join(tmpdir(), "aivo-migration-compat-"));
  mkdirSync(path.join(harness, "scripts"));
  mkdirSync(path.join(harness, "drizzle/meta"), { recursive: true });
  symlinkSync(path.join(DB_ROOT, "node_modules"), path.join(harness, "node_modules"), "dir");
  copyFileSync(path.join(DB_ROOT, "scripts/backfill-drizzle-journal.mjs"), path.join(harness, "scripts/backfill.mjs"));
  copyFileSync(path.join(DB_ROOT, `drizzle/${tag}.sql`), path.join(harness, `drizzle/${tag}.sql`));
  writeFileSync(path.join(harness, "drizzle/0330_test_evidence.sql"), "CREATE TABLE IF NOT EXISTS test_evidence (id integer);");
  writeFileSync(path.join(harness, "drizzle/meta/_journal.json"), JSON.stringify({
    entries: [
      { idx: 0, tag, when: 100 },
      { idx: 1, tag: "0330_test_evidence", when: 200 },
    ],
  }));
}

function backfill(...args: string[]) {
  const result = spawnSync(process.execPath, [path.join(harness!, "scripts/backfill.mjs"), ...args], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: "utf8", timeout: 30_000,
  });
  if (result.error) throw result.error;
  expect(result.status, result.stdout + result.stderr).toBe(0);
  return result.stdout;
}

async function prepareDistrictSchema(legacy: boolean) {
  await runSql(`
    CREATE TABLE school_districts (id uuid PRIMARY KEY, nces_id varchar(16));
    CREATE TABLE learners (
      id uuid PRIMARY KEY, zip_code varchar(20), district_name varchar(255),
      district_id ${legacy ? "uuid REFERENCES school_districts(id) ON DELETE SET NULL" : "varchar(100)"}
    );
    CREATE TABLE zip_nces_district (zip varchar(5), nces_id varchar(16), weight numeric);
    CREATE TABLE curriculum_assignments (
      id uuid PRIMARY KEY, tenant_id uuid, scope_type varchar(32), scope_id varchar(100),
      subject text, curriculum_version_id uuid, effective_from date, status text, updated_at timestamp
    );
    CREATE TABLE school_calendars (
      id uuid PRIMARY KEY, scope_type varchar(32), scope_id varchar(100), updated_at timestamp
    );
  `);
  const district = randomUUID();
  const learner = randomUUID();
  await client`INSERT INTO school_districts VALUES (${district}, '4823640')`;
  await client`INSERT INTO learners(id,district_id,district_name)
    VALUES (${learner}, ${legacy ? district : "tx-houston-isd"}, 'Existing affiliation'),
           (${randomUUID()}, NULL, NULL)`;
  return { district, learner };
}

it("0349 preserves legacy UUID affiliation and its FK across up/down/up", async () => {
  const { district, learner } = await prepareDistrictSchema(true);
  const before = await client`SELECT * FROM learners ORDER BY id`;
  const foreignKeys = await client`SELECT conname,pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE conrelid='learners'::regclass AND contype='f'`;
  await runSql(districtUp);
  expect((await client`SELECT district_id,legacy_school_district_id FROM learners WHERE id=${learner}`)[0])
    .toEqual({ district_id: "4823640", legacy_school_district_id: district });
  expect((await client`SELECT data_type FROM information_schema.columns
    WHERE table_name='learners' AND column_name='district_id'`)[0].data_type).toBe("character varying");
  expect((await client`SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE conrelid='learners'::regclass AND contype='f'`)[0].definition)
    .toContain("FOREIGN KEY (legacy_school_district_id) REFERENCES school_districts(id) ON DELETE SET NULL");
  await runSql(districtDown);
  expect(await client`SELECT * FROM learners ORDER BY id`).toEqual(before);
  expect(await client`SELECT conname,pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE conrelid='learners'::regclass AND contype='f'`).toEqual(foreignKeys);
  await runSql(districtUp);
  expect((await client`SELECT district_id FROM learners WHERE id=${learner}`)[0].district_id).toBe("4823640");
});

it.each([null, "unknown", "123"])("0349 refuses an unmapped legacy affiliation (%s) atomically", async (nces) => {
  await prepareDistrictSchema(true);
  await client`UPDATE school_districts SET nces_id=${nces}`;
  const before = await client`SELECT * FROM learners ORDER BY id`;
  await expect(runSql(districtUp)).rejects.toThrow("legacy district affiliation has no valid NCES ID");
  expect(await client`SELECT * FROM learners ORDER BY id`).toEqual(before);
  expect((await client`SELECT to_regclass('district_id_aliases') AS name`)[0].name).toBeNull();
});

it("0349 rollback refuses to discard a newer canonical affiliation", async () => {
  const { learner } = await prepareDistrictSchema(true);
  await runSql(districtUp);
  await client`UPDATE learners SET district_id='0634320' WHERE id=${learner}`;
  await expect(runSql(districtDown)).rejects.toThrow("canonical district affiliations changed after upgrade");
  expect((await client`SELECT district_id FROM learners WHERE id=${learner}`)[0].district_id).toBe("0634320");
  expect((await client`SELECT count(*)::int AS count FROM district_id_aliases`)[0].count).toBeGreaterThan(0);
});

it("0349 keeps the existing varchar alias backfill and rollback unchanged", async () => {
  const { learner } = await prepareDistrictSchema(false);
  await client`DROP TABLE school_districts`;
  await runSql(districtUp);
  expect((await client`SELECT district_id FROM learners WHERE id=${learner}`)[0].district_id).toBe("4823640");
  expect(await client`SELECT column_name FROM information_schema.columns
    WHERE table_name='learners' AND column_name='legacy_school_district_id'`).toEqual([]);
  await runSql(districtDown);
  expect((await client`SELECT district_id FROM learners WHERE id=${learner}`)[0].district_id).toBe("tx-houston-isd");
});

it("journal healing runs legacy district conversion before alias backfills", async () => {
  const { learner, district } = await prepareDistrictSchema(true);
  await client`CREATE TABLE test_evidence(id integer)`;
  prepareBackfillJournal(districtTag);
  const reportPath = path.join(harness!, "report.json");
  backfill("--apply", "--heal-gaps", "--report", reportPath);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  expect(report.plan.heal).toEqual([districtTag]);
  expect((await client`SELECT district_id,legacy_school_district_id FROM learners WHERE id=${learner}`)[0])
    .toEqual({ district_id: "4823640", legacy_school_district_id: district });
  backfill("--expect-clean");
});

it("heals both halves of the 0320 index replacement and does not replay it once recorded", async () => {
  await runSql(`
    CREATE TABLE entry_check_sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,
      learner_id uuid NOT NULL, domain text NOT NULL, status text NOT NULL
    );
    CREATE UNIQUE INDEX uq_entry_check_sessions_open
      ON entry_check_sessions(tenant_id,learner_id,domain)
      WHERE status IN ('offered','access_setup','active','paused');
    CREATE TABLE test_evidence(id integer);
  `);
  prepareBackfillJournal();
  const reportPath = path.join(harness!, "report.json");
  backfill("--apply", "--heal-gaps", "--report", reportPath);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  expect(report.plan.heal).toEqual(["0320_adaptive_teaching_loop"]);
  const indexes = await client`SELECT oid FROM pg_class WHERE relname='uq_entry_check_sessions_open'`;
  const definition = (await client`SELECT pg_get_indexdef(${indexes[0].oid}::oid) AS definition`)[0].definition;
  expect(definition).toContain("COALESCE(concept_id");
  const tenant = randomUUID();
  const learner = randomUUID();
  await client`INSERT INTO entry_check_sessions(tenant_id,learner_id,domain,status,concept_id)
    VALUES (${tenant},${learner},'math','active','fractions'),(${tenant},${learner},'math','active','geometry')`;
  await expect(client`INSERT INTO entry_check_sessions(tenant_id,learner_id,domain,status,concept_id)
    VALUES (${tenant},${learner},'math','active','fractions')`).rejects.toMatchObject({ code: "23505" });

  backfill("--gate");
  expect(await client`SELECT oid FROM pg_class WHERE relname='uq_entry_check_sessions_open'`).toEqual(indexes);
  expect((await client`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`)[0].count).toBe(2);
});

it("heals the 0393 constraint replacement instead of trusting the old check's name", async () => {
  await runSql(`
    CREATE TABLE learning_content_reviews (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_kind text NOT NULL,
      CONSTRAINT learning_content_reviews_content_kind_check CHECK (content_kind IN (
        'project_template','project_rubric','co_learning_followup','co_learning_cue_set',
        'explanation_extension','cross_domain_relation','cross_domain_no_bridge'))
    );
    CREATE TABLE test_evidence(id integer);
  `);
  prepareBackfillJournal("0393_studio_practice_review_kinds");
  const reportPath = path.join(harness!, "report.json");
  backfill("--apply", "--heal-gaps", "--report", reportPath);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  expect(report.plan.heal).toEqual(["0393_studio_practice_review_kinds"]);
  await client`INSERT INTO learning_content_reviews(content_kind) VALUES ('studio_practice_lessons')`;
  backfill("--gate");
});

it("refuses to record an unrecorded data-only entry below later schema evidence (D4)", async () => {
  // 0405 is data-only (nothing probeable); test_evidence stands in for
  // indexes an operator pre-created out of band while 0405 is unrecorded.
  await client`CREATE TABLE test_evidence(id integer)`;
  prepareBackfillJournal("0405_weekly_plan_objective_ids");
  const reportPath = path.join(harness!, "report.json");
  for (const args of [["--report", reportPath], ["--gate"], ["--apply", "--heal-gaps"]]) {
    const result = spawnSync(process.execPath, [path.join(harness!, "scripts/backfill.mjs"), ...args], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: "utf8", timeout: 30_000,
    });
    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(result.stderr).toContain("UNPROVEN DATA-ONLY");
    expect(result.stderr).toContain("0405_weekly_plan_objective_ids");
  }
  expect(JSON.parse(readFileSync(reportPath, "utf8")).plan.unproven).toEqual(["0405_weekly_plan_objective_ids"]);
  expect((await client`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`)[0].count).toBe(0);
  // Only the operator's explicit boundary places it.
  const placed = backfill("--assume-applied-through", "0405_weekly_plan_objective_ids");
  expect(placed).toContain("assumed applied on the operator's --assume-applied-through: 0405_weekly_plan_objective_ids");
});

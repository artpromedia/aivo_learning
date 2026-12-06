#!/usr/bin/env node
/**
 * Special-needs fix CC16, wave 1 (audit DB4): count the bad data already
 * stored, before any repair. Read-only. Nobody repairs by hand.
 *
 *   PLATFORM_DATABASE_URL=... WEB_DATABASE_URL=... \
 *     node scripts/special-needs/db4-detection.mjs [--json]
 *
 * PLATFORM_DATABASE_URL (or DATABASE_URL) is the packages/db database;
 * WEB_DATABASE_URL is the apps/web database. A database whose URL is not
 * given is reported as not run. Every query runs in a READ ONLY transaction
 * and returns counts only: no learner id, name or text leaves the database.
 *
 * `--self-test` needs a LOCAL database (localhost or 127.0.0.1; any other
 * host is refused). Inside one transaction that is rolled back, it creates
 * temporary tables with the columns each query reads, plants a row each
 * query must count and a near twin it must not, and checks the counts. When
 * the connected database also has the real tables, it checks every column
 * the queries read exists there. Nothing is written outside the rolled-back
 * transaction.
 */
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "../..");
const requireFromDb = createRequire(path.join(ROOT, "packages/db/package.json"));

/** The English core board as written before DV3 (packages/aac-bridge coreWords.ts, EN_CORE). */
export const EN_CORE_PAIRS = [
  ["i", "I"], ["you", "you"], ["want", "want"], ["go", "go"],
  ["more", "more"], ["stop", "stop"], ["help", "help"], ["like", "like"],
  ["yes", "yes"], ["no", "no"], ["all_done", "all done"], ["play", "play"],
  ["it", "it"], ["that", "that"], ["what", "what"], ["feel", "feel"],
];

/** The four steps of the old read-time seed plan (apps/web special-needs service, RT-04). */
export const OLD_SEED_STEP_TITLES = [
  "Pick your favorite character",
  "Write 3 things they did",
  "Draw your favorite scene",
  "Read it out loud once",
];

const CANONICAL_DECISION_RULES = ["consecutive_vs_aimline", "trend_vs_aimline", "mastery_criterion", "gas_scale"];

const sqlString = (s) => `'${String(s).replace(/'/g, "''")}'`;

/**
 * One entry per row of the audit's DB4 table. `columns` lists what the
 * query reads, for the schema check. Each query returns one row:
 * { rows, learners } (learners null where the table has no learner column).
 */
export const DETECTIONS = [
  {
    id: "TM1",
    defect: "TM1 decision rules the calculator rejects",
    database: "platform",
    table: "sped_measurement_plans",
    columns: ["decision_rule_kind"],
    sql: `SELECT count(*)::int AS rows, NULL::int AS learners FROM sped_measurement_plans
          WHERE decision_rule_kind NOT IN (${CANONICAL_DECISION_RULES.map(sqlString).join(", ")})`,
  },
  {
    id: "AT1",
    defect: "AT1 English labels stored under other locales",
    database: "platform",
    table: "aac_vocabulary",
    columns: ["learner_id", "locale", "label", "symbol_key", "kind"],
    sql: `WITH en_core(symbol_key, label) AS (VALUES ${EN_CORE_PAIRS.map(([k, l]) => `(${sqlString(k)}, ${sqlString(l)})`).join(", ")})
          SELECT count(*)::int AS rows, count(DISTINCT v.learner_id)::int AS learners
          FROM aac_vocabulary v JOIN en_core e ON e.symbol_key = v.symbol_key AND e.label = v.label
          WHERE v.kind::text = 'core' AND split_part(lower(v.locale), '-', 1) <> 'en'`,
  },
  {
    id: "CS2-mastery",
    defect: "CS2 mastery written before RT-04",
    database: "web",
    table: "event_log",
    columns: ["type", "source", "subject_id"],
    sql: `SELECT count(*)::int AS rows, count(DISTINCT subject_id)::int AS learners FROM event_log
          WHERE type = 'brain.mastery.updated' AND source = 'special-needs'`,
  },
  {
    id: "CS2-plans",
    defect: "CS2 canned plans",
    database: "web",
    table: "ef_plans",
    columns: ["learner_id", "title", "due_label", "steps"],
    sql: `SELECT count(*)::int AS rows, count(DISTINCT learner_id)::int AS learners FROM ef_plans
          WHERE title = 'Book report' AND due_label = 'due Friday'
            AND jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) = 4
            ${OLD_SEED_STEP_TITLES.map((t, i) => `AND steps->${i}->>'title' = ${sqlString(t)}`).join("\n            ")}`,
  },
  {
    id: "LM1",
    defect: "LM1 levels set from the access method",
    database: "platform",
    table: "learner_functioning_levels",
    columns: ["learner_id", "determined_by", "parent_signals"],
    sql: `SELECT count(*)::int AS rows, count(DISTINCT learner_id)::int AS learners FROM learner_functioning_levels
          WHERE determined_by = 'parent_assessment_access_compat'
            AND (parent_signals->>'deviceInteraction' IN ('eye_gaze', 'switch_access')
                 OR parent_signals->>'responseMethod' IN ('eye_gaze', 'switch_scan'))`,
  },
  {
    id: "LM5",
    defect: "LM5 level stored as cognition",
    database: "platform",
    table: "learner_adaptive_profiles",
    columns: ["learner_id", "cognitive_profile"],
    sql: `SELECT count(*)::int AS rows, count(DISTINCT learner_id)::int AS learners FROM learner_adaptive_profiles
          WHERE cognitive_profile ? 'functioningLevel'`,
  },
];

function connect(url) {
  const postgres = requireFromDb("postgres");
  return postgres(url, { max: 1, onnotice: () => {}, connection: { application_name: "aivo-db4-detection" } });
}

async function runDetection(tx, d) {
  const [{ present }] = await tx.unsafe(`SELECT to_regclass(${sqlString(d.table)}) IS NOT NULL AS present`);
  if (!present) return { status: "table_missing" };
  const [row] = await tx.unsafe(d.sql);
  return { status: "measured", rows: row.rows, learners: row.learners };
}

export async function measure(urls) {
  const results = [];
  for (const database of ["platform", "web"]) {
    const list = DETECTIONS.filter((d) => d.database === database);
    if (!urls[database]) {
      for (const d of list) results.push({ id: d.id, defect: d.defect, database, status: "not_run", reason: `no ${database} database URL` });
      continue;
    }
    const sql = connect(urls[database]);
    try {
      await sql.begin("read only", async (tx) => {
        for (const d of list) {
          try {
            await tx.unsafe("SAVEPOINT d");
            results.push({ id: d.id, defect: d.defect, database, ...(await runDetection(tx, d)) });
            await tx.unsafe("RELEASE SAVEPOINT d");
          } catch (e) {
            await tx.unsafe("ROLLBACK TO SAVEPOINT d");
            results.push({ id: d.id, defect: d.defect, database, status: "error", reason: String(e?.message ?? e).slice(0, 200) });
          }
        }
      });
    } finally {
      await sql.end({ timeout: 5 });
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Self-test

const TEMP_TABLES = {
  sped_measurement_plans: "decision_rule_kind text NOT NULL",
  aac_vocabulary: "learner_id uuid, locale text NOT NULL, label text NOT NULL, symbol_key text NOT NULL, kind text NOT NULL",
  event_log: "type text NOT NULL, source text NOT NULL, subject_id text NOT NULL",
  ef_plans: "learner_id text NOT NULL, title text NOT NULL, due_label text NOT NULL, steps jsonb NOT NULL",
  learner_functioning_levels: "learner_id uuid NOT NULL, determined_by text NOT NULL, parent_signals jsonb",
  learner_adaptive_profiles: "learner_id uuid NOT NULL, cognitive_profile jsonb NOT NULL",
};

const L1 = "00000000-0000-4000-8000-000000000001";
const L2 = "00000000-0000-4000-8000-000000000002";
const steps = (titles) => JSON.stringify(titles.map((title, n) => ({ n: n + 1, title, done: false })));

/** Each planted row must be counted; each twin differs in one way and must not be. */
const PLANTS = {
  sped_measurement_plans: {
    insert: "INSERT INTO sped_measurement_plans (decision_rule_kind) VALUES ($1)",
    planted: [["three_consecutive_below_aimline"], ["four_point_trend"]],
    twins: CANONICAL_DECISION_RULES.map((r) => [r]),
    expect: { rows: 2, learners: null },
  },
  aac_vocabulary: {
    insert: "INSERT INTO aac_vocabulary (learner_id, locale, label, symbol_key, kind) VALUES ($1, $2, $3, $4, $5)",
    planted: [[L1, "es", "want", "want", "core"], [L1, "es-MX", "all done", "all_done", "core"], [L2, "fr", "I", "i", "core"]],
    twins: [[L1, "en", "want", "want", "core"], [L1, "en-US", "help", "help", "core"], [L1, "es", "quiero", "want", "core"], [L2, "fr", "want", "want", "fringe"]],
    expect: { rows: 3, learners: 2 },
  },
  event_log: {
    insert: "INSERT INTO event_log (type, source, subject_id) VALUES ($1, $2, $3)",
    planted: [["brain.mastery.updated", "special-needs", "learner-a"], ["brain.mastery.updated", "special-needs", "learner-a"]],
    twins: [["brain.mastery.updated", "lesson-shell", "learner-b"], ["special_needs.practice", "special-needs", "learner-b"]],
    expect: { rows: 2, learners: 1 },
  },
  ef_plans: {
    insert: "INSERT INTO ef_plans (learner_id, title, due_label, steps) VALUES ($1, $2, $3, $4::text::jsonb)",
    planted: [["learner-a", "Book report", "due Friday", steps(OLD_SEED_STEP_TITLES)]],
    twins: [
      ["learner-b", "Book report", "due Friday", steps(OLD_SEED_STEP_TITLES.slice(0, 3))],
      ["learner-b", "Book report", "due Monday", steps(OLD_SEED_STEP_TITLES)],
      ["learner-b", "Book report", "due Friday", steps([...OLD_SEED_STEP_TITLES.slice(0, 3), "Read it to a friend"])],
      ["learner-b", "Book report", "due Friday", steps([...OLD_SEED_STEP_TITLES, "Share it with a grown-up"])],
    ],
    expect: { rows: 1, learners: 1 },
  },
  learner_functioning_levels: {
    insert: "INSERT INTO learner_functioning_levels (learner_id, determined_by, parent_signals) VALUES ($1, $2, $3::text::jsonb)",
    planted: [
      [L1, "parent_assessment_access_compat", JSON.stringify({ deviceInteraction: "eye_gaze" })],
      [L2, "parent_assessment_access_compat", JSON.stringify({ responseMethod: "switch_scan" })],
    ],
    twins: [
      [L1, "parent_assessment_access_compat", JSON.stringify({ communicationMode: "non_verbal", deviceInteraction: "touch" })],
      [L2, "baseline", JSON.stringify({ deviceInteraction: "switch_access" })],
    ],
    expect: { rows: 2, learners: 2 },
  },
  learner_adaptive_profiles: {
    insert: "INSERT INTO learner_adaptive_profiles (learner_id, cognitive_profile) VALUES ($1, $2::text::jsonb)",
    planted: [[L1, JSON.stringify({ functioningLevel: "NON_VERBAL" })]],
    twins: [[L2, JSON.stringify({ processingSpeed: "slow" })], [L2, JSON.stringify({ nested: { functioningLevel: "x" } })]],
    expect: { rows: 1, learners: 1 },
  },
};

function isLocal(url) {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export async function selfTest(url) {
  if (!url) return { errors: ["--self-test needs DATABASE_URL (a local database)"], notes: [] };
  if (!isLocal(url)) return { errors: ["--self-test refuses a non-local database: it creates temporary tables"], notes: [] };
  const errors = [];
  const notes = [];
  const sql = connect(url);
  try {
    // Columns of the real tables, read before the temporary tables shadow them.
    for (const d of DETECTIONS) {
      const rows = await sql`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${d.table}`;
      if (rows.length === 0) {
        notes.push(`${d.id}: ${d.table} is not in this database, column check not run here`);
        continue;
      }
      const have = new Set(rows.map((r) => r.column_name));
      const missing = d.columns.filter((c) => !have.has(c));
      if (missing.length) errors.push(`${d.id}: ${d.table} has no column ${missing.join(", ")}`);
      else notes.push(`${d.id}: every column the query reads exists in ${d.table}`);
    }
    await sql
      .begin(async (tx) => {
        for (const [table, cols] of Object.entries(TEMP_TABLES)) await tx.unsafe(`CREATE TEMP TABLE ${table} (${cols}) ON COMMIT DROP`);
        for (const d of DETECTIONS) {
          const plant = PLANTS[d.table];
          for (const v of [...plant.planted, ...plant.twins]) await tx.unsafe(plant.insert, v);
          const got = await runDetection(tx, d);
          if (got.status !== "measured" || got.rows !== plant.expect.rows || got.learners !== plant.expect.learners) {
            errors.push(`${d.id}: expected ${JSON.stringify(plant.expect)} with planted rows and twins, got ${JSON.stringify(got)}`);
          }
        }
        throw new Error("rollback");
      })
      .catch((e) => {
        if (e?.message !== "rollback") throw e;
      });
  } finally {
    await sql.end({ timeout: 5 });
  }
  return { errors, notes };
}

async function main(argv) {
  if (argv.includes("--self-test")) {
    const { errors, notes } = await selfTest(process.env.DATABASE_URL);
    for (const n of notes) console.log(`  ${n}`);
    if (errors.length) {
      console.error(`[db4-detection] SELF-TEST FAILED:\n - ${errors.join("\n - ")}`);
      return 1;
    }
    console.log(`[db4-detection] self-test PASS (${DETECTIONS.length} queries: each counts its planted rows and none of its twins)`);
    return 0;
  }
  const results = await measure({
    platform: process.env.PLATFORM_DATABASE_URL || process.env.DATABASE_URL || null,
    web: process.env.WEB_DATABASE_URL || null,
  });
  if (argv.includes("--json")) {
    console.log(JSON.stringify({ measuredAt: new Date().toISOString(), results }, null, 2));
  } else {
    for (const r of results) {
      const what = r.status === "measured" ? `${r.rows} rows${r.learners === null ? "" : `, ${r.learners} learners`}` : `${r.status}${r.reason ? ` (${r.reason})` : ""}`;
      console.log(`${r.id.padEnd(12)} ${r.database.padEnd(9)} ${what}`);
    }
  }
  return results.some((r) => r.status === "error") ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(e);
      process.exitCode = 1;
    },
  );
}

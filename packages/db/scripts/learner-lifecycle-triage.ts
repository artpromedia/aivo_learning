/**
 * CC-3 phase 1 (finding E2E-06): reproducible triage of the learner lifecycle
 * inventory rows that are still `review_required`.
 *
 * The mechanical columns (table, key columns, writers, seeds, foreign key to
 * `learners`, schema file) are computed here from the Drizzle schema and a scan
 * of the repository sources. The judgment columns (personal data, derived,
 * proposed owner and action, legal question, phase 2 group, the lifecycle code
 * that already exists) are read from `learner-lifecycle-triage.judgments.json`
 * next to this file. That file is written by hand.
 *
 * Nothing here changes the inventory or any disposition, and nothing here
 * connects to a database.
 *
 *   pnpm --filter @aivo/db run triage:lifecycle             write the CSV and the row-count SQL
 *   pnpm --filter @aivo/db run triage:lifecycle -- --check  fail if either file is out of date
 *   pnpm --filter @aivo/db run triage:lifecycle -- --summary  print the counts quoted in the triage note
 *   pnpm --filter @aivo/db run triage:lifecycle -- --facts <file.json>  dump the mechanical facts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../src/schema/index.js";
import { LEARNER_LIFECYCLE_INVENTORY } from "../src/learner-lifecycle-inventory.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const rel = (p: string) => path.relative(repoRoot, p).split(path.sep).join("/");

export const CSV_PATH = path.join(repoRoot, "docs", "e2e-closure", "cc-3-lifecycle-triage.csv");
export const SQL_PATH = path.join(repoRoot, "docs", "e2e-closure", "cc-3-lifecycle-rowcounts.sql");
export const JUDGMENTS_PATH = path.join(here, "learner-lifecycle-triage.judgments.json");

export const CSV_COLUMNS = [
  "export_name",
  "sql_table",
  "learner_key_columns",
  "writers",
  "holds_personal_data",
  "derived",
  "populated_evidence",
  "proposed_owner",
  "proposed_action",
  "decision_needed",
  "confidence",
  "phase2_group",
  "schema_file",
  "fk_to_learners",
  "existing_lifecycle_code",
  "note",
  "spot_checked",
] as const;

/** The four actions of the brief, plus "decision needed" where proposing one would mean inventing a legal basis. */
export const ACTIONS = [
  "export+erase",
  "erase only",
  "anonymize",
  "retain with a stated legal basis",
  "decision needed",
] as const;

export interface Judgment {
  pd: "yes" | "no" | "unclear";
  /** What kind of personal data, in a few words. */
  kind: string;
  derived: "yes" | "no";
  owner: string;
  action: (typeof ACTIONS)[number];
  /** Blank, or the one-sentence legal question. */
  decision?: string;
  group: string;
  /** Export or erasure code that already touches this table, read by hand. */
  handler?: string;
  note?: string;
  /** Populated evidence found by hand, added to the mechanical evidence. */
  populated?: string;
  /** The schema and the writer were read by hand for this row. */
  spot?: boolean;
  /** Overrides the mechanical confidence when the hand review found otherwise. */
  confidence?: "verified" | "inferred";
}

// ---------------------------------------------------------------- sources

const SCAN_ROOTS = ["services", "apps", "packages"];
const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py"]);
const SKIP_DIR = new Set([
  "node_modules",
  "dist",
  "build",
  ".next",
  ".turbo",
  "coverage",
  "__tests__",
  "__mocks__",
  "tests",
  "test",
  "e2e",
  "fixtures",
  "__fixtures__",
  "__pycache__",
]);
const isTestFile = (name: string) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(name) ||
  /^test_.*\.py$/.test(name) ||
  /_test\.py$/.test(name) ||
  name === "conftest.py";
/** A route that exists only to build test fixtures is a writer, but not evidence of real rows. */
const isFixtureWriter = (file: string) => /test-helpers|e2e-fixtures/.test(file);

function walk(dir: string, out: string[]) {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!SKIP_DIR.has(e.name)) walk(path.join(dir, e.name), out);
    } else if (
      e.isFile() &&
      SOURCE_EXT.has(path.extname(e.name)) &&
      !isTestFile(e.name) &&
      !e.name.endsWith(".d.ts")
    ) {
      out.push(path.join(dir, e.name));
    }
  }
}

/** `services/x/src/**`, `apps/x/src/**`, `packages/x/src/**`: the three roots the triage brief names. */
function sourceFiles(): string[] {
  const out: string[] = [];
  for (const root of SCAN_ROOTS) {
    const base = path.join(repoRoot, root);
    for (const e of fs.readdirSync(base, { withFileTypes: true }))
      if (e.isDirectory()) walk(path.join(base, e.name, "src"), out);
  }
  return out.sort();
}

/**
 * Seed writers: `packages/db/src/seed*.ts`, and `scripts/**` and `services/<svc>/scripts/**` files
 * whose name says seed or fixture. `services/identity-svc/scripts/staging-personas-seed.ts` is the
 * platform-database half of the staging persona seed, so a hit there is evidence about staging.
 */
function seedFiles(): string[] {
  const out: string[] = [];
  const dbSrc = path.join(repoRoot, "packages", "db", "src");
  for (const f of fs.readdirSync(dbSrc)) if (/^seed.*\.ts$/.test(f)) out.push(path.join(dbSrc, f));
  const named: string[] = [];
  walk(path.join(repoRoot, "scripts"), named);
  const services = path.join(repoRoot, "services");
  for (const e of fs.readdirSync(services, { withFileTypes: true }))
    if (e.isDirectory()) walk(path.join(services, e.name, "scripts"), named);
  for (const f of named) if (/seed|fixture/i.test(path.basename(f))) out.push(f);
  return out.sort();
}

const unit = (file: string) => {
  const [root, name] = file.split("/");
  return root === "services" ? name : `${root}/${name}`;
};

interface Hit {
  file: string;
  kind: "drizzle" | "sql" | "orm";
  /** What the file does to the table. A file that only deletes is an eraser, not a writer. */
  ops: string[];
}

function scan(files: string[], exportNames: Set<string>, sqlNames: Set<string>, opts: { seeds?: boolean } = {}) {
  const writes = new Map<string, Hit[]>(); // sql table name -> hits
  const reads = new Map<string, Set<string>>(); // sql table name -> files
  const byExport = new Map<string, string>();
  for (const [key, name] of LEARNER_LIFECYCLE_INVENTORY) byExport.set(key, name);
  const add = (table: string, file: string, kind: Hit["kind"], op: string) => {
    const list = writes.get(table) ?? [];
    let hit = list.find((h) => h.file === file);
    if (!hit) list.push((hit = { file, kind, ops: [] }));
    if (!hit.ops.includes(op)) hit.ops.push(op);
    writes.set(table, list);
  };
  const addRead = (table: string, file: string) => {
    const set = reads.get(table) ?? new Set<string>();
    set.add(file);
    reads.set(table, set);
  };
  for (const file of files) {
    const r = rel(file);
    if (r.startsWith("packages/db/src/schema/") || r === "packages/db/src/learner-lifecycle-inventory.ts")
      continue;
    // Seed files are read separately (seedFiles); they are not service writers.
    if (!opts.seeds && /^packages\/db\/src\/seed[^/]*\.ts$/.test(r)) continue;
    // apps/web keeps its own database and schema (apps/web/src/server/db/schema) with many of
    // the same export and table names, and never imports @aivo/db. A table identifier or an
    // SQL statement there is about the web database, not the platform one.
    if (r.startsWith("apps/web/")) continue;
    let src: string;
    try {
      src = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (src.length > 4_000_000) continue;
    const py = file.endsWith(".py");
    // A Drizzle identifier only means the platform table where the platform schema is imported.
    const platformSchema = r.startsWith("packages/db/") || /["']@aivo\/db(\/[^"']*)?["']/.test(src);
    if (!py && platformSchema) {
      // `import { learners as l }` style aliases, so the write below still resolves.
      const alias = new Map<string, string>();
      for (const m of src.matchAll(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g))
        if (exportNames.has(m[1])) alias.set(m[2], m[1]);
      const resolve = (id: string) => (exportNames.has(id) ? id : alias.get(id));
      for (const m of src.matchAll(
        /\.(insert|update|delete)\(\s*((?:[A-Za-z_$][\w$]*\s*\.\s*)*)([A-Za-z_$][\w$]*)\s*\)/g,
      )) {
        const key = resolve(m[3]);
        if (key) add(byExport.get(key)!, r, "drizzle", m[1]);
      }
      for (const m of src.matchAll(
        /\.(from|innerJoin|leftJoin|rightJoin|fullJoin)\(\s*((?:[A-Za-z_$][\w$]*\s*\.\s*)*)([A-Za-z_$][\w$]*)\s*[,)]/g,
      )) {
        const key = resolve(m[3]);
        if (key) addRead(byExport.get(key)!, r);
      }
      for (const m of src.matchAll(/\bquery\s*\.\s*([A-Za-z_$][\w$]*)\s*\.\s*find(First|Many)\b/g)) {
        const key = resolve(m[1]);
        if (key) addRead(byExport.get(key)!, r);
      }
    }
    if (py)
      for (const m of src.matchAll(/__tablename__\s*=\s*["'](\w+)["']/g))
        if (sqlNames.has(m[1])) add(m[1], r, "orm", "insert");
    for (const m of src.matchAll(
      /\b(?:INSERT\s+INTO|UPDATE(?:\s+ONLY)?|DELETE\s+FROM)\s+(?:public\.)?["`]?([a-z_][a-z0-9_]*)["`]?/gi,
    )) {
      const name = m[1];
      if (!sqlNames.has(name)) continue;
      if (m[0].toUpperCase().startsWith("UPDATE")) {
        // `UPDATE name SET`: skip prose such as "update learner_profiles when".
        const tail = src.slice(m.index! + m[0].length, m.index! + m[0].length + 40);
        if (!/^\s+(?:AS\s+)?(?:[a-z_][a-z0-9_]*\s+)?SET\b/i.test(tail)) continue;
      }
      add(name, r, "sql", /^insert/i.test(m[0]) ? "insert" : /^update/i.test(m[0]) ? "update" : "delete");
    }
    for (const m of src.matchAll(/\b(?:FROM|JOIN)\s+(?:public\.)?["`]?([a-z_][a-z0-9_]*)["`]?/g))
      if (sqlNames.has(m[1])) addRead(m[1], r);
  }
  return { writes, reads };
}

// ---------------------------------------------------------------- facts

export interface TableFacts {
  exportName: string;
  sqlTable: string;
  keyColumns: string[];
  schemaFile: string;
  columns: Array<{ name: string; type: string; notNull: boolean }>;
  foreignKeys: Array<{ columns: string[]; table: string; onDelete: string }>;
  /** How a delete of the `learners` row reaches this table, from the declared foreign keys. */
  fkToLearners: string;
  hasTenantId: boolean;
  /** `data_classification` / `retention_class` column defaults, where the schema declares them. */
  declared: string;
  writers: Hit[];
  readers: string[];
  seeds: string[];
}

function schemaFileIndex() {
  const index = new Map<string, string>();
  const files: string[] = [];
  const collect = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) collect(path.join(d, e.name));
      else if (e.name.endsWith(".ts")) files.push(path.join(d, e.name));
    }
  };
  collect(path.join(repoRoot, "packages", "db", "src", "schema"));
  for (const f of files.sort()) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(
      /export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$.]*\(\s*["']([a-z0-9_]+)["']/g,
    ))
      if (!index.has(m[1])) index.set(m[1], rel(f));
  }
  return index;
}

export function reviewRequired() {
  return LEARNER_LIFECYCLE_INVENTORY.filter(([, , , d]) => d === "review_required");
}

let cached: TableFacts[] | undefined;
export function collectFacts(): TableFacts[] {
  if (cached) return cached;
  const rows = reviewRequired();
  const exportNames = new Set<string>(rows.map(([k]) => k));
  const sqlNames = new Set<string>(rows.map(([, n]) => n));
  const files = schemaFileIndex();
  const src = scan(sourceFiles(), exportNames, sqlNames);
  const seeds = scan(seedFiles(), exportNames, sqlNames, { seeds: true });
  const tables = schema as unknown as Record<string, unknown>;
  cached = rows.map(([key, name, cols]) => {
    const config = getTableConfig(tables[key] as never);
    const foreignKeys = config.foreignKeys.map((fk) => {
      const ref = fk.reference();
      return {
        columns: ref.columns.map((c) => c.name),
        table: getTableConfig(ref.foreignTable).name,
        onDelete: fk.onDelete ?? "no action",
      };
    });
    const toLearners = foreignKeys.filter((fk) => fk.table === "learners");
    const defaultOf = (column: string) => {
      const c = config.columns.find((x) => x.name === column);
      return c && typeof c.default === "string" ? c.default : "";
    };
    const declared = [defaultOf("data_classification"), defaultOf("retention_class")].filter(Boolean).join(" / ");
    return {
      exportName: key,
      sqlTable: name,
      keyColumns: [...cols],
      schemaFile: files.get(key) ?? "",
      columns: config.columns.map((c) => ({ name: c.name, type: c.getSQLType(), notNull: c.notNull })),
      foreignKeys,
      fkToLearners: toLearners.length ? [...new Set(toLearners.map((fk) => fk.onDelete))].join(" ") : "none declared",
      hasTenantId: config.columns.some((c) => c.name === "tenant_id"),
      declared,
      writers: (src.writes.get(name) ?? []).sort((a, b) => a.file.localeCompare(b.file)),
      readers: [...(src.reads.get(name) ?? [])].sort(),
      seeds: (seeds.writes.get(name) ?? [])
        .filter((h) => h.ops.includes("insert"))
        .map((h) => h.file)
        .sort(),
    };
  });
  return cached;
}

// ---------------------------------------------------------------- output

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function byUnit(files: string[], perUnit = 3) {
  const by = new Map<string, string[]>();
  for (const f of files) by.set(unit(f), [...(by.get(unit(f)) ?? []), f]);
  return [...by.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(
      ([u, list]) =>
        `${u}: ${list.slice(0, perUnit).join(" ")}${list.length > perUnit ? ` (+${list.length - perUnit} more)` : ""}`,
    )
    .join("; ");
}

/** Files that insert or update rows, outside test-helper routes. A file that only deletes is not a writer. */
const liveWriters = (f: TableFacts) =>
  f.writers.filter((w) => !isFixtureWriter(w.file) && (w.ops.includes("insert") || w.ops.includes("update")));
const inserters = (f: TableFacts) => liveWriters(f).filter((w) => w.ops.includes("insert"));

function populatedEvidence(f: TableFacts, j: Judgment) {
  const parts: string[] = [];
  const staging = f.seeds.filter((s) => s.includes("staging-personas"));
  const other = f.seeds.filter((s) => !s.includes("staging-personas"));
  if (staging.length) parts.push(`seeded in staging by the persona seed: ${staging[0]}`);
  if (other.length) parts.push(`seeded: ${other.slice(0, 2).join(" ")}${other.length > 2 ? ` (+${other.length - 2} more)` : ""}`);
  const live = inserters(f);
  const route = live.filter((w) => /\/routes\//.test(w.file));
  const fixtures = f.writers.filter((w) => isFixtureWriter(w.file));
  if (route.length) parts.push(`insert in a route file: ${route[0].file}`);
  else if (live.length) parts.push(`insert in service code, route not traced: ${live[0].file}`);
  else if (liveWriters(f).length) parts.push(`update only, no insert found: ${liveWriters(f)[0].file}`);
  else if (fixtures.length) parts.push(`only a test-helper route writes it: ${fixtures[0].file}`);
  if (j.populated) parts.push(j.populated);
  if (!parts.length) parts.push("unknown: no writer or seed found");
  parts.push("needs a staging row count");
  return parts.join("; ");
}

export function loadJudgments(): Record<string, Judgment> {
  return JSON.parse(fs.readFileSync(JUDGMENTS_PATH, "utf8")) as Record<string, Judgment>;
}

export function buildRows(): string[][] {
  const judgments = loadJudgments();
  const facts = collectFacts();
  const missing = facts.filter((f) => !judgments[f.exportName]).map((f) => f.exportName);
  const extra = Object.keys(judgments).filter((k) => !facts.some((f) => f.exportName === k));
  if (missing.length || extra.length)
    throw new Error(
      `judgments out of step with the inventory. missing: ${missing.join(", ") || "none"}; no longer review_required: ${extra.join(", ") || "none"}`,
    );
  return facts.map((f) => {
    const j = judgments[f.exportName];
    if (!ACTIONS.includes(j.action)) throw new Error(`${f.exportName}: unknown action ${j.action}`);
    if (j.action === "decision needed" && !j.decision)
      throw new Error(`${f.exportName}: "decision needed" without the question`);
    const confidence = j.confidence ?? (liveWriters(f).length && f.schemaFile ? "verified" : "inferred");
    const writers = [
      byUnit(liveWriters(f).map((w) => w.file)),
      f.writers.some((w) => isFixtureWriter(w.file))
        ? `test-helper routes: ${f.writers.filter((w) => isFixtureWriter(w.file)).map((w) => w.file).join(" ")}`
        : "",
    ]
      .filter(Boolean)
      .join("; ");
    return [
      f.exportName,
      f.sqlTable,
      f.keyColumns.join(" "),
      writers || "none found",
      `${j.pd}: ${j.kind}${f.declared ? ` (schema default: ${f.declared})` : ""}`,
      j.derived,
      populatedEvidence(f, j),
      j.owner,
      j.action,
      j.decision ?? "",
      confidence,
      j.group,
      f.schemaFile,
      f.fkToLearners,
      j.handler ?? "none found",
      j.note ?? "",
      j.spot ? "yes" : "",
    ];
  });
}

export function renderCsv(rows: string[][]) {
  return [CSV_COLUMNS.join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n") + "\n";
}

/**
 * Read-only row counts for the lead. Table names and counts only: no learner values are selected.
 * The exact counts go through query_to_xml so that a table missing from the target database is
 * reported by query 3 instead of failing the whole statement.
 */
export function renderSql() {
  const facts = collectFacts();
  const keyed = (f: TableFacts) =>
    f.keyColumns
      .map((c) => {
        const col = f.columns.find((x) => x.name === c)!;
        if (c !== "learner_ids") return `${c} IS NOT NULL`;
        return col.type === "jsonb" ? `jsonb_array_length(${c}) > 0` : `cardinality(${c}) > 0`;
      })
      .join(" OR ");
  const values = facts.map((f) => `    ('${f.sqlTable}', '${keyed(f)}')`).join(",\n");
  const lines = [
    "-- CC-3 phase 1: row counts for the review_required learner lifecycle tables.",
    "-- Generated by packages/db/scripts/learner-lifecycle-triage.ts. Do not edit by hand.",
    "--",
    "-- Read-only. Run against the STAGING platform database only, never production.",
    "-- Run as a role that can read every table: row-level security hides rows from a",
    "-- tenant-scoped role, and such a role would report 0 for a populated table.",
    "-- The result holds table names and counts only. It selects no learner values.",
    "--",
    "--   psql \"$STAGING_PLATFORM_DATABASE_URL\" -v ON_ERROR_STOP=1 --csv \\",
    "--     -f docs/e2e-closure/cc-3-lifecycle-rowcounts.sql > cc-3-lifecycle-rowcounts.staging.csv",
    "",
    "BEGIN TRANSACTION READ ONLY;",
    "SET LOCAL statement_timeout = '300s';",
    "",
    "-- 1. Is row-level security going to hide rows from this role? Expect bypass = t.",
    "SELECT current_user, (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass;",
    "",
    "-- 2. Exact counts: all rows, and rows that carry a learner key.",
    "WITH triage(sql_table, keyed) AS (",
    "  VALUES",
    values,
    ")",
    "SELECT t.sql_table,",
    "  (xpath('/row/n/text()', x.doc))[1]::text::bigint AS row_count,",
    "  (xpath('/row/k/text()', x.doc))[1]::text::bigint AS learner_keyed_rows",
    "FROM triage t",
    "JOIN pg_tables p ON p.schemaname = 'public' AND p.tablename = t.sql_table",
    "CROSS JOIN LATERAL (",
    "  SELECT query_to_xml(",
    "    format('SELECT count(*) AS n, count(*) FILTER (WHERE %s) AS k FROM public.%I', t.keyed, t.sql_table),",
    "    false, true, '') AS doc",
    ") x",
    "ORDER BY row_count DESC, t.sql_table;",
    "",
    "-- 3. Tables of the triage that this database does not have (expect no rows).",
    "SELECT t.sql_table AS missing_table",
    "FROM (VALUES",
    facts.map((f) => `    ('${f.sqlTable}')`).join(",\n"),
    ") AS t(sql_table)",
    "WHERE NOT EXISTS (SELECT 1 FROM pg_tables p WHERE p.schemaname = 'public' AND p.tablename = t.sql_table)",
    "ORDER BY 1;",
    "",
    "ROLLBACK;",
    "",
  ];
  return lines.join("\n");
}

/** Sensitivity class, read off the hand-written kind. Used for the summary counts only. */
export function sensitivity(j: Judgment) {
  const k = j.kind.toLowerCase();
  if (/health|disab|special education|clinical|safeguarding|emotional|assistive technology/.test(k))
    return "1 health, disability, special education, clinical or safeguarding";
  if (/consent evidence|audit log|scoring correction|deletion request|research/.test(k))
    return "2 consent, audit and other accountability evidence";
  if (/adult contact/.test(k)) return "3 adult contact data and relationship records";
  if (/billing/.test(k)) return "4 billing";
  if (/education record/.test(k)) return "5 education record";
  if (j.derived === "yes") return "7 derived or operational";
  return "6 other learner data";
}

function tally(title: string, values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return [`${title}`, ...rows.map(([k, c]) => `  ${String(c).padStart(4)}  ${k}`), ""].join("\n");
}

/** The counts quoted in docs/e2e-closure/cc-3-lifecycle-triage.md. */
export function renderSummary() {
  const judgments = loadJudgments();
  const facts = collectFacts();
  const rows = buildRows();
  const col = (name: (typeof CSV_COLUMNS)[number]) => rows.map((r) => r[CSV_COLUMNS.indexOf(name)]);
  const handler = (h: string) =>
    h === "none found"
      ? "no export or erase code found"
      : h.startsWith("export+erase")
        ? "export and erase code exists"
        : h.startsWith("erase only") && h.includes("export only")
          ? "erase code exists; export only on the family-svc parent route"
          : h.startsWith("erase only")
            ? "erase code exists, no export"
            : h.startsWith("export only")
              ? "export only (family-svc parent route), no governed erase"
              : h.startsWith("no erase")
                ? "handler refuses while rows exist"
                : "only the direct identity-svc delete routes";
  const populated = (p: string) =>
    p.startsWith("seeded in staging")
      ? "seeded in staging by the persona seed"
      : p.startsWith("seeded:")
        ? "seeded by another seed script"
        : p.startsWith("insert in a route file")
          ? "insert in a route file"
          : p.startsWith("insert in service code")
            ? "insert in service code, route not traced"
            : p.startsWith("update only")
              ? "update only, no insert found"
              : p.startsWith("only a test-helper")
                ? "only a test-helper route writes it"
                : p.startsWith("unknown")
                  ? "unknown: no writer or seed found"
                  : "other evidence found by hand";
  return [
    `review_required rows: ${rows.length} of ${LEARNER_LIFECYCLE_INVENTORY.length} inventory rows`,
    "",
    tally("by proposed action", col("proposed_action")),
    tally("by proposed owner", col("proposed_owner")),
    tally("by phase 2 group", col("phase2_group")),
    tally("by sensitivity", facts.map((f) => sensitivity(judgments[f.exportName]))),
    tally("by existing lifecycle code", col("existing_lifecycle_code").map(handler)),
    tally("by populated evidence", col("populated_evidence").map(populated)),
    tally("by foreign key to learners", col("fk_to_learners")),
    tally("by confidence", col("confidence")),
    tally("derived", col("derived")),
    `decision needed (question present): ${col("decision_needed").filter(Boolean).length}`,
    `  of which no action is proposed: ${col("proposed_action").filter((a) => a === "decision needed").length}`,
    "",
    tally("decision questions", col("decision_needed").filter(Boolean)),
    `spot-checked by hand: ${col("spot_checked").filter(Boolean).length}`,
    `no tenant_id column: ${facts.filter((f) => !f.hasTenantId).length}`,
    "",
  ].join("\n");
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--summary")) {
    process.stdout.write(renderSummary());
    return;
  }
  const factsAt = args.indexOf("--facts");
  if (factsAt >= 0) {
    fs.writeFileSync(path.resolve(args[factsAt + 1]), JSON.stringify(collectFacts(), null, 1));
    return;
  }
  const csv = renderCsv(buildRows());
  const sqlText = renderSql();
  if (args.includes("--check")) {
    const stale: string[] = [];
    if (!fs.existsSync(CSV_PATH) || fs.readFileSync(CSV_PATH, "utf8") !== csv) stale.push(rel(CSV_PATH));
    if (!fs.existsSync(SQL_PATH) || fs.readFileSync(SQL_PATH, "utf8") !== sqlText) stale.push(rel(SQL_PATH));
    if (stale.length) {
      console.error(`out of date: ${stale.join(", ")}. Run: pnpm --filter @aivo/db run triage:lifecycle`);
      process.exit(1);
    }
    console.log(`up to date: ${rel(CSV_PATH)}, ${rel(SQL_PATH)}`);
    return;
  }
  fs.mkdirSync(path.dirname(CSV_PATH), { recursive: true });
  fs.writeFileSync(CSV_PATH, csv);
  fs.writeFileSync(SQL_PATH, sqlText);
  console.log(`wrote ${rel(CSV_PATH)} (${csv.split("\n").length - 2} rows) and ${rel(SQL_PATH)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

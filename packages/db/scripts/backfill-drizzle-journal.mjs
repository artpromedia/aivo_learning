/**
 * One-time drizzle-journal backfill for long-lived databases whose
 * `drizzle.__drizzle_migrations` bookkeeping fell behind the schema.
 *
 * Why this exists: staging's journal has a handful of rows while the repo's
 * journal has 180 entries — the schema received most migrations out-of-band
 * (db:push / manual SQL), so running the drizzle migrator blind would
 * re-execute months of already-applied files against live data. The migrator
 * (drizzle-orm pg-core dialect) skips exactly those entries whose journal
 * `when` is <= the MAX `created_at` row, so the safe remediation is to insert
 * the missing bookkeeping rows up to the last migration whose effects are
 * PROVEN present in the live schema — never executing any migration SQL.
 *
 * Fail-closed evidence model:
 *   Every journal entry's SQL is scanned statement by statement (breakpoint
 *   chunks split further at top-level semicolons) for objects it
 *   creates (tables, columns, indexes, constraints, enum types/values,
 *   renames) and each is probed against the live catalog. Probes whose
 *   object a LATER migration drops/renames are excluded (superseded) —
 *   absence then proves nothing. Per entry that yields:
 *     recorded  when <= DB head (the migrator already skips it)
 *     applied   every probe present            -> bookkeeping row
 *     pending   every probe absent             -> migrator tail, or heal
 *     mixed     some statements present, some absent -> heal (missing only)
 *     unknown   nothing probeable (data-only)  -> pending above the last
 *               evidence; BELOW it the plan refuses (UNPROVEN DATA-ONLY):
 *               a later entry's objects do not prove a data-only entry ran
 *               (e.g. indexes pre-created out of band while earlier entries
 *               are unrecorded). Only --assume-applied-through places it.
 *   An entry the migrator cannot reach (its `when` is at or below the
 *   post-backfill head — e.g. back-journaled files, or holes behind newer
 *   applied migrations) is only fixable by healing. A statement with BOTH
 *   present and absent objects aborts — that needs a human.
 *
 * Modes:
 *   (default)          read-only plan: classify, print, write report
 *   --apply            insert bookkeeping rows (advisory-locked txn); refuses
 *                      if any entry needs healing
 *   --apply --heal-gaps  additionally EXECUTE exactly the missing statements
 *                      of heal entries, verify the objects appeared,
 *                      then write the bookkeeping — one transaction
 *   --expect-clean     exit 0 iff NO journal entry is newer than the DB head
 *                      AND no entry at or below it is recorded under another
 *                      file's hash with none of its objects in the schema
 *                      (post-migrate verification hook, pre-deploy gate)
 * Options:
 *   --gate                     (plan mode) exit 1 when any backfill/heal work
 *                              exists — wired as the preflight DRIFT_CMD so
 *                              action=migrate cannot run on a behind journal
 *   --report <path>            write the JSON classification/audit report
 *   --assume-applied-through <tag>  place UNKNOWN (data-only) entries: those
 *                              at or below <tag> are assumed applied (the
 *                              operator's assertion, printed as a NOTE). The
 *                              only way an unrecorded data-only entry below
 *                              schema evidence is accepted. Never overrides
 *                              positive schema evidence.
 *   Rows in drizzle.__drizzle_migrations that match no journal entry (no
 *   such `when`, or a different hash) are listed as `unmatched rows:`.
 *
 * Env: DATABASE_URL (required); ADVISORY_LOCK_KEY (default 4242042042, the
 * same key scripts/migrations/migration-preflight.sh serializes on);
 * STATEMENT_TIMEOUT_MS (300000), LOCK_TIMEOUT_MS (15000).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
const DRIZZLE_DIR = path.resolve(here, "..", "drizzle");

const ADVISORY_LOCK_KEY = BigInt(process.env.ADVISORY_LOCK_KEY ?? "4242042042");
const STATEMENT_TIMEOUT_MS = Number(process.env.STATEMENT_TIMEOUT_MS ?? 300000);
const LOCK_TIMEOUT_MS = Number(process.env.LOCK_TIMEOUT_MS ?? 15000);

function parseArgs(argv) {
  const args = { mode: "plan", report: null, assumeThrough: null, heal: false, gate: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") args.mode = "apply";
    else if (a === "--expect-clean") args.mode = "expect-clean";
    else if (a === "--heal-gaps") args.heal = true;
    else if (a === "--gate") args.gate = true;
    else if (a === "--report") args.report = argv[++i] ?? fail("--report needs a path");
    else if (a === "--assume-applied-through")
      args.assumeThrough = argv[++i] ?? fail("--assume-applied-through needs a tag");
    else fail(`unknown argument: ${a}`);
  }
  return args;
}

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Journal + SQL loading (mirrors drizzle-orm readMigrationFiles: hash is the
// sha256 of the FULL file text; `when` is the journal entry's folderMillis).
// ---------------------------------------------------------------------------
function loadJournal() {
  const journalPath = path.join(DRIZZLE_DIR, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  // NOTE: the journal's `idx` FIELD is not unique (renumbering left
  // duplicates, e.g. 73/74) — `pos` (array position) is the only reliable
  // identity and ordering key.
  const entries = journal.entries.map((e, i) => {
    const sqlPath = path.join(DRIZZLE_DIR, `${e.tag}.sql`);
    const sql = fs.readFileSync(sqlPath, "utf8");
    return {
      pos: i,
      journalIdx: e.idx,
      tag: e.tag,
      when: e.when,
      hash: crypto.createHash("sha256").update(sql).digest("hex"),
      sql,
      // Individual top-level statements. The migrator executes breakpoint
      // chunks, but hand-written (back-journaled) files carry many statements
      // per chunk, so healing needs statement granularity; executing the same
      // statements in the same order inside one transaction is equivalent.
      units: sql.split("--> statement-breakpoint").flatMap(splitStatements),
    };
  });
  // The journal is INTENTIONALLY non-monotonic: the unification described in
  // src/migrate.ts back-journaled 16 historically out-of-band files at their
  // numeric position with EARLY `when` timestamps so long-lived environments
  // skip them. Surface them (they need special care in boundary math) but do
  // not fail.
  const backdated = entries.filter((e, i) => i > 0 && e.when < entries[i - 1].when);
  if (backdated.length)
    console.log(
      `note: ${backdated.length} back-journaled entr${backdated.length === 1 ? "y" : "ies"} with out-of-order 'when' (intentional; the migrator skips them once the head passes): ${backdated.map((e) => e.tag).join(", ")}`,
    );
  return entries;
}

// Split SQL text into top-level statements, respecting single-quoted
// strings, quoted identifiers, line/block comments, and dollar-quoted bodies
// (DO $$ ... $$) so their internal semicolons never split.
function splitStatements(text) {
  const out = [];
  let cur = "";
  let i = 0;
  let mode = null; // 'sq' | 'dq' | 'line' | 'block' | 'dollar'
  let dollarTag = null;
  while (i < text.length) {
    const ch = text[i];
    const two = text.slice(i, i + 2);
    if (mode === null) {
      if (ch === ";") {
        out.push(cur);
        cur = "";
        i++;
        continue;
      }
      if (ch === "'") mode = "sq";
      else if (ch === '"') mode = "dq";
      else if (two === "--") mode = "line";
      else if (two === "/*") mode = "block";
      else if (ch === "$") {
        const m = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(text.slice(i));
        if (m) {
          mode = "dollar";
          dollarTag = m[0];
          cur += m[0];
          i += m[0].length;
          continue;
        }
      }
    } else if (mode === "sq" && ch === "'") {
      if (text[i + 1] === "'") {
        cur += "''";
        i += 2;
        continue;
      }
      mode = null;
    } else if (mode === "dq" && ch === '"') mode = null;
    else if (mode === "line" && ch === "\n") mode = null;
    else if (mode === "block" && two === "*/") {
      cur += "*/";
      i += 2;
      mode = null;
      continue;
    } else if (mode === "dollar" && text.startsWith(dollarTag, i)) {
      cur += dollarTag;
      i += dollarTag.length;
      mode = null;
      dollarTag = null;
      continue;
    }
    cur += ch;
    i++;
  }
  if (cur.trim()) out.push(cur);
  return out.filter((s) => s.trim());
}

// ---------------------------------------------------------------------------
// Static evidence extraction. Only POSITIVE creations are probes; drops are
// never treated as evidence of application (an absent object could equally
// mean "never created").
// ---------------------------------------------------------------------------
function stripSqlNoise(sql) {
  return sql
    .replace(/--[^\n]*/g, " ") // line comments (incl. --> statement-breakpoint)
    .replace(/\/\*[\s\S]*?\*\//g, " ");
}

const ID = String.raw`(?:"(?:[^"]+)"|[A-Za-z_][A-Za-z0-9_$]*)`;
const unq = (s) => (s?.startsWith('"') ? s.slice(1, -1) : s);
// captures optional schema + name from a (schema-)qualified identifier. The
// trailing lookahead rejects a schema followed by a non-identifier — e.g. the
// dynamic `ON public.%I` inside a DO block's format() — so it is never misread
// as an object named "public" (an unsatisfiable probe that wedges heal).
const QNAME = String.raw`(?:("[^"]+"|[A-Za-z_][A-Za-z0-9_$]*)\s*\.\s*)?("[^"]+"|[A-Za-z_][A-Za-z0-9_$]*)(?![A-Za-z0-9_$"]|\s*\.)`;

// An entry that DROPs an index or constraint and re-creates it under the same
// name REPLACES its definition; the old object's name proves nothing about
// whether the replacement ran. Production 2026-11-13: 0393 re-creates
// learning_content_reviews_content_kind_check with two new kinds, the old
// check was still live, and the name alone classified 0393 as applied — a
// backfill would have recorded it without ever widening the check.
function replacementUnits(units, probesByUnit) {
  const dropped = new Map();
  const replacements = new Map();
  const dropIndexRe = new RegExp(
    String.raw`^\s*DROP\s+INDEX\s+(?:IF\s+EXISTS\s+)?${QNAME}\s*(?:RESTRICT|CASCADE)?\s*$`,
    "i",
  );
  const dropConRe = new RegExp(
    String.raw`^\s*ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?(${ID})\s*(?:RESTRICT|CASCADE)?\s*$`,
    "i",
  );
  for (const [i, unit] of units.entries()) {
    const s = stripSqlNoise(unit);
    const dropIndex = dropIndexRe.exec(s);
    if (dropIndex) dropped.set(`index:${unq(dropIndex[2]).toLowerCase()}`, i);
    const dropCon = dropConRe.exec(s);
    if (dropCon) dropped.set(`constraint:${unq(dropCon[3]).toLowerCase()}`, i);
    for (const probe of probesByUnit[i]) {
      if (probe.kind !== "index" && probe.kind !== "constraint") continue;
      const key = probeKey(probe);
      const at = dropped.get(`${probe.kind}:${key}`);
      if (at === undefined) continue;
      const replacement = { key, label: `${probeLabel(probe)} (unrecorded replacement)` };
      replacements.set(at, replacement);
      replacements.set(i, replacement);
    }
  }
  return replacements;
}

function extractProbes(sql) {
  const s = stripSqlNoise(sql);
  const probes = [];
  let m;

  const tableRe = new RegExp(String.raw`CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?${QNAME}`, "gi");
  while ((m = tableRe.exec(s)))
    probes.push({ kind: "table", schema: unq(m[1]) ?? "public", name: unq(m[2]) });

  const colRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?(${ID})`,
    "gi",
  );
  while ((m = colRe.exec(s)))
    probes.push({ kind: "column", schema: unq(m[1]) ?? "public", table: unq(m[2]), name: unq(m[3]) });

  // If a dynamic format string names the index with %I, do not backtrack
  // over IF NOT EXISTS and mistake IF for a real index name.
  const idxRe = new RegExp(
    String.raw`CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?(?!IF\s+NOT\s+EXISTS\b)(${ID})`,
    "gi",
  );
  while ((m = idxRe.exec(s))) probes.push({ kind: "index", name: unq(m[1]) });

  const typeRe = new RegExp(String.raw`CREATE\s+TYPE\s+${QNAME}\s+AS\s+ENUM`, "gi");
  while ((m = typeRe.exec(s)))
    probes.push({ kind: "type", schema: unq(m[1]) ?? "public", name: unq(m[2]) });

  const enumValRe = new RegExp(
    String.raw`ALTER\s+TYPE\s+${QNAME}\s+ADD\s+VALUE\s+(?:IF\s+NOT\s+EXISTS\s+)?'([^']+)'`,
    "gi",
  );
  while ((m = enumValRe.exec(s)))
    probes.push({ kind: "enum-value", schema: unq(m[1]) ?? "public", type: unq(m[2]), name: m[3] });

  const conRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+ADD\s+CONSTRAINT\s+(${ID})`,
    "gi",
  );
  while ((m = conRe.exec(s)))
    probes.push({ kind: "constraint", schema: unq(m[1]) ?? "public", table: unq(m[2]), name: unq(m[3]) });

  const renColRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+RENAME\s+COLUMN\s+(${ID})\s+TO\s+(${ID})`,
    "gi",
  );
  while ((m = renColRe.exec(s)))
    probes.push({ kind: "column", schema: unq(m[1]) ?? "public", table: unq(m[2]), name: unq(m[4]) });

  const renTblRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+RENAME\s+TO\s+(${ID})`,
    "gi",
  );
  while ((m = renTblRe.exec(s)))
    probes.push({ kind: "table", schema: unq(m[1]) ?? "public", name: unq(m[3]) });

  // Policies, triggers, functions, RLS state, views, sequences — the object
  // classes the first-generation prober could not see. Their absence made
  // whole migrations look "data-only" (assumed applied) and made partially
  // applied entries skip exactly these statements during heal.
  const policyRe = new RegExp(String.raw`CREATE\s+POLICY\s+(${ID})\s+ON\s+${QNAME}`, "gi");
  while ((m = policyRe.exec(s))) probes.push({ kind: "policy", name: unq(m[1]), table: unq(m[3]) });

  const triggerRe = new RegExp(
    String.raw`CREATE\s+(?:CONSTRAINT\s+)?TRIGGER\s+(${ID})[\s\S]{0,220}?\bON\s+${QNAME}`,
    "gi",
  );
  while ((m = triggerRe.exec(s))) probes.push({ kind: "trigger", name: unq(m[1]), table: unq(m[3]) });

  // CREATE OR REPLACE FUNCTION is safe to re-execute; presence is still the
  // right skip signal for fully-present entries.
  const funcRe = new RegExp(String.raw`CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+${QNAME}\s*\(`, "gi");
  while ((m = funcRe.exec(s)))
    probes.push({ kind: "function", schema: unq(m[1]) ?? "public", name: unq(m[2]) });

  const rlsRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+(FORCE|ENABLE)\s+ROW\s+LEVEL\s+SECURITY`,
    "gi",
  );
  while ((m = rlsRe.exec(s)))
    probes.push({
      kind: "rls",
      schema: unq(m[1]) ?? "public",
      name: unq(m[2]),
      forced: m[3].toUpperCase() === "FORCE",
    });

  const viewRe = new RegExp(
    String.raw`CREATE\s+(?:OR\s+REPLACE\s+)?(?:MATERIALIZED\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?${QNAME}`,
    "gi",
  );
  while ((m = viewRe.exec(s))) probes.push({ kind: "table", schema: unq(m[1]) ?? "public", name: unq(m[2]) });

  const seqRe = new RegExp(String.raw`CREATE\s+SEQUENCE\s+(?:IF\s+NOT\s+EXISTS\s+)?${QNAME}`, "gi");
  while ((m = seqRe.exec(s))) probes.push({ kind: "table", schema: unq(m[1]) ?? "public", name: unq(m[2]) });

  return probes;
}

// Names later migrations remove or rename away — absence of these proves
// nothing about earlier migrations, so matching probes are excluded.
function extractSupersessions(sql) {
  const s = stripSqlNoise(sql);
  const gone = new Set();
  let m;
  const add = (v) => v && gone.add(v.toLowerCase());

  const dropRe = new RegExp(String.raw`DROP\s+(TABLE|INDEX|TYPE)\s+(?:IF\s+EXISTS\s+)?([^;]+)`, "gi");
  while ((m = dropRe.exec(s)))
    for (const part of m[2].split(","))
      add(unq(part.trim().split(/\s+/)[0]?.split(".").pop() ?? ""));

  const dropColRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?(${ID})`,
    "gi",
  );
  while ((m = dropColRe.exec(s))) add(`${unq(m[2])}.${unq(m[3])}`);

  const dropConRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?(${ID})`,
    "gi",
  );
  while ((m = dropConRe.exec(s))) add(unq(m[3]));

  const renColRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+RENAME\s+COLUMN\s+(${ID})\s+TO\s+`,
    "gi",
  );
  while ((m = renColRe.exec(s))) add(`${unq(m[2])}.${unq(m[3])}`);

  const renTblRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${QNAME}\s+RENAME\s+TO\s+`,
    "gi",
  );
  while ((m = renTblRe.exec(s))) add(unq(m[2]));

  const dropPolRe = new RegExp(String.raw`DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?(${ID})\s+ON\s+${QNAME}`, "gi");
  while ((m = dropPolRe.exec(s))) add(unq(m[1]));
  const dropTrgRe = new RegExp(String.raw`DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?(${ID})\s+ON\s+${QNAME}`, "gi");
  while ((m = dropTrgRe.exec(s))) add(unq(m[1]));
  const dropFnRe = new RegExp(String.raw`DROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?${QNAME}`, "gi");
  while ((m = dropFnRe.exec(s))) add(unq(m[2]));

  return gone;
}

function probeKey(p) {
  switch (p.kind) {
    case "table":
    case "type":
      return p.name.toLowerCase();
    case "index":
      return p.name.toLowerCase();
    case "column":
      return `${p.table}.${p.name}`.toLowerCase();
    case "constraint":
    case "policy":
    case "trigger":
    case "function":
      return p.name.toLowerCase();
    case "rls":
      return p.name.toLowerCase();
    case "enum-value":
      return p.type.toLowerCase();
    default:
      return p.name.toLowerCase();
  }
}

function probeLabel(p) {
  switch (p.kind) {
    case "column":
      return `column ${p.table}.${p.name}`;
    case "constraint":
      return `constraint ${p.name} on ${p.table}`;
    case "enum-value":
      return `enum value '${p.name}' on ${p.type}`;
    case "policy":
      return `policy ${p.name} on ${p.table}`;
    case "trigger":
      return `trigger ${p.name} on ${p.table}`;
    case "rls":
      return `${p.forced ? "forced" : "enabled"} row-level security on ${p.name}`;
    default:
      return `${p.kind} ${p.name}`;
  }
}

function probeIdentity(p) {
  return JSON.stringify([p.kind, p.schema, p.table, p.type, p.name, p.forced]);
}

function probeIsSuperseded(later, p) {
  return later.has(probeKey(p)) || (p.table && later.has(p.table.toLowerCase()));
}

// One read-only query for all distinct probes in this phase, so each sees the
// same catalog snapshot and the staging tunnel pays for one round trip.
// The name types preserve PostgreSQL's identifier truncation rules.
async function readCatalogPresence(sql, probes) {
  const distinct = new Map(probes.map((p) => [probeIdentity(p), p]));
  if (distinct.size === 0) return new Set();
  const keys = [...distinct.keys()];
  const requested = JSON.stringify([...distinct.values()].map((p, id) => ({ ...p, id })));
  const rows = await sql`
    SELECT probe.id, CASE probe.kind
      WHEN 'table' THEN to_regclass(format('%I.%I', probe.schema, probe.name)) IS NOT NULL
      WHEN 'column' THEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = probe.schema AND table_name = probe."table" AND column_name = probe.name
      )
      WHEN 'index' THEN EXISTS (SELECT 1 FROM pg_class WHERE relname = probe.name AND relkind = 'i')
      WHEN 'type' THEN EXISTS (
        SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = probe.name AND n.nspname = probe.schema
      )
      WHEN 'enum-value' THEN EXISTS (
        SELECT 1 FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = probe.type AND n.nspname = probe.schema AND e.enumlabel = probe.name
      )
      WHEN 'constraint' THEN EXISTS (
        SELECT 1 FROM pg_constraint c JOIN pg_class rel ON rel.oid = c.conrelid
        WHERE c.conname = probe.name AND rel.relname = probe."table"
      )
      WHEN 'policy' THEN EXISTS (
        SELECT 1 FROM pg_policies WHERE policyname = probe.name AND tablename = probe."table"
      )
      WHEN 'trigger' THEN EXISTS (
        SELECT 1 FROM pg_trigger t JOIN pg_class rel ON rel.oid = t.tgrelid
        WHERE t.tgname = probe.name AND rel.relname = probe."table" AND NOT t.tgisinternal
      )
      WHEN 'function' THEN EXISTS (
        SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid = f.pronamespace
        WHERE f.proname = probe.name AND n.nspname = probe.schema
      )
      WHEN 'rls' THEN EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relname = probe.name AND n.nspname = probe.schema
          AND CASE WHEN probe.forced THEN c.relforcerowsecurity ELSE c.relrowsecurity END
      )
      ELSE false
    END AS ok
    FROM jsonb_to_recordset(${requested}::text::jsonb)
      AS probe(id integer, kind text, schema name, "table" name, type name, name name, forced boolean)`;
  return new Set(rows.filter((r) => r.ok).map((r) => keys[r.id]));
}

export async function classifyEntries(sql, entries, maxDb) {
  // Ignore objects later migrations intentionally remove or rename.
  const supersededAfter = new Array(entries.length);
  let removed = new Set();
  for (let i = entries.length - 1; i >= 0; i--) {
    supersededAfter[i] = removed;
    removed = new Set([...removed, ...extractSupersessions(entries[i].sql)]);
  }

  const checks = [];
  const classified = entries.map((e) => {
    const recorded = maxDb !== null && e.when <= maxDb;
    const later = supersededAfter[e.pos];
    const superseded = [];
    const probesByUnit = e.units.map(extractProbes);
    const replacements = recorded ? new Map() : replacementUnits(e.units, probesByUnit);
    const unitStates = probesByUnit.map((probes, i) => {
      const state = { i, state: null, present: [], missing: [] };
      const replacement = replacements.get(i);
      // An old index or constraint with the same name does not prove an
      // unrecorded DROP/CREATE replacement ran. Replay both statements.
      if (replacement && !later.has(replacement.key)) {
        state.missing.push(replacement.label);
        return state;
      }
      for (const probe of probes) {
        if (probeIsSuperseded(later, probe)) superseded.push(probeLabel(probe));
        else checks.push({ probe, state });
      }
      return state;
    });
    return {
      pos: e.pos,
      tag: e.tag,
      when: e.when,
      status: recorded ? "recorded" : null,
      present: [],
      missing: [],
      superseded,
      unitStates,
    };
  });

  const found = await readCatalogPresence(sql, checks.map(({ probe }) => probe));
  for (const { probe, state } of checks) {
    const target = found.has(probeIdentity(probe)) ? state.present : state.missing;
    target.push(probeLabel(probe));
  }
  for (const rec of classified) {
    for (const unit of rec.unitStates) {
      if (unit.present.length && unit.missing.length) unit.state = "mixed";
      else if (unit.present.length) unit.state = "present";
      else if (unit.missing.length) unit.state = "missing";
      else unit.state = "data"; // nothing probeable (data-only or noise)
      rec.present.push(...unit.present);
      rec.missing.push(...unit.missing);
    }
    if (rec.status === "recorded") continue;
    if (rec.present.length && rec.missing.length) rec.status = "mixed";
    else if (rec.present.length) rec.status = "applied";
    else if (rec.missing.length) rec.status = "pending";
    else rec.status = "unknown";
  }
  return { classified, supersededAfter };
}

// ---------------------------------------------------------------------------
// Per-entry action plan (pure: no database access; exported for tests).
//   row        proven applied (or operator-assumed) -> bookkeeping row only
//   skip       recorded (when <= DB head) and schema complete
//   migrator   pending tail the normal migrator can run
//   heal       requires --heal-gaps: execute missing statements here
//   ambiguous  cannot be decided -> abort
//   unproven   unknown (data-only, nothing probeable) below schema evidence
//              -> abort (D4): later evidence does not prove its data ran
// Unknown entries are assumed applied ONLY at or below the operator's
// --assume-applied-through boundary (assumePos), and treated as never-applied
// when they sit in the pending tail above the last evidence.
//
// `classified` rows: { pos, tag, when, status, missing[], unitStates[] } with
// status one of recorded|applied|pending|mixed|unknown, in journal order.
// ---------------------------------------------------------------------------
export function planEntries(classified, { maxDb = null, assumePos = null } = {}) {
  const evidencePositions = classified
    .filter((c) => c.status === "applied" || c.status === "recorded")
    .map((c) => c.pos);
  const lastEvidencePos = Math.max(-1, assumePos ?? -1, ...evidencePositions);
  const evidenceAbove = (pos) => {
    const at = evidencePositions.find((p) => p > pos);
    if (at !== undefined) return classified.find((c) => c.pos === at).tag;
    return classified.find((c) => c.pos === assumePos)?.tag ?? null;
  };
  const plan = [];
  const problems = [];
  for (const c of classified) {
    let action;
    if (c.status === "recorded") {
      action = c.missing.length ? "heal" : "skip"; // heal: journal covers it; only the schema gap needs closing
    } else if (c.status === "applied") {
      action = "row";
    } else if (c.status === "unknown") {
      if (assumePos !== null && c.pos <= assumePos) action = "row";
      else if (c.pos <= lastEvidencePos) action = "unproven";
      else action = "migrator";
    } else {
      // pending or mixed — something is genuinely missing
      const undecidable = c.unitStates.filter((cs) => cs.state === "mixed");
      if (undecidable.length) {
        problems.push(
          `${c.tag}: statement(s) ${undecidable.map((cs) => cs.i).join(",")} are internally mixed — present: [${undecidable.flatMap((cs) => cs.present).join("; ")}], missing: [${undecidable.flatMap((cs) => cs.missing).join("; ")}]`,
        );
        action = "ambiguous";
      } else if (c.status === "pending" && c.pos > lastEvidencePos) {
        action = "migrator"; // clean tail candidate
      } else {
        action = "heal"; // pending-below-evidence or partially applied
      }
    }
    plan.push({ ...c, action, ...(action === "unproven" ? { evidenceTag: evidenceAbove(c.pos) } : {}) });
  }

  // The migrator applies an entry iff its `when` is strictly above the max
  // recorded created_at (the head). After backfill the head is the max
  // covered `when`, so any "migrator" entry at or below it would be
  // silently skipped — demote it to heal. Demotion extends coverage (the
  // healed entry gets a bookkeeping row), so iterate to a fixpoint.
  const uncovered = new Set(["migrator", "ambiguous", "unproven"]);
  for (let changed = true; changed; ) {
    changed = false;
    const covered = plan.filter((p) => !uncovered.has(p.action));
    const coveredWhen = Math.max(maxDb ?? 0, ...covered.map((p) => p.when));
    for (const p of plan) {
      if (p.action === "migrator" && p.when <= coveredWhen) {
        p.action = "heal";
        changed = true;
      }
    }
  }

  const acts = (a) => plan.filter((p) => p.action === a);
  return {
    plan,
    problems,
    unproven: acts("unproven"),
    healSet: acts("heal"),
    migratorTail: acts("migrator"),
    rowSet: plan.filter((p) => (p.action === "row" || p.action === "heal") && p.when > (maxDb ?? -1)),
  };
}

/** Rows whose created_at is no journal `when`, or whose hash differs from that entry's file. */
export function unmatchedRows(rows, entries) {
  const byWhen = new Map(entries.map((e) => [Number(e.when), e]));
  const out = [];
  for (const r of rows) {
    const createdAt = Number(r.created_at);
    const e = byWhen.get(createdAt);
    if (!e) out.push({ createdAt, hash: r.hash, reason: "no journal entry has this when" });
    else if (e.hash !== r.hash) out.push({ createdAt, hash: r.hash, reason: `hash differs from ${e.tag}` });
  }
  return out;
}

/**
 * Journal entries whose `when` the bookkeeping holds only under ANOTHER file's
 * hash: a different migration took the timestamp. The migrator skips such an
 * entry for good (its `when` is at or below the head), and the head
 * comparison alone calls the database current although the file never ran.
 *
 * Staging, 29 November 2026: an unmerged branch's 0471 was applied with
 * `when` 1795564800034. Main's 0471 was written three days later at the same
 * `when`, never ran, and Deploys 1265 and 1266 passed the pending-migration
 * gate while every read of redteam_review_verdicts failed on a missing column.
 */
export function displacedEntries(rows, entries) {
  const hashesAt = new Map();
  for (const r of rows) {
    const at = Number(r.created_at);
    if (!hashesAt.has(at)) hashesAt.set(at, new Set());
    hashesAt.get(at).add(r.hash);
  }
  return entries.filter((e) => {
    const hashes = hashesAt.get(Number(e.when));
    return hashes !== undefined && !hashes.has(e.hash);
  });
}

/**
 * What the live schema says about displaced entries (pure; `classified` is
 * classifyEntries' output, which probes recorded entries too).
 *   neverRan  objects are probeable and NONE exists: the file did not run.
 *   partial   some exist, some do not. Long-lived databases carry rows whose
 *             file was edited after it was applied, so this is reported and
 *             left to a reviewed change, not treated as a pending migration.
 * An entry with nothing probeable, or whose objects all exist, is neither.
 */
export function displacedFindings(classified, displaced) {
  const positions = new Set(displaced.map((e) => e.pos));
  const neverRan = [];
  const partial = [];
  for (const rec of classified) {
    if (!positions.has(rec.pos) || rec.missing.length === 0) continue;
    (rec.present.length === 0 ? neverRan : partial).push({ tag: rec.tag, when: rec.when, missing: rec.missing });
  }
  return { neverRan, partial };
}

// ---------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (!url) fail("DATABASE_URL is not set");

  const entries = loadJournal();
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const report = {
    schemaVersion: 1,
    tool: "backfill-drizzle-journal",
    mode: args.mode,
    journalEntries: entries.length,
    generatedAt: new Date().toISOString(),
    entries: [],
  };

  try {
    await sql`CREATE SCHEMA IF NOT EXISTS drizzle`;
    await sql`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint
    )`;
    const rows = await sql`SELECT hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at`;
    const maxDb = rows.length ? Number(rows[rows.length - 1].created_at) : null;
    report.db = { rowCount: rows.length, maxCreatedAt: maxDb };
    console.log(
      `journal: ${entries.length} entries in repo; DB has ${rows.length} rows (head created_at=${maxDb ?? "none"})`,
    );
    // Bookkeeping rows no journal entry accounts for (an old tag's `when`, or
    // a `when` whose file text changed since it was recorded). Reported, not
    // fatal: the migrator only compares `when` with the head, but these rows
    // are why db:migrate:down refuses and must be re-tagged by a reviewed change.
    const unmatched = unmatchedRows(rows, entries);
    report.db.unmatchedRows = unmatched;
    if (unmatched.length)
      console.log(
        `unmatched rows: ${unmatched.length} bookkeeping row(s) match no journal entry: ${unmatched.map((u) => `created_at=${u.createdAt} (${u.reason})`).join(", ")}`,
      );

    if (args.mode === "expect-clean") {
      const pending = entries.filter((e) => maxDb === null || e.when > maxDb);
      if (pending.length) {
        console.error(
          `NOT CLEAN: ${pending.length} journal entr${pending.length === 1 ? "y is" : "ies are"} newer than the DB head: ${pending.map((e) => e.tag).join(", ")}`,
        );
        process.exit(1);
      }
      // At or below the head is not proof that an entry ran: see
      // displacedEntries. Ask the catalog about exactly those entries.
      const displaced = displacedEntries(rows, entries);
      if (displaced.length) {
        const { classified } = await classifyEntries(sql, entries, maxDb);
        const { neverRan, partial } = displacedFindings(classified, displaced);
        for (const p of partial)
          console.log(
            `WARNING: ${p.tag} is recorded under another file's hash and part of what it creates is missing: ${p.missing.join("; ")}`,
          );
        if (neverRan.length) {
          console.error(
            `NOT CLEAN: ${neverRan.length} journal entr${neverRan.length === 1 ? "y was" : "ies were"} never applied, although the DB head is at or above ${neverRan.length === 1 ? "it" : "them"}: ` +
              `${neverRan.map((p) => `${p.tag} (missing: ${p.missing.join("; ")})`).join(", ")}. ` +
              `Another migration is recorded at the same journal \`when\`, so the migrator skips ${neverRan.length === 1 ? "this entry" : "these entries"} and action=migrate will not help. ` +
              `Add a later migration that reasserts the missing objects (0418 and 0472 are examples), merge it, then run action=migrate.`,
          );
          process.exit(1);
        }
      }
      console.log("clean: every journal entry is at or below the DB head — nothing pending.");
      return;
    }

    // Classify each entry, probing at STATEMENT granularity so a partially
    // applied migration can be healed surgically — execute only the
    // statements whose objects are missing.
    const { classified, supersededAfter } = await classifyEntries(sql, entries, maxDb);
    report.entries = classified.map((rec) => ({
      ...rec,
      unitStates: rec.unitStates.map(({ i, state }) => ({ i, state })),
    }));

    const byStatus = (s) => classified.filter((c) => c.status === s);
    console.log(
      `classification: recorded=${byStatus("recorded").length} applied-evidence=${byStatus("applied").length} pending=${byStatus("pending").length} unknown=${byStatus("unknown").length} mixed=${byStatus("mixed").length}`,
    );

    // Operator override: an explicit boundary for placing UNKNOWN (data-only)
    // entries. It never overrides positive evidence in either direction.
    let assumePos = null;
    if (args.assumeThrough !== null) {
      const t = entries.find((e) => e.tag === args.assumeThrough);
      if (!t) {
        console.error(`ERROR: --assume-applied-through: tag '${args.assumeThrough}' not in the journal`);
        process.exitCode = 1;
        return;
      }
      assumePos = t.pos;
      console.log(`operator override: unknown entries through ${args.assumeThrough} are assumed applied`);
    }

    const { plan, problems, unproven, healSet, migratorTail, rowSet } = planEntries(classified, {
      maxDb,
      assumePos,
    });
    for (const p of plan) p.entry = entries[p.pos];

    report.plan = {
      rows: rowSet.length,
      heal: healSet.map((p) => p.tag),
      migratorTail: migratorTail.map((p) => p.tag),
      ambiguous: plan.filter((p) => p.action === "ambiguous").map((p) => p.tag),
      unproven: unproven.map((p) => p.tag),
      assumedApplied: plan.filter((p) => p.action === "row" && p.status === "unknown").map((p) => p.tag),
    };

    console.log(
      `plan: ${rowSet.length} bookkeeping row(s); heal=${healSet.length} [${healSet.map((p) => p.tag).join(", ") || "-"}]; migrator tail=${migratorTail.length} [${migratorTail.map((p) => p.tag).join(", ") || "-"}]`,
    );
    if (report.plan.assumedApplied.length)
      console.log(
        `NOTE: ${report.plan.assumedApplied.length} data-only migration(s) assumed applied on the operator's --assume-applied-through: ${report.plan.assumedApplied.join(", ")}`,
      );

    if (unproven.length) {
      // A data-only entry has nothing to probe, so schema evidence from a
      // LATER entry (e.g. indexes pre-created out of band) says nothing about
      // whether its UPDATE/INSERT ran. Recording it would make the migrator
      // skip it forever; executing it could apply its data change twice.
      // Neither is decidable here, so stop and say what would decide it.
      console.error("UNPROVEN DATA-ONLY — refusing:");
      for (const p of unproven)
        console.error(
          `  - ${p.tag}: unrecorded, nothing probeable, and below schema evidence from ${p.evidenceTag} — whether its data statements ran is unknown`,
        );
      console.error(
        "  Remediate one of: (a) migrate from a commit whose journal ends before the evidence (so these run as the migrator tail); " +
          "(b) remove the out-of-band objects that are the evidence and let the migrator build them; " +
          "(c) if their data changes are proven applied, re-run with --assume-applied-through <tag>.",
      );
      process.exitCode = 1;
      return;
    }
    if (problems.length) {
      console.error("AMBIGUOUS STATE — refusing:");
      for (const p of problems) console.error(`  - ${p}`);
      process.exitCode = 1;
      return;
    }
    // Gate mode (wired as the preflight's DRIFT_CMD): a database whose
    // bookkeeping is behind must NOT be migrated — the migrator would replay
    // already-applied files. Fail closed and name the remediation.
    if (args.gate && (rowSet.length || healSet.length)) {
      console.error(
        `DRIFT GATE: the journal is behind the live schema (${rowSet.length} row(s) to backfill, ${healSet.length} to heal) — run the Database Migrations workflow with action=backfill-journal${healSet.length ? "-heal" : ""} before migrate.`,
      );
      process.exitCode = 1;
      return;
    }
    if (args.mode !== "apply") return;

    if (healSet.length && !args.heal) {
      // exitCode (not process.exit) so the finally block still writes the
      // classification report — a refusal without its audit is useless.
      console.error(
        `ERROR: ${healSet.length} migration(s) need healing (partially applied or unreachable by the migrator): ${healSet.map((p) => p.tag).join(", ")} — re-run with --heal-gaps to execute exactly their missing statements, or resolve manually`,
      );
      process.exitCode = 1;
      return;
    }

    if (!rowSet.length && !healSet.length) {
      console.log("nothing to do — journal and schema already consistent up to the migrator tail.");
      return;
    }

    await sql.begin(async (tx) => {
      await tx.unsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      await tx.unsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      const got = await tx`SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY}) AS ok`;
      if (!got[0].ok)
        throw new Error(
          `another migration runner holds advisory lock ${ADVISORY_LOCK_KEY} — refusing to run concurrently`,
        );
      const check = await tx`SELECT COALESCE(MAX(created_at), 0)::bigint AS m FROM drizzle.__drizzle_migrations`;
      if (Number(check[0].m) !== (maxDb ?? 0)) throw new Error("journal changed while planning — re-run");

      // Heal first, in journal order: execute exactly the statements whose
      // objects are missing. For a fully-pending heal entry every statement
      // runs (matching the migrator); for a partially-applied one, only the
      // missing-evidence statements run; data-only ones are skipped with a
      // warning (the entry's present objects testify the file ran before —
      // its data statements ran with it).
      for (const p of healSet) {
        const fullExec = p.unitStates.every((cs) => cs.state !== "present");
        p.execUnits = p.unitStates.filter((cs) => fullExec || cs.state === "missing").map((cs) => cs.i);
        for (const cs of p.unitStates) {
          if (!p.execUnits.includes(cs.i)) {
            if (cs.state === "data")
              console.log(`WARNING: heal ${p.tag}: skipping data-only statement ${cs.i} (entry is partially applied)`);
            continue;
          }
          const stmt = p.entry.units[cs.i];
          if (stmt.trim()) await tx.unsafe(stmt);
        }
        console.log(`healed: ${p.tag}${fullExec ? " (all statements)" : " (missing statements only)"}`);
      }

      // Verify healing actually produced the missing objects before the
      // bookkeeping is written — a heal that did not converge aborts the txn.
      const healChecks = [];
      for (const p of healSet) {
        const later = supersededAfter[p.pos];
        for (const i of p.execUnits) {
          for (const probe of extractProbes(p.entry.units[i])) {
            if (!probeIsSuperseded(later, probe)) healChecks.push({ tag: p.tag, probe });
          }
        }
      }
      const postHeal = await readCatalogPresence(tx, healChecks.map(({ probe }) => probe));
      for (const { tag, probe } of healChecks) {
        if (!postHeal.has(probeIdentity(probe)))
          throw new Error(`heal verification failed: ${tag} still lacks ${probeLabel(probe)}`);
      }

      for (const p of rowSet)
        await tx`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES (${p.entry.hash}, ${p.when})`;
    });
    console.log(
      `applied: ${healSet.length} healed, ${rowSet.length} bookkeeping row(s) inserted; ${migratorTail.length} migration(s) left for the migrator.`,
    );
    report.applied = { healed: healSet.map((p) => p.tag), inserted: rowSet.length };
  } finally {
    if (args.report) {
      fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
      fs.writeFileSync(args.report, JSON.stringify(report, null, 2));
      console.log(`report: ${args.report}`);
    }
    await sql.end({ timeout: 5 });
  }
}

// Run as a CLI only; importing the module (tests) must not touch a database.
const invokedAs = process.argv[1] ? fs.realpathSync(path.resolve(process.argv[1])) : null;
if (invokedAs === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error("backfill-drizzle-journal failed:", err);
    process.exit(1);
  });
}

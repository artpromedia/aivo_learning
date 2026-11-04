#!/usr/bin/env node
/**
 * generate-down-migrations.mjs
 * ---------------------------------------------------------------------------
 * Generates reviewed, reversible `.down.sql` companions for every forward
 * migration:
 *
 *   packages/db/drizzle/<tag>.sql        -> packages/db/drizzle/down/<tag>.down.sql
 *   packages/db/migrations/<name>.sql    -> packages/db/migrations/down/<name>.down.sql
 *
 * How it works
 *   1. Reads the drizzle journal (drizzle/meta/_journal.json) and walks every
 *      forward migration IN JOURNAL ORDER, maintaining a catalog of schema
 *      objects (tables, columns, indexes, constraints, enum types, policies,
 *      triggers, functions, RLS state) and WHICH migration first created each.
 *      This matters because many migrations are idempotent backfills
 *      (CREATE TABLE IF NOT EXISTS ...) whose statements no-op on a
 *      journal-ordered database: their down files must NOT drop objects that
 *      an earlier migration actually created.
 *   2. Every forward statement is accounted for in the down file: either a
 *      concrete reverse statement, a documented no-op, or an explicit
 *      `-- IRREVERSIBLE: <reason>. Restore path: <...>` block (with a
 *      best-effort structural restore where feasible).
 *   3. Hand-reviewed corrections live in the OVERRIDES map at the bottom of
 *      this file, so re-generation is deterministic and re-runnable.
 *
 * Usage
 *   node scripts/generate-down-migrations.mjs             # (re)generate all
 *   node scripts/generate-down-migrations.mjs --check     # fail if any journal
 *                                                         # entry (or hand-written
 *                                                         # migration) lacks a down file
 *   node scripts/generate-down-migrations.mjs --registry  # print markdown registry of
 *                                                         # IRREVERSIBLE down migrations
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(HERE, "..");
const DRIZZLE_DIR = path.join(DB_ROOT, "drizzle");
const DRIZZLE_DOWN_DIR = path.join(DRIZZLE_DIR, "down");
const HAND_DIR = path.join(DB_ROOT, "migrations");
const HAND_DOWN_DIR = path.join(HAND_DIR, "down");
const JOURNAL = path.join(DRIZZLE_DIR, "meta", "_journal.json");

// ---------------------------------------------------------------------------
// SQL statement splitting (dollar-quote / quote / comment aware)
// ---------------------------------------------------------------------------
export function splitSqlStatements(sqlText) {
  // First split on drizzle breakpoints, then on top-level semicolons.
  const chunks = sqlText.split(/-->\s*statement-breakpoint/g);
  const out = [];
  for (const chunk of chunks) {
    let cur = "";
    let i = 0;
    const n = chunk.length;
    let state = null; // null | 'sq' | 'dq' | 'line' | 'block' | {dollar: tag}
    while (i < n) {
      const ch = chunk[i];
      const two = chunk.slice(i, i + 2);
      if (state === null) {
        if (ch === "'") state = "sq";
        else if (ch === '"') state = "dq";
        else if (two === "--") state = "line";
        else if (two === "/*") state = "block";
        else if (ch === "$") {
          const m = /^\$[A-Za-z_0-9]*\$/.exec(chunk.slice(i));
          if (m) {
            state = { dollar: m[0] };
            cur += m[0];
            i += m[0].length;
            continue;
          }
        } else if (ch === ";") {
          out.push(cur);
          cur = "";
          i++;
          continue;
        }
      } else if (state === "sq") {
        if (ch === "'") state = chunk[i + 1] === "'" ? state : null; // '' stays inside
        if (ch === "'" && chunk[i + 1] === "'") {
          cur += "''";
          i += 2;
          continue;
        }
      } else if (state === "dq") {
        if (ch === '"') state = null;
      } else if (state === "line") {
        if (ch === "\n") state = null;
      } else if (state === "block") {
        if (two === "*/") {
          cur += two;
          i += 2;
          state = null;
          continue;
        }
      } else if (state && state.dollar) {
        if (chunk.startsWith(state.dollar, i)) {
          cur += state.dollar;
          i += state.dollar.length;
          state = null;
          continue;
        }
      }
      cur += ch;
      i++;
    }
    out.push(cur);
  }
  return out
    .map((s) => s.trim())
    .filter((s) => stripComments(s).trim().length > 0);
}

export function stripComments(sql) {
  // remove -- line comments and /* */ blocks (not inside strings — good enough
  // for classification; raw text is preserved separately for emission)
  let out = "";
  let i = 0;
  let state = null;
  while (i < sql.length) {
    const ch = sql[i];
    const two = sql.slice(i, i + 2);
    if (state === null) {
      if (ch === "'") {
        state = "sq";
        out += ch;
        i++;
        continue;
      }
      if (ch === '"') {
        state = "dq";
        out += ch;
        i++;
        continue;
      }
      const dm = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i));
      if (ch === "$" && dm) {
        state = { dollar: dm[0] };
        out += dm[0];
        i += dm[0].length;
        continue;
      }
      if (two === "--") {
        while (i < sql.length && sql[i] !== "\n") i++;
        continue;
      }
      if (two === "/*") {
        i += 2;
        while (i < sql.length && sql.slice(i, i + 2) !== "*/") i++;
        i += 2;
        continue;
      }
    } else if (state === "sq") {
      if (ch === "'" && sql[i + 1] === "'") {
        out += "''";
        i += 2;
        continue;
      }
      if (ch === "'") state = null;
    } else if (state === "dq") {
      if (ch === '"') state = null;
    } else if (state.dollar) {
      if (sql.startsWith(state.dollar, i)) {
        out += state.dollar;
        i += state.dollar.length;
        state = null;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

const norm = (s) => stripComments(s).replace(/\s+/g, " ").trim();

/** unquote + drop schema qualifier + lowercase → canonical object key */
export function ident(raw) {
  if (!raw) return raw;
  let s = raw.trim();
  // strip schema qualifier(s)
  const parts = [];
  let cur = "";
  let inq = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      inq = !inq;
      continue;
    }
    if (ch === "." && !inq) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  parts.push(cur);
  return parts[parts.length - 1].toLowerCase();
}

const q = (name) => `"${name}"`;

/** split a parenthesized body on top-level commas */
function splitTopLevel(body, sep = ",") {
  const items = [];
  let depth = 0;
  let cur = "";
  let state = null;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (state === "sq") {
      cur += ch;
      if (ch === "'" && body[i + 1] === "'") {
        cur += "'";
        i++;
      } else if (ch === "'") state = null;
      continue;
    }
    if (state === "dq") {
      cur += ch;
      if (ch === '"') state = null;
      continue;
    }
    if (ch === "'") {
      state = "sq";
      cur += ch;
      continue;
    }
    if (ch === '"') {
      state = "dq";
      cur += ch;
      continue;
    }
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === sep && depth === 0) {
      items.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) items.push(cur.trim());
  return items;
}

// ---------------------------------------------------------------------------
// Statement parsing → ops
// ---------------------------------------------------------------------------
const RX = {
  createType:
    /^CREATE\s+TYPE\s+(?<name>[\w."]+)\s+AS\s+ENUM\s*\((?<vals>[\s\S]*)\)\s*$/i,
  alterTypeAdd:
    /^ALTER\s+TYPE\s+(?<name>[\w."]+)\s+ADD\s+VALUE\s+(?<ine>IF\s+NOT\s+EXISTS\s+)?'(?<val>[^']+)'(?:\s+(?<pos>BEFORE|AFTER)\s+'(?<ref>[^']+)')?\s*$/i,
  createTable:
    /^CREATE\s+TABLE\s+(?<ine>IF\s+NOT\s+EXISTS\s+)?(?<name>[\w."]+)\s*\((?<body>[\s\S]*)\)(?<rest>[\s\S]*)$/i,
  dropTable:
    /^DROP\s+TABLE\s+(?<ie>IF\s+EXISTS\s+)?(?<names>[\w.",\s]+?)(?:\s+(?:CASCADE|RESTRICT))?\s*$/i,
  alterTable:
    /^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?<name>[\w."]+)\s+(?<actions>[\s\S]*)$/i,
  createIndex:
    /^CREATE\s+(?<unique>UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?<ine>IF\s+NOT\s+EXISTS\s+)?(?<name>[\w."]+)\s+ON\s+(?<table>[\w."]+)(?<rest>[\s\S]*)$/i,
  dropIndex:
    /^DROP\s+INDEX\s+(?<ie>IF\s+EXISTS\s+)?(?<names>[\w.",\s]+?)(?:\s+(?:CASCADE|RESTRICT))?\s*$/i,
  createPolicy:
    /^CREATE\s+POLICY\s+(?<name>[\w."]+)\s+ON\s+(?<table>[\w."]+)(?<rest>[\s\S]*)$/i,
  dropPolicy:
    /^DROP\s+POLICY\s+(?<ie>IF\s+EXISTS\s+)?(?<name>[\w."]+)\s+ON\s+(?<table>[\w."]+)\s*$/i,
  createFunction:
    /^CREATE\s+(?<orr>OR\s+REPLACE\s+)?FUNCTION\s+(?<name>[\w."]+)\s*\((?<args>[^)]*)\)/i,
  createTrigger:
    /^CREATE\s+(?:CONSTRAINT\s+)?TRIGGER\s+(?<name>[\w."]+)(?<mid>[\s\S]*?)\sON\s+(?<table>[\w."]+)(?<rest>[\s\S]*)$/i,
  dropTrigger:
    /^DROP\s+TRIGGER\s+(?<ie>IF\s+EXISTS\s+)?(?<name>[\w."]+)\s+ON\s+(?<table>[\w."]+)\s*$/i,
  grant: /^GRANT\s+(?<what>[\s\S]+?)\s+ON\s+(?<on>[\s\S]+?)\s+TO\s+(?<to>[\s\S]+)$/i,
  revoke:
    /^REVOKE\s+(?<what>[\s\S]+?)\s+ON\s+(?<on>[\s\S]+?)\s+FROM\s+(?<from>[\s\S]+)$/i,
  alterDefaultPrivs:
    /^ALTER\s+DEFAULT\s+PRIVILEGES\s+(?<scope>[\s\S]*?)\s*(?<verb>GRANT|REVOKE)\s+(?<what>[\s\S]+?)\s+(?:TO|FROM)\s+(?<role>[\s\S]+)$/i,
  insert: /^INSERT\s+INTO\s+(?<table>[\w."]+)(?<rest>[\s\S]*)$/i,
  update: /^UPDATE\s+(?<table>[\w."]+)\s+SET\s+(?<rest>[\s\S]*)$/i,
  del: /^DELETE\s+FROM\s+(?<table>[\w."]+)(?<rest>[\s\S]*)$/i,
  doBlock: /^DO\s+(?<tag>\$[A-Za-z_0-9]*\$)(?<body>[\s\S]*)\k<tag>\s*(?:LANGUAGE\s+\w+)?\s*$/i,
  txn: /^(BEGIN|COMMIT|END)(\s+(TRANSACTION|WORK))?\s*$/i,
  createRole: /^CREATE\s+ROLE\s+(?<name>[\w."]+)(?<rest>[\s\S]*)$/i,
  comment: /^COMMENT\s+ON\s/i,
};

function parseColumnsAndConstraints(tableName, body) {
  const items = splitTopLevel(body);
  const columns = new Map();
  const constraints = [];
  for (const item of items) {
    const upper = item.toUpperCase();
    if (
      upper.startsWith("CONSTRAINT ") ||
      upper.startsWith("PRIMARY KEY") ||
      upper.startsWith("UNIQUE") ||
      upper.startsWith("FOREIGN KEY") ||
      upper.startsWith("CHECK") ||
      upper.startsWith("EXCLUDE")
    ) {
      const m = /^CONSTRAINT\s+(?<name>[\w."]+)\s+(?<def>[\s\S]+)$/i.exec(item);
      constraints.push({
        name: m ? ident(m.groups.name) : null,
        def: m ? m.groups.def.trim() : item,
      });
      continue;
    }
    const cm = /^(?<col>"[^"]+"|[A-Za-z_][\w$]*)\s+(?<def>[\s\S]+)$/.exec(item);
    if (!cm) continue;
    const col = ident(cm.groups.col);
    const def = cm.groups.def.trim();
    columns.set(col, {
      raw: def,
      notNull: /\bNOT\s+NULL\b/i.test(def),
      default: extractDefault(def),
      type: def.split(/\s+(?=DEFAULT|NOT\s+NULL|NULL|PRIMARY|UNIQUE|REFERENCES|GENERATED|CONSTRAINT|CHECK)/i)[0].trim(),
    });
    // Inline REFERENCES → postgres default-named FK constraint <table>_<col>_fkey
    if (/\bREFERENCES\b/i.test(def)) {
      const rm = /REFERENCES\s+([\w."]+)\s*(\(([^)]*)\))?([\s\S]*)/i.exec(def);
      constraints.push({
        name: `${tableName}_${col}_fkey`,
        def: `FOREIGN KEY (${q(col)}) REFERENCES ${rm[1]}${rm[2] ?? ""}${(rm[4] ?? "").replace(/\b(DEFAULT|NOT\s+NULL|UNIQUE|PRIMARY\s+KEY|CHECK)\b[\s\S]*$/i, "").trimEnd()}`,
        inline: true,
        column: col,
      });
    }
  }
  return { columns, constraints };
}

function extractDefault(def) {
  const m = /\bDEFAULT\s+(?<expr>[\s\S]+)$/i.exec(def);
  if (!m) return null;
  // trim trailing column keywords after the default expression
  let expr = m.groups.expr;
  expr = expr.replace(
    /\s+(NOT\s+NULL|NULL|PRIMARY\s+KEY|UNIQUE|REFERENCES[\s\S]*|CONSTRAINT[\s\S]*|CHECK[\s\S]*|GENERATED[\s\S]*)$/i,
    ""
  );
  return expr.trim();
}

/** Parse a single SQL statement into zero or more ops. */
export function parseStatement(raw) {
  const s = norm(raw);
  if (!s) return [];
  let m;

  if (RX.txn.test(s)) return [{ kind: "txn", raw }];
  if (RX.comment.test(s)) return [{ kind: "comment_on", raw }];

  if ((m = RX.createType.exec(s))) {
    const vals = splitTopLevel(m.groups.vals).map((v) =>
      v.replace(/^'/, "").replace(/'$/, "")
    );
    return [{ kind: "create_type", name: ident(m.groups.name), values: vals, raw }];
  }
  if ((m = RX.alterTypeAdd.exec(s))) {
    return [
      {
        kind: "add_enum_value",
        name: ident(m.groups.name),
        value: m.groups.val,
        pos: m.groups.pos ? m.groups.pos.toUpperCase() : null,
        ref: m.groups.ref ?? null,
        raw,
      },
    ];
  }
  if ((m = RX.createTable.exec(s))) {
    const name = ident(m.groups.name);
    const { columns, constraints } = parseColumnsAndConstraints(name, m.groups.body);
    return [
      {
        kind: "create_table",
        name,
        ifNotExists: !!m.groups.ine,
        columns,
        constraints,
        rest: (m.groups.rest ?? "").trim(),
        raw,
      },
    ];
  }
  if ((m = RX.dropTable.exec(s))) {
    return splitTopLevel(m.groups.names).map((t) => ({
      kind: "drop_table",
      name: ident(t),
      raw,
    }));
  }
  if ((m = RX.createIndex.exec(s))) {
    return [
      {
        kind: "create_index",
        name: ident(m.groups.name),
        table: ident(m.groups.table),
        unique: !!m.groups.unique,
        ifNotExists: !!m.groups.ine,
        raw,
      },
    ];
  }
  if ((m = RX.dropIndex.exec(s))) {
    return splitTopLevel(m.groups.names).map((n) => ({
      kind: "drop_index",
      name: ident(n),
      raw,
    }));
  }
  if ((m = RX.createPolicy.exec(s))) {
    return [
      {
        kind: "create_policy",
        name: ident(m.groups.name),
        table: ident(m.groups.table),
        raw,
      },
    ];
  }
  if ((m = RX.dropPolicy.exec(s))) {
    return [
      {
        kind: "drop_policy",
        name: ident(m.groups.name),
        table: ident(m.groups.table),
        raw,
      },
    ];
  }
  if ((m = RX.createFunction.exec(s))) {
    return [
      {
        kind: "create_function",
        name: ident(m.groups.name),
        args: m.groups.args.trim(),
        orReplace: !!m.groups.orr,
        raw,
      },
    ];
  }
  if ((m = RX.dropTrigger.exec(s))) {
    return [
      { kind: "drop_trigger", name: ident(m.groups.name), table: ident(m.groups.table), raw },
    ];
  }
  if ((m = RX.createTrigger.exec(s))) {
    return [
      {
        kind: "create_trigger",
        name: ident(m.groups.name),
        table: ident(m.groups.table),
        raw,
      },
    ];
  }
  if ((m = RX.alterDefaultPrivs.exec(s))) {
    return [
      {
        kind: "alter_default_privileges",
        scope: m.groups.scope.trim(),
        verb: m.groups.verb.toUpperCase(),
        what: m.groups.what.trim(),
        role: m.groups.role.trim().replace(/;$/, ""),
        raw,
      },
    ];
  }
  if ((m = RX.grant.exec(s))) {
    return [
      { kind: "grant", what: m.groups.what, on: m.groups.on, to: m.groups.to, raw },
    ];
  }
  if ((m = RX.revoke.exec(s))) {
    return [
      { kind: "revoke", what: m.groups.what, on: m.groups.on, from: m.groups.from, raw },
    ];
  }
  if ((m = RX.insert.exec(s))) {
    return [{ kind: "insert", table: ident(m.groups.table), raw }];
  }
  if ((m = RX.update.exec(s))) {
    return [{ kind: "update", table: ident(m.groups.table), raw }];
  }
  if ((m = RX.del.exec(s))) {
    return [{ kind: "delete", table: ident(m.groups.table), raw }];
  }
  // WITH <ctes...> UPDATE/DELETE/INSERT — classify by the main statement
  if (/^WITH\s/i.test(s)) {
    let mm;
    if ((mm = /\)\s*UPDATE\s+([\w."]+)\s+SET\s/i.exec(s)))
      return [{ kind: "update", table: ident(mm[1]), raw }];
    if ((mm = /\)\s*DELETE\s+FROM\s+([\w."]+)/i.exec(s)))
      return [{ kind: "delete", table: ident(mm[1]), raw }];
    if ((mm = /\)\s*INSERT\s+INTO\s+([\w."]+)/i.exec(s)))
      return [{ kind: "insert", table: ident(mm[1]), raw }];
  }
  if ((m = RX.createRole.exec(s))) {
    return [{ kind: "create_role", name: ident(m.groups.name), raw }];
  }
  if ((m = RX.doBlock.exec(s))) {
    return [parseDoBlock(m.groups.body, raw)];
  }
  if ((m = RX.alterTable.exec(s))) {
    const table = ident(m.groups.name);
    const actions = splitTopLevel(m.groups.actions);
    const ops = [];
    for (const a of actions) {
      const op = parseAlterAction(table, a, raw);
      if (op) ops.push(op);
      else return [{ kind: "unknown", raw, note: `unparsed ALTER TABLE action: ${a}` }];
    }
    return ops;
  }
  return [{ kind: "unknown", raw }];
}

function parseAlterAction(table, action, raw) {
  let m;
  if (
    (m = /^ADD\s+COLUMN\s+(?<ine>IF\s+NOT\s+EXISTS\s+)?(?<col>"[^"]+"|[\w$]+)\s+(?<def>[\s\S]+)$/i.exec(
      action
    ))
  ) {
    const col = ident(m.groups.col);
    const def = m.groups.def.trim();
    const op = {
      kind: "add_column",
      table,
      column: col,
      def,
      ifNotExists: !!m.groups.ine,
      raw,
    };
    if (/\bREFERENCES\b/i.test(def)) op.inlineFk = `${table}_${col}_fkey`;
    return op;
  }
  if (
    (m = /^DROP\s+COLUMN\s+(?<ie>IF\s+EXISTS\s+)?(?<col>"[^"]+"|[\w$]+)(\s+CASCADE)?$/i.exec(
      action
    ))
  ) {
    return { kind: "drop_column", table, column: ident(m.groups.col), raw };
  }
  if ((m = /^ADD\s+CONSTRAINT\s+(?<name>"[^"]+"|[\w$]+)\s+(?<def>[\s\S]+)$/i.exec(action))) {
    return {
      kind: "add_constraint",
      table,
      name: ident(m.groups.name),
      def: m.groups.def.trim(),
      raw,
    };
  }
  if (
    (m = /^DROP\s+CONSTRAINT\s+(?<ie>IF\s+EXISTS\s+)?(?<name>"[^"]+"|[\w$]+)(\s+CASCADE)?$/i.exec(
      action
    ))
  ) {
    return { kind: "drop_constraint", table, name: ident(m.groups.name), raw };
  }
  if (
    (m = /^ALTER\s+COLUMN\s+(?<col>"[^"]+"|[\w$]+)\s+(?<what>[\s\S]+)$/i.exec(action))
  ) {
    const col = ident(m.groups.col);
    const what = m.groups.what.trim();
    let mm;
    if ((mm = /^SET\s+DEFAULT\s+(?<expr>[\s\S]+)$/i.exec(what)))
      return { kind: "set_default", table, column: col, expr: mm.groups.expr.trim(), raw };
    if (/^DROP\s+DEFAULT$/i.test(what))
      return { kind: "drop_default", table, column: col, raw };
    if (/^SET\s+NOT\s+NULL$/i.test(what))
      return { kind: "set_not_null", table, column: col, raw };
    if (/^DROP\s+NOT\s+NULL$/i.test(what))
      return { kind: "drop_not_null", table, column: col, raw };
    if ((mm = /^(?:SET\s+DATA\s+)?TYPE\s+(?<type>[\s\S]+?)(?:\s+USING\s+(?<using>[\s\S]+))?$/i.exec(what)))
      return {
        kind: "alter_column_type",
        table,
        column: col,
        type: mm.groups.type.trim(),
        using: mm.groups.using ? mm.groups.using.trim() : null,
        raw,
      };
    return null;
  }
  if (/^ENABLE\s+ROW\s+LEVEL\s+SECURITY$/i.test(action))
    return { kind: "enable_rls", table, raw };
  if (/^DISABLE\s+ROW\s+LEVEL\s+SECURITY$/i.test(action))
    return { kind: "disable_rls", table, raw };
  if (/^FORCE\s+ROW\s+LEVEL\s+SECURITY$/i.test(action))
    return { kind: "force_rls", table, raw };
  if (/^NO\s+FORCE\s+ROW\s+LEVEL\s+SECURITY$/i.test(action))
    return { kind: "no_force_rls", table, raw };
  return null;
}

/**
 * DO $$ ... $$ blocks in this repo are idempotency guards. Recognize the
 * guarded statement(s) inside and treat them as if executed directly (with
 * ifNotExists semantics). Anything unrecognizable becomes kind:'do_opaque'
 * which must be covered by a hand-written override.
 */
function parseDoBlock(body, raw) {
  const inner = [];
  const cleaned = stripComments(body);
  // EXECUTE 'literal sql' → treat literal as a statement
  const bodyWithExec = cleaned.replace(
    /EXECUTE\s+'((?:[^']|'')*)'/gi,
    (_, lit) => lit.replace(/''/g, "'") + ";"
  );
  const stmtRx =
    /(ALTER\s+TABLE[\s\S]*?;|CREATE\s+TYPE[\s\S]*?;|ALTER\s+TYPE[\s\S]*?;|CREATE\s+ROLE[\s\S]*?;|GRANT[\s\S]*?;|REVOKE[\s\S]*?;|CREATE\s+POLICY[\s\S]*?;|DROP\s+POLICY[\s\S]*?;|UPDATE\s[\s\S]*?;|DELETE\s+FROM[\s\S]*?;|INSERT\s+INTO[\s\S]*?;|CREATE\s+(?:UNIQUE\s+)?INDEX[\s\S]*?;)/gi;
  let m;
  while ((m = stmtRx.exec(bodyWithExec))) {
    const frag = m[1].replace(/;$/, "").trim();
    const ops = parseStatement(frag);
    for (const op of ops) {
      op.guarded = true;
      if (op.kind === "create_table" || op.kind === "create_type") op.ifNotExists = true;
      if (op.kind === "add_column" || op.kind === "add_constraint") op.ifNotExists = true;
      inner.push(op);
    }
  }
  const hasUnknown = inner.some((o) => o.kind === "unknown");
  // Fingerprint of control flow we did NOT model (loops etc.) — flag opaque.
  const controlFlow = /\b(FOR|WHILE|LOOP|RETURN|PERFORM)\b/i.test(cleaned);
  if (!inner.length || hasUnknown || controlFlow)
    return { kind: "do_opaque", raw, inner };
  return { kind: "do_guarded", raw, inner };
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
export function newCatalog() {
  return {
    tables: new Map(), // name -> {createdBy, columns:Map, constraints:Map(name->def), rest}
    indexes: new Map(), // name -> {createdBy, raw, table}
    types: new Map(), // name -> {createdBy, values:[]}
    policies: new Map(), // `${table}.${name}` -> {createdBy, raw}
    rls: new Map(), // table -> {enabledBy, forcedBy}
    triggers: new Map(), // `${table}.${name}` -> {createdBy, raw}
    functions: new Map(), // name -> {createdBy, raw, args}
  };
}

// ---------------------------------------------------------------------------
// Down generation
// ---------------------------------------------------------------------------
const IRREVERSIBLE = (reason, restore) =>
  `-- IRREVERSIBLE: ${reason}. Restore path: ${restore}`;

/** reverse of a guarded forward op on a column that may not exist: guard the reverse the same way */
function guardedColumnReverse(table, column, stmt, why) {
  return `-- ${why}
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = '${table}' AND column_name = '${column}'
  ) THEN
    ${stmt};
  END IF;
END $$;`;
}

function emitEnumRebuild(typeName, preValues, removedValues) {
  const list = preValues.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ");
  const removedList = removedValues.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ");
  return `-- Rebuild enum ${q(typeName)} without value(s) ${removedValues.map((v) => `'${v}'`).join(", ")}
-- (PostgreSQL cannot DROP an enum value in place). Fails closed if any row
-- still uses a removed value.
DO $enum_rebuild$
DECLARE
  rec record;
  cnt bigint;
  def_expr text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = '${typeName}' AND e.enumlabel IN (${removedList})
  ) THEN
    RETURN; -- value(s) not present; nothing to do
  END IF;
  FOR rec IN
    SELECT n.nspname AS sch, c.relname AS tbl, a.attname AS col
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind IN ('r','p')
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_type t ON t.oid = a.atttypid
    WHERE t.typname = '${typeName}' AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I::text IN (${removedList.replace(/'/g, "''")})',
                   rec.sch, rec.tbl, rec.col) INTO cnt;
    IF cnt > 0 THEN
      RAISE EXCEPTION 'cannot roll back enum ${typeName}: % row(s) in %.% still use removed value(s) ${removedValues.join("/")}', cnt, rec.tbl, rec.col;
    END IF;
  END LOOP;
  ALTER TYPE "${typeName}" RENAME TO "${typeName}__down_old";
  CREATE TYPE "${typeName}" AS ENUM (${list});
  FOR rec IN
    SELECT n.nspname AS sch, c.relname AS tbl, a.attname AS col,
           pg_get_expr(d.adbin, d.adrelid) AS defexpr
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind IN ('r','p')
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_type t ON t.oid = a.atttypid
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE t.typname = '${typeName}__down_old' AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    IF rec.defexpr IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I DROP DEFAULT', rec.sch, rec.tbl, rec.col);
    END IF;
    EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I TYPE %I USING %I::text::%I',
                   rec.sch, rec.tbl, rec.col, '${typeName}', rec.col, '${typeName}');
    IF rec.defexpr IS NOT NULL THEN
      def_expr := replace(rec.defexpr, '${typeName}__down_old', '${typeName}');
      EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT %s', rec.sch, rec.tbl, rec.col, def_expr);
    END IF;
  END LOOP;
  DROP TYPE "${typeName}__down_old";
END
$enum_rebuild$;`;
}

function rebuildCreateTableSql(name, table) {
  const cols = [...table.columns.entries()].map(([c, d]) => `\t${q(c)} ${d.raw}`);
  const cons = [...table.constraints.entries()]
    .filter(([, v]) => !v.inline)
    .map(([n, v]) => `\tCONSTRAINT ${q(n)} ${v.def}`);
  return `CREATE TABLE IF NOT EXISTS ${q(name)} (\n${[...cols, ...cons].join(",\n")}\n)${table.rest ? " " + table.rest : ""};`;
}

/**
 * Walk one migration's ops (forward order), consult + mutate the catalog,
 * and collect down fragments. Returns array of {sql} in FORWARD order —
 * caller reverses.
 */
export function reverseOps(ops, catalog, tag, notes) {
  const frags = [];
  const push = (sql) => frags.push(sql);
  // group enum adds per type for a single rebuild
  const enumPre = new Map(); // type -> pre-values (before first add in this migration)
  const enumAdded = new Map(); // type -> [values actually added]

  const handle = (op) => {
    switch (op.kind) {
      case "txn":
        push(`-- (forward file used explicit BEGIN/COMMIT — the rollback runner wraps each step in its own transaction)`);
        break;
      case "comment_on":
        push(`-- no-op: COMMENT ON is cosmetic; previous comment not tracked`);
        break;
      case "create_type": {
        const existed = catalog.types.has(op.name);
        if (existed) {
          push(`-- no-op: type ${q(op.name)} already existed (created by ${catalog.types.get(op.name).createdBy}); forward CREATE was a guarded no-op`);
        } else {
          catalog.types.set(op.name, { createdBy: tag, values: [...op.values] });
          push(`DROP TYPE IF EXISTS ${q(op.name)};`);
        }
        break;
      }
      case "add_enum_value": {
        const t = catalog.types.get(op.name);
        if (!t) {
          notes.push(`${tag}: ALTER TYPE ${op.name} ADD VALUE — type not in catalog`);
          push(`-- MANUAL REVIEW: enum ${q(op.name)} not found in catalog; cannot compute pre-migration value list`);
          break;
        }
        if (t.values.includes(op.value)) {
          push(`-- no-op: enum value '${op.value}' already present on ${q(op.name)} before this migration`);
          break;
        }
        if (!enumPre.has(op.name)) enumPre.set(op.name, [...t.values]);
        if (!enumAdded.has(op.name)) enumAdded.set(op.name, []);
        enumAdded.get(op.name).push(op.value);
        // apply to catalog with ordering
        if (op.pos && op.ref) {
          const idx = t.values.indexOf(op.ref);
          const at = idx < 0 ? t.values.length : op.pos === "BEFORE" ? idx : idx + 1;
          t.values.splice(at, 0, op.value);
        } else t.values.push(op.value);
        push({ enumRebuild: op.name }); // placeholder; resolved after walk
        break;
      }
      case "create_table": {
        const existed = catalog.tables.has(op.name);
        if (existed && op.ifNotExists) {
          push(`-- no-op: table ${q(op.name)} already existed (created by ${catalog.tables.get(op.name).createdBy}); forward CREATE TABLE IF NOT EXISTS was a no-op`);
        } else {
          const consMap = new Map();
          for (const c of op.constraints)
            if (c.name) consMap.set(c.name, { def: c.def, inline: !!c.inline, createdBy: tag });
          catalog.tables.set(op.name, {
            createdBy: tag,
            columns: new Map(
              [...op.columns.entries()].map(([c, d]) => [c, { ...d, addedBy: tag }])
            ),
            constraints: consMap,
            rest: op.rest,
          });
          push(`DROP TABLE IF EXISTS ${q(op.name)};`);
        }
        break;
      }
      case "drop_table": {
        const t = catalog.tables.get(op.name);
        if (t) {
          catalog.tables.delete(op.name);
          push(
            `${IRREVERSIBLE(
              `forward migration dropped table ${q(op.name)} and its data`,
              `structure recreated below from the pre-${tag} schema; data must come from a backup`
            )}\n${rebuildCreateTableSql(op.name, t)}`
          );
          // recreate its indexes that existed at drop time
          for (const [iname, ix] of catalog.indexes) {
            if (ix.table === op.name) {
              push(ix.raw.trim().replace(/;?\s*$/, ";"));
              catalog.indexes.delete(iname);
            }
          }
        } else {
          push(
            `${IRREVERSIBLE(
              `forward migration dropped table ${q(op.name)}, which was never created by a journaled migration (legacy/out-of-band object)`,
              `no-op on journal-managed databases; on legacy environments restore the table from a backup`
            )}\n-- (intentional no-op)`
          );
        }
        break;
      }
      case "add_column": {
        const t = catalog.tables.get(op.table);
        const existed = t && t.columns.has(op.column);
        if (existed && op.ifNotExists) {
          push(`-- no-op: column ${q(op.table)}.${q(op.column)} already existed (added by ${t.columns.get(op.column).addedBy})`);
        } else {
          if (t)
            t.columns.set(op.column, {
              raw: op.def,
              addedBy: tag,
              notNull: /\bNOT\s+NULL\b/i.test(op.def),
              default: extractDefault(op.def),
              type: op.def.split(/\s+(?=DEFAULT|NOT\s+NULL|NULL|PRIMARY|UNIQUE|REFERENCES|GENERATED|CONSTRAINT|CHECK)/i)[0].trim(),
            });
          if (op.inlineFk && t) t.constraints.set(op.inlineFk, { def: `(inline on ${op.column})`, inline: true, createdBy: tag });
          push(`ALTER TABLE ${q(op.table)} DROP COLUMN IF EXISTS ${q(op.column)};`);
        }
        break;
      }
      case "drop_column": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        if (col) {
          t.columns.delete(op.column);
          const reAdd = `ALTER TABLE ${q(op.table)} ADD COLUMN IF NOT EXISTS ${q(op.column)} ${col.raw.replace(/\s+NOT\s+NULL/i, "")};`;
          push(
            `${IRREVERSIBLE(
              `forward migration dropped column ${q(op.table)}.${q(op.column)} and its data`,
              `column restored below (nullable — original NOT NULL cannot be reinstated without data); data must come from a backup`
            )}\n${reAdd}`
          );
        } else {
          push(
            `${IRREVERSIBLE(
              `forward migration dropped column ${q(op.table)}.${q(op.column)} which no journaled migration created (legacy/out-of-band column)`,
              `no-op on journal-managed databases; on legacy environments restore from a backup`
            )}\n-- (intentional no-op)`
          );
        }
        break;
      }
      case "add_constraint": {
        const t = catalog.tables.get(op.table);
        const key = op.name;
        const existed = t && t.constraints.has(key);
        if (existed && op.ifNotExists) {
          push(`-- no-op: constraint ${q(op.name)} on ${q(op.table)} already existed`);
        } else {
          if (t) t.constraints.set(key, { def: op.def, createdBy: tag });
          push(`ALTER TABLE ${q(op.table)} DROP CONSTRAINT IF EXISTS ${q(op.name)};`);
        }
        break;
      }
      case "drop_constraint": {
        const t = catalog.tables.get(op.table);
        const known = t && t.constraints.get(op.name);
        if (known && !known.inline) {
          t.constraints.delete(op.name);
          push(
            `ALTER TABLE ${q(op.table)} ADD CONSTRAINT ${q(op.name)} ${known.def};`
          );
        } else if (known && known.inline) {
          t.constraints.delete(op.name);
          push(
            `-- restore inline FK ${q(op.name)} (originally created inline by ${known.createdBy})\nALTER TABLE ${q(op.table)} ADD CONSTRAINT ${q(op.name)} ${known.fkDef ?? known.def};`
          );
        } else {
          push(
            `${IRREVERSIBLE(
              `forward migration dropped constraint ${q(op.name)} on ${q(op.table)} which no journaled migration created`,
              `no-op on journal-managed databases; if the constraint existed out-of-band, re-add it manually`
            )}\n-- (intentional no-op)`
          );
        }
        break;
      }
      case "create_index": {
        const existed = catalog.indexes.has(op.name);
        if (existed && op.ifNotExists) {
          push(`-- no-op: index ${q(op.name)} already existed (created by ${catalog.indexes.get(op.name).createdBy})`);
        } else {
          catalog.indexes.set(op.name, { createdBy: tag, raw: op.raw, table: op.table });
          push(`DROP INDEX IF EXISTS ${q(op.name)};`);
        }
        break;
      }
      case "drop_index": {
        const known = catalog.indexes.get(op.name);
        if (known) {
          catalog.indexes.delete(op.name);
          push(known.raw.trim().replace(/;?\s*$/, ";"));
        } else {
          push(
            `${IRREVERSIBLE(
              `forward migration dropped index ${q(op.name)} which no journaled migration created`,
              `no-op on journal-managed databases`
            )}\n-- (intentional no-op)`
          );
        }
        break;
      }
      case "create_policy": {
        const key = `${op.table}.${op.name}`;
        const prev = catalog.policies.get(key);
        catalog.policies.set(key, { createdBy: tag, raw: op.raw, prev });
        if (prev) {
          push(
            `DROP POLICY IF EXISTS ${q(op.name)} ON ${q(op.table)};\n-- restore previous policy definition (from ${prev.createdBy})\n${prev.raw.trim().replace(/;?\s*$/, ";")}`
          );
        } else {
          push(`DROP POLICY IF EXISTS ${q(op.name)} ON ${q(op.table)};`);
        }
        break;
      }
      case "drop_policy": {
        const key = `${op.table}.${op.name}`;
        const prev = catalog.policies.get(key);
        if (prev) {
          catalog.policies.delete(key);
          push(
            `-- restore policy dropped by forward migration (defined by ${prev.createdBy})\n${prev.raw.trim().replace(/;?\s*$/, ";")}`
          );
        } else {
          push(`-- no-op: DROP POLICY IF EXISTS ${q(op.name)} ON ${q(op.table)} had nothing to drop on journal-ordered databases`);
        }
        break;
      }
      case "enable_rls": {
        const st = catalog.rls.get(op.table);
        if (st && st.enabledBy) {
          push(`-- no-op: RLS on ${q(op.table)} was already enabled by ${st.enabledBy}`);
        } else {
          catalog.rls.set(op.table, { enabledBy: tag });
          push(`ALTER TABLE ${q(op.table)} DISABLE ROW LEVEL SECURITY;`);
        }
        break;
      }
      case "disable_rls": {
        const st = catalog.rls.get(op.table);
        if (st && st.enabledBy) {
          catalog.rls.delete(op.table);
          push(`ALTER TABLE ${q(op.table)} ENABLE ROW LEVEL SECURITY;`);
        } else push(`-- no-op: RLS on ${q(op.table)} was not enabled by a journaled migration`);
        break;
      }
      case "force_rls": {
        const st = catalog.rls.get(op.table) ?? {};
        if (st.forcedBy) push(`-- no-op: FORCE RLS already set on ${q(op.table)}`);
        else {
          st.forcedBy = tag;
          catalog.rls.set(op.table, st);
          push(`ALTER TABLE ${q(op.table)} NO FORCE ROW LEVEL SECURITY;`);
        }
        break;
      }
      case "no_force_rls":
        push(`ALTER TABLE ${q(op.table)} FORCE ROW LEVEL SECURITY;`);
        break;
      case "set_default": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        const prev = col ? col.default : null;
        if (col) col.default = op.expr;
        if (prev)
          push(`ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET DEFAULT ${prev};`);
        else push(`ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} DROP DEFAULT;`);
        break;
      }
      case "drop_default": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        const prev = col ? col.default : null;
        if (col) col.default = null;
        if (prev)
          push(`ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET DEFAULT ${prev};`);
        else
          push(`-- no-op: ${q(op.table)}.${q(op.column)} had no default before this migration`);
        break;
      }
      case "set_not_null": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        const wasNotNull = col ? col.notNull : false;
        if (col) col.notNull = true;
        if (!col && op.guarded) {
          push(guardedColumnReverse(op.table, op.column, `ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} DROP NOT NULL`, "legacy column only present on long-lived environments"));
        } else if (wasNotNull)
          push(`-- no-op: ${q(op.table)}.${q(op.column)} was already NOT NULL before this migration`);
        else push(`ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} DROP NOT NULL;`);
        break;
      }
      case "drop_not_null": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        const wasNotNull = col ? col.notNull : true;
        if (col) col.notNull = false;
        if (!col && op.guarded) {
          push(
            `-- NOTE: legacy column only present on long-lived environments; restoring NOT NULL fails closed there if NULLs exist.\n` +
              guardedColumnReverse(op.table, op.column, `ALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET NOT NULL`, "no-op on journal-ordered databases where the column never existed")
          );
        } else if (wasNotNull)
          push(
            `-- NOTE: restoring NOT NULL fails closed if rows with NULL ${q(op.column)} were inserted after the forward migration; resolve those rows first.\nALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET NOT NULL;`
          );
        else
          push(`-- no-op: ${q(op.table)}.${q(op.column)} was already nullable before this migration`);
        break;
      }
      case "alter_column_type": {
        const t = catalog.tables.get(op.table);
        const col = t && t.columns.get(op.column);
        const prevType = col ? col.type.replace(/\s+NOT\s+NULL[\s\S]*$/i, "").trim() : null;
        if (col) col.type = op.type;
        if (prevType) {
          const prevBase = prevType.split(/\s+(?=DEFAULT|PRIMARY|UNIQUE|REFERENCES|CHECK|GENERATED)/i)[0].trim();
          const nullable = !/\bNOT\s+NULL\b/i.test(col?.type ?? "");
          if (/^uuid$/i.test(prevBase) && nullable) {
            // A widening migration (uuid -> text) exists precisely so non-uuid
            // values can be stored; a bare ::uuid reverse cast THROWS on the
            // first such value (22P02) and bricks the rollback. On a nullable
            // column the honest reverse is: parseable values survive, the
            // rest become NULL — disclosed here, verified by the
            // reversibility harness's seeded probes.
            const uuidRe = "'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'";
            push(
              `-- NOTE: reverse type change ${op.type} -> ${prevBase}; values that do not parse as ${prevBase} become NULL (the forward migration exists because such values are legitimate).\nALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET DATA TYPE ${prevBase} USING (CASE WHEN ${q(op.column)} ~ ${uuidRe} THEN ${q(op.column)}::${prevBase} ELSE NULL END);`
            );
          } else {
            push(
              `-- NOTE: reverse type change ${op.type} -> ${prevBase}; values that no longer fit are truncated/cast by the USING clause.\nALTER TABLE ${q(op.table)} ALTER COLUMN ${q(op.column)} SET DATA TYPE ${prevBase} USING ${q(op.column)}::${prevBase};`
            );
          }
        } else {
          notes.push(`${tag}: ALTER COLUMN TYPE on unknown column ${op.table}.${op.column}`);
          push(`-- MANUAL REVIEW: previous type of ${q(op.table)}.${q(op.column)} unknown to the catalog`);
        }
        break;
      }
      case "create_function": {
        const prev = catalog.functions.get(op.name);
        catalog.functions.set(op.name, { createdBy: tag, raw: op.raw, args: op.args, prev });
        if (prev)
          push(
            `-- restore previous definition of function ${op.name} (from ${prev.createdBy})\n${prev.raw.trim().replace(/;?\s*$/, ";")}`
          );
        else push(`DROP FUNCTION IF EXISTS ${q(op.name)}(${op.args});`);
        break;
      }
      case "create_trigger": {
        const key = `${op.table}.${op.name}`;
        const prev = catalog.triggers.get(key);
        catalog.triggers.set(key, { createdBy: tag, raw: op.raw, prev });
        if (prev)
          push(
            `DROP TRIGGER IF EXISTS ${q(op.name)} ON ${q(op.table)};\n-- restore previous trigger (from ${prev.createdBy})\n${prev.raw.trim().replace(/;?\s*$/, ";")}`
          );
        else push(`DROP TRIGGER IF EXISTS ${q(op.name)} ON ${q(op.table)};`);
        break;
      }
      case "drop_trigger": {
        const key = `${op.table}.${op.name}`;
        const prev = catalog.triggers.get(key);
        if (prev) {
          catalog.triggers.delete(key);
          push(
            `-- restore trigger dropped by forward migration (defined by ${prev.createdBy})\n${prev.raw.trim().replace(/;?\s*$/, ";")}`
          );
        } else
          push(`-- no-op: DROP TRIGGER IF EXISTS ${q(op.name)} ON ${q(op.table)} had nothing to drop on journal-ordered databases`);
        break;
      }
      case "grant":
        push(
          `DO $$ BEGIN\n  REVOKE ${op.what} ON ${op.on} FROM ${op.to.replace(/;$/, "")};\nEXCEPTION WHEN undefined_object OR invalid_grant_operation THEN NULL;\nEND $$;`
        );
        break;
      case "revoke":
        push(
          `-- best-effort reverse of forward REVOKE (grants are not tracked per-migration)\nDO $$ BEGIN\n  GRANT ${op.what} ON ${op.on} TO ${op.from.replace(/;$/, "")};\nEXCEPTION WHEN undefined_object THEN NULL;\nEND $$;`
        );
        break;
      case "alter_default_privileges": {
        const reversed =
          op.verb === "GRANT"
            ? `ALTER DEFAULT PRIVILEGES ${op.scope} REVOKE ${op.what} FROM ${op.role};`
            : `ALTER DEFAULT PRIVILEGES ${op.scope} GRANT ${op.what} TO ${op.role};`;
        push(`DO $$ BEGIN\n  ${reversed.replace(/;$/, "")};\nEXCEPTION WHEN undefined_object THEN NULL;\nEND $$;`);
        break;
      }
      case "create_role":
        push(
          `-- no-op: role ${q(op.name)} is cluster-wide and may be shared by other databases; intentionally NOT dropped.\n-- To fully reverse on a dedicated cluster: DROP ROLE IF EXISTS ${op.name};`
        );
        break;
      case "insert": {
        const t = catalog.tables.get(op.table);
        if (t && t.createdBy === tag) {
          push(
            `-- no-op: seed rows in ${q(op.table)} are removed by the DROP TABLE below (table created by this migration)`
          );
        } else {
          notes.push(`${tag}: INSERT INTO ${op.table} needs review`);
          push(
            `${IRREVERSIBLE(
              `forward migration inserted rows into pre-existing table ${q(op.table)} and no unique key predicate could be derived mechanically`,
              `delete the inserted rows manually or restore from backup`
            )}\n-- MANUAL REVIEW: derive a DELETE for the forward INSERT`
          );
        }
        break;
      }
      case "update":
        push(
          `${IRREVERSIBLE(
            `forward migration ran a data UPDATE on ${q(op.table)}; pre-update values were not captured`,
            `restore affected rows from a backup taken before the forward migration`
          )}\n-- (no structural change to reverse)`
        );
        break;
      case "delete":
        push(
          `${IRREVERSIBLE(
            `forward migration DELETEd rows from ${q(op.table)}`,
            `restore rows from a backup taken before the forward migration`
          )}\n-- (no structural change to reverse)`
        );
        break;
      case "do_guarded":
        // inner ops pushed in forward order; the whole frag list is reversed once at the end
        for (const innerOp of op.inner) handle(innerOp);
        break;
      case "do_opaque":
        notes.push(`${tag}: opaque DO block needs review`);
        push(
          `-- MANUAL REVIEW: opaque DO $$ block in forward migration could not be mechanically reversed:\n${op.raw
            .split("\n")
            .map((l) => `--   ${l}`)
            .join("\n")}`
        );
        break;
      case "unknown":
        notes.push(`${tag}: unknown statement needs review: ${norm(op.raw).slice(0, 120)}`);
        push(
          `-- MANUAL REVIEW: unclassified forward statement:\n${op.raw
            .split("\n")
            .map((l) => `--   ${l}`)
            .join("\n")}`
        );
        break;
      default:
        notes.push(`${tag}: unhandled op kind ${op.kind}`);
        push(`-- MANUAL REVIEW: unhandled op kind ${op.kind}`);
    }
  };

  for (const op of ops) handle(op);

  // Reverse into down order, resolving enum-rebuild placeholders: one rebuild
  // per type, emitted at the FIRST placeholder encountered in down order
  // (i.e. the reversal of the LAST forward ADD VALUE for that type).
  const doneTypes = new Set();
  const resolved = [];
  for (let i = frags.length - 1; i >= 0; i--) {
    const f = frags[i];
    if (typeof f === "object" && f.enumRebuild) {
      const type = f.enumRebuild;
      if (doneTypes.has(type)) {
        resolved.push(`-- (enum ${q(type)} rebuild handled once above for all values added by this migration)`);
      } else {
        doneTypes.add(type);
        resolved.push(emitEnumRebuild(type, enumPre.get(type), enumAdded.get(type)));
      }
    } else resolved.push(f);
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Main generation walk
// ---------------------------------------------------------------------------
function loadJournal() {
  const j = JSON.parse(fs.readFileSync(JOURNAL, "utf8"));
  return j.entries.map((e) => e.tag);
}

function handWrittenNames() {
  return fs
    .readdirSync(HAND_DIR)
    .filter((f) => f.endsWith(".sql") && fs.statSync(path.join(HAND_DIR, f)).isFile())
    .sort()
    .map((f) => f.replace(/\.sql$/, ""));
}

function generateSet(entries, srcDir, downDir, catalog, overrides, kindLabel, notes) {
  const results = [];
  for (const tag of entries) {
    const file = path.join(srcDir, `${tag}.sql`);
    const sqlText = fs.readFileSync(file, "utf8");
    const stmts = splitSqlStatements(sqlText);
    const ops = stmts.flatMap((s) => parseStatement(s));
    let body;
    let reviewed = false;
    if (overrides[tag]) {
      // Still walk ops to keep the catalog consistent for later migrations.
      reverseOps(ops, catalog, tag, []);
      body = overrides[tag].trim() + "\n";
      reviewed = true;
    } else {
      const frags = reverseOps(ops, catalog, tag, notes);
      body =
        frags
          .map((f) => (typeof f === "string" ? f : String(f)))
          .join("\n\n")
          .trim() + "\n";
    }
    const header = `-- ============================================================================
-- DOWN migration for ${kindLabel} ${tag}
-- Reverses: ${path.relative(DB_ROOT, file)}
-- Generated by scripts/generate-down-migrations.mjs${reviewed ? " (hand-reviewed override)" : ""}
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

`;
    fs.mkdirSync(downDir, { recursive: true });
    const outPath = path.join(downDir, `${tag}.down.sql`);
    fs.writeFileSync(outPath, header + body);
    results.push({ tag, outPath, reviewed });
  }
  return results;
}

// ---------------------------------------------------------------------------
// --check / --registry
// ---------------------------------------------------------------------------
function checkDownFiles() {
  const missing = [];
  for (const tag of loadJournal()) {
    const p = path.join(DRIZZLE_DOWN_DIR, `${tag}.down.sql`);
    if (!fs.existsSync(p) || !fs.readFileSync(p, "utf8").trim()) missing.push(`drizzle/down/${tag}.down.sql`);
  }
  for (const name of handWrittenNames()) {
    const p = path.join(HAND_DOWN_DIR, `${name}.down.sql`);
    if (!fs.existsSync(p) || !fs.readFileSync(p, "utf8").trim()) missing.push(`migrations/down/${name}.down.sql`);
  }
  if (missing.length) {
    console.error(`[db:check:down] FAIL — ${missing.length} migration(s) lack a down file:`);
    for (const m of missing) console.error(`  - ${m}`);
    console.error(`Every new migration must ship with a reviewed .down.sql (see docs/devops/db-rollback-runbook.md).`);
    process.exit(1);
  }
  const total = loadJournal().length + handWrittenNames().length;
  console.log(`[db:check:down] OK — all ${total} migrations have a down file.`);
}

function printRegistry() {
  const rows = [];
  const scan = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir).sort()) {
      if (!f.endsWith(".down.sql")) continue;
      const text = fs.readFileSync(path.join(dir, f), "utf8");
      const marks = [...text.matchAll(/^--\s*IRREVERSIBLE:\s*(.+)$/gm)].map((m) => m[1]);
      for (const m of marks) {
        const [reason, restore] = m.split(/\.\s*Restore path:\s*/);
        rows.push({ file: `${prefix}/${f}`, reason: reason.trim(), restore: (restore ?? "").replace(/\.?$/, "") });
      }
    }
  };
  scan(DRIZZLE_DOWN_DIR, "packages/db/drizzle/down");
  scan(HAND_DOWN_DIR, "packages/db/migrations/down");
  console.log(`| Down file | Irreversible operation | Restore path |`);
  console.log(`| --- | --- | --- |`);
  for (const r of rows)
    console.log(`| \`${r.file}\` | ${r.reason} | ${r.restore} |`);
  console.error(`\n${rows.length} irreversible notes across ${new Set(rows.map((r) => r.file)).size} down files`);
}

// ---------------------------------------------------------------------------
// Hand-reviewed overrides (see review notes in docs/devops/db-rollback-runbook.md)
// ---------------------------------------------------------------------------
const OVERRIDES = {
  // ---------------------------------------------------------------------------
  // Reviewed 2026-09-20 (F10/F11). The generated reverse restored NOT NULL on
  // sped_goal_observations.value_raw unconditionally, which fails closed the
  // moment any explicit-unknown observation (value_raw IS NULL — "the source
  // reported no measurement") exists. Both escape hatches are forbidden for
  // the IEP legal record: fabricating a number is the exact F10 defect, and
  // exclusion never deletes. The reviewed reverse restores NOT NULL only on a
  // database with no unknown rows; otherwise it leaves the column nullable
  // with a NOTICE naming the rows to resolve (exclude-with-reason or correct
  // with a real measurement) before re-running.
  "0278_sped_evidence_amendment_integrity": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
ALTER TABLE "sped_consents" DROP COLUMN IF EXISTS "linked_recommendation_id";
--> statement-breakpoint
ALTER TABLE "sped_meetings" DROP COLUMN IF EXISTS "linked_recommendation_id";
--> statement-breakpoint
-- Rollback analysis: NOT NULL is restored ONLY when no explicit-unknown
-- observation (value_raw IS NULL) exists. Such rows are honest legal-record
-- evidence ("the source reported no measurement"); the pre-0278 schema cannot
-- represent them, and both escape hatches are forbidden — fabricating a
-- number (the exact F10 defect) or deleting legal-record evidence (exclusion
-- never deletes). With unknowns present the column stays nullable and the
-- runner prints a NOTICE naming the rows to resolve (exclude-with-reason or
-- correct with a real measurement) before re-running if strict pre-0278
-- shape is required.
DO $$
DECLARE unknown_rows bigint;
BEGIN
  SELECT count(*) INTO unknown_rows FROM "sped_goal_observations" WHERE "value_raw" IS NULL;
  IF unknown_rows = 0 THEN
    ALTER TABLE "sped_goal_observations" ALTER COLUMN "value_raw" SET NOT NULL;
  ELSE
    RAISE NOTICE '0278 down: % sped_goal_observations row(s) carry an explicit unknown value_raw; leaving the column NULLABLE rather than fabricating or deleting evidence. Resolve those rows and re-run to restore NOT NULL.', unknown_rows;
  END IF;
END $$;
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-29. 0245 is purely additive (one standalone table plus
  // its two indexes). The generated reverse is already correct; the override
  // exists to keep the rollback-analysis note the reviewer wrote, which
  // records that the avoid signals a "stop" also writes live in
  // learner_interest_signals and are deliberately NOT reverted here.
  "0245_learner_interest_controls": `
-- Rollback analysis: purely additive forward migration (one standalone table
-- plus its two indexes, with no inbound references). Dropping it discards the
-- learner's own pause/stop choices recorded while 0245 was live; the
-- migrate-down runner exports the table to JSONL first
-- (destructive-exports.json), so the rollback is lossless by default. The avoid
-- signals a "stop" also writes live in learner_interest_signals and are NOT
-- touched here, so a stopped interest stays out of theming after a rollback;
-- only the pause state and the control-row provenance are lost.
DROP INDEX IF EXISTS "learner_interest_controls_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_interest_controls_learner_slug_uidx";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_interest_controls";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-29. 0246 is purely additive (one standalone table plus
  // one index). Same shape as 0245: the override carries the reviewer's note
  // that approvals already wrote through to learner_settings.accommodations,
  // so no learner silently gains or loses a support on rollback.
  "0246_accommodation_change_requests": `
-- Rollback analysis: purely additive forward migration (one standalone table
-- plus one index, with no inbound references). Dropping it discards the
-- request ledger captured while 0246 was live; the migrate-down runner
-- exports the table to JSONL first. Accommodations themselves are unaffected:
-- an approval already wrote through to learner_settings.accommodations, which
-- this rollback does not touch, so no learner silently regains or loses a
-- support because of it.
DROP INDEX IF EXISTS "accommodation_change_requests_learner_status_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "accommodation_change_requests";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-28. 0243 is purely additive (one nullable learners
  // column + one new table). The reverse drops learner_subject_programs —
  // discarding normalized subject-program records captured while 0243 was
  // live; migrate-down auto-exports the table first
  // (destructive-exports.json). Dropping the schedule_rhythm column loses
  // only that scalar (also covered by the learners export entry).
  "0243_learner_subject_programs": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: purely additive forward migration (one nullable
-- column + one table). The migrate-down runner exports
-- learner_subject_programs (and the learners rhythm column) to JSONL
-- before applying this.
DROP INDEX IF EXISTS "learner_subject_programs_live_primary_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subject_programs_learner_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_subject_programs";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "schedule_rhythm";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-27. 0242 is purely additive (five new
  // planning_assistant_* tables). The reverse drops them child-first —
  // discarding assistant sessions/turns/tool receipts/proposals recorded
  // while 0242 was live; migrate-down auto-exports all five tables first
  // (destructive-exports.json), so the rollback is lossless-by-default.
  "0242_planning_assistant": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: purely additive forward migration (five new tables).
-- Drops discard planning-assistant sessions, visible turns, tool receipts,
-- proposals, and approval decisions recorded while 0242 was live — the
-- migrate-down runner exports all five tables to JSONL before applying
-- this. Child tables drop first so no FK blocks the parent drops.
DROP INDEX IF EXISTS "planning_assistant_approvals_proposal_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "planning_assistant_approvals";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_proposals_session_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "planning_assistant_proposals";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_tool_runs_idem_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_tool_runs_session_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "planning_assistant_tool_runs";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_turns_client_event_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_turns_seq_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "planning_assistant_turns";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_sessions_expires_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_sessions_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_sessions_actor_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "planning_assistant_sessions_tenant_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "planning_assistant_sessions";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-27. 0241 widens school_calendars to hierarchical scopes
  // (scope_type/scope_id, learner_id NULL-able for non-LEARNER rows), adds the
  // pacing_curriculum_event_log consumer table, and pins curriculum
  // assignment/version + rebase_state onto learner_pacing_plans. The reverse
  // deletes ONLY calendars unrepresentable in the pre-0241 shape (scoped
  // rows with no learner_id) before restoring learner_id NOT NULL; every
  // row that names a learner is preserved exactly.
  "0241_hierarchical_calendars_pacing_sync": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: forward migration is additive except learner_id
-- DROP NOT NULL. Non-LEARNER calendars (district/school/classroom rows
-- created while 0241 was live) cannot exist in the pre-0241 shape, so they
-- are deleted — export school_calendars scope_type <> 'LEARNER' first if a
-- rollback happens after districts published shared calendars. Dropping the
-- event log discards processed-event bookkeeping only; outbox rows on the
-- producer side remain the durable source. Dropping the plan pins discards
-- sync provenance, not the plans themselves.
ALTER TABLE "learner_pacing_plans" DROP CONSTRAINT IF EXISTS "learner_pacing_plans_rebase_state_check";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_pacing_plans_curriculum_assignment_idx";
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans" DROP COLUMN IF EXISTS "rebase_state";
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans" DROP COLUMN IF EXISTS "curriculum_synced_at";
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans" DROP COLUMN IF EXISTS "curriculum_authority";
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans" DROP COLUMN IF EXISTS "curriculum_version_id";
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans" DROP COLUMN IF EXISTS "curriculum_assignment_id";
--> statement-breakpoint
DROP TABLE IF EXISTS "pacing_curriculum_event_log";
--> statement-breakpoint
-- Only calendars UNREPRESENTABLE in the pre-0241 shape (no learner_id)
-- must go; a scoped row that still names a learner survives the NOT NULL
-- restore. Detach holiday plans from the rows being removed first (their
-- FKs have no ON DELETE behavior; the plans themselves are kept).
UPDATE "holiday_learning_plans" SET "break_id" = NULL
 WHERE "break_id" IN (
   SELECT b."id" FROM "school_calendar_breaks" b
   JOIN "school_calendars" c ON c."id" = b."calendar_id"
   WHERE c."scope_type" <> 'LEARNER' AND c."learner_id" IS NULL);
--> statement-breakpoint
UPDATE "holiday_learning_plans" SET "calendar_id" = NULL
 WHERE "calendar_id" IN (
   SELECT "id" FROM "school_calendars"
   WHERE "scope_type" <> 'LEARNER' AND "learner_id" IS NULL);
--> statement-breakpoint
DELETE FROM "school_calendars" WHERE "scope_type" <> 'LEARNER' AND "learner_id" IS NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "school_calendars_scope_idx";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP CONSTRAINT IF EXISTS "school_calendars_learner_scope_check";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP CONSTRAINT IF EXISTS "school_calendars_scope_type_check";
--> statement-breakpoint
ALTER TABLE "school_calendars" ALTER COLUMN "learner_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP COLUMN IF EXISTS "scope_id";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP COLUMN IF EXISTS "scope_type";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-27. 0240 creates four brand-new holiday-learning tables
  // and their indexes — nothing pre-existing is touched, so the reverse is
  // pure DROPs in dependency order (progress events → items → plans →
  // preferences). Dropping them DOES discard any holiday plans, marks, and
  // preferences recorded while 0240 was live — export holiday_learning_*
  // first if a rollback happens after real family onboarding.
  "0240_holiday_learning_domain": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: purely additive forward migration (four new tables).
-- Drops discard holiday-learning plans/items/marks/preferences recorded
-- while 0240 was live — export the holiday_learning_* tables before rolling
-- back a deployment that saw real parent activity. Child tables drop first
-- so no FK blocks the parent drops.
DROP INDEX IF EXISTS "holiday_learning_progress_events_plan_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_progress_events_idem_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "holiday_learning_progress_events";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_plan_items_plan_day_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "holiday_learning_plan_items";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_plans_live_per_break_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_plans_break_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_plans_learner_status_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "holiday_learning_plans";
--> statement-breakpoint
DROP INDEX IF EXISTS "holiday_learning_preferences_learner_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "holiday_learning_preferences";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-27. 0239 is additive (two nullable columns + two partial
  // unique indexes) plus a derivable backfill of authority_level from the
  // publish `reason`. The mechanical reverse flagged the backfill UPDATE as
  // irreversible, but the column it wrote is itself dropped by this down —
  // no pre-0239 data existed in it, so the reverse is complete without a
  // backup restore. Index drops restore the pre-0239 duplicate exposure
  // (documented; the publication op's advisory locks still serialize).
  "0239_curriculum_publication_hardening": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: purely additive forward migration. Dropping
-- authority_level discards only values derived from (still-present)
-- \`reason\`, and idempotency_key only values the hardened publication op
-- wrote — the legacy publish paths never read either column. Dropping the
-- partial unique indexes re-exposes the historical duplicate-live-row
-- window; the publication operation's advisory locks continue to serialize
-- writers even without the DB backstop.
DROP INDEX IF EXISTS "curriculum_assignments_idem_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "curriculum_assignments_live_exact_uq";
--> statement-breakpoint
ALTER TABLE "curriculum_assignments" DROP COLUMN IF EXISTS "idempotency_key";
--> statement-breakpoint
ALTER TABLE "curriculum_assignments" DROP COLUMN IF EXISTS "authority_level";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-25. Everything in 0231 is additive EXCEPT the
  // idx_iep_profiles_learner_lifecycle widening: 0010 created it on
  // (learner_id, lifecycle_state) and 0231 drops/recreates it with
  // review_date. A mechanical reverse would DROP the index outright, leaving
  // the rolled-back schema missing an index the 0230 baseline has — the
  // reviewed reverse restores the original 0010 two-column shape.
  "0231_district_overview_scale": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback analysis: everything in 0231 is additive, so the down path is
-- pure DROPs and cannot lose pre-0231 data. Dropping the three
-- district_compliance_* tables DOES discard any tenant compliance evidence
-- metadata and score history recorded while 0231 was live — export them
-- first if a rollback happens after real tenant onboarding (artifact
-- objects in the evidence bucket are NOT touched by this migration in
-- either direction). Dropping district_overview_snapshots only discards
-- last-known-good dashboard caches, which rebuild on the next successful
-- overview read. Index drops restore the pre-0231 plans (the overview
-- read path degrades to seq scans on learners — slow, not incorrect).
DROP INDEX IF EXISTS "idx_district_compliance_scores_tenant";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_score_snapshots";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_compliance_evidence_control";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_evidence";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_controls";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_overview_snapshots_saved";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_overview_snapshots";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_caseload_tenant_status_school";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_interventions_learner_status";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_iep_goals_learner_status";
--> statement-breakpoint
-- Restore the 0010 two-column shape rather than dropping: the index predates
-- this migration and the rollback must leave the schema at the 0230 baseline.
DROP INDEX IF EXISTS "idx_iep_profiles_learner_lifecycle";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_iep_profiles_learner_lifecycle"
  ON "iep_profiles" ("learner_id", "lifecycle_state");
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_admin_invites_active";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_ic_tenant_type_status";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learners_tenant_school_created";
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-08-24. The forward converged a legacy out-of-band enum
  // (tenant_status, UPPERCASE labels) to the journal-canonical varchar(20)
  // with lowercase values — a guarded no-op on every journal-managed database
  // (0000 already declares varchar). Recreating the enum on rollback would
  // re-break every lowercase status comparison in identity-svc/admin-svc, so
  // the reviewed reverse is a documented no-op.
  "0230_tenant_status_varchar_convergence": `
-- Hand-reviewed reverse (see generator OVERRIDES map).

-- IRREVERSIBLE: forward migration converted the legacy out-of-band enum "tenant_status" on "tenants"."status" to the journal-canonical varchar(20) and lowercased its labels; the enum type was dropped and recreating it would re-break every lowercase status comparison in identity-svc/admin-svc. Restore path: no-op on journal-managed databases (0000 already declares varchar(20) DEFAULT 'active', so the forward changed nothing there); a legacy environment that truly needs the enum back must restore from a backup taken before the forward migration

-- On journal-managed databases the forward was a guarded no-op — the schema
-- here already matches the baseline exactly. Intentional no-op.
SELECT 1;
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-24. Data-only attribution backfill (ADR 0009 §3): rows
  // synced by the v1 parent-only bridge get their submitter_relationship /
  // verified_education_decision_authority populated from the relationship
  // tables. The forward only touches rows where submitter_relationship IS
  // NULL, so it cannot be distinguished afterwards from rows attributed by
  // the new application code — a mechanical reverse would wrongly NULL those
  // too. The reviewed reverse is a documented no-op: the attribution columns
  // themselves are removed by 0169's down, and the backfilled values are
  // derived (re-derivable) facts, not destructive rewrites.
  "0170_parent_assessment_attribution_backfill": `
-- Hand-reviewed reverse (see generator OVERRIDES map).

-- IRREVERSIBLE: the forward statement backfilled NULL submitter_relationship /
-- verified_education_decision_authority values from learner_caregivers +
-- learners.parent_id. Rows it touched are indistinguishable from rows
-- attributed by the application after cutover, so no reverse UPDATE is safe.
-- Restore path: none needed — the values are derived facts, re-derivable by
-- re-running the forward migration; rolling back 0169 drops both columns.
SELECT 1;
`,
  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-15. The forward migration replaced plaintext email-OTP
  // codes ("code") with hashed codes ("code_hash") and DELETEd rows that could
  // not be backfilled. The mechanical reverse would try SET NOT NULL on a
  // freshly re-added, all-NULL column and always fail; the reviewed reverse
  // mirrors the forward data policy instead (OTP rows are ephemeral).
  "0004_mfa_phishing_resistant": `
-- Hand-reviewed reverse (see generator OVERRIDES map).

DROP INDEX IF EXISTS "mfa_recovery_codes_user_id_idx";
ALTER TABLE "mfa_recovery_codes" DROP CONSTRAINT IF EXISTS "mfa_recovery_codes_user_id_users_id_fk";
DROP TABLE IF EXISTS "mfa_recovery_codes";

DROP INDEX IF EXISTS "webauthn_credentials_user_id_idx";
ALTER TABLE "webauthn_credentials" DROP CONSTRAINT IF EXISTS "webauthn_credentials_user_id_users_id_fk";
DROP TABLE IF EXISTS "webauthn_credentials";

-- IRREVERSIBLE: forward migration hashed the plaintext OTP column "mfa_codes"."code" into "code_hash", dropped "code" and DELETEd unhashable rows; sha256 hashes cannot be converted back to plaintext. Restore path: the column is restored below and in-flight OTP rows are deleted — mfa_codes rows are short-lived login codes, so users simply request a new code; no backup restore is required for correctness.
ALTER TABLE "mfa_codes" ADD COLUMN IF NOT EXISTS "code" varchar(6);
DELETE FROM "mfa_codes" WHERE "code" IS NULL;
ALTER TABLE "mfa_codes" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "mfa_codes" DROP COLUMN IF EXISTS "code_hash";

ALTER TABLE "users" DROP COLUMN IF EXISTS "mfa_failed_last_at";
ALTER TABLE "users" DROP COLUMN IF EXISTS "mfa_failed_attempts";
ALTER TABLE "users" DROP COLUMN IF EXISTS "mfa_locked_until";
ALTER TABLE "users" DROP COLUMN IF EXISTS "totp_secret_encrypted";
`,

  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-15. Adds the reviewed reversal of the audit_writer
  // role/grants DO block the generator flags as opaque. The role is
  // cluster-wide and intentionally kept; only its grants are reversed.
  // The forward REVOKE (UPDATE/DELETE/TRUNCATE) removed privileges the role
  // never had, so it needs no reverse GRANT.
  "0005_audit_immutability": `
-- Hand-reviewed reverse (see generator OVERRIDES map).

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'audit_writer') THEN
    REVOKE INSERT, SELECT ON audit_events, admin_audit_log, district_activity_log FROM audit_writer;
  END IF;
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  RAISE NOTICE 'audit_writer grant reversal skipped';
END $$;
-- role audit_writer (NOLOGIN) is cluster-wide and may be shared by other
-- databases; intentionally NOT dropped. On a dedicated cluster:
--   DROP ROLE IF EXISTS audit_writer;

DROP TRIGGER IF EXISTS "district_activity_log_no_mutate" ON "district_activity_log";
DROP TRIGGER IF EXISTS "admin_audit_log_no_mutate" ON "admin_audit_log";
DROP TRIGGER IF EXISTS "audit_events_no_mutate" ON "audit_events";
DROP FUNCTION IF EXISTS "audit_no_mutate"();

DROP INDEX IF EXISTS "idx_district_activity_log_seq";
ALTER TABLE "district_activity_log" DROP COLUMN IF EXISTS "hash";
ALTER TABLE "district_activity_log" DROP COLUMN IF EXISTS "prev_hash";
ALTER TABLE "district_activity_log" DROP COLUMN IF EXISTS "on_behalf_of_id";
ALTER TABLE "district_activity_log" DROP COLUMN IF EXISTS "seq";

DROP INDEX IF EXISTS "idx_admin_audit_log_seq";
ALTER TABLE "admin_audit_log" DROP COLUMN IF EXISTS "hash";
ALTER TABLE "admin_audit_log" DROP COLUMN IF EXISTS "prev_hash";
ALTER TABLE "admin_audit_log" DROP COLUMN IF EXISTS "on_behalf_of_id";
ALTER TABLE "admin_audit_log" DROP COLUMN IF EXISTS "seq";

DROP INDEX IF EXISTS "idx_audit_events_seq";
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "hash";
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "prev_hash";
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "on_behalf_of_id";
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "seq";
`,

  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-16. The forward migration's DO blocks (JSONB snapshot →
  // normalized rows data migration + guarded legacy-table imports + snapshot
  // row DELETE) are opaque to the generator. The reviewed reverse
  // re-serializes definitions/current objectives/observed windows back into
  // the service_runtime_state JSONB snapshot (pre-0160 wire format) BEFORE
  // dropping the tables, so rollback loses no aggregate data; only the
  // slo_observation_events delta ledger is dropped (IRREVERSIBLE note).
  "0160_slo_normalized": `
-- Hand-reviewed reverse (see generator OVERRIDES map).
--
-- Rollback loses no aggregate data: SLO definitions + their CURRENT
-- objectives + the observed windows are re-serialized into the
-- service_runtime_state JSONB snapshot (the exact pre-0160 wire format the
-- retired src/slo/persistence.ts hydrates), so a rolled-back
-- alerts-proxy-svc build boots with its state intact.

DO $$
BEGIN
  IF to_regclass('public.service_runtime_state') IS NULL THEN
    -- Owned by drizzle-0070; recreated defensively (same DDL) so the
    -- snapshot below always has a home on out-of-band environments.
    CREATE TABLE service_runtime_state (
      service TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  IF to_regclass('public.slo_definitions') IS NOT NULL
     AND to_regclass('public.slo_observed_windows') IS NOT NULL THEN
    INSERT INTO service_runtime_state (service, state, updated_at)
    SELECT 'alerts-proxy-svc',
           jsonb_build_object(
             'slos', COALESCE((
               SELECT jsonb_agg(jsonb_build_object(
                 'id', d.id,
                 'service', d.service,
                 'tenantId', d.tenant_id,
                 'name', d.name,
                 -- a definition always gets an objective in the same
                 -- transaction; the COALESCEs only guard hand-edited data
                 'target', COALESCE(o.target, 0.999),
                 'windowDays', COALESCE(o.window_days, 30),
                 'indicatorQuery', d.indicator_query,
                 'createdAt', to_char(d.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                 'updatedAt', to_char(d.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
               ))
               FROM slo_definitions d
               LEFT JOIN LATERAL (
                 SELECT target, window_days
                 FROM slo_objectives o
                 WHERE o.slo_id = d.id
                 ORDER BY o.effective_from DESC, o.created_at DESC
                 LIMIT 1
               ) o ON true
             ), '[]'::jsonb),
             'observed', COALESCE((
               SELECT jsonb_agg(jsonb_build_object(
                 'service', w.service,
                 'tenantId', NULLIF(w.tenant_key, ''),
                 'goodEvents', w.good_events,
                 'badEvents', w.bad_events
               ))
               FROM slo_observed_windows w
             ), '[]'::jsonb)
           ),
           now()
    WHERE EXISTS (SELECT 1 FROM slo_definitions)
       OR EXISTS (SELECT 1 FROM slo_observed_windows)
    ON CONFLICT (service) DO UPDATE SET state = EXCLUDED.state, updated_at = now();
  END IF;
END $$;

DROP TABLE IF EXISTS "slo_observed_windows";

DROP INDEX IF EXISTS "idx_slo_observation_events_service_tenant_observed";

-- IRREVERSIBLE: dropping "slo_observation_events" below discards the append-only good/bad delta ledger rows (the aggregate counters survive inside the reconstructed service_runtime_state snapshot, which is all the pre-0160 build ever stored). Restore path: re-apply the forward migration (the snapshot repopulates definitions/objectives/windows) or restore the ledger from a database backup.
DROP TABLE IF EXISTS "slo_observation_events";

DROP INDEX IF EXISTS "idx_slo_objectives_slo_effective";

DROP TABLE IF EXISTS "slo_objectives";

DROP INDEX IF EXISTS "idx_slo_definitions_service_tenant";

DROP TABLE IF EXISTS "slo_definitions";
`,

  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-15. 0094 dropped the audit-actor FK ON PURPOSE: SCIM
  // tokens and service principals write actor ids that are not users rows.
  // Restoring the validating FK fails closed when such rows exist, and the
  // 0005 append-only trigger forbids cleaning them up. Surfaced by the
  // seeded full-depth reversibility harness.
  "0094_admin_audit_actor_fk": `
-- Hand-reviewed reverse (see generator OVERRIDES map).

-- IRREVERSIBLE: rows written after 0094 may reference non-user actors (SCIM tokens, service principals) in "admin_audit_log"."actor_id", and the validating FK below fails closed on them while the 0005 append-only trigger forbids removing them. Restore path: roll back only when SELECT count(*) FROM admin_audit_log a LEFT JOIN users u ON u.id = a.actor_id WHERE u.id IS NULL returns 0, or restore from a pre-0094 backup. (Adding the constraint NOT VALID would deviate from the historical schema and is intentionally not done automatically.)
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;

-- IRREVERSIBLE: forward migration also dropped the legacy-named constraint "admin_audit_log_actor_id_fkey", which no journaled migration created. Restore path: no-op on journal-managed databases; on legacy environments re-add it manually if it existed.
-- (intentional no-op)
`,

  // ---------------------------------------------------------------------------
  // Reviewed 2026-11-04 (SEC-3 slice 1). The generated reverse of 0382 would
  // REVOKE the re-asserted DML grants (stripping what 0106 granted and
  // breaking every app_runtime session) and GRANT back TRUNCATE / REFERENCES /
  // TRIGGER (TRUNCATE bypasses row security: a cross-tenant wipe). Neither is
  // reversed. It also cannot restore the 0381 whole-learner policy, which the
  // generic DROP POLICY reverse would leave dropped.
  "0382_rls_runtime_role_slice1": `
-- Hand-reviewed reverse (see generator OVERRIDES map). Destroys no rows.
-- After this down, app_runtime sessions can again read and write
-- learner_profile_acknowledgements, tenant_student_data_consent and
-- iep_evaluations across tenants — the state before SEC-3 slice 1, which the
-- certification's isolation check (packages/db/rls/runtime-role-slices.json)
-- reports as a failure until 0382 is re-applied.

-- whole_learner_share_requests: restore the 0381 policy definition verbatim.
DROP POLICY IF EXISTS "whole_learner_share_requests_tenant" ON "whole_learner_share_requests";
--> statement-breakpoint
CREATE POLICY "whole_learner_share_requests_tenant" ON "whole_learner_share_requests"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
DROP POLICY IF EXISTS "iep_evaluations_tenant_isolation" ON "iep_evaluations";
--> statement-breakpoint
ALTER TABLE "iep_evaluations" DISABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_student_data_consent_tenant_isolation" ON "tenant_student_data_consent";
--> statement-breakpoint
ALTER TABLE "tenant_student_data_consent" DISABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_profile_acknowledgements_tenant_isolation" ON "learner_profile_acknowledgements";
--> statement-breakpoint
ALTER TABLE "learner_profile_acknowledgements" DISABLE ROW LEVEL SECURITY;

-- no-op: REVOKE TRUNCATE, REFERENCES, TRIGGER is NOT reversed. app_runtime
-- never held them (0106 granted DML only), and TRUNCATE bypasses row security:
-- granting it here would hand the runtime role a cross-tenant wipe.

-- no-op: GRANT SELECT, INSERT, UPDATE, DELETE is NOT reversed. It re-asserts
-- 0106's blanket DML grant on these tables; revoking it would strip privileges
-- 0106 gave and break every app_runtime session (family-svc in the e2e stack,
-- the certification legs). The same holds for GRANT USAGE ON SCHEMA public.

-- no-op: the ownership / BYPASSRLS guard DO block changes nothing.

-- no-op: role "app_runtime" is cluster-wide and was created by 0106 on every
-- journal-ordered database; 0382 only creates it when missing. Intentionally
-- NOT dropped.
`,
};

const HAND_OVERRIDES = {
  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-15. The DO block only bootstraps monthly PARTITIONs of
  // audit_events_v2; PostgreSQL drops all partitions together with the parent
  // partitioned table, so no per-partition reverse is needed.
  "0048_audit_events_v2": `
-- Hand-reviewed reverse (see generator HAND_OVERRIDES map).
-- WARNING: on journal-managed databases the same-named (non-partitioned)
-- audit_events_v2 objects are owned by drizzle/0062_backfill_pgtable_drift —
-- use the journal down file there, not this one.

DROP INDEX IF EXISTS "audit_anchors_window_idx";
DROP TABLE IF EXISTS "audit_anchors";

DROP TRIGGER IF EXISTS "audit_events_v2_no_update" ON "audit_events_v2";
DROP FUNCTION IF EXISTS "audit_events_v2_block_mutation"();

DROP INDEX IF EXISTS "audit_events_v2_entity_idx";
DROP INDEX IF EXISTS "audit_events_v2_actor_idx";
DROP INDEX IF EXISTS "audit_events_v2_action_idx";
DROP INDEX IF EXISTS "audit_events_v2_tenant_idx";
DROP INDEX IF EXISTS "audit_events_v2_occurred_brin";

-- IRREVERSIBLE: dropping the partitioned table below destroys all audit event rows in every monthly partition (the bootstrap DO block's partitions are dropped with the parent). Restore path: restore from the WORM/object-lock archive or a database backup.
DROP TABLE IF EXISTS "audit_events_v2";
`,

  // ---------------------------------------------------------------------------
  // Reviewed 2026-07-16. Hand-numbered twin of drizzle/0160_slo_normalized —
  // same reviewed reverse (see the OVERRIDES entry above for the rationale):
  // re-serialize definitions/current objectives/observed windows into the
  // service_runtime_state JSONB snapshot before dropping the tables.
  "0054_slo_normalized": `
-- Hand-reviewed reverse (see generator HAND_OVERRIDES map).
--
-- Rollback loses no aggregate data: SLO definitions + their CURRENT
-- objectives + the observed windows are re-serialized into the
-- service_runtime_state JSONB snapshot (the exact pre-0054 wire format the
-- retired src/slo/persistence.ts hydrates), so a rolled-back
-- alerts-proxy-svc build boots with its state intact.

DO $$
BEGIN
  IF to_regclass('public.service_runtime_state') IS NULL THEN
    -- Owned by 0050/drizzle-0070; recreated defensively (same DDL) so the
    -- snapshot below always has a home on standalone environments.
    CREATE TABLE service_runtime_state (
      service TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  IF to_regclass('public.slo_definitions') IS NOT NULL
     AND to_regclass('public.slo_observed_windows') IS NOT NULL THEN
    INSERT INTO service_runtime_state (service, state, updated_at)
    SELECT 'alerts-proxy-svc',
           jsonb_build_object(
             'slos', COALESCE((
               SELECT jsonb_agg(jsonb_build_object(
                 'id', d.id,
                 'service', d.service,
                 'tenantId', d.tenant_id,
                 'name', d.name,
                 -- a definition always gets an objective in the same
                 -- transaction; the COALESCEs only guard hand-edited data
                 'target', COALESCE(o.target, 0.999),
                 'windowDays', COALESCE(o.window_days, 30),
                 'indicatorQuery', d.indicator_query,
                 'createdAt', to_char(d.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                 'updatedAt', to_char(d.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
               ))
               FROM slo_definitions d
               LEFT JOIN LATERAL (
                 SELECT target, window_days
                 FROM slo_objectives o
                 WHERE o.slo_id = d.id
                 ORDER BY o.effective_from DESC, o.created_at DESC
                 LIMIT 1
               ) o ON true
             ), '[]'::jsonb),
             'observed', COALESCE((
               SELECT jsonb_agg(jsonb_build_object(
                 'service', w.service,
                 'tenantId', NULLIF(w.tenant_key, ''),
                 'goodEvents', w.good_events,
                 'badEvents', w.bad_events
               ))
               FROM slo_observed_windows w
             ), '[]'::jsonb)
           ),
           now()
    WHERE EXISTS (SELECT 1 FROM slo_definitions)
       OR EXISTS (SELECT 1 FROM slo_observed_windows)
    ON CONFLICT (service) DO UPDATE SET state = EXCLUDED.state, updated_at = now();
  END IF;
END $$;

DROP TABLE IF EXISTS "slo_observed_windows";

DROP INDEX IF EXISTS "idx_slo_observation_events_service_tenant_observed";

-- IRREVERSIBLE: dropping "slo_observation_events" below discards the append-only good/bad delta ledger rows (the aggregate counters survive inside the reconstructed service_runtime_state snapshot, which is all the pre-0054 build ever stored). Restore path: re-apply the forward migration (the snapshot repopulates definitions/objectives/windows) or restore the ledger from a database backup.
DROP TABLE IF EXISTS "slo_observation_events";

DROP INDEX IF EXISTS "idx_slo_objectives_slo_effective";

DROP TABLE IF EXISTS "slo_objectives";

DROP INDEX IF EXISTS "idx_slo_definitions_service_tenant";

DROP TABLE IF EXISTS "slo_definitions";

-- (forward file used explicit BEGIN/COMMIT — the rollback runner wraps each step in its own transaction)
`,
};

function main() {
  const arg = process.argv[2];
  if (arg === "--check") return checkDownFiles();
  if (arg === "--registry") return printRegistry();
  if (arg && arg !== "") {
    console.error(`[generate-down] unknown argument '${arg}' (expected --check or --registry)`);
    process.exit(1);
  }

  const notes = [];
  // Journal-ordered drizzle migrations share ONE catalog.
  const catalog = newCatalog();
  const journalResults = generateSet(
    loadJournal(),
    DRIZZLE_DIR,
    DRIZZLE_DOWN_DIR,
    catalog,
    OVERRIDES,
    "journaled migration",
    notes
  );
  // Hand-written migrations are applied out-of-band; their downs are generated
  // against a STANDALONE catalog (file order), independent of the journal.
  const handCatalog = newCatalog();
  const handResults = generateSet(
    handWrittenNames(),
    HAND_DIR,
    HAND_DOWN_DIR,
    handCatalog,
    HAND_OVERRIDES,
    "hand-written migration",
    notes
  );

  console.log(
    `[generate-down] wrote ${journalResults.length} journal down files -> ${path.relative(DB_ROOT, DRIZZLE_DOWN_DIR)}`
  );
  console.log(
    `[generate-down] wrote ${handResults.length} hand-written down files -> ${path.relative(DB_ROOT, HAND_DOWN_DIR)}`
  );
  const reviewedCount = [...journalResults, ...handResults].filter((r) => r.reviewed).length;
  console.log(`[generate-down] hand-reviewed overrides applied: ${reviewedCount}`);
  if (notes.length) {
    console.log(`\n[generate-down] ${notes.length} statement(s) flagged for manual review:`);
    for (const n of notes) console.log(`  * ${n}`);
    process.exitCode = 2;
  }
}

// Guarded so the parsing/reversal engine (parseStatement, reverseOps,
// newCatalog, splitSqlStatements) is importable by the apps/web journal
// generator (generate-web-down-migrations.mjs) without side effects.
import { fileURLToPath as __fileURLToPath } from "node:url";
if (process.argv[1] && path.resolve(process.argv[1]) === __fileURLToPath(import.meta.url)) {
  main();
}

/**
 * Unit tests for the migration-cycle machinery (pure functions only — the
 * database-touching paths are exercised end-to-end by the migration-cycle CI
 * job and the --pglite local runs).
 *
 * Run: node --test packages/db/scripts/__tests__/
 * (Not picked up by vitest: packages/db/vitest.config.ts includes src/__tests__ only.)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkSqlDownCoverage,
  firstDumpDifference,
  listSqlMigrations,
  mulberry32,
  normalizeSchemaDump,
  resolveBaseline,
  sqlLiteral,
  uuidOf,
} from "../lib/cycle-lib.mjs";

// ---------------------------------------------------------------- resolveBaseline
test("resolveBaseline: explicit baseline pins the window exactly", () => {
  const tags = ["0001", "0002", "0003", "0004", "0005"];
  const r = resolveBaseline({ tags, dirForGit: ".", explicit: "3" });
  assert.equal(r.baseline, 3);
  assert.equal(r.window, 2);
  assert.deepEqual(r.newTags, ["0004", "0005"]);
  assert.deepEqual(r.windowTags, ["0004", "0005"]);
});

test("resolveBaseline: explicit 0 rolls the whole chain", () => {
  const tags = ["a", "b"];
  const r = resolveBaseline({ tags, dirForGit: ".", explicit: "0" });
  assert.equal(r.baseline, 0);
  assert.equal(r.window, 2);
});

test("resolveBaseline: rejects out-of-range explicit values", () => {
  assert.throws(() => resolveBaseline({ tags: ["a"], dirForGit: ".", explicit: "9" }));
  assert.throws(() => resolveBaseline({ tags: ["a"], dirForGit: ".", explicit: "-1" }));
});

test("resolveBaseline: enforces the minimum window when no new migrations", () => {
  const tags = Array.from({ length: 10 }, (_, i) => `m${i}`);
  // Point git at a ref that cannot exist → detection yields no new files,
  // so the minimum window governs.
  const r = resolveBaseline({
    tags,
    dirForGit: "does/not/exist",
    explicit: "auto",
    baseRef: "refs/heads/definitely-missing-ref-xyz",
    minWindow: 4,
  });
  assert.equal(r.window, 4);
  assert.equal(r.baseline, 6);
  assert.deepEqual(r.newTags, []);
  assert.deepEqual(r.windowTags, ["m6", "m7", "m8", "m9"]);
});

test("resolveBaseline: window never exceeds the chain length", () => {
  const r = resolveBaseline({
    tags: ["only"],
    dirForGit: "does/not/exist",
    explicit: "auto",
    baseRef: "refs/heads/definitely-missing-ref-xyz",
    minWindow: 5,
  });
  assert.equal(r.window, 1);
  assert.equal(r.baseline, 0);
});

// ---------------------------------------------------------------- uuidOf
test("uuidOf: deterministic and uuid-shaped", () => {
  const a = uuidOf("tenant:family");
  const b = uuidOf("tenant:family");
  const c = uuidOf("tenant:school");
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});

// ---------------------------------------------------------------- sqlLiteral
test("sqlLiteral: escapes and types values safely", () => {
  assert.equal(sqlLiteral(null), "NULL");
  assert.equal(sqlLiteral(42), "42");
  assert.equal(sqlLiteral(true), "true");
  assert.equal(sqlLiteral("O'Brien"), "'O''Brien'");
  assert.equal(sqlLiteral({ a: 1 }), `'{"a":1}'::jsonb`);
  assert.equal(sqlLiteral(new Date("2026-01-15T12:00:00Z")), "'2026-01-15T12:00:00.000Z'");
});

// ---------------------------------------------------------------- mulberry32
test("mulberry32: deterministic sequence", () => {
  const r1 = mulberry32(7);
  const r2 = mulberry32(7);
  const seq1 = [r1(), r1(), r1()];
  const seq2 = [r2(), r2(), r2()];
  assert.deepEqual(seq1, seq2);
});

// ---------------------------------------------------------------- dumps
test("normalizeSchemaDump: strips volatile lines, keeps DDL", () => {
  const dump = [
    "-- PostgreSQL database dump",
    "SET statement_timeout = 0;",
    "SELECT pg_catalog.set_config('search_path', '', false);",
    "",
    "CREATE TABLE public.t (id uuid NOT NULL);   ",
    "\\restrict",
  ].join("\n");
  assert.equal(normalizeSchemaDump(dump), "CREATE TABLE public.t (id uuid NOT NULL);");
});

test("normalizeSchemaDump: ignores the server-managed pg_attver column option", () => {
  const before = [
    "ALTER TABLE ONLY public.s ALTER COLUMN status SET (pg_attver=34653224);",
    "ALTER TABLE ONLY public.s ALTER COLUMN state SET (n_distinct=5, pg_attver=34653224);",
    "ALTER TABLE ONLY public.s ALTER COLUMN id SET (pg_attver=34653224, n_distinct=-1);",
  ].join("\n");
  const after = before.replaceAll("34653224", "61433944");
  assert.equal(normalizeSchemaDump(before), normalizeSchemaDump(after));
  assert.equal(
    normalizeSchemaDump(before),
    [
      "ALTER TABLE ONLY public.s ALTER COLUMN state SET (n_distinct=5);",
      "ALTER TABLE ONLY public.s ALTER COLUMN id SET (n_distinct=-1);",
    ].join("\n")
  );
});

test("firstDumpDifference: locates the first differing line", () => {
  const a = "line1\nline2\nline3";
  const b = "line1\nlineX\nline3";
  const d = firstDumpDifference(a, b);
  assert.equal(d.line, 2);
  assert.match(d.excerpt, /- line2/);
  assert.match(d.excerpt, /\+ lineX/);
  assert.equal(firstDumpDifference(a, a), null);
});

// ---------------------------------------------------------------- SQL chains
test("checkSqlDownCoverage: flags missing and empty down files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cycle-lib-test-"));
  fs.writeFileSync(path.join(dir, "0001_a.sql"), "CREATE TABLE a(id int);");
  fs.writeFileSync(path.join(dir, "0002_b.sql"), "CREATE TABLE b(id int);");
  fs.writeFileSync(path.join(dir, "0003_c.sql"), "CREATE TABLE c(id int);");
  fs.mkdirSync(path.join(dir, "down"));
  fs.writeFileSync(path.join(dir, "down", "0001_a.down.sql"), "DROP TABLE a;");
  fs.writeFileSync(path.join(dir, "down", "0002_b.down.sql"), "   \n"); // empty = missing
  const { missing, pairs } = checkSqlDownCoverage(dir);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].name, "0001_a");
  assert.equal(missing.length, 2);
  assert.ok(missing[0].includes("0002_b.down.sql"));
  assert.ok(missing[1].includes("0003_c.down.sql"));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("listSqlMigrations: lexical order, ignores down/ and non-sql", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cycle-lib-test-"));
  fs.writeFileSync(path.join(dir, "0002_b.sql"), "x");
  fs.writeFileSync(path.join(dir, "0001_a.sql"), "x");
  fs.writeFileSync(path.join(dir, "README.md"), "x");
  fs.mkdirSync(path.join(dir, "down"));
  fs.writeFileSync(path.join(dir, "down", "0001_a.down.sql"), "x");
  assert.deepEqual(listSqlMigrations(dir), ["0001_a.sql", "0002_b.sql"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

/**
 * The Postgres facts the finalizer logs when its transaction fails.
 *
 * On staging (2026-11-15) every finalize of one run failed with SQLSTATE
 * 23502 and the log named neither the table nor the column: the facts were
 * read under node-postgres's field names, and @aivo/db's driver is
 * postgres.js, which names them `table_name`, `column_name` and
 * `constraint_name`. Both spellings are pinned here, on the error itself and
 * on the cause drizzle wraps it in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { pgErrorFacts } from "../src/services/baseline-finalizer.js";

test("a postgres.js NOT NULL failure wrapped by drizzle yields table and column", () => {
  const cause = Object.assign(new Error('null value in column "created_at" violates not-null constraint'), {
    code: "23502",
    table_name: "learner_skill_mastery",
    column_name: "created_at",
  });
  const wrapped = Object.assign(new Error('Failed query: insert into "learner_skill_mastery" ...'), { cause });
  assert.deepEqual(pgErrorFacts(wrapped), {
    sqlstate: "23502",
    constraint: null,
    table: "learner_skill_mastery",
    column: "created_at",
  });
});

test("a postgres.js unique violation yields the constraint and the table", () => {
  const err = Object.assign(new Error("duplicate key"), {
    code: "23505",
    constraint_name: "uq_learner_skill_mastery",
    table_name: "learner_skill_mastery",
  });
  assert.deepEqual(pgErrorFacts(err), {
    sqlstate: "23505",
    constraint: "uq_learner_skill_mastery",
    table: "learner_skill_mastery",
    column: null,
  });
});

test("node-postgres field names are still read", () => {
  const err = Object.assign(new Error("check"), { code: "23514", constraint: "chk", table: "t", column: "c" });
  assert.deepEqual(pgErrorFacts(err), { sqlstate: "23514", constraint: "chk", table: "t", column: "c" });
});

test("an error that is not a Postgres error yields no facts", () => {
  assert.deepEqual(pgErrorFacts(new TypeError("x is undefined")), {
    sqlstate: null,
    constraint: null,
    table: null,
    column: null,
  });
  assert.deepEqual(pgErrorFacts({ code: "ECONNRESET" }), { sqlstate: null, constraint: null, table: null, column: null });
});

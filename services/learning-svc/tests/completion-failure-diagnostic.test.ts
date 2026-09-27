/**
 * P04 — a failed completion must name the write the database refused.
 *
 * Android shard 1 of run 36346918541 reached the device ids the P04 work
 * added (`stage-engagement`, `sqlstate-23502`) and stopped there: a NOT NULL
 * violation names no constraint, so "which relation, which column" was the
 * one hop still missing. The diagnostic now carries the relation and the
 * column; the log line gets both, while the wire body names the column only
 * — the P04 contract (lesson-shell-p04-durable-completion.test.ts) keeps
 * table names off the wire. Names, never values, and never the driver
 * message (it embeds the SQL parameters).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  completionNotSavedBody,
  sanitizeDbFailure,
} from "../src/lib/lesson-shell-completion.js";

/** postgres.js shape for a NOT NULL violation, wrapped the way drizzle wraps it. */
function notNullViolation(): unknown {
  const pg = Object.assign(new Error("null value in column \"shared\" violates not-null constraint"), {
    name: "PostgresError",
    code: "23502",
    table_name: "learner_milestones",
    column_name: "shared",
    // The driver also carries the offending row; nothing here may travel.
    detail: "Failing row contains (…, Ada, …).",
  });
  return Object.assign(new Error("Failed query: insert into \"learner_milestones\" … params: Ada"), {
    name: "DrizzleQueryError",
    cause: pg,
  });
}

test("sanitizeDbFailure names the relation and the column of a NOT NULL violation", () => {
  const d = sanitizeDbFailure(notNullViolation());
  assert.deepEqual(d, {
    sqlstate: "23502",
    sqlstateClass: "23",
    relation: "learner_milestones",
    column: "shared",
    constraint: null,
    driverCode: null,
    errorName: "PostgresError",
  });
});

test("sanitizeDbFailure refuses anything that is not a bare SQL identifier", () => {
  const d = sanitizeDbFailure(
    Object.assign(new Error("x"), {
      code: "23502",
      table_name: "learner_milestones; drop table learners",
      column_name: "Ada Lovelace",
    }),
  );
  assert.equal(d.relation, null);
  assert.equal(d.column, null);
  assert.equal(d.sqlstate, "23502");
});

test("the completion body names the refused column, no table, and never a value or a message", () => {
  const body = completionNotSavedBody({
    sessionId: "11111111-1111-4111-8111-111111111111",
    correlationId: "corr-1",
    diagnostic: sanitizeDbFailure(notNullViolation()),
    stage: "engagement",
  });
  assert.deepEqual(body, {
    error: "completion_not_saved",
    retryable: false,
    failureClass: "integrity",
    stage: "engagement",
    sessionId: "11111111-1111-4111-8111-111111111111",
    correlationId: "corr-1",
    sqlstate: "23502",
    column: "shared",
    constraint: null,
  });
  const wire = JSON.stringify(body);
  assert.ok(!wire.includes("learner_milestones"), "no relation on the wire");
  assert.ok(!wire.includes("Ada"), "no parameter value on the wire");
  assert.ok(!wire.includes("Failed query"), "no driver message on the wire");
});

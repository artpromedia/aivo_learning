/**
 * Clerk schema readiness gate (lib/clerk/schema-readiness.ts) against stub
 * databases — no DATABASE_URL needed; runs everywhere.
 *
 * verifyClerkSchema issues ONE round-trip SELECT whose columns are named
 * t_<table> / c_<table>_<column>; these stubs answer that row directly and
 * exercise the report shapes, the driver row-shape tolerance, and the gate's
 * cache + throw handling.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  verifyClerkSchema,
  clerkSchemaGate,
  _resetClerkSchemaGateCache,
  REQUIRED_CLERK_SCHEMA,
} from "../src/lib/clerk/schema-readiness.js";

/** The one row verifyClerkSchema's probe SELECT yields when everything exists. */
function fullRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const req of REQUIRED_CLERK_SCHEMA) {
    // The verifier probes EVERY referenced table (a column requirement
    // implies its table, e.g. tenants) plus each required column.
    row[`t_${req.table}`] = true;
    if (req.kind === "column") row[`c_${req.table}_${req.column}`] = true;
  }
  return { ...row, ...over };
}

/** db stub whose execute() returns a fixed result (array or {rows} shape). */
function stubDb(result: unknown) {
  const calls = { executes: 0 };
  return {
    calls,
    db: {
      execute: async (_q: unknown) => {
        calls.executes += 1;
        if (result instanceof Error) throw result;
        return result;
      },
    },
  };
}

function pgError(code: string): Error & { code: string } {
  return Object.assign(new Error(`stub pg error ${code}`), { code });
}

test("all required objects present → ok with nothing missing", async () => {
  const { db } = stubDb([fullRow()]);
  assert.deepEqual(await verifyClerkSchema(db), { ok: true, missing: [] });
});

test("missing identity_links table is reported ONCE — its columns are not double-reported", async () => {
  const { db } = stubDb([
    fullRow({
      t_identity_links: false,
      // The driver reports the column probes false too (the table is gone);
      // the report must still name only the table.
      c_identity_links_issuer: false,
      c_identity_links_status: false,
      c_identity_links_migration_source: false,
    }),
  ]);
  assert.deepEqual(await verifyClerkSchema(db), { ok: false, missing: ["identity_links"] });
});

test('missing tenants.auth_provider column is reported as "tenants.auth_provider"', async () => {
  const { db } = stubDb([fullRow({ c_tenants_auth_provider: false })]);
  assert.deepEqual(await verifyClerkSchema(db), {
    ok: false,
    missing: ["tenants.auth_provider"],
  });
});

test("row-shape tolerance: node-pg {rows} wrapper and 't' string booleans both count", async () => {
  // postgres-js hands back the row array directly; node-pg wraps it as
  // {rows} and can render booleans as "t". Same report either way.
  const asStrings = Object.fromEntries(
    Object.entries(fullRow()).map(([k, v]) => [k, v === true ? "t" : v]),
  );
  const { db } = stubDb({ rows: [asStrings] });
  assert.deepEqual(await verifyClerkSchema(db), { ok: true, missing: [] });

  const { db: missingOne } = stubDb({ rows: [fullRow({ t_clerk_webhook_events: "f" })] });
  assert.deepEqual(await verifyClerkSchema(missingOne), {
    ok: false,
    missing: ["clerk_webhook_events"],
  });
});

test("gate: a db throw is not-ok with schema_check_failed:<code>, never an exception", async () => {
  _resetClerkSchemaGateCache();
  const { db } = stubDb(pgError("57P03"));
  assert.deepEqual(await clerkSchemaGate(db, 0), {
    ok: false,
    missing: ["schema_check_failed:57P03"],
  });
  // A throw without a code still names the class.
  _resetClerkSchemaGateCache();
  const { db: bare } = stubDb(new Error("socket hang up"));
  assert.deepEqual(await clerkSchemaGate(bare, 0), {
    ok: false,
    missing: ["schema_check_failed:error"],
  });
});

test("gate cache: failing reports recheck after 15s, passing after 5min; the reset hook clears both", async () => {
  _resetClerkSchemaGateCache();
  const failing = stubDb(pgError("57P03"));
  const passing = stubDb([fullRow()]);

  // Failure cached: within the 15s fail TTL a now-healthy db is not consulted.
  assert.equal((await clerkSchemaGate(failing.db, 0)).ok, false);
  assert.equal((await clerkSchemaGate(passing.db, 14_999)).ok, false, "still the cached failure");
  assert.equal(passing.calls.executes, 0, "cached failure never touched the db");
  // Fail TTL elapsed → recheck against the healthy db.
  assert.equal((await clerkSchemaGate(passing.db, 15_000)).ok, true);
  assert.equal(passing.calls.executes, 1);

  // Success cached: within the 5min ok TTL a now-broken db is not consulted.
  assert.equal((await clerkSchemaGate(failing.db, 15_000 + 5 * 60_000 - 1)).ok, true);
  assert.equal(failing.calls.executes, 1, "only the very first call reached the failing db");
  // Ok TTL elapsed → recheck sees the breakage.
  assert.equal((await clerkSchemaGate(failing.db, 15_000 + 5 * 60_000)).ok, false);

  // The test hook drops the cache entirely.
  _resetClerkSchemaGateCache();
  assert.equal((await clerkSchemaGate(passing.db, 15_000 + 5 * 60_000)).ok, true);
  assert.equal(passing.calls.executes, 2, "reset forced a fresh verify");
});

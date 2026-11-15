/**
 * X22 — the online verifier (`GET /api/admin-svc/audit-log/verify`) checks
 * `audit_events` against every writer key set packages/db records, not one
 * 8-key list.
 *
 * `audit_events` writers hash `Object.keys(row)` of their own literal, and
 * those literals use 9, 8, 7, 6 and 5 keys. The old single 8-key list
 * recomputed every row with the 8 keys (NULLs included), so genuine rows from
 * the 9-, 6- and 5-key writers came back `brokenAtSeq`. No DATABASE_URL: the
 * chain walk is driven over a fake db that answers verifyChain's reads in
 * order; the profile set and the matcher are the real ones.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAuditHash } from "@aivo/security";
import { AUDIT_CHAIN_PROFILES } from "@aivo/db";
import { AUDIT_CHAINS, verifyChain, type ChainSpec } from "../src/routes/audit-verify.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const COLUMNS = ["tenantId", "userId", "onBehalfOfId", "eventType", "resourceType", "resourceId", "details", "ipAddress", "userAgent"];

/** Writer literals hashed as appendAudit hashes them, read back as Postgres stores them. */
function chain(literals: Array<Record<string, unknown>>) {
  let prev = "";
  return literals.map((literal, i) => {
    const hash = computeAuditHash(prev, { ...literal });
    const stored: Record<string, unknown> = {};
    for (const c of COLUMNS) stored[c] = literal[c] === undefined ? (c === "details" ? {} : null) : literal[c];
    const row = { seq: i + 1, prevHash: prev, hash, ...stored };
    prev = hash;
    return row;
  });
}

const base = { tenantId: TENANT, userId: USER, eventType: "e", resourceType: "user", resourceId: USER };
const LITERALS = [
  { ...base, details: { a: 1 }, ipAddress: "203.0.113.7", userAgent: "UA" }, // 8 keys
  { ...base, onBehalfOfId: null, details: {}, ipAddress: "203.0.113.7", userAgent: "UA" }, // 9 keys
  { ...base, details: { b: 2 } }, // 6 keys
  { userId: USER, eventType: "e", resourceType: "policy", resourceId: "p", details: {} }, // 5 keys, no tenantId
  { ...base }, // 5 keys, no details
];

/** Answers verifyChain's reads in the order it makes them: count, chain start, max seq, anchor, batches. */
function fakeDb(rows: any[]) {
  let selects = 0;
  const answer = () => {
    selects += 1;
    if (selects === 1) return rows.slice(0, 1).map((r) => ({ seq: r.seq })); // chain start
    if (selects === 2) return rows.slice(-1).map((r) => ({ seq: r.seq })); // max seq
    if (selects === 3) return []; // no anchor: the range starts at the head
    if (selects === 4) return rows; // the one batch
    return [];
  };
  const builder: any = { from: () => builder, where: () => builder, orderBy: () => builder, limit: async () => answer() };
  return {
    execute: async () => [{ n: rows.length }],
    select: () => builder,
  };
}

const auditEventsSpec = AUDIT_CHAINS.find((c) => c.table === "audit_events")!;

test("the real chains take their profiles from AUDIT_CHAIN_PROFILES", () => {
  for (const spec of AUDIT_CHAINS) {
    assert.equal(spec.payloadProfiles, AUDIT_CHAIN_PROFILES[spec.table], spec.table);
    assert.ok(spec.payloadProfiles && spec.payloadProfiles.length > 0, spec.table);
  }
  assert.ok(AUDIT_CHAIN_PROFILES.audit_events.length >= 7);
});

test("genuine 9-, 8-, 6- and 5-key audit_events rows verify intact", async () => {
  const rows = chain(LITERALS);
  const result = await verifyChain(fakeDb(rows), auditEventsSpec, {}, { batchSize: 1_000 });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.brokenAtSeq, null);
  assert.equal(result.checkedRows, LITERALS.length);
});

test("the old single 8-key list reported the first non-8-key row as broken", async () => {
  const rows = chain(LITERALS);
  const OLD: ChainSpec = {
    table: "audit_events",
    drizzleTable: auditEventsSpec.drizzleTable,
    payloadKeys: ["tenantId", "userId", "eventType", "resourceType", "resourceId", "details", "ipAddress", "userAgent"],
  };
  // Through the new matcher the 8-key list still fails the 9-key row (its hash commits to onBehalfOfId: null).
  const result = await verifyChain(fakeDb(rows), OLD, {}, { batchSize: 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.brokenAtSeq, 2);
});

test("a tampered audit_events row is still reported at its seq", async () => {
  const rows = chain(LITERALS);
  rows[2].details = { b: 3 };
  const result = await verifyChain(fakeDb(rows), auditEventsSpec, {}, { batchSize: 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.brokenAtSeq, 3);
  assert.equal(result.lastVerifiedSeq, 2);
});

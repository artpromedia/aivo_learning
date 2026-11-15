// =============================================================================
// verify-audit-chain.test.mjs
// -----------------------------------------------------------------------------
// infra/backup/verify-audit-chain.mjs on its own (Node builtins only): the
// content + linkage verifier the restore drill runs over a restored
// `audit_events` (PR #443 review discussion_r4570222292 — a linkage-only check
// passes a row whose content was altered while hash/prev_hash were left alone).
//
// Covered:
//   - the mirrored event hash agrees with a separately written statement of
//     the canonical algorithm (and, when the workspace is built, with
//     @aivo/security's own computeAuditHash)
//   - intact chains pass: every writer key set on main, pre-chain rows, lawful
//     seq gaps from rolled-back inserts, a uuid the writer spelled in upper
//     case (the table holds PostgreSQL's lower-case form)
//   - every corruption class fails with the right check: content altered
//     (each hashed column; value→value, value→NULL, NULL→value), hash altered,
//     hash removed, relinked, removed row (middle and head), unhashed row
//     inside the chain, duplicate chain position
//   - fail-closed refusals: truncated stream, out-of-order stream, malformed
//     input, a table whose rows were all stripped of their hashes, missing
//     --expect-rows
//   - shape: only the platform services' audit_events is understood; the web
//     BFF's per-tenant shape, a half schema, a drifted column are refused
//   - redaction: no row content, tenant/user id, address, user agent or hash
//     value in stdout/stderr — on failures and on malformed input alike
//   - the image wiring that makes the drill able to run it at all
//
// Chains built by the REAL appendAudit against real PostgreSQL:
// packages/db/src/__tests__/restore-audit-chain-verifier.db.test.ts.
//
// Run: node --test scripts/ci/__tests__/verify-audit-chain.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash as createHashForTest, randomUUID } from "node:crypto";

import { ChainBuilder, WRITER_SHAPES, CANONICAL_SHAPE_LINES, WEB_BFF_SHAPE_LINES, cloneRows, eventHash, ndjson, representativeChain } from "./audit-chain-fixture.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const VERIFIER = join(ROOT, "infra", "backup", "verify-audit-chain.mjs");
const verifier = await import(pathToFileURL(VERIFIER).href);

function cli(args, input = "") {
  const r = spawnSync(process.execPath, [VERIFIER, ...args], { encoding: "utf8", input });
  let summary = null;
  try {
    summary = JSON.parse(r.stdout);
  } catch {
    /* not every sub-command prints JSON */
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, summary };
}

const verify = (rows, extra = []) => cli(["verify", "--expect-rows", String(rows.length), ...extra], ndjson(rows));

/** Index of the n-th hashed row. */
const hashedIndex = (rows, n) => rows.map((r, i) => (r.hash ? i : -1)).filter((i) => i >= 0)[n];

test("the mirrored event hash is the canonical one (separate statement; @aivo/security when built)", async (t) => {
  const payloads = [
    {},
    { eventType: "a" },
    { z: 1, a: { y: [3, { b: null, a: undefined }], x: "é\n\"q\"" }, m: null },
    { details: { 10: "ten", 9: "nine", big: 1e21, small: 1e-7, neg: -0, f: 0.1 }, tenantId: null },
    { details: [], userAgent: "", ipAddress: "::1" },
    WRITER_SHAPES.eightKey({ eventType: "x", details: { nested: { deep: [1, [2, [3]]] } } }),
  ];
  for (const prev of ["", "ab".repeat(32)]) {
    for (const p of payloads) {
      assert.equal(verifier.computeAuditHash(prev, p), eventHash(prev, p), JSON.stringify(p));
    }
  }
  assert.equal(verifier.computeAuditHash(null, { a: 1 }), verifier.computeAuditHash("", { a: 1 }), "a NULL prev_hash hashes as the genesis ''");
  assert.equal(verifier.canonicalize({ b: 1, a: [{ d: 1, c: undefined }] }), '{"a":[{"d":1}],"b":1}');

  // The canonical implementation itself, when this checkout has it built.
  const built = join(ROOT, "packages", "security", "dist", "audit-chain.js");
  if (!existsSync(built)) {
    t.diagnostic("packages/security is not built here — parity with @aivo/security is proven by packages/db's restore-audit-chain-verifier.db.test.ts");
    return;
  }
  const canonical = await import(pathToFileURL(built).href);
  for (const p of payloads) {
    assert.equal(verifier.canonicalize(p), canonical.canonicalize(p));
    assert.equal(verifier.computeAuditHash("cd".repeat(32), p), canonical.computeAuditHash("cd".repeat(32), p));
  }
});

test("self-test (run at image build) passes: known-answer vectors + tamper detection", () => {
  const r = cli(["self-test"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /self-test ok/);
});

test("an intact chain passes: every writer key set, pre-chain rows, lawful seq gaps", () => {
  const { builder } = representativeChain();
  const r = verify(builder.rows);
  assert.equal(r.status, 0, r.stderr);
  const s = r.summary;
  assert.equal(s.ok, true);
  assert.equal(s.rows, 10);
  assert.equal(s.hashedRows, 8);
  assert.equal(s.preChainUnhashedRows, 2);
  assert.equal(s.seqGaps, 2, "two rolled-back stretches (seq 5, and seq 9–10)");
  assert.equal(s.failures.total, 0);
  assert.equal(s.firstFailure, null);
  assert.equal(s.firstSeq, "1");
  assert.equal(s.lastSeq, "13");
  // Every row was matched by a key set DERIVED from the row. The writer's
  // exact set cannot always be told apart from one that stores the same row
  // (an omitted key and an explicit NULL), so only the total is asserted.
  assert.equal(Object.values(s.keySets).reduce((a, b) => a + b, 0), 8);
  for (const name of Object.keys(s.keySets)) assert.match(name, /^(tenantId|userId|onBehalfOfId|eventType|resourceType|resourceId|details|ipAddress|userAgent)(,|$)/);
  assert.match(r.stderr, /OK 10 row\(s\): 8 hashed row\(s\) recomputed and linked, 2 pre-chain row\(s\) without a hash, 2 lawful seq gap\(s\)/);
});

test("a single fixed key profile would reject genuine rows; the derived key set accepts each writer shape", () => {
  // The 8-key profile services/admin-svc's online verifier uses.
  const EIGHT = ["tenantId", "userId", "eventType", "resourceType", "resourceId", "details", "ipAddress", "userAgent"];
  const camel = { tenantId: "tenant_id", userId: "user_id", eventType: "event_type", resourceType: "resource_type", resourceId: "resource_id", details: "details", ipAddress: "ip_address", userAgent: "user_agent" };
  const fixedProfileMatches = (row) => eventHash(row.prev_hash, Object.fromEntries(EIGHT.map((k) => [k, row[camel[k]]]))) === row.hash;
  for (const [shape, make] of Object.entries(WRITER_SHAPES)) {
    const b = new ChainBuilder();
    b.append(make({ tenantId: randomUUID(), userId: randomUUID(), eventType: `shape.${shape}`, resourceType: "thing", resourceId: "1" }));
    const row = b.rows[0];
    assert.equal(verify(b.rows).status, 0, `${shape} must verify`);
    if (shape !== "eightKey") assert.equal(fixedProfileMatches(row), false, `${shape}: the fixed 8-key profile mis-reports this genuine row`);
  }
});

test("a uuid the writer spelled in upper case verifies (PostgreSQL stores it lower-case) — and that row is still tamper-evident", () => {
  // appendAudit hashes the value it was GIVEN; a uuid column stores the
  // canonical lower-case form. Rebuild exactly that: hash over the upper-case
  // spelling, table content in lower case.
  // (fixed synthetic uuids: each has hex letters, so its two spellings differ)
  const tenant = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const user = "1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e";
  const admin = "2c3d4e5f-6a7b-4c8d-ae9f-1a2b3c4d5e6f";
  const b = new ChainBuilder();
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenant, userId: user, eventType: "auth.login" }));
  b.append(WRITER_SHAPES.nineKey({ tenantId: tenant.toUpperCase(), userId: user, onBehalfOfId: admin.toUpperCase(), eventType: "tenant.viewed", resourceType: "tenant", resourceId: tenant.toUpperCase() }));
  b.append(WRITER_SHAPES.sixKey({ tenantId: tenant, userId: user.toUpperCase(), eventType: "integration.connected", details: { provider: "synthetic" } }));
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenant, userId: user, eventType: "auth.logout" }));
  for (const row of b.rows) for (const c of ["tenant_id", "user_id", "on_behalf_of_id"]) if (row[c]) row[c] = row[c].toLowerCase();

  let r = verify(b.rows);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.summary.upperCaseUuidRows, 2);
  assert.equal(r.summary.failures.total, 0);
  assert.match(r.stderr, /OK 4 row\(s\): 4 hashed row\(s\) recomputed and linked, 0 pre-chain row\(s\) without a hash, 0 lawful seq gap\(s\), 2 row\(s\) whose writer spelled a uuid in upper case/);
  // a varchar column keeps the spelling it was given: nothing is folded there
  assert.equal(b.rows[1].resource_id, tenant.toUpperCase());

  // The spelling rule accepts nothing a changed row could use.
  const cases = [
    ["tenant_id replaced on an upper-case-spelled row", 1, (row) => (row.tenant_id = randomUUID())],
    ["on_behalf_of_id removed from an upper-case-spelled row", 1, (row) => (row.on_behalf_of_id = null)],
    ["user_id replaced on an upper-case-spelled row", 2, (row) => (row.user_id = randomUUID())],
    ["event_type changed on an upper-case-spelled row", 1, (row) => (row.event_type = "tenant.deleted")],
    ["resource_id case-folded (a varchar column is hashed as stored)", 1, (row) => (row.resource_id = row.resource_id.toLowerCase())],
  ];
  for (const [label, index, tamper] of cases) {
    const rows = cloneRows(b.rows);
    tamper(rows[index]);
    r = verify(rows);
    assert.equal(r.status, 1, `${label}: must fail\n${r.stderr}`);
    assert.deepEqual(r.summary.firstFailure, { seq: rows[index].seq, id: rows[index].id, check: "content-hash" }, label);
  }

  // Stated limit: only the all-upper-case spelling is modelled. A writer that
  // hashed any other non-canonical spelling (mixed case here) is reported.
  const mixed = new ChainBuilder();
  const odd = `${tenant.slice(0, 18).toUpperCase()}${tenant.slice(18)}`;
  assert.notEqual(odd, tenant);
  assert.notEqual(odd, tenant.toUpperCase());
  mixed.append(WRITER_SHAPES.eightKey({ tenantId: odd, userId: user, eventType: "auth.login" }));
  mixed.rows[0].tenant_id = tenant;
  r = verify(mixed.rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["content-hash"], 1);

  // …and an intact chain in the canonical spelling never takes the fallback.
  r = verify(representativeChain().builder.rows);
  assert.equal(r.summary.upperCaseUuidRows, 0);
});

test("content altered with hash and prev_hash untouched fails as content-hash (the #443 review case) — every hashed column", () => {
  const { builder } = representativeChain();
  const base = builder.rows;
  const full = hashedIndex(base, 0); // the 8-key row with every column set
  const sparse = hashedIndex(base, 1); // tenant/resource/ip/ua NULL, details {}
  const sixKey = base.findIndex((r) => r.event_type === "integration.connected"); // writer omitted ipAddress / userAgent
  const noDetails = base.findIndex((r) => r.event_type === "auth.token_refreshed"); // writer omitted details: `{}` is the column default
  const cases = [
    ["event_type changed", full, (r) => (r.event_type = "auth.login_failed")],
    ["tenant_id changed", full, (r) => (r.tenant_id = randomUUID())],
    ["user_id changed", full, (r) => (r.user_id = randomUUID())],
    ["resource_type changed", full, (r) => (r.resource_type = "account")],
    ["resource_id changed", full, (r) => (r.resource_id = "s-2")],
    ["ip_address changed", full, (r) => (r.ip_address = "198.51.100.9")],
    ["user_agent changed", full, (r) => (r.user_agent = "other-agent/2.0")],
    ["details: nested value changed", full, (r) => (r.details.nested.z[0] = 4)],
    ["details: key added", full, (r) => (r.details.added = true)],
    ["details: key removed", full, (r) => delete r.details.method],
    ["details emptied to {}", full, (r) => (r.details = {})],
    ["details set to NULL", full, (r) => (r.details = null)],
    ["a value blanked to NULL", full, (r) => (r.ip_address = null)],
    ["a NULL column filled in", sparse, (r) => (r.tenant_id = randomUUID())],
    ["on_behalf_of_id injected", sparse, (r) => (r.on_behalf_of_id = randomUUID())],
    ["details filled in on a row that had {}", sparse, (r) => (r.details = { injected: 1 })],
    ["details {} replaced by NULL", sparse, (r) => (r.details = null)],
    // columns the writer never passed are not free to change either: a value
    // that an omitted key could not have stored must have been hashed
    ["ip_address filled in where the writer omitted it", sixKey, (r) => (r.ip_address = "198.51.100.9")],
    ["user_agent filled in where the writer omitted it", sixKey, (r) => (r.user_agent = "injected-agent")],
    ["details filled in where the writer omitted it", noDetails, (r) => (r.details = { injected: 1 })],
    ["details NULLed where the writer omitted it", noDetails, (r) => (r.details = null)],
    ["details replaced by an empty array where the writer omitted it", noDetails, (r) => (r.details = [])],
  ];
  for (const [label, index, tamper] of cases) {
    const rows = cloneRows(base);
    tamper(rows[index]);
    const r = verify(rows);
    assert.equal(r.status, 1, `${label}: must fail\n${r.stderr}`);
    assert.equal(r.summary.failures.total, 1, label);
    assert.equal(r.summary.failures["content-hash"], 1, label);
    assert.deepEqual(r.summary.firstFailure, { seq: rows[index].seq, id: rows[index].id, check: "content-hash" }, label);
    assert.match(r.stderr, new RegExp(`FAIL check=content-hash seq=${rows[index].seq} id=${rows[index].id}`), label);
  }
});

test("hash altered, hash removed, relinked and removed rows each fail with the check that names them", () => {
  const { builder } = representativeChain();
  const base = builder.rows;
  const h = (n) => hashedIndex(base, n);

  // hash altered: the row no longer hashes to it AND its successor no longer links to it
  let rows = cloneRows(base);
  rows[h(2)].hash = "f".repeat(64);
  let r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["content-hash"], 1);
  assert.equal(r.summary.failures["prev-hash-link"], 1);
  assert.equal(r.summary.failures.rows, 2);

  // hash removed but prev_hash left behind
  rows = cloneRows(base);
  rows[h(2)].hash = null;
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["malformed-hash"], 1);

  // hash and prev_hash both stripped from a row inside the chain
  rows = cloneRows(base);
  rows[h(2)].hash = null;
  rows[h(2)].prev_hash = null;
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["unhashed-after-chain-start"], 1);
  assert.equal(r.summary.firstFailure.check, "unhashed-after-chain-start");

  // not a sha256 digest
  rows = cloneRows(base);
  rows[h(1)].hash = "GENESIS";
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["malformed-hash"], 1);

  // removed row (middle): the successor's prev_hash points at a row that is gone
  rows = cloneRows(base);
  const removed = rows.splice(h(3), 1)[0];
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.deepEqual(r.summary.failures, { total: 1, rows: 1, "content-hash": 0, "prev-hash-link": 1, "chain-head": 0, "unhashed-after-chain-start": 0, "malformed-hash": 0, "duplicate-seq": 0 });
  assert.ok(!r.stdout.includes(removed.id) && !r.stderr.includes(removed.id));

  // removed row, then RELINKED to hide it: the successor's prev_hash is
  // rewritten to the surviving predecessor — the link now holds, the content
  // hash (which covers prev_hash) does not
  rows = cloneRows(base);
  rows.splice(h(3), 1);
  rows[h(3)].prev_hash = rows[h(2)].hash;
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["prev-hash-link"], 0);
  assert.equal(r.summary.failures["content-hash"], 1);

  // removed head: the first hashed row no longer starts from the genesis
  rows = cloneRows(base);
  rows.splice(h(0), 1);
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["chain-head"], 1);

  // two rows swapped in chain order
  rows = cloneRows(base);
  [rows[h(4)].seq, rows[h(5)].seq] = [rows[h(5)].seq, rows[h(4)].seq];
  rows.sort((a, b) => Number(a.seq) - Number(b.seq));
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.ok(r.summary.failures["prev-hash-link"] >= 2);

  // two rows claiming one chain position
  rows = cloneRows(base);
  rows[h(5)].seq = rows[h(4)].seq;
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["duplicate-seq"], 1);

  // a row re-hashed consistently with its new content, successor NOT relinked
  rows = cloneRows(base);
  rows[h(2)].event_type = "forged.event";
  rows[h(2)].hash = eventHash(rows[h(2)].prev_hash, WRITER_SHAPES.nineKey({ tenantId: rows[h(2)].tenant_id, userId: rows[h(2)].user_id, onBehalfOfId: rows[h(2)].on_behalf_of_id, eventType: "forged.event", resourceType: rows[h(2)].resource_type, resourceId: rows[h(2)].resource_id, details: rows[h(2)].details }));
  r = verify(rows);
  assert.equal(r.status, 1);
  assert.equal(r.summary.failures["content-hash"], 0, "the forged row is self-consistent");
  assert.equal(r.summary.failures["prev-hash-link"], 1, "…but its successor still points at the genuine hash");
});

test("stated limits of an unanchored chain: a truncated TAIL verifies (the drill's row-count baseline and sentinels cover it, not the chain)", () => {
  const { builder } = representativeChain();
  const rows = cloneRows(builder.rows).slice(0, -2);
  assert.equal(verify(rows).status, 0);
});

test("fail closed (exit 2, never a pass): truncated / out-of-order / malformed streams, all hashes stripped, no --expect-rows", () => {
  const { builder } = representativeChain();
  const base = builder.rows;

  // psql died half-way: fewer rows than the table holds
  let r = cli(["verify", "--expect-rows", String(base.length)], ndjson(base.slice(0, 6)));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /CANNOT VERIFY: row stream carried 6 row\(s\) but the table holds 10/);
  assert.equal(r.summary.ok, false);
  assert.match(r.summary.cannotVerify, /truncated or changed/);

  // more rows than counted
  r = cli(["verify", "--expect-rows", "3"], ndjson(base));
  assert.equal(r.status, 2);

  // not ordered by (seq, id): not the export query's output
  r = verify([...cloneRows(base)].reverse());
  assert.equal(r.status, 2);
  assert.match(r.stderr, /out of \(seq, id\) order/);

  // every hash and prev_hash stripped: would otherwise look like 10 pre-chain rows
  const stripped = cloneRows(base).map((row) => ({ ...row, hash: null, prev_hash: null }));
  r = verify(stripped);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /none of its 10 row\(s\) carries a hash — nothing could be verified/);

  // an empty table has nothing to verify and is not a failure of this check
  r = cli(["verify", "--expect-rows", "0"], "");
  assert.equal(r.status, 0);
  assert.equal(r.summary.rows, 0);

  r = cli(["verify"], ndjson(base));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--expect-rows is required/);
  r = cli(["verify", "--expect-rows", "ten"], ndjson(base));
  assert.equal(r.status, 2);
  r = cli(["verify", "--expect-rows", "10", "--skip-content"], ndjson(base));
  assert.equal(r.status, 2, "there is no switch that weakens the check");
  r = cli([]);
  assert.equal(r.status, 2);
  r = cli(["no-such-command"]);
  assert.equal(r.status, 2);
});

test("redaction: nothing but counts, seq, row ids, check names and key names leaves the verifier — failures and malformed input alike", () => {
  const SECRET = "SENTINEL-PAYLOAD-MUST-NEVER-BE-PRINTED";
  const tenant = randomUUID();
  const user = randomUUID();
  const b = new ChainBuilder();
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenant, userId: user, eventType: "auth.login", resourceType: "session", resourceId: `res-${SECRET}`, details: { note: SECRET, email: `${SECRET}@example.test` }, ipAddress: "203.0.113.77", userAgent: `agent-${SECRET}` }));
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenant, userId: user, eventType: "auth.logout", details: { note: SECRET } }));
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenant, userId: user, eventType: "auth.login", details: { note: SECRET } }));
  const leaks = (text, rows) => {
    for (const needle of [SECRET, tenant, user, "203.0.113.77", ...rows.flatMap((row) => [row.hash, row.prev_hash]).filter(Boolean)]) {
      assert.ok(!text.includes(needle), `leaked ${needle.slice(0, 12)}…`);
    }
  };

  // intact
  let r = verify(b.rows);
  assert.equal(r.status, 0);
  leaks(r.stdout + r.stderr, b.rows);

  // tampered content + broken link
  const rows = cloneRows(b.rows);
  rows[0].details.note = `${SECRET}-altered`;
  rows[2].prev_hash = "0".repeat(64);
  r = verify(rows);
  assert.equal(r.status, 1);
  leaks(r.stdout + r.stderr, rows);
  assert.match(r.stderr, new RegExp(`FAIL check=content-hash seq=1 id=${rows[0].id}`));
  assert.match(r.stderr, /FAILED 3 check\(s\) on 2 row\(s\) \(content-hash=2, prev-hash-link=1\)/);

  // an id that is not a uuid is never echoed
  const odd = cloneRows(b.rows);
  odd[1].id = `id-${SECRET}`;
  odd[1].event_type = "changed";
  r = verify(odd);
  assert.equal(r.status, 1);
  leaks(r.stdout + r.stderr, odd);
  assert.match(r.stderr, /seq=2 id=<not-a-uuid>/);
  assert.equal(r.summary.firstFailure.id, null);

  // malformed input: the offending line is described by position only
  for (const input of [`{"note":"${SECRET}"\n`, `${JSON.stringify({ seq: "1", secret: SECRET })}\n`, `["${SECRET}"]\n`, `"${SECRET}"\n`, `${JSON.stringify({ ...b.rows[0], seq: SECRET })}\n`, `${JSON.stringify({ ...b.rows[0], tenant_id: { leak: SECRET } })}\n`]) {
    r = cli(["verify", "--expect-rows", "1"], input);
    assert.equal(r.status, 2, input.slice(0, 20));
    leaks(r.stdout + r.stderr, []);
  }
  // an unreadable shape is described without echoing it
  r = cli(["check-shape"], `${SECRET}\n`);
  assert.equal(r.status, 3);
  assert.ok(!r.stderr.includes(SECRET) && !r.stdout.includes(SECRET));
  r = cli(["check-shape"], `id:uuid\n${SECRET}-column:${SECRET} TYPE\n`);
  assert.equal(r.status, 3);
  assert.ok(!r.stderr.includes(SECRET) && !r.stdout.includes(SECRET));
});

test("a heavily corrupted table stops recomputing at the failure cap but still fails and still counts every row", () => {
  const b = new ChainBuilder();
  for (let i = 0; i < 40; i += 1) b.append(WRITER_SHAPES.eightKey({ eventType: `e.${i}`, details: { i } }));
  const rows = cloneRows(b.rows).map((row) => ({ ...row, event_type: "rewritten" }));
  const r = verify(rows, ["--max-failures", "5"]);
  assert.equal(r.status, 1);
  assert.equal(r.summary.truncated, true);
  assert.equal(r.summary.failures.total, 5);
  assert.equal(r.summary.rows, 40, "the row-count guard still saw the whole stream");
  assert.match(r.stderr, /stopped recomputing after 5 failures/);
});

test("shape: only the platform services' audit_events is understood — the web BFF chain, a half schema and drift are refused", () => {
  let r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.join("\n")}\n`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "hash-chain");

  // created_at is neither hashed nor read: either timestamp flavour is the same shape
  r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.map((l) => (l.startsWith("created_at:") ? "created_at:timestamp with time zone" : l)).join("\n")}\n`);
  assert.equal(r.status, 0, r.stderr);

  // apps/web: per-tenant chain, integer seq, 'GENESIS' seed, a different hash
  r = cli(["check-shape"], `${WEB_BFF_SHAPE_LINES.join("\n")}\n`);
  assert.equal(r.status, 3);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /unsupported audit_events shape: missing column\(s\): user_id, on_behalf_of_id, event_type, resource_type, resource_id, ip_address, user_agent/);
  assert.match(r.stderr, /unexpected column\(s\): action, actor_id, actor_role, ip, occurred_at, outcome, resource, subject_id/);
  assert.match(r.stderr, /seq is integer \(expected bigint\)/);

  // half schema (only one hash column)
  for (const drop of ["hash", "prev_hash"]) {
    r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.filter((l) => !l.startsWith(`${drop}:`)).join("\n")}\n`);
    assert.equal(r.status, 3);
    assert.match(r.stderr, new RegExp(`missing column\\(s\\): ${drop}\\b`));
  }
  // legacy (no hash columns) is not this verifier's shape either: the drill handles it without node
  r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.filter((l) => !/^(prev_hash|hash):/.test(l)).join("\n")}\n`);
  assert.equal(r.status, 3);

  // a column the verifier has never heard of might be hashed by a writer it does not model
  r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.join("\n")}\nactor_role:text\n`);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /unexpected column\(s\): actor_role/);
  // a column whose storage type would change what was hashed
  r = cli(["check-shape"], `${CANONICAL_SHAPE_LINES.map((l) => (l === "details:jsonb" ? "details:text" : l)).join("\n")}\n`);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /details is text \(expected jsonb\)/);
  r = cli(["check-shape"], "");
  assert.equal(r.status, 3);
});

test("the export query is one ordered SELECT over exactly the columns the verifier reads", () => {
  const r = cli(["export-sql"]);
  assert.equal(r.status, 0);
  const sql = r.stdout.trim();
  assert.match(sql, /^SELECT json_build_object\(/, "must start with SELECT so psql FETCH_COUNT streams it");
  assert.match(sql, /FROM audit_events e ORDER BY e\.seq, e\.id;$/, "chain order on the real bigint/uuid columns, not on the text aliases");
  for (const col of ["seq", "id", "tenant_id", "user_id", "on_behalf_of_id", "event_type", "resource_type", "resource_id", "details", "ip_address", "user_agent", "prev_hash", "hash"]) {
    assert.ok(sql.includes(`'${col}', e.${col}`), col);
  }
  assert.ok(!/created_at/.test(sql));
  assert.equal(sql, verifier.EXPORT_SQL);
});

test("image + drill wiring: node and the verifier are baked into the backup image, and the drill cannot be pointed at another verifier", () => {
  const dockerfile = readFileSync(join(ROOT, "docker", "Dockerfile.pgbackrest"), "utf8");
  assert.match(dockerfile, /apk add --no-cache pgbackrest bash curl jq openssl coreutils nodejs /, "the image carries a node runtime");
  assert.match(dockerfile, /^COPY infra\/backup\/verify-restore\.sh infra\/backup\/pgbackrest\.sh infra\/backup\/verify-audit-chain\.mjs \/opt\/aivo\/backup\/$/m);
  assert.match(dockerfile, /node \/opt\/aivo\/backup\/verify-audit-chain\.mjs self-test/, "the build fails unless the verifier works on the image's node");
  assert.ok(!/apk add[^\n]*\bnpm\b/.test(dockerfile), "runtime only — no package manager in the drill image");
  const ignore = readFileSync(join(ROOT, ".dockerignore"), "utf8");
  assert.match(ignore, /^!infra\/backup\/verify-audit-chain\.mjs$/m, "the verifier is in the docker build context");

  const drill = readFileSync(join(ROOT, "infra", "backup", "verify-restore.sh"), "utf8");
  assert.match(drill, /^AUDIT_CHAIN_VERIFIER="\$\(dirname -- "\$SCRIPT_PATH"\)\/verify-audit-chain\.mjs"$/m);
  assert.ok(!/\$\{AUDIT_CHAIN_VERIFIER:-/.test(drill), "the verifier path is not an environment input");
  assert.ok(!/GENESIS/.test(drill), "the web BFF's 'GENESIS' seed is not accepted by the platform-schema drill");
  assert.match(drill, /--expect-rows "\$expected"/, "a truncated export can never verify");
  assert.match(drill, /-v FETCH_COUNT="\$AUDIT_CHAIN_FETCH_COUNT"/, "rows are streamed, not buffered");

  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.ok(pkg.scripts["backup:restore:test"].includes("scripts/ci/__tests__/verify-audit-chain.test.mjs"), "this suite runs in the release gate's restore-drill step");
});

// ── profile aivo_web (P8, owner accepted the recommended default on 2026-11-15) ──
// The web BFF's per-tenant chain, verified from a start point after the X20
// fix. `webHash` is a SEPARATE statement of apps/web/src/server/core/audit.ts
// computeAuditHash (sha256(prev || "\x00" || sorted-key JSON), genesis
// "GENESIS"); the verifier's own self-test pins its mirror to known answers
// computed with the real module.
const webSort = (v) => (Array.isArray(v) ? v.map(webSort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, webSort(v[k])])) : v);
const webHash = (prev, payload) => createHashForTest("sha256").update(prev).update("\x00").update(JSON.stringify(webSort(payload))).digest("hex");
const FROM = "2026-11-20T00:00:00Z";

/** One tenant's chain: rows 1..n from GENESIS (or from `startSeq` with a given anchor prev). */
function webTenantChain(tenant, n, { startSeq = 1, anchorPrev = "GENESIS" } = {}) {
  const rows = [];
  let prev = startSeq === 1 ? "GENESIS" : anchorPrev;
  for (let seq = startSeq; seq < startSeq + n; seq += 1) {
    const payload = { tenantId: tenant, seq, actorId: `actor-${seq}`, actorRole: "PARENT", action: "learner.update", resource: "learner", subjectId: `subject-${seq}`, outcome: seq % 3 ? "OK" : "Blocked", details: { n: seq, nested: { b: [1, "é"], a: null } } };
    const hash = webHash(prev, payload);
    rows.push({ tenant_id: tenant, seq: String(seq), id: randomUUID(), actor_id: payload.actorId, actor_role: payload.actorRole, action: payload.action, resource: payload.resource, subject_id: payload.subjectId, outcome: payload.outcome, details: payload.details, prev_hash: prev, hash });
    prev = hash;
  }
  return rows;
}
const webRows = () => [
  ...webTenantChain("tenant-a", 4),
  // tenant-b's chain started before the start point: its first exported row is an anchor
  ...webTenantChain("tenant-b", 3, { startSeq: 7, anchorPrev: "c".repeat(64) }),
];
const webVerify = (rows, extra = []) => cli(["verify", "--profile", "aivo_web", "--verify-from", FROM, "--expect-rows", String(rows.length), ...extra], ndjson(rows));

test("aivo_web: intact per-tenant chains from the start point verify; a chain that began before it is anchored on its first row", () => {
  const r = webVerify(webRows());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.summary.profile, "aivo_web");
  assert.equal(r.summary.verifyFrom, FROM);
  assert.equal(r.summary.ok, true);
  assert.equal(r.summary.rows, 7);
  assert.equal(r.summary.tenants, 2);
  assert.equal(r.summary.failures.total, 0);
  assert.equal(verifier.verifyWebRows(webRows(), { verifyFrom: FROM }).ok, true);
});

test("aivo_web: every corruption class fails with its check, and nothing identifying is printed", () => {
  const cases = [
    ["content altered", (rows) => { rows[1].action = "learner.delete"; }, "content-hash"],
    ["details altered", (rows) => { rows[2].details = { ...rows[2].details, n: 99 }; }, "content-hash"],
    ["outcome altered", (rows) => { rows[0].outcome = "Blocked"; }, "content-hash"],
    ["hash altered", (rows) => { rows[1].hash = "d".repeat(64); }, "content-hash"],
    ["row removed", (rows) => { rows.splice(1, 1); }, "seq-gap"],
    ["row removed and relinked", (rows) => { rows.splice(1, 1); rows[1].prev_hash = rows[0].hash; }, "seq-gap"],
    ["fork (X20: two rows at one seq)", (rows) => { rows.splice(2, 0, { ...rows[1], id: randomUUID() }); }, "duplicate-seq"],
    ["genesis row with a foreign prev", (rows) => { rows[0].prev_hash = "e".repeat(64); }, "prev-hash-link"],
    ["malformed hash", (rows) => { rows[3].hash = "not-a-hash"; }, "malformed-hash"],
  ];
  for (const [label, mutate, check] of cases) {
    const rows = webRows();
    mutate(rows);
    const r = webVerify(rows);
    assert.equal(r.status, 1, `${label}: ${r.stderr}`);
    assert.ok(r.summary.failures[check] >= 1, `${label} → ${check}: ${JSON.stringify(r.summary.failures)}`);
    for (const secret of ["tenant-a", "tenant-b", "actor-", "subject-", "learner.update"]) {
      assert.ok(!r.stdout.includes(secret) && !r.stderr.includes(secret), `${label}: ${secret} leaked`);
    }
  }
});

test("aivo_web: fails closed without a start point, on a truncated or reordered stream, and on a row that is not the export's", () => {
  let r = cli(["verify", "--profile", "aivo_web", "--expect-rows", "7"], ndjson(webRows()));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /needs --verify-from/);
  for (const bad of ["2026-11-20", "2026-11-20T00:00:00+01:00", "yesterday", "2026-11-20T00:00:00Z' OR '1'='1"]) {
    r = cli(["verify", "--profile", "aivo_web", "--verify-from", bad, "--expect-rows", "7"], ndjson(webRows()));
    assert.equal(r.status, 2, bad);
    assert.match(r.stderr, /RFC3339 UTC instant/);
    r = cli(["export-sql", "--profile", "aivo_web", "--verify-from", bad]);
    assert.equal(r.status, 2, `export-sql ${bad}`);
  }
  const rows = webRows();
  r = cli(["verify", "--profile", "aivo_web", "--verify-from", FROM, "--expect-rows", String(rows.length + 1)], ndjson(rows));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /truncated or changed/);
  const reordered = webRows();
  reordered.push(webTenantChain("tenant-a", 1, { startSeq: 5, anchorPrev: reordered[3].hash })[0]);
  r = webVerify(reordered);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /out of \(tenant, seq, id\) order/);
  const platformRow = representativeChain()[0];
  r = webVerify([platformRow]);
  assert.equal(r.status, 2);
  r = cli(["verify", "--verify-from", FROM, "--expect-rows", "0"], "");
  assert.equal(r.status, 2, "the platform profile takes no start point");
});

test("aivo_web: shape and export query", () => {
  let r = cli(["check-shape", "--profile", "aivo_web"], `${WEB_BFF_SHAPE_LINES.join("\n")}\n`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "hash-chain");
  r = cli(["check-shape", "--profile", "aivo_web"], `${CANONICAL_SHAPE_LINES.join("\n")}\n`);
  assert.equal(r.status, 3, "the platform shape is not the web shape");
  r = cli(["check-shape", "--profile", "aivo_web"], `${WEB_BFF_SHAPE_LINES.map((l) => (l === "seq:integer" ? "seq:bigint" : l)).join("\n")}\n`);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /seq is bigint \(expected integer\)/);
  r = cli(["export-sql", "--profile", "aivo_web", "--verify-from", FROM]);
  assert.equal(r.status, 0, r.stderr);
  const sql = r.stdout.trim();
  // The start point picks each tenant's first seq at or after it; every row
  // from that seq on is read, whatever its created_at (created_at is now() of
  // the appending transaction and is not monotonic in seq).
  assert.ok(sql.startsWith(`WITH start AS (SELECT tenant_id, min(seq) AS first_seq FROM audit_events WHERE created_at >= '${FROM}'::timestamptz GROUP BY tenant_id) SELECT json_build_object(`), "the start point selects a per-tenant first seq");
  assert.ok(sql.includes("FROM audit_events e JOIN start s ON s.tenant_id = e.tenant_id WHERE e.seq >= s.first_seq ORDER BY"), "every row from that seq on");
  assert.ok(!/WHERE e\.created_at/.test(sql), "rows are never filtered by their own created_at");
  assert.match(sql, /ORDER BY e\.tenant_id COLLATE "C", e\.seq, e\.id COLLATE "C";$/);
  assert.ok(!/'ip'/.test(sql), "ip is stored, not hashed, and not read");
  r = cli(["count-sql", "--profile", "aivo_web", "--verify-from", FROM]);
  assert.equal(r.stdout.trim(), `WITH start AS (SELECT tenant_id, min(seq) AS first_seq FROM audit_events WHERE created_at >= '${FROM}'::timestamptz GROUP BY tenant_id) SELECT count(*) AS audit_chain_rows FROM audit_events e JOIN start s ON s.tenant_id = e.tenant_id WHERE e.seq >= s.first_seq;`, "the count uses the export's predicate");
  assert.equal(cli(["count-sql"]).status, 2);
  // The platform profile is unchanged.
  assert.equal(cli(["export-sql"]).stdout.trim(), verifier.EXPORT_SQL);
  assert.equal(cli(["self-test"]).status, 0);
});

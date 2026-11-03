/**
 * Round 2 D1 — bounded audit-chain verification.
 *
 * `GET /api/admin-svc/audit-log/verify` used to load every row of the three
 * audit tables into memory. It now walks each chain in keyset batches over
 * an explicit, echoed seq range (server maximum span), and must report the
 * same verdict as the old full walk.
 *
 * The real audit tables are append-only and shared by every suite, so the
 * chains here live in scratch tables with the district_activity_log shape,
 * wired into the real route through its `chains` option. Each scratch
 * table is dropped afterwards.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const KEYS = [
  "tenantId",
  "action",
  "actorId",
  "actorName",
  "onBehalfOfId",
  "resourceType",
  "resourceId",
  "details",
] as const;
const TENANT = "d1a00000-0000-4000-8000-000000000001";
const ACTOR = "d1a00000-0000-4000-8000-000000000002";

async function scratchTable(db: any, name: string) {
  const { sql } = await import("drizzle-orm");
  const { pgTable, uuid, varchar, jsonb, bigserial } = await import("drizzle-orm/pg-core");
  await db.execute(sql.raw(`DROP TABLE IF EXISTS "${name}"`));
  await db.execute(
    sql.raw(`CREATE TABLE "${name}" (
      seq bigserial NOT NULL,
      tenant_id uuid, action varchar(100), actor_id uuid, actor_name varchar(255),
      on_behalf_of_id uuid, resource_type varchar(50), resource_id varchar(255),
      details jsonb, prev_hash varchar(64), hash varchar(64))`),
  );
  await db.execute(sql.raw(`CREATE INDEX ON "${name}" (seq)`));
  return pgTable(name, {
    seq: bigserial("seq", { mode: "number" }).notNull(),
    tenantId: uuid("tenant_id"),
    action: varchar("action", { length: 100 }),
    actorId: uuid("actor_id"),
    actorName: varchar("actor_name", { length: 255 }),
    onBehalfOfId: uuid("on_behalf_of_id"),
    resourceType: varchar("resource_type", { length: 50 }),
    resourceId: varchar("resource_id", { length: 255 }),
    details: jsonb("details"),
    prevHash: varchar("prev_hash", { length: 64 }),
    hash: varchar("hash", { length: 64 }),
  });
}

type Fault =
  | { kind: "legacy" } // NULL hash, pre-chain row
  | { kind: "payload" } // stored payload differs from what was hashed
  | { kind: "link" } // hash is self-consistent but prevHash skips the previous row
  | null;

/** Insert rows 1..n (seq = index + 1) as a hash chain with optional faults. */
async function seedChain(db: any, table: any, n: number, faults: Record<number, Fault> = {}) {
  const { computeAuditHash } = await import("@aivo/security");
  let prev = "";
  const values: any[] = [];
  for (let seq = 1; seq <= n; seq++) {
    const row: Record<string, any> = {
      tenantId: TENANT,
      action: `d1.verify.${seq}`,
      actorId: ACTOR,
      actorName: "D1 Fixture",
      onBehalfOfId: null,
      resourceType: "fixture",
      resourceId: String(seq),
      details: { seq },
    };
    const fault = faults[seq] ?? null;
    if (fault?.kind === "legacy") {
      values.push({ ...row, prevHash: null, hash: null });
      continue;
    }
    const linkPrev = fault?.kind === "link" ? "f".repeat(64) : prev;
    const payload: Record<string, any> = {};
    for (const k of KEYS) payload[k] = row[k];
    const hash = computeAuditHash(linkPrev, payload);
    const stored = fault?.kind === "payload" ? { ...row, details: { seq, tampered: true } } : row;
    values.push({ ...stored, prevHash: linkPrev, hash });
    prev = hash;
  }
  // Insert in seq order so bigserial assigns 1..n.
  for (const v of values) await db.insert(table).values(v);
}

/** The pre-D1 algorithm, verbatim in behaviour: load everything, walk once. */
async function oldVerify(db: any, name: string, table: any) {
  const { computeAuditHash } = await import("@aivo/security");
  const rows = await db.select().from(table).orderBy(table.seq);
  let prev = "";
  let chainStartSeq: number | null = null;
  let lastVerifiedSeq: number | null = null;
  for (const row of rows as any[]) {
    if (row.hash == null) continue;
    if (chainStartSeq === null) {
      chainStartSeq = Number(row.seq);
      prev = row.prevHash ?? "";
    }
    const payload: Record<string, any> = {};
    for (const k of KEYS) payload[k] = row[k];
    const expected = computeAuditHash(prev, payload);
    if (expected !== row.hash || (lastVerifiedSeq !== null && (row.prevHash ?? "") !== prev)) {
      return { table: name, totalRows: rows.length, chainStartSeq, lastVerifiedSeq, brokenAtSeq: Number(row.seq), ok: false };
    }
    prev = row.hash;
    lastVerifiedSeq = Number(row.seq);
  }
  return { table: name, totalRows: rows.length, chainStartSeq, lastVerifiedSeq, brokenAtSeq: null, ok: true };
}

const LEGACY_FIELDS = ["table", "totalRows", "chainStartSeq", "lastVerifiedSeq", "brokenAtSeq", "ok"] as const;
const legacyView = (c: any) => Object.fromEntries(LEGACY_FIELDS.map((k) => [k, c[k]]));

test("audit verify: 422 on malformed or oversized ranges (no db needed)", async () => {
  const { registerAuditVerifyRoutes } = await import("../src/routes/audit-verify.js");
  const app = Fastify({ logger: false });
  registerAuditVerifyRoutes(app, throwingDb(), { maxSpan: 50 });
  await app.ready();
  try {
    const headers = await bearer({ sub: "d1a00000-0000-4000-8000-0000000000c1", role: "SECURITY" });
    for (const [qs, code] of [
      ["fromSeq=0", "invalid_range"],
      ["fromSeq=-3", "invalid_range"],
      ["toSeq=1.5", "invalid_range"],
      ["fromSeq=abc", "invalid_range"],
      ["fromSeq=10&toSeq=9", "invalid_range"],
      ["fromSeq=1&toSeq=51", "range_too_large"],
      ["table=users", "invalid_table"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: `/api/admin-svc/audit-log/verify?${qs}`, headers });
      assert.equal(res.statusCode, 422, qs);
      assert.equal(res.json().code, code, qs);
      if (code === "range_too_large") {
        assert.equal(res.json().maxSpan, 50);
        capture("d1-audit-verify.422", res);
      }
    }
    // Exactly maxSpan is accepted (reaches the store → 503 on the throwing db).
    const edge = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log/verify?fromSeq=1&toSeq=50", headers });
    assert.equal(edge.statusCode, 503);
  } finally {
    await app.close();
  }
});

test("audit verify: batched walk equals the old full walk, across batch boundaries", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { verifyChain } = await import("../src/routes/audit-verify.js");
  const db = createDb(url!);
  const name = `d1_verify_eq_${Date.now()}`;
  try {
    // Each scenario: 23 rows; batch sizes chosen so faults land on, just
    // before and just after a batch boundary.
    const scenarios: Array<[string, Record<number, Fault>]> = [
      ["intact", {}],
      ["legacy head", { 1: { kind: "legacy" }, 2: { kind: "legacy" } }],
      ["legacy in the middle", { 9: { kind: "legacy" } }],
      ["payload tamper at 6", { 6: { kind: "payload" } }],
      ["payload tamper at 5", { 5: { kind: "payload" } }],
      ["link break at 11", { 11: { kind: "link" } }],
      ["head tampered", { 1: { kind: "payload" } }],
      ["two faults", { 6: { kind: "payload" }, 16: { kind: "link" } }],
    ];
    for (const [label, faults] of scenarios) {
      const table = await scratchTable(db, name);
      await seedChain(db, table, 23, faults);
      const spec = { table: name, drizzleTable: table, payloadKeys: KEYS };
      const expected = await oldVerify(db, name, table);
      for (const batchSize of [1, 2, 5, 7, 23, 100]) {
        const got = await verifyChain(db, spec, {}, { batchSize, maxSpan: 1000 });
        assert.deepEqual(legacyView(got), expected, `${label} @ batch ${batchSize}`);
        assert.ok(got.batches >= 1);
        if (expected.ok) {
          // The default range starts at the chain head and reads every row
          // from there in batches (the final short or empty batch ends it).
          const inRange = 23 - expected.chainStartSeq! + 1;
          assert.equal(got.batches, Math.floor(inRange / batchSize) + 1, `${label}: batch ${batchSize}`);
          assert.deepEqual(got.range, { fromSeq: expected.chainStartSeq, toSeq: expected.chainStartSeq! + 999 });
        }
      }
    }
  } finally {
    await db.execute(sql.raw(`DROP TABLE IF EXISTS "${name}"`));
    await closeDb(db);
  }
});

test("audit verify route: tamper across a batch boundary, explicit and paged ranges", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { registerAuditVerifyRoutes } = await import("../src/routes/audit-verify.js");
  const db = createDb(url!);
  const good = `d1_verify_ok_${Date.now()}`;
  const bad = `d1_verify_bad_${Date.now()}`;
  const app = Fastify({ logger: false });
  try {
    const okTable = await scratchTable(db, good);
    await seedChain(db, okTable, 40);
    const badTable = await scratchTable(db, bad);
    // Row 11 is the first row of the third batch (batch size 5). Its stored
    // payload was changed after hashing.
    await seedChain(db, badTable, 40, { 11: { kind: "payload" } });
    registerAuditVerifyRoutes(app, db, {
      batchSize: 5,
      maxSpan: 30,
      chains: [
        { table: good, drizzleTable: okTable, payloadKeys: KEYS },
        { table: bad, drizzleTable: badTable, payloadKeys: KEYS },
      ],
    });
    await app.ready();
    const headers = await bearer({ sub: "d1a00000-0000-4000-8000-0000000000c1", role: "PLATFORM_ADMIN" });
    const get = (qs: string) => app.inject({ method: "GET", url: `/api/admin-svc/audit-log/verify${qs}`, headers });

    // Default range: chain start .. start + maxSpan - 1, with a next page.
    const first = await get("");
    assert.equal(first.statusCode, 200);
    const fb = first.json();
    assert.equal(fb.ok, false);
    assert.deepEqual(fb.range, { table: "all", fromSeq: null, toSeq: null, maxSpan: 30, batchSize: 5 });
    assert.match(fb.readAt, /^\d{4}-\d{2}-\d{2}T/);
    const [g, b] = fb.chains;
    assert.equal(g.ok, true);
    assert.deepEqual(g.range, { fromSeq: 1, toSeq: 30 });
    assert.equal(g.lastVerifiedSeq, 30);
    assert.equal(g.checkedRows, 30);
    assert.equal(g.totalRows, 40);
    assert.equal(g.complete, false);
    assert.equal(g.nextFromSeq, 31);
    assert.equal(b.ok, false);
    assert.equal(b.brokenAtSeq, 11);
    assert.equal(b.lastVerifiedSeq, 10);
    assert.equal(b.chainStartSeq, 1);
    assert.equal(b.batches, 3, "the break is found in the third batch, not after reading the table");
    capture("d1-audit-verify.200", first);

    // Second page of the intact chain completes it.
    const page2 = await get(`?table=${good}&fromSeq=31`);
    const p2 = page2.json();
    assert.equal(p2.ok, true);
    assert.equal(p2.chains.length, 1);
    assert.deepEqual(p2.chains[0].range, { fromSeq: 31, toSeq: 60 });
    assert.equal(p2.chains[0].lastVerifiedSeq, 40);
    assert.equal(p2.chains[0].complete, true);
    assert.equal(p2.chains[0].nextFromSeq, null);
    assert.deepEqual(p2.range, { table: good, fromSeq: 31, toSeq: null, maxSpan: 30, batchSize: 5 });

    // A range that starts after the tamper is anchored on row 10..: the
    // broken row is outside it, so the slice verifies.
    const after = await get(`?table=${bad}&fromSeq=12&toSeq=40`);
    assert.equal(after.json().ok, true);
    assert.equal(after.json().chains[0].lastVerifiedSeq, 40);
    // A range starting exactly at the tampered row reports it.
    const at = await get(`?table=${bad}&fromSeq=11&toSeq=20`);
    assert.equal(at.json().chains[0].brokenAtSeq, 11);
    assert.equal(at.json().chains[0].lastVerifiedSeq, null);
    // A range whose first batch ends right before it still finds it.
    const across = await get(`?table=${bad}&fromSeq=6&toSeq=15`);
    assert.equal(across.json().chains[0].brokenAtSeq, 11);
    assert.equal(across.json().chains[0].lastVerifiedSeq, 10);
    assert.equal(across.json().chains[0].batches, 2);
    // Ending before it: intact.
    const before = await get(`?table=${bad}&toSeq=10`);
    assert.equal(before.json().ok, true);
    assert.deepEqual(before.json().chains[0].range, { fromSeq: 1, toSeq: 10 });
    assert.equal(before.json().chains[0].nextFromSeq, 11);

    // Explicit span over the server maximum is refused.
    const tooBig = await get("?fromSeq=1&toSeq=31");
    assert.equal(tooBig.statusCode, 422);
    assert.equal(tooBig.json().code, "range_too_large");
  } finally {
    await app.close();
    await db.execute(sql.raw(`DROP TABLE IF EXISTS "${good}"`));
    await db.execute(sql.raw(`DROP TABLE IF EXISTS "${bad}"`));
    await closeDb(db);
  }
});

test("audit verify route: the real tables answer with the bounded shape", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { registerAuditVerifyRoutes, AUDIT_VERIFY_MAX_SPAN, AUDIT_VERIFY_BATCH_SIZE } = await import(
    "../src/routes/audit-verify.js"
  );
  const db = createDb(url!);
  const app = Fastify({ logger: false });
  registerAuditVerifyRoutes(app, db);
  await app.ready();
  try {
    const headers = await bearer({ sub: "d1a00000-0000-4000-8000-0000000000c1", role: "SECURITY" });
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log/verify?table=admin_audit_log&fromSeq=1&toSeq=1000", headers });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.chains.length, 1);
    assert.equal(body.chains[0].table, "admin_audit_log");
    assert.deepEqual(body.chains[0].range, { fromSeq: 1, toSeq: 1000 });
    assert.deepEqual(body.range, {
      table: "admin_audit_log",
      fromSeq: 1,
      toSeq: 1000,
      maxSpan: AUDIT_VERIFY_MAX_SPAN,
      batchSize: AUDIT_VERIFY_BATCH_SIZE,
    });
    const all = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log/verify", headers });
    assert.equal(all.statusCode, 200);
    assert.deepEqual(
      all.json().chains.map((c: any) => c.table),
      ["audit_events", "admin_audit_log", "district_activity_log"],
    );
  } finally {
    await app.close();
    await closeDb(db);
  }
});

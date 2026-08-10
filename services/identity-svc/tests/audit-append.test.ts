import { test } from "node:test";
import assert from "node:assert";
import { computeAuditHash, canonicalize } from "@aivo/security";

test("computeAuditHash is deterministic and order-independent", () => {
  const a = computeAuditHash("", { b: 2, a: 1, c: 3 });
  const b = computeAuditHash("", { c: 3, a: 1, b: 2 });
  assert.equal(a, b, "hash must not depend on key order");
  assert.equal(a.length, 64);
});

test("canonicalize sorts keys, drops undefined, ISO-formats dates", () => {
  const t = new Date("2026-04-20T00:00:00Z");
  assert.equal(
    canonicalize({ z: 1, a: undefined, b: t, nested: { y: 2, x: 1 } }),
    `{"b":"2026-04-20T00:00:00.000Z","nested":{"x":1,"y":2},"z":1}`,
  );
});

test("hash chain links: changing prevHash changes hash", () => {
  const payload = { eventType: "TEST", userId: "u1" };
  const h1 = computeAuditHash("", payload);
  const h2 = computeAuditHash(h1, payload);
  const h3 = computeAuditHash("ffff", payload);
  assert.notEqual(h1, h2);
  assert.notEqual(h2, h3);
});

const SKIP = !process.env.DATABASE_URL;
test("audit_events trigger blocks UPDATE", { skip: SKIP }, async () => {
  const { createDb, auditEvents, appendAudit, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const inserted = await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      userId: null,
      eventType: "TEST_TRIGGER",
      resourceType: "test",
      resourceId: "trigger-test",
      details: { ts: Date.now() },
      ipAddress: null,
      userAgent: null,
    });
    // drizzle >= 0.45 wraps driver errors ("Failed query: …" with the
    // Postgres error on .cause), so match the whole cause chain.
    const appendOnlyRejection = (err: unknown) => {
      let cursor: unknown = err;
      while (cursor instanceof Error) {
        if (/append-only/i.test(cursor.message)) return true;
        cursor = cursor.cause;
      }
      return false;
    };
    await assert.rejects(
      () =>
        db.execute(sql`UPDATE audit_events SET event_type = 'HACKED' WHERE id = ${inserted.id}`),
      appendOnlyRejection,
      "trigger must reject UPDATE",
    );
    await assert.rejects(
      () => db.execute(sql`DELETE FROM audit_events WHERE id = ${inserted.id}`),
      appendOnlyRejection,
      "trigger must reject DELETE",
    );
  } finally {
    await closeDb(db);
  }
});

test("appendAudit links rows: row N+1 prevHash equals row N hash", { skip: SKIP }, async () => {
  const { createDb, auditEvents, appendAudit, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const r1 = await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      userId: null,
      eventType: "CHAIN_TEST_1",
      resourceType: "test",
      resourceId: String(Date.now()),
      details: null,
      ipAddress: null,
      userAgent: null,
    });
    const r2 = await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      userId: null,
      eventType: "CHAIN_TEST_2",
      resourceType: "test",
      resourceId: String(Date.now() + 1),
      details: null,
      ipAddress: null,
      userAgent: null,
    });

    // The invariant is "every row links to its immediate predecessor by
    // seq" — NOT "these two appends are adjacent". audit_events is one
    // chain for the whole database and `appendAudit` serializes on a
    // table-wide advisory lock, so a concurrent appender (test files run in
    // parallel processes against one database) can legitimately land
    // between r1 and r2. Asserting `r2.prevHash === r1.hash` therefore
    // failed at random while the code under test was behaving correctly.
    // Verify the chain across whatever rows actually landed in the window,
    // which also proves any interloper linked correctly.
    const { and, asc, gte, lte } = await import("drizzle-orm");
    const window = await db
      .select({ seq: auditEvents.seq, hash: auditEvents.hash, prevHash: auditEvents.prevHash })
      .from(auditEvents)
      .where(and(gte(auditEvents.seq, r1.seq), lte(auditEvents.seq, r2.seq)))
      .orderBy(asc(auditEvents.seq));

    assert.ok(window.length >= 2, `expected at least r1 and r2 in the window, got ${window.length}`);
    assert.equal(window[0].hash, r1.hash, "window must start at r1");
    assert.equal(window[window.length - 1].hash, r2.hash, "window must end at r2");
    for (let i = 1; i < window.length; i++) {
      assert.equal(
        window[i].prevHash,
        window[i - 1].hash,
        `row seq=${window[i].seq} must link to seq=${window[i - 1].seq}`,
      );
    }
  } finally {
    await closeDb(db);
  }
});

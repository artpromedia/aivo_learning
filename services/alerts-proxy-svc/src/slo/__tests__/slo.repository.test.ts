import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  createSlo,
  getSlo,
  listSlos,
  observedFor,
  observedWindowWithVersion,
  recordObservation,
  resetObservedWindow,
  updateSlo,
  OptimisticLockError,
} from "../repository.js";
import { createTestDb, secondHandle, type TestDb } from "./pglite.js";

let t: TestDb;

beforeEach(async () => {
  t = await createTestDb();
}, 30_000);

afterEach(async () => {
  await t.close();
});

describe("SLO repository CRUD", () => {
  it("creates a definition with its objective and reads it back", async () => {
    const created = await createSlo(t.db, {
      service: "checkout-svc",
      name: "Checkout availability",
      target: 0.995,
      windowDays: 28,
      tenantId: "tenant-springfield",
      indicatorQuery: "sum(rate(good[5m])) / sum(rate(total[5m]))",
    });
    expect(created.id).toMatch(/^slo_/);
    expect(created.version).toBe(1);

    const fetched = await getSlo(t.db, created.id);
    expect(fetched).not.toBeNull();
    expect(fetched).toMatchObject({
      service: "checkout-svc",
      name: "Checkout availability",
      target: 0.995,
      windowDays: 28,
      tenantId: "tenant-springfield",
      indicatorQuery: "sum(rate(good[5m])) / sum(rate(total[5m]))",
      version: 1,
    });

    const all = await listSlos(t.db);
    expect(all.map((s) => s.id)).toContain(created.id);
  });

  it("returns null for a missing SLO and from update on a missing id", async () => {
    expect(await getSlo(t.db, "slo_nope")).toBeNull();
    expect(await updateSlo(t.db, "slo_nope", { name: "x" })).toBeNull();
  });

  it("updates fields and bumps the version", async () => {
    const created = await createSlo(t.db, {
      id: "slo-crud",
      service: "svc-a",
      name: "before",
      target: 0.99,
    });
    const updated = await updateSlo(t.db, created.id, { name: "after" }, created.version);
    expect(updated?.name).toBe("after");
    expect(updated?.version).toBe(2);
    expect(updated?.target).toBe(0.99); // unchanged objective carried through
  });
});

describe("optimistic locking", () => {
  it("rejects the second concurrent update that carries a stale version", async () => {
    const created = await createSlo(t.db, {
      id: "slo-race",
      service: "svc-race",
      name: "raced",
      target: 0.999,
    });

    // Two writers read version 1; the first commit wins, the second conflicts.
    const first = await updateSlo(t.db, created.id, { name: "writer-1" }, 1);
    expect(first?.version).toBe(2);

    await expect(updateSlo(t.db, created.id, { name: "writer-2" }, 1)).rejects.toBeInstanceOf(
      OptimisticLockError,
    );

    // The winner's write is intact.
    const current = await getSlo(t.db, created.id);
    expect(current?.name).toBe("writer-1");
    expect(current?.version).toBe(2);
  });
});

describe("objective history", () => {
  it("appends a new objective row on target change and preserves the old one", async () => {
    const created = await createSlo(t.db, {
      id: "slo-history",
      service: "svc-h",
      name: "history",
      target: 0.99,
      windowDays: 30,
    });

    const updated = await updateSlo(t.db, created.id, { target: 0.999 }, created.version);
    expect(updated?.target).toBe(0.999);

    const rows = await t.pglite.query<{ target: number }>(
      "SELECT target FROM slo_objectives WHERE slo_id = $1 ORDER BY effective_from ASC, created_at ASC",
      [created.id],
    );
    expect(rows.rows.map((r) => Number(r.target))).toEqual([0.99, 0.999]);

    // A name-only update must NOT append another objective.
    await updateSlo(t.db, created.id, { name: "renamed" });
    const count = await t.pglite.query<{ c: number }>(
      "SELECT count(*)::int AS c FROM slo_objectives WHERE slo_id = $1",
      [created.id],
    );
    expect(count.rows[0].c).toBe(2);
  });
});

describe("observed windows", () => {
  it("returns zeros for an unknown window", async () => {
    const w = await observedFor(t.db, "unknown-svc", null);
    expect(w).toEqual({ service: "unknown-svc", tenantId: null, goodEvents: 0, badEvents: 0 });
  });

  it("records observations into the ledger and the aggregate window", async () => {
    await recordObservation(t.db, {
      service: "svc-obs",
      tenantId: "tenant-x",
      goodDelta: 100,
      badDelta: 5,
      source: "test",
    });
    const w2 = await recordObservation(t.db, {
      service: "svc-obs",
      tenantId: "tenant-x",
      goodDelta: 900,
      badDelta: 5,
    });
    expect(w2).toEqual({
      service: "svc-obs",
      tenantId: "tenant-x",
      goodEvents: 1000,
      badEvents: 10,
    });

    const ledger = await t.pglite.query<{ c: number }>(
      "SELECT count(*)::int AS c FROM slo_observation_events WHERE service = 'svc-obs'",
    );
    expect(ledger.rows[0].c).toBe(2);
  });

  it("keeps exact totals under 50 concurrent mixed increments across two handles", async () => {
    const dbB = secondHandle(t);
    const jobs: Promise<unknown>[] = [];
    for (let i = 0; i < 50; i++) {
      const handle = i % 2 === 0 ? t.db : dbB;
      jobs.push(
        recordObservation(handle, {
          service: "svc-conc",
          tenantId: i % 5 === 0 ? "tenant-a" : null,
          goodDelta: 10,
          badDelta: 1,
        }),
      );
    }
    await Promise.all(jobs);

    // 10 of 50 iterations (i % 5 === 0) target tenant-a; 40 the service-wide key.
    const tenantA = await observedFor(t.db, "svc-conc", "tenant-a");
    const serviceWide = await observedFor(t.db, "svc-conc", null);
    expect(tenantA).toEqual({
      service: "svc-conc",
      tenantId: "tenant-a",
      goodEvents: 100,
      badEvents: 10,
    });
    expect(serviceWide).toEqual({
      service: "svc-conc",
      tenantId: null,
      goodEvents: 400,
      badEvents: 40,
    });

    const ledger = await t.pglite.query<{ c: number }>(
      "SELECT count(*)::int AS c FROM slo_observation_events WHERE service = 'svc-conc'",
    );
    expect(ledger.rows[0].c).toBe(50);
  });

  it("resetObservedWindow applies an optimistic-locked absolute set", async () => {
    await recordObservation(t.db, { service: "svc-reset", tenantId: null, goodDelta: 7, badDelta: 3 });
    const before = await observedWindowWithVersion(t.db, "svc-reset", null);
    expect(before).not.toBeNull();

    const after = await resetObservedWindow(
      t.db,
      "svc-reset",
      null,
      { goodEvents: 1000, badEvents: 0 },
      before!.version,
    );
    expect(after).toEqual({ service: "svc-reset", tenantId: null, goodEvents: 1000, badEvents: 0 });

    // stale version → conflict
    await expect(
      resetObservedWindow(t.db, "svc-reset", null, { goodEvents: 1, badEvents: 1 }, before!.version),
    ).rejects.toBeInstanceOf(OptimisticLockError);
  });
});

describe("transaction safety", () => {
  it("createSlo rolls back the definition when the objective insert fails", async () => {
    await expect(
      createSlo(t.db, {
        id: "slo-bad-target",
        service: "svc-tx",
        name: "bad",
        // violates the slo_objectives_target_fraction CHECK inside the tx
        target: 1.5,
      }),
    ).rejects.toThrow();
    expect(await getSlo(t.db, "slo-bad-target")).toBeNull();
    const [row] = (
      await t.db.execute(sql`SELECT count(*)::int AS c FROM slo_definitions WHERE id = 'slo-bad-target'`)
    ).rows;
    expect(Number(row.c)).toBe(0);
  });
});

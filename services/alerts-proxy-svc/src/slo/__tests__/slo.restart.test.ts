/**
 * Restart durability + multi-replica visibility: state written through one
 * server instance must be read back verbatim by a second instance over the
 * same database — no hydrate step, no process-local canonical store.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildServer } from "../../index.js";
import { loadChannels } from "../../channels.js";
import { createTestDb, secondHandle, type TestDb } from "./pglite.js";

const DEV_TOKEN = "aivo-internal-dev-token";

let t: TestDb;

beforeEach(async () => {
  t = await createTestDb();
}, 30_000);

afterEach(async () => {
  await t.close();
});

async function server(db: unknown) {
  return buildServer({ channels: loadChannels({}), db });
}

describe("restart durability", () => {
  it("a second server boot over the same database sees identical state", async () => {
    const app1 = await server(t.db);
    const created = (
      await app1.inject({
        method: "POST",
        url: "/api/alerts/slos",
        payload: {
          service: "durability-svc",
          name: "Durability SLO",
          target: 0.98,
          windowDays: 7,
          tenantId: "tenant-durable",
        },
      })
    ).json().slo;
    await app1.inject({
      method: "POST",
      url: "/api/alerts/observations",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { service: "durability-svc", tenantId: "tenant-durable", goodDelta: 42, badDelta: 8 },
    });
    const before = (await app1.inject({ method: "GET", url: "/api/alerts/slos" })).json();
    await app1.close();

    // "Restart": brand-new server process over the same database.
    const app2 = await server(t.db);
    const after = (await app2.inject({ method: "GET", url: "/api/alerts/slos" })).json();
    expect(after).toEqual(before);

    const fetched = (after.slos as Array<Record<string, unknown>>).find(
      (s) => s.id === created.id,
    );
    expect(fetched).toMatchObject({
      service: "durability-svc",
      name: "Durability SLO",
      target: 0.98,
      windowDays: 7,
      tenantId: "tenant-durable",
    });

    // Observed counters survived too (seeding must not have reset anything —
    // the tables are non-empty so seedDefaultSlos is a no-op).
    const budget = (
      await app2.inject({
        method: "GET",
        url: `/api/alerts/budget?sloId=${created.id}&tenantId=tenant-durable`,
      })
    ).json().budgets[0];
    expect(budget.totalEvents).toBe(50);
    expect(budget.consumed).toBe(8);
    await app2.close();
  });

  it("two live replicas sharing the database see each other's writes immediately", async () => {
    const appA = await server(t.db);
    const appB = await server(secondHandle(t));

    // Replica A creates; replica B reads it without any restart/hydrate.
    const created = (
      await appA.inject({
        method: "POST",
        url: "/api/alerts/slos",
        payload: { service: "replica-svc", name: "Replica SLO", target: 0.97 },
      })
    ).json().slo;

    const seenByB = (await appB.inject({ method: "GET", url: "/api/alerts/slos" })).json();
    expect((seenByB.slos as Array<{ id: string }>).some((s) => s.id === created.id)).toBe(true);

    // Replica B updates (optimistically); replica A sees version 2.
    const put = await appB.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      payload: { name: "Replica SLO v2", version: 1 },
    });
    expect(put.statusCode).toBe(200);

    // A's stale-version write now loses — proof both replicas share one
    // authoritative row rather than last-writer-wins snapshots.
    const stale = await appA.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      payload: { name: "stale", version: 1 },
    });
    expect(stale.statusCode).toBe(409);

    // Observations interleaved across replicas accumulate exactly.
    await appA.inject({
      method: "POST",
      url: "/api/alerts/observations",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { service: "replica-svc", goodDelta: 30, badDelta: 2 },
    });
    await appB.inject({
      method: "POST",
      url: "/api/alerts/observations",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { service: "replica-svc", goodDelta: 70, badDelta: 3 },
    });
    const budget = (
      await appA.inject({ method: "GET", url: `/api/alerts/budget?sloId=${created.id}` })
    ).json().budgets[0];
    expect(budget.totalEvents).toBe(105);
    expect(budget.consumed).toBe(5);

    await appA.close();
    await appB.close();
  });
});

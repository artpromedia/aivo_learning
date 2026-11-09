/**
 * Performance tests (PROMPT 5) — the event spine is the load-bearing path for IEP/progress/analytics.
 * Asserts throughput (persist + fan-out) within an SLO bound. See docs/phase3/PERF.md for the SLOs.
 */
import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import * as s from "../db/schema";
import { publish, subscribe, _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";

describe("event-spine throughput", () => {
  it("persists + fans out N events within the SLO bound", async () => {
    const db = await createTestDb();
    await db.insert(s.tenants).values({ id: "perf", name: "Perf USD", type: "district" });
    _resetSubscribers();
    let seen = 0;
    subscribe(EVENTS.PROBE_RECORDED, () => { seen += 1; });

    const N = 300;
    const start = performance.now();
    for (let i = 0; i < N; i++) {
      await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: "perf", subjectId: "x", payload: { i } });
    }
    const elapsed = performance.now() - start;

    expect(seen).toBe(N); // every event reached the subscriber
    const rows = await db.select().from(s.eventLog).where(eq(s.eventLog.tenantId, "perf"));
    expect(rows.length).toBe(N); // and was durably persisted
    expect(elapsed).toBeLessThan(20_000); // generous CI bound; throughput SLO in PERF.md
  });
});

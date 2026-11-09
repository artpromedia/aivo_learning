/**
 * Observability tests (PROMPT 6) — the route guard instruments every request (correlation id +
 * latency + status metrics), and errors are captured as 500s with the metric incremented.
 */
import { describe, it, expect } from "vitest";
import { guard, ok } from "../core/http";
import { getMetrics, _resetMetrics, newCorrelationId } from "../core/observability";

describe("request instrumentation via guard()", () => {
  it("records a success: correlation-id header + metrics", async () => {
    _resetMetrics();
    const res = await guard(async () => ok({ hi: 1 }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-correlation-id")).toMatch(/^cid_/);
    const m = getMetrics();
    expect(m.requests).toBe(1);
    expect(m.byStatus["200"]).toBe(1);
    expect(m.avgLatencyMs).toBeGreaterThanOrEqual(0);
  });
  it("captures a thrown error as a 500 and counts it", async () => {
    _resetMetrics();
    const res = await guard(async () => { throw new Error("boom"); });
    expect(res.status).toBe(500);
    const m = getMetrics();
    expect(m.errors).toBe(1);
    expect(m.errorRate).toBe(1);
  });
  it("correlation ids are unique", () => {
    expect(newCorrelationId()).not.toBe(newCorrelationId());
  });
});

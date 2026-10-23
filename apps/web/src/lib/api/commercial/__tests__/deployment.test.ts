import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptSeatPool, allocateSeats, allocationErrorText, deploymentRouteMissing, getSeatPool } from "../deployment";

describe("district seat deployment (billing-svc seat pool)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("drops a pool without future_committed instead of showing available without future commitments", () => {
    expect(adaptSeatPool({ pool: { total: 100, allocated: 0, used: 0, available: 100 } }).capacity).toBeNull();
    const full = adaptSeatPool({ pool: { total: 100, allocated: 0, future_committed: 80, used: 0, available: 20 } });
    expect(full.capacity).toEqual({ purchased: 100, allocatedNow: 0, futureCommitted: 80, used: 0, available: 20 });
  });

  it("maps pending movements and reconciliation exceptions", () => {
    const p = adaptSeatPool({
      pool: {},
      pending: [{ from_tenant_id: null, to_tenant_id: "s1", count: 80, effective_at: "2027-09-01T00:00:00.000Z" }],
      exceptions: [{ allocation_id: "a1", reason: "exceeds_pool_total", from_tenant_id: null, to_tenant_id: "s2", count: 30, effective_at: "2027-09-02T00:00:00.000Z" }],
    });
    expect(p.pending[0]).toEqual({ fromSchoolId: null, toSchoolId: "s1", seats: 80, effectiveAt: "2027-09-01T00:00:00.000Z" });
    expect(p.exceptions[0].reason).toBe("exceeds_pool_total");
  });

  it("an unshipped route is unavailable, not an empty district", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(deploymentRouteMissing(await getSeatPool("d1"))).toBe(true);
  });

  it("posts the snake_case allocate body and explains seats.capacity_conflict", async () => {
    let url = "";
    let body: unknown;
    vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => {
      url = u;
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ error: "Allocation rejected", reason: "exceeds_pool_total", code: "seats.capacity_conflict" }), { status: 409 });
    }));
    const r = await allocateSeats("d 1", { schoolId: "s1", seats: 80, effectiveAt: "2027-09-01T00:00:00.000Z" });
    expect(url).toContain("/api/bff/billing/api/billing/d%201/allocate");
    expect(body).toEqual({ to_tenant_id: "s1", count: 80, effective_at: "2027-09-01T00:00:00.000Z" });
    expect(allocationErrorText(r)).toMatch(/Not enough seats/);
  });

  it("explains a school outside the district", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "scope.school_not_in_district" }), { status: 422 })));
    expect(allocationErrorText(await allocateSeats("d1", { schoolId: "x", seats: 1, effectiveAt: "2027-09-01T00:00:00.000Z" }))).toMatch(/isn't linked to your district/);
  });
});

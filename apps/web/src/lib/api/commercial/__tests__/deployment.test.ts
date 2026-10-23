import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptDeployment, allocationErrorText, createAllocation, deploymentRouteMissing, getDistrictDeployment } from "../deployment";

describe("district deployment contract", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("drops a partial capacity block instead of showing available without future commitments", () => {
    expect(adaptDeployment({ capacity: { purchased: 100, available: 100 } }).capacity).toBeNull();
    const full = adaptDeployment({ capacity: { purchased: 100, allocatedNow: 0, futureCommitted: 80, used: 0, available: 20 } });
    expect(full.capacity?.available).toBe(20);
  });

  it("treats unknown allocation status as a conflict and unknown schools as ineligible", () => {
    const d = adaptDeployment({ allocations: [{ id: "a", status: "pending_magic" }], schools: [{ schoolId: "s" }] });
    expect(d.allocations[0].status).toBe("conflict");
    expect(d.schools[0].eligible).toBe(false);
  });

  it("an unshipped route is unavailable, not an empty district", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(deploymentRouteMissing(await getDistrictDeployment())).toBe(true);
  });

  it("sends expectedVersion and surfaces CAPACITY_CONFLICT in plain language", async () => {
    let body: unknown;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ error: { code: "CAPACITY_CONFLICT" } }), { status: 409 });
    }));
    const r = await createAllocation({ schoolId: "s1", seats: 80, effectiveAt: "2027-09-01", expectedVersion: 4 });
    expect(body).toEqual({ schoolId: "s1", seats: 80, effectiveAt: "2027-09-01", expectedVersion: 4 });
    expect(allocationErrorText(r)).toMatch(/Not enough seats/);
  });
});

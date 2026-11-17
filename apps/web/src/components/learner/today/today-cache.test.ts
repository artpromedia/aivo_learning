import { describe, expect, it } from "vitest";
import { createTodayHintCache } from "@/lib/today-cache";
import { todayFixture } from "../stage/today.fixture";

const scope = { accountId: "account", tenantId: "tenant", learnerId: "learner" };
const mission = { ...todayFixture, source: "mission" as const, planId: null };
describe("account-scoped provisional Today hints", () => {
  it("retains no assignments or deadlines, expires at seven days and never becomes live", async () => {
    const values = new Map<string, string>();
    let now = Date.parse(todayFixture.asOf);
    const cache = createTodayHintCache({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); } }, () => now);
    await cache.write(scope, mission);
    expect(await cache.read(scope)).toMatchObject({ availability: "cached", additional: [], civilDayEndsAt: null, planId: null });
    for (const field of ["accountId", "tenantId", "learnerId"]) expect(await cache.read({ ...scope, [field]: "other" })).toBeNull();
    now += 8 * 24 * 60 * 60 * 1000;
    expect(await cache.read(scope)).toBeNull();
    await cache.purge(scope.accountId);
    expect(values.size).toBe(0);
  });
  it("treats blocked storage as a cache miss without changing source authority", async () => {
    const fail = () => { throw new Error("blocked"); };
    const cache = createTodayHintCache({ getItem: fail, setItem: fail, removeItem: fail });
    await cache.write(scope, mission);
    expect(await cache.read(scope)).toBeNull();
    await cache.purge(scope.accountId);
  });
});

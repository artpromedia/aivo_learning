import { describe, expect, it } from "vitest";
import { ageBetween, freshnessOf, isReadable, pctOf, snapshotOf, utcTime, worstState } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

const r = (state: OverviewSourceResult<unknown>["state"], source = "s"): OverviewSourceResult<unknown> => ({
  state, data: state === "unavailable" ? null : [], source, readAt: "2026-08-06T09:12:44.000Z",
});

describe("freshness mapping", () => {
  it("maps read states onto the badge vocabulary", () => {
    expect(freshnessOf("ok")).toBe("live");
    expect(freshnessOf("empty")).toBe("live");
    expect(freshnessOf("partial")).toBe("partial");
    expect(freshnessOf("estimated")).toBe("estimated");
    expect(freshnessOf("unavailable")).toBe("unavailable");
    expect(freshnessOf("permission_limited")).toBe("unavailable");
    expect(freshnessOf("not_configured")).toBe("unavailable");
  });

  it("counts stale/partial as readable, refusals as not", () => {
    expect(isReadable("ok")).toBe(true);
    expect(isReadable("partial")).toBe(true);
    expect(isReadable("unavailable")).toBe(false);
    expect(isReadable("permission_limited")).toBe(false);
  });
});

describe("weakest-state inheritance", () => {
  it("picks the least trustworthy input", () => {
    expect(worstState("ok", "ok")).toBe("ok");
    expect(worstState("ok", "estimated")).toBe("estimated");
    expect(worstState("estimated", "partial")).toBe("partial");
    expect(worstState("partial", "unavailable")).toBe("unavailable");
    expect(worstState("ok", "permission_limited", "ok")).toBe("permission_limited");
  });
});

describe("snapshot worst-of", () => {
  const AT = "2026-08-06T09:12:44.000Z";
  it("is live when everything reports", () => {
    expect(snapshotOf([r("ok"), r("empty")], AT).state).toBe("live");
  });
  it("is partial when any source fails or reports partial", () => {
    expect(snapshotOf([r("ok"), r("unavailable", "dead")], AT)).toMatchObject({
      state: "partial", reporting: 1, total: 2, missing: ["dead"],
    });
    expect(snapshotOf([r("ok"), r("partial")], AT).state).toBe("partial");
  });
  it("is unavailable only when every source failed", () => {
    expect(snapshotOf([r("unavailable"), r("not_configured")], AT).state).toBe("unavailable");
  });
});

describe("time + number formatting", () => {
  it("prints UTC clock times", () => {
    expect(utcTime("2026-08-06T09:12:44.000Z")).toBe("09:12:44");
    expect(utcTime("garbage")).toBe("—");
  });
  it("derives ages from source stamps", () => {
    expect(ageBetween("2026-08-06T09:00:00Z", "2026-08-06T09:12:44Z")).toBe("13m");
    expect(ageBetween("2026-08-06T01:00:00Z", "2026-08-06T09:12:44Z")).toBe("8h");
    expect(ageBetween(undefined, "2026-08-06T09:12:44Z")).toBeUndefined();
  });
});

describe("null-propagating percentage", () => {
  it("never fabricates a % from a missing input", () => {
    expect(pctOf(null, 10)).toBeNull();
    expect(pctOf(5, null)).toBeNull();
    expect(pctOf(50, 100)).toBe(50);
    // A positive numerator over an unknowable denominator is unanswerable.
    expect(pctOf(5, 0)).toBeNull();
    expect(pctOf(0, 0)).toBe(0);
  });
});

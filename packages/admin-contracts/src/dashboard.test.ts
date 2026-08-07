/**
 * Contract tests for the shared dashboard read-state + provenance semantics.
 * These pin the honesty rules both admin surfaces depend on (SPEC §3): a
 * failed read never counts, a successful zero does, derived figures inherit
 * their weakest input, and the snapshot names what is missing.
 */
import { describe, expect, it } from "vitest";

import {
  ACADEMIC_PERIODS,
  ADMIN_READ_STATES,
  DEFAULT_ACADEMIC_PERIOD,
  MAX_PRIMARY_KPIS,
  isCustomerAdminRole,
  parseAcademicPeriod,
  sortAttentionBy,
  type AdminAttentionSeverity,
  type AdminSourceResult,
} from "./dashboard.js";
import {
  ageBetween,
  failedResult,
  isCountable,
  isReadable,
  okResult,
  partialResult,
  pctOf,
  relativeAgeParts,
  snapshotOf,
  utcTime,
  worstState,
} from "./provenance.js";

const READ_AT = "2026-08-06T12:00:00.000Z";

function result<T>(state: AdminSourceResult<T>["state"], data: T | null, source = "test"): AdminSourceResult<T> {
  return { state, data, source, readAt: READ_AT };
}

describe("read-state readability", () => {
  it("counts readable states exactly", () => {
    expect(ADMIN_READ_STATES.filter(isReadable)).toEqual([
      "ok",
      "empty",
      "stale",
      "partial",
      "estimated",
    ]);
  });

  it("permission_limited and unavailable are never countable, even with data smuggled in", () => {
    expect(isCountable(result("permission_limited", 42 as unknown as null))).toBe(false);
    expect(isCountable(result("unavailable", null))).toBe(false);
    expect(isCountable(result("not_configured", null))).toBe(false);
  });

  it("a successful zero IS countable — 0 rows read fine is a true statement", () => {
    expect(isCountable(result("ok", 0))).toBe(true);
    expect(isCountable(result("empty", []))).toBe(true);
  });

  it("null data is never countable regardless of state", () => {
    expect(isCountable(result("ok", null))).toBe(false);
  });
});

describe("worstState — weakest-input inheritance", () => {
  it("derived figures inherit the weakest input", () => {
    expect(worstState("ok", "empty")).toBe("ok"); // same rank — ok/empty are equally trustworthy
    expect(worstState("ok", "estimated")).toBe("estimated");
    expect(worstState("estimated", "stale")).toBe("stale");
    expect(worstState("stale", "partial")).toBe("partial");
    expect(worstState("partial", "not_configured")).toBe("not_configured");
    expect(worstState("permission_limited", "unavailable")).toBe("unavailable");
    expect(worstState()).toBe("ok");
  });
});

describe("pctOf — null propagation (read failure never renders as zero)", () => {
  it("propagates missing inputs as null, never 0", () => {
    expect(pctOf(null, 100)).toBeNull();
    expect(pctOf(10, null)).toBeNull();
    expect(pctOf(undefined, undefined)).toBeNull();
  });
  it("zero denominator with positive numerator is unknowable", () => {
    expect(pctOf(5, 0)).toBeNull();
  });
  it("true zero over zero capacity is a real 0", () => {
    expect(pctOf(0, 0)).toBe(0);
  });
  it("computes and rounds", () => {
    expect(pctOf(1, 3)).toBe(33);
    expect(pctOf(2, 3)).toBe(67);
    expect(pctOf(0, 50)).toBe(0);
  });
});

describe("snapshotOf", () => {
  it("live when every source reports", () => {
    const snap = snapshotOf([result("ok", 1, "a"), result("empty", [], "b")], READ_AT);
    expect(snap).toEqual({ state: "live", reporting: 2, total: 2, missing: [], readAt: READ_AT });
  });
  it("partial names the missing sources", () => {
    const snap = snapshotOf(
      [result("ok", 1, "a"), result("unavailable", null, "b"), result("permission_limited", null, "c")],
      READ_AT,
    );
    expect(snap.state).toBe("partial");
    expect(snap.reporting).toBe(1);
    expect(snap.missing).toEqual(["b", "c"]);
  });
  it("partial when any source itself reports partial", () => {
    const snap = snapshotOf([partialResult([1], ["sub"], { source: "a", readAt: READ_AT })], READ_AT);
    expect(snap.state).toBe("partial");
    expect(snap.reporting).toBe(1);
  });
  it("stale when the weakest readable state is stale", () => {
    expect(snapshotOf([result("ok", 1, "a"), result("stale", 2, "b")], READ_AT).state).toBe("stale");
  });
  it("unavailable when nothing reports", () => {
    const snap = snapshotOf([result("unavailable", null, "a")], READ_AT);
    expect(snap.state).toBe("unavailable");
    expect(snap.reporting).toBe(0);
  });
});

describe("timestamp helpers", () => {
  it("utcTime formats and guards", () => {
    expect(utcTime("2026-08-06T09:12:44.000Z")).toBe("09:12:44");
    expect(utcTime("garbage")).toBe("—");
  });
  it("ageBetween derives from SOURCE time, undefined when absent", () => {
    expect(ageBetween(undefined, READ_AT)).toBeUndefined();
    expect(ageBetween("2026-08-06T11:59:40.000Z", READ_AT)).toBe("<1m");
    expect(ageBetween("2026-08-06T11:12:00.000Z", READ_AT)).toBe("48m");
    expect(ageBetween("2026-08-06T02:00:00.000Z", READ_AT)).toBe("10h");
    expect(ageBetween("2026-08-01T12:00:00.000Z", READ_AT)).toBe("5d");
    expect(ageBetween("garbage", READ_AT)).toBeUndefined();
  });
  it("relativeAgeParts yields ICU-ready parts", () => {
    expect(relativeAgeParts("2026-08-06T11:12:00.000Z", READ_AT)).toEqual({ value: 48, unit: "minute" });
    expect(relativeAgeParts("2026-08-06T02:00:00.000Z", READ_AT)).toEqual({ value: 10, unit: "hour" });
    expect(relativeAgeParts("2026-08-01T12:00:00.000Z", READ_AT)).toEqual({ value: 5, unit: "day" });
    expect(relativeAgeParts(null, READ_AT)).toBeUndefined();
  });
});

describe("envelope constructors", () => {
  it("okResult derives empty from array data", () => {
    expect(okResult([], { source: "s", readAt: READ_AT }).state).toBe("empty");
    expect(okResult([1], { source: "s", readAt: READ_AT }).state).toBe("ok");
  });
  it("okResult honors isEmpty for aggregates", () => {
    expect(okResult({ rows: 0 }, { source: "s", readAt: READ_AT, isEmpty: true }).state).toBe("empty");
  });
  it("failedResult nulls data and defaults retryable only for unavailable", () => {
    const failed = failedResult<number>("unavailable", { source: "s", readAt: READ_AT });
    expect(failed.data).toBeNull();
    expect(failed.retryable).toBe(true);
    const denied = failedResult<number>("permission_limited", { source: "s", readAt: READ_AT });
    expect(denied.retryable).toBe(false);
  });
  it("partialResult names missing sub-sources", () => {
    const partial = partialResult({ total: 3 }, ["schools relationship"], { source: "s", readAt: READ_AT });
    expect(partial.state).toBe("partial");
    expect(partial.missingSources).toEqual(["schools relationship"]);
  });
});

describe("periods", () => {
  it("parses only supported periods, falls back otherwise", () => {
    for (const period of ACADEMIC_PERIODS) expect(parseAcademicPeriod(period)).toBe(period);
    expect(parseAcademicPeriod("365d")).toBe(DEFAULT_ACADEMIC_PERIOD);
    expect(parseAcademicPeriod(null)).toBe(DEFAULT_ACADEMIC_PERIOD);
    // Round 2: term/year are REAL periods now (calendar-resolved server-side).
    expect(parseAcademicPeriod("term")).toBe("term");
    expect(parseAcademicPeriod("year")).toBe("year");
    expect(parseAcademicPeriod("semester")).toBe(DEFAULT_ACADEMIC_PERIOD);
  });
});

describe("attention ordering + roles + caps", () => {
  it("sorts severity → count → id", () => {
    const items = sortAttentionBy([
      { id: "b", severity: "notice" as AdminAttentionSeverity, count: 90 },
      { id: "a", severity: "critical" as AdminAttentionSeverity, count: 1 },
      { id: "d", severity: "warning" as AdminAttentionSeverity, count: 5 },
      { id: "c", severity: "warning" as AdminAttentionSeverity, count: 12 },
      { id: "e", severity: "warning" as AdminAttentionSeverity, count: 12 },
    ]);
    expect(items.map((i) => i.id)).toEqual(["a", "c", "e", "d", "b"]);
  });
  it("recognizes exactly the customer admin roles", () => {
    expect(isCustomerAdminRole("district_admin")).toBe(true);
    expect(isCustomerAdminRole("school_admin")).toBe(true);
    expect(isCustomerAdminRole("sped_lead")).toBe(true);
    expect(isCustomerAdminRole("platform_admin")).toBe(false);
    expect(isCustomerAdminRole(null)).toBe(false);
  });
  it("pins the six-KPI cap", () => {
    expect(MAX_PRIMARY_KPIS).toBe(6);
  });
});

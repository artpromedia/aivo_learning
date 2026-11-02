import { describe, expect, it } from "vitest";
import { gridStateFrom, statValue } from "../grid-state";

interface Row {
  id: string;
  name: string;
}

const pick = (data: { rows: Row[]; total?: number; asOf?: string }) => data;

describe("gridStateFrom", () => {
  it("maps loading and success reads to their grid states", () => {
    expect(gridStateFrom({ status: "loading" }, pick)).toEqual({ status: "loading" });
    expect(
      gridStateFrom(
        { status: "success", data: { rows: [{ id: "1", name: "Avery" }], total: 1, asOf: "2026-10-31" } },
        pick,
      ),
    ).toEqual({
      status: "ready",
      rows: [{ id: "1", name: "Avery" }],
      total: 1,
      asOf: "2026-10-31",
    });
  });

  it("keeps missing totals absent and does not turn missing success data into an empty list", () => {
    expect(gridStateFrom({ status: "success", data: { rows: [] } }, pick)).toEqual({
      status: "ready",
      rows: [],
    });
    expect(gridStateFrom({ status: "success" }, pick)).toEqual({ status: "error" });
  });

  it("maps configured feature-off errors separately from other failures", () => {
    const opts = { notConfigured: { title: "Unavailable for this district" } };
    expect(
      gridStateFrom(
        { status: "error", error: { code: "feature_disabled", message: "raw server message" } },
        pick,
        opts,
      ),
    ).toEqual({ status: "notConfigured", title: "Unavailable for this district" });
    expect(
      gridStateFrom(
        { status: "error", error: { code: "not_configured", message: "raw server message" } },
        pick,
      ),
    ).toEqual({ status: "notConfigured" });
    expect(
      gridStateFrom(
        { status: "error", error: { code: "internal", message: "do not render", ref: "ref-1" } },
        pick,
      ),
    ).toEqual({ status: "error", reference: "ref-1" });
  });
});

describe("statValue", () => {
  const fmt = new Intl.NumberFormat("en-US");

  it("formats only finite numeric values", () => {
    expect(statValue(1234, fmt)).toBe("1,234");
    expect(statValue(0, fmt)).toBe("0");
    expect(statValue(Number.NaN, fmt)).toBeNull();
    expect(statValue(Number.POSITIVE_INFINITY, fmt)).toBeNull();
    expect(statValue("1234", fmt)).toBeNull();
    expect(statValue(null, fmt)).toBeNull();
  });
});

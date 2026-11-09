import { describe, expect, it } from "vitest";
import {
  isSafeRecordId,
  preserveNavParams,
  readRecordParam,
  readReturnParam,
  recordHref,
  safeReturnPath,
  withParams,
} from "./record-links.js";

const PLATFORM = ["/platform"] as const;

describe("isSafeRecordId", () => {
  it("accepts uuids and opaque ids", () => {
    expect(isSafeRecordId("3f1c2a4e-9b7d-4c1e-8f00-1234567890ab")).toBe(true);
    expect(isSafeRecordId("job:nightly-rollup")).toBe(true);
  });

  it("rejects path, query and markup smuggling", () => {
    for (const bad of ["", "../etc", "a/b", "a?b=1", "a#b", "<script>", " a", "a b", "-lead", "x".repeat(129), 42, null]) {
      expect(isSafeRecordId(bad), String(bad)).toBe(false);
    }
  });
});

describe("safeReturnPath — never an open redirect", () => {
  it("accepts same-origin paths under an allowed prefix", () => {
    expect(safeReturnPath("/platform", PLATFORM)).toBe("/platform");
    expect(safeReturnPath("/platform?period=7d", PLATFORM)).toBe("/platform?period=7d");
    expect(safeReturnPath("/platform/support?tab=Open#x", PLATFORM)).toBe("/platform/support?tab=Open");
  });

  it("rejects off-origin and trick inputs", () => {
    for (const bad of [
      "https://evil.example/platform",
      "//evil.example/platform",
      "/\\evil.example",
      "/platform/../admin",
      "/platform/%2e%2e/admin",
      "/platformx",
      "/admin/district",
      "platform",
      "/platform\n",
      "/plat form",
      "javascript:alert(1)",
      `/platform?${"a".repeat(600)}`,
      undefined,
    ]) {
      expect(safeReturnPath(bad, PLATFORM), String(bad)).toBeNull();
    }
  });

  it("drops nested return context", () => {
    expect(safeReturnPath("/platform?period=7d&from=%2Fplatform%2Fjobs", PLATFORM)).toBe("/platform?period=7d");
  });

  it("supports several customer-console prefixes", () => {
    const prefixes = ["/admin/district", "/admin/school"];
    expect(safeReturnPath("/admin/school?period=30d&school=s1", prefixes)).toBe("/admin/school?period=30d&school=s1");
    expect(safeReturnPath("/admin/schools", prefixes)).toBeNull();
  });
});

describe("recordHref / withParams", () => {
  it("adds record + validated return context, keeping the console's own query", () => {
    expect(recordHref("/platform/support?tab=Open", "abc-123", { returnTo: "/platform?period=7d" })).toBe(
      "/platform/support?tab=Open&record=abc-123&from=%2Fplatform%3Fperiod%3D7d",
    );
  });

  it("returns null for an unsafe id instead of a guessed URL", () => {
    expect(recordHref("/platform/support", "../x")).toBeNull();
    expect(recordHref("/platform/support", undefined)).toBeNull();
  });

  it("keeps the hash and skips empty params", () => {
    expect(withParams("/a?b=1#h", { c: "2", d: null, e: "" })).toBe("/a?b=1&c=2#h");
  });
});

describe("reading params", () => {
  it("reads from URLSearchParams and Next searchParams records", () => {
    expect(readRecordParam(new URLSearchParams("record=abc"))).toBe("abc");
    expect(readRecordParam({ record: ["abc", "def"] })).toBe("abc");
    expect(readRecordParam({ record: "../x" })).toBeNull();
    expect(readReturnParam({ from: "/platform?period=24h" }, PLATFORM)).toBe("/platform?period=24h");
    expect(readReturnParam({ from: "//evil" }, PLATFORM)).toBeNull();
  });
});

describe("preserveNavParams", () => {
  it("keeps ?from= across a grid rewrite and lets the grid own its keys", () => {
    const grid = new URLSearchParams("tab=Escalated&q=login");
    const merged = preserveNavParams(grid, "?tab=Open&record=r1&from=%2Fplatform%3Fperiod%3D7d");
    expect(merged.get("tab")).toBe("Escalated");
    expect(merged.get("q")).toBe("login");
    expect(merged.get("from")).toBe("/platform?period=7d");
    // record is NOT preserved by default — closing the drawer clears it.
    expect(merged.get("record")).toBeNull();
  });
});

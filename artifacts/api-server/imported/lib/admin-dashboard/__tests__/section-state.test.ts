import { describe, expect, it } from "vitest";
import {
  composeAdminSection,
  failureAffects,
  worstFreshness,
  type AdminSectionSource,
} from "../section-state";

const src = (over: Partial<AdminSectionSource>): AdminSectionSource => ({
  id: "x",
  kind: "list",
  status: "ready",
  freshness: "live",
  ...over,
});

describe("customer-admin section state", () => {
  it("ranks freshness worst-first and ignores loading sources", () => {
    expect(worstFreshness(["live", "stale", "estimated"])).toBe("stale");
    expect(worstFreshness([])).toBeNull();
    const view = composeAdminSection([src({ id: "a", status: "loading", freshness: "unavailable" }), src({ id: "b" })]);
    expect(view.freshness).toBe("live");
    expect(view.failed).toBe(false);
  });

  it("a failed read is unavailable, never live", () => {
    const view = composeAdminSection([src({ id: "a", status: "failed", freshness: "live" })]);
    expect(view.freshness).toBe("unavailable");
    expect(view.failed).toBe(true);
    expect(view.allFailed).toBe(true);
  });

  it("couples figures to the failed read only when sourceIds match", () => {
    const failed = src({ id: "grid", sourceId: "district · learners", status: "failed" });
    const sources = [failed, src({ id: "strip", sourceId: "district · usage", kind: "summary" })];
    expect(composeAdminSection(sources, "district · learners").kpisAvailable).toBe(false);
    expect(composeAdminSection(sources, "district · usage").kpisAvailable).toBe(true);
    expect(composeAdminSection(sources, "district · usage").allFailed).toBe(false);
  });

  it("falls back to page level when either side has no sourceId", () => {
    expect(failureAffects(src({ status: "failed" }), "district · usage")).toBe(true);
    expect(failureAffects(src({ status: "failed", sourceId: "a" }), undefined)).toBe(true);
    expect(failureAffects(src({ status: "failed", sourceId: "a" }), "b")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { composeSection, failureAffects, worstFreshness, type SectionSource } from "@/lib/section-state";

const summary = (over: Partial<SectionSource> = {}): SectionSource => ({
  id: "summary", kind: "summary", status: "ready", freshness: "live", ...over,
});
const list = (over: Partial<SectionSource> = {}): SectionSource => ({
  id: "list", kind: "list", status: "ready", freshness: "live", ...over,
});

describe("section state composition (F12)", () => {
  it("summary live + list live → live, KPIs available, no banner", () => {
    expect(composeSection([summary(), list()])).toEqual({ freshness: "live", failed: false, kpisAvailable: true });
  });

  it("summary live + list failed → KPIs unavailable, chip unavailable, banner", () => {
    expect(composeSection([summary(), list({ status: "failed" })])).toEqual({
      freshness: "unavailable", failed: true, kpisAvailable: false,
    });
  });

  it("summary failed + list ready → still one failed section", () => {
    const v = composeSection([summary({ status: "failed" }), list()]);
    expect(v.failed).toBe(true);
    expect(v.kpisAvailable).toBe(false);
    expect(v.freshness).toBe("unavailable");
  });

  it("a loading list does not claim live or failed", () => {
    expect(composeSection([summary({ freshness: "stale" }), list({ status: "loading" })])).toEqual({
      freshness: "stale", failed: false, kpisAvailable: true,
    });
    expect(composeSection([list({ status: "loading" })]).freshness).toBeNull();
  });

  it("partial list degrades a live summary to partial", () => {
    expect(composeSection([summary(), list({ freshness: "partial" })]).freshness).toBe("partial");
  });

  it("worstFreshness orders live < estimated < stale < partial < unavailable", () => {
    expect(worstFreshness(["live", "estimated"])).toBe("estimated");
    expect(worstFreshness(["stale", "estimated", "live"])).toBe("stale");
    expect(worstFreshness(["partial", "stale"])).toBe("partial");
    expect(worstFreshness(["unavailable", "partial"])).toBe("unavailable");
    expect(worstFreshness([])).toBeNull();
  });

  it("no sources → nothing to claim", () => {
    expect(composeSection([])).toEqual({ freshness: null, failed: false, kpisAvailable: true });
  });

  describe("keyed per source", () => {
    const TENANTS = "admin-svc · tenants";
    const MODERATION = "admin-svc · moderation";

    it("same source fails → KPIs Unavailable, banner, chip unavailable", () => {
      const sources = [summary({ sourceId: TENANTS }), list({ sourceId: TENANTS, status: "failed" })];
      expect(composeSection(sources, TENANTS)).toEqual({ freshness: "unavailable", failed: true, kpisAvailable: false });
    });

    it("different source fails → KPIs keep their numbers, banner and worst chip stay page-wide", () => {
      const sources = [summary({ sourceId: TENANTS }), list({ sourceId: MODERATION, status: "failed" })];
      expect(composeSection(sources, TENANTS)).toEqual({ freshness: "unavailable", failed: true, kpisAvailable: true });
    });

    it("the summary's own failure still blanks it when a different list is fine", () => {
      const sources = [summary({ sourceId: TENANTS, status: "failed" }), list({ sourceId: MODERATION })];
      expect(composeSection(sources, TENANTS).kpisAvailable).toBe(false);
    });

    it("a list without an id falls back to page level: its failure blanks every summary", () => {
      const sources = [summary({ sourceId: TENANTS }), list({ status: "failed" })];
      expect(composeSection(sources, TENANTS).kpisAvailable).toBe(false);
    });

    it("a summary without an id falls back to page level: any failure blanks it", () => {
      const sources = [summary(), list({ sourceId: MODERATION, status: "failed" })];
      expect(composeSection(sources, undefined).kpisAvailable).toBe(false);
    });

    it("failureAffects matches ids exactly", () => {
      expect(failureAffects(list({ sourceId: TENANTS, status: "failed" }), TENANTS)).toBe(true);
      expect(failureAffects(list({ sourceId: MODERATION, status: "failed" }), TENANTS)).toBe(false);
      expect(failureAffects(list({ status: "failed" }), TENANTS)).toBe(true);
      expect(failureAffects(list({ sourceId: MODERATION, status: "failed" }), undefined)).toBe(true);
    });
  });
});

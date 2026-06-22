import { describe, it, expect } from "vitest";
import { flatten, missingKeys, setDeep, namespaceOf, loadCatalog, countArrayPaths, type Catalog } from "../catalog";

describe("catalog — flatten", () => {
  it("flattens nested keys, skips _meta, and ignores non-string leaves", () => {
    const cat: Catalog = {
      _meta: { note: "internal" },
      common: { actions: { save: "Save" }, count: 3 },
      learner: { stage: { takeBreak: "Take a break" } },
    };
    const flat = flatten(cat);
    expect(flat.get("common.actions.save")).toBe("Save");
    expect(flat.get("learner.stage.takeBreak")).toBe("Take a break");
    expect(flat.has("common.count")).toBe(false); // non-string leaf skipped
    expect([...flat.keys()].some((k) => k.startsWith("_meta"))).toBe(false);
  });

  it("flattens the real English catalog (sanity-checks wiring)", () => {
    const flat = flatten(loadCatalog("en"));
    expect(flat.size).toBeGreaterThan(2500); // the flat string surface (arrays excluded by design)
    expect(flat.get("learner.stage.takeBreak")).toBe("Take a break");
  });

  it("skips arrays by design — they are TMS-owned (wholesale-replaced by the runtime merge)", () => {
    const flat = flatten({ list: ["a", "b"], rows: [{ label: "x" }], s: "kept" });
    expect(flat.size).toBe(1);
    expect(flat.get("s")).toBe("kept");
  });

  it("counts excluded array paths so the boundary is visible", () => {
    expect(countArrayPaths({ a: ["x"], b: { c: ["y", "z"], d: "s" } })).toBe(2);
    expect(countArrayPaths(loadCatalog("en"))).toBeGreaterThan(100);
  });
});

describe("catalog — delta", () => {
  it("reports keys present in source but absent or blank in target", () => {
    const source = new Map([["a.x", "X"], ["a.y", "Y"], ["b", "B"]]);
    const target = new Map([["a.x", "Xz"], ["a.y", ""]]);
    expect(missingKeys(source, target).sort()).toEqual(["a.y", "b"]);
  });
});

describe("catalog — setDeep", () => {
  it("creates intermediate objects", () => {
    const cat: Catalog = {};
    setDeep(cat, "learner.stage.takeBreak", "Pause machen");
    expect((cat as any).learner.stage.takeBreak).toBe("Pause machen");
  });

  it("does not clobber sibling keys", () => {
    const cat: Catalog = { learner: { stage: { back: "Home" } } };
    setDeep(cat, "learner.stage.takeBreak", "Pause");
    expect((cat as any).learner.stage.back).toBe("Home");
    expect((cat as any).learner.stage.takeBreak).toBe("Pause");
  });

  it("derives the namespace from a dotted key", () => {
    expect(namespaceOf("learner.stage.takeBreak")).toBe("learner");
  });
});

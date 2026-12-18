// One known seed item compiles to the expected id, skill nodes and age band,
// and the science probe summary counts items per grade and check status.
// Run: vitest run --config compile-rebuild-content.vitest.config.ts
// (`describe`, `it` and `expect` are globals; the source repository has no node_modules.)
import { compilePack, loadSeedPack, summariseProbe } from "./compile-rebuild-content.js";

describe("compile-rebuild-content", () => {
  it("compiles math-g7-ccss-math-7-ee-b-3-independent from its seed", async () => {
    const source = await loadSeedPack("math-g7-lessons-fall-2026.ts");
    const result = compilePack(source);
    const item = result.items.find((i) => i.id === "math-g7-ccss-math-7-ee-b-3-independent");

    expect(item).toBeDefined();
    expect(item!.id).toBe("math-g7-ccss-math-7-ee-b-3-independent");
    expect(item!.activity.id).toBe(item!.id);
    expect(item!.skillNodes).toEqual(["ccss-math.7.EE.B.3"]);
    expect(item!.skillGraph).toBe("k12w1-math-k-8");
    expect(item!.subject).toBe("math");
    expect(item!.grade).toBe("7");
    expect(item!.ageBand).toBe("6-8");
    expect(item!.ageBandSource).toBe("band-tag");
    expect(item!.youngChildFraming).toBe(false);
    expect(item!.authoredBy).toBe("agent");
    expect(item!.check.specialistReview).toBe("unrecorded");

    // R-06: the seed's NON_VERBAL variant fails the level checks, so the
    // level is held and its variant is not written.
    expect(item!.heldLevels).toEqual(["NON_VERBAL"]);
    expect(item!.presentationLevels).toEqual(["STANDARD", "SUPPORTED", "LOW_VERBAL"]);
    expect(item!.activity.adaptations?.variants?.NON_VERBAL).toBeUndefined();
    expect(result.heldLevels.some((h) => h.itemId === item!.id && h.level === "NON_VERBAL")).toBe(true);
  });

  it("summarises the science probe per grade, in grade order", () => {
    const rows = summariseProbe({
      "1": { ageBand: "prek-2", targetCount: 5, items: [{ checkStatus: "agent_checked" }, { checkStatus: "agent_flagged" }] },
      prek: { ageBand: "prek-2", targetCount: 5, items: [{ checkStatus: "unchecked" }] },
    });

    expect(rows.map((r) => r.grade)).toEqual(["prek", "1"]);
    expect(rows[1]).toEqual({ grade: "1", ageBand: "prek-2", target: 5, items: 2, checked: 1, byCheckStatus: { agent_checked: 1, agent_flagged: 1 } });
  });

  it("refuses a probe file with an unknown grade key", () => {
    expect(() => summariseProbe({ "13": { items: [] } })).toThrow(/unknown grade keys: 13/);
  });
});

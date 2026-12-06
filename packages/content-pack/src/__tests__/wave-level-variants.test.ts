import { describe, expect, it } from "vitest";
import { SEEDED_PACKS, measureLevelClaims } from "../index.js";

describe("K12-9 LevelVariant v2 generation", () => {
  it("keeps unrevised non-verbal placeholders free of the standard task", () => {
    const pack = SEEDED_PACKS["life-skills-g10-lessons-fall-2026"]!;
    expect(pack.activities.length).toBeGreaterThan(0);
    for (const activity of pack.activities) {
      const variant = activity.adaptations?.variants?.NON_VERBAL;
      expect(variant?.authoredBy).toBe("template");
      expect(variant?.prompt).not.toContain(activity.prompt);
      expect(variant?.choices).toEqual([]);
      expect(variant?.assetRefs).toEqual([]);
    }
    expect(measureLevelClaims(pack).levels.NON_VERBAL.counted).toBe(0);
  });

  it("leaves pre-symbolic reading and writing claims out of the generated packs", () => {
    const packIds = [
      ...Array.from({ length: 9 }, (_, i) => `ela-g${i + 1}-lessons-fall-2026`),
      ...Array.from({ length: 8 }, (_, i) => `writing-g${i + 1}-lessons-fall-2026`),
    ];
    for (const id of packIds) {
      const pack = SEEDED_PACKS[id]!;
      expect(pack.unclaimedLevels?.PRE_SYMBOLIC, id).toMatch(/reading|writing/i);
      expect(measureLevelClaims(pack).levels.PRE_SYMBOLIC.claimed, id).toBe(0);
      for (const activity of pack.activities) {
        expect(activity.adaptations?.functioningLevels).not.toContain("PRE_SYMBOLIC");
      }
    }
    for (const id of ["ela-1-foundations-fall-2026", "ela-2-foundations-fall-2026", "writing-1-fall-2026", "writing-2-fall-2026"]) {
      const pack = SEEDED_PACKS[id]!;
      expect(pack.unclaimedLevels?.PRE_SYMBOLIC, id).toBeTruthy();
      expect(measureLevelClaims(pack).levels.PRE_SYMBOLIC.claimed, id).toBe(0);
    }
  });

  it("counts only the independently reviewed kindergarten math activities", () => {
    const pack = SEEDED_PACKS["math-k-gap-fall-2026"]!;
    const measure = measureLevelClaims(pack);
    const assets = new Set(pack.assets.map(({ id }) => id));
    expect(measure.findings).toEqual([]);
    expect(measure.levels.NON_VERBAL.countedBy.agent_checked).toBe(24);
    expect(measure.levels.PRE_SYMBOLIC.countedBy.agent_checked).toBe(24);
    for (const activity of pack.activities) {
      const { NON_VERBAL: nonVerbal, PRE_SYMBOLIC: preSymbolic } = activity.adaptations!.variants!;
      expect(nonVerbal?.assetRefs?.length).toBeGreaterThan(0);
      for (const asset of nonVerbal?.assetRefs ?? []) expect(assets.has(asset)).toBe(true);
      if (nonVerbal?.type === "tap") {
        expect(nonVerbal.choices).toHaveLength(2);
        expect(nonVerbal.choices?.filter(({ correct }) => correct)).toHaveLength(1);
      }
      expect(preSymbolic?.scoring).toBe("observational");
      expect(preSymbolic?.evidenceClaim?.demand).toBe("unscored_expression");
      expect(preSymbolic?.choices).toEqual([]);
      expect(preSymbolic?.assetRefs).toEqual([]);
    }
  });
});

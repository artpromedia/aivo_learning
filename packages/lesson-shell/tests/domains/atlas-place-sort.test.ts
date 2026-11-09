import { describe, expect, it } from "vitest";
import { atlasPlaceSortExample, atlasPlaceSortStateSchema, classifyAtlasCard, orderAtlasCards, placeSortAnswer, placeSortErrors, atlasSceneSchemaForKind, generateAtlasTeachingSegment, atlasMisconceptions, atlasExample, atlasAnswer } from "../../src/teaching/domains/atlas.js";

describe("Atlas categorical cards and sequences", () => {
  it("classifies by the explicit rule, not presentation, without mutation", () => {
    const s = atlasPlaceSortExample("goods_services", 1), before = structuredClone(s);
    expect(placeSortAnswer(s)).toBe("service");
    expect(classifyAtlasCard(s, s.cards[0]!)).toBe("goods");
    expect(placeSortAnswer({ ...s, cards: s.cards.map(c => ({ ...c, colour: "red", size: "small" })) })).toBe("service");
    expect(s).toEqual(before);
    expect(atlasMisconceptions("atlas_place_sort", s).some(d => d.misconceptionId === "service_as_object")).toBe(true);
  });
  it("orders by the supplied distinct numeric key, regardless of input order", () => {
    const s = atlasPlaceSortExample("daily_places_order"), before = structuredClone(s);
    expect(orderAtlasCards({ ...s, cards: [...s.cards].reverse() }).map(c => c.label)).toEqual(s.cards.map(c => c.label));
    expect(placeSortAnswer(s)).toBe("09:00 classroom → 12:00 lunch room → 14:00 library");
    expect(s).toEqual(before);
  });
  it("rejects empty, duplicate, unmatched, ambiguous and nonnumeric states", () => {
    const s = atlasPlaceSortExample("goods_services");
    expect(atlasPlaceSortStateSchema.safeParse({ ...s, cards: [] }).success).toBe(false);
    expect(atlasPlaceSortStateSchema.safeParse({ ...s, score: 1 }).success).toBe(false);
    expect(placeSortErrors({ ...s, cards: [s.cards[0]!, s.cards[0]!, s.cards[2]!] })).not.toEqual([]);
    expect(placeSortErrors({ ...s, target: "missing" })).not.toEqual([]);
    expect(placeSortErrors({ ...s, cards: s.cards.map(c => ({ ...c, attributes: {} })) })).not.toEqual([]);
    if (s.rule.mode !== "classify") throw new Error("Expected categories");
    expect(placeSortErrors({ ...s, rule: { ...s.rule, categories: [...s.rule.categories, { ...s.rule.categories[0]!, label: "duplicate match" }] } })).not.toEqual([]);
    const seq = atlasPlaceSortExample("daily_places_order");
    expect(placeSortErrors({ ...seq, cards: seq.cards.map(c => ({ ...c, attributes: { order: 1 } })) })).not.toEqual([]);
  });
  it("rejects tampered category answers and does not turn a view change into a fresh task", () => {
    const segment = generateAtlasTeachingSegment({ kind: "atlas_place_sort", focus: "goods_services", family: "ATL-08", title: "Goods and services", context: "Compare supplied offers." }, { segmentId: "sort" })!;
    expect(segment).not.toBeNull();
    const m = segment.model, schema = atlasSceneSchemaForKind("atlas_place_sort");
    expect(schema.safeParse(m).success).toBe(true);
    expect(schema.safeParse({ ...m, guided: { ...m.guided, correct: 0 } }).success).toBe(false);
    expect(schema.safeParse({ ...m, misconception: { ...m.misconception, fresh: { ...m.guided, state: { ...m.guided.state, view: "steps" } } } }).success).toBe(false);
  });
  it("varies regional extremes and keeps range distractor endpoints among observed values", () => {
    const states = [0, 1, 2].map(i => atlasExample("atlas_region_compare", "average_hides_variation", i));
    expect(new Set(states.map(s => s.regions[0]!.members.map(m => m.value).indexOf(Math.min(...s.regions[0]!.members.map(m => Number(m.value)))))).size).toBeGreaterThan(1);
    expect(new Set(states.map(s => atlasAnswer("atlas_region_compare", s))).size).toBe(3);
    for (const s of states) for (const d of atlasMisconceptions("atlas_region_compare", s)) {
      if (d.misconceptionId === "average_is_everyone") { expect(d.label).toMatch(/^all places:/); continue; }
      const endpoints = d.label.split(" to ").map(Number), values = s.regions[0]!.members.map(m => m.value);
      expect(endpoints.every(v => values.includes(v))).toBe(true);
      expect(endpoints[0]).toBeLessThan(endpoints[1]!);
    }
  });
});

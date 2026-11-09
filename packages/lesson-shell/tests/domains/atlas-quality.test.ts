import { describe, expect, it } from "vitest";
import { ATLAS_MODEL_KINDS, atlasAnswer, atlasCopy, atlasExample, atlasGuidedChoices, atlasHasBinaryAnswers, atlasLessonCopy, atlasMisconceptions, atlasSceneSchemaForKind, atlasStateErrors, atlasStateIdentity, atlasStateSchemas, generateAtlasTeachingSegment, gridRef, positionWord, type AtlasState, type AtlasTopicSpec } from "../../src/teaching/domains/atlas.js";

export const ATLAS_BANNED_PHRASES = ["this model gives", "the result is", "a reader claims", "fits this model", "fit this model", "read the same values as a table"];

function stateTokens(state: AtlasState): string[] {
  if ("cards" in state) return [state.setting, ...state.cards.map(c => c.label)];
  if ("features" in state) return [...state.features.flatMap(f => [f.name, f.symbol, gridRef(f)]), ...(state.beacons ?? []).flatMap(b => [b.name, gridRef(b)])];
  if ("edges" in state) return state.nodes.map(n => n.name);
  if ("points" in state) return state.points.flatMap(p => [p.name, String(Math.abs(p.lat)), String(Math.abs(p.lon))]);
  if ("temps" in state) return ["January", "December", String(state.latitude), String(state.dailyTemp)];
  if ("elevations" in state) return [...state.profile.flatMap(p => [String(p.metres), String(p.distanceKm)]), ...state.elevations.flat().map(String), ...(state.routeProfiles ?? []).map(r => r.name)];
  if ("cells" in state) return [...state.requiredLayers, ...state.cells.map(c => c.key), String(state.cells.length), "A1"];
  if ("series" in state) return [...state.series.flatMap(p => [String(p.year), String(p.total)]), ...state.zones.map(z => z.name), ...state.pyramid.map(p => p.ageBand), ...state.factors.map(f => f.label), String(state.birthRate)];
  if ("links" in state) return state.nodes.map(n => n.label);
  if ("regions" in state) return state.regions.flatMap(r => [r.name, ...r.members.map(m => m.name)]);
  return [...state.options.map(o => o.name), ...state.criteria.map(c => c.name), ...state.stakeholders.map(r => r.name), String(state.supply)];
}

export function assertAtlasQuality(spec: AtlasTopicSpec) {
  const segment = generateAtlasTeachingSegment(spec, { segmentId: "quality" });
  expect(segment, `${spec.kind}: ${spec.focus}`).not.toBeNull();
  const m = segment!.model, demo = m.beats[0]!.state, guided = m.guided, fresh = m.misconception.fresh;
  expect(m.beats.length).toBeGreaterThanOrEqual(4);
  expect(m.beats.length).toBeLessThanOrEqual(6);
  expect(atlasAnswer(spec.kind, guided.state)).not.toBe(atlasAnswer(spec.kind, demo));
  expect(atlasAnswer(spec.kind, fresh.state)).not.toBe(atlasAnswer(spec.kind, guided.state));
  if (!atlasHasBinaryAnswers(fresh.state)) expect(atlasAnswer(spec.kind, fresh.state)).not.toBe(atlasAnswer(spec.kind, demo));
  expect(atlasStateIdentity(fresh.state)).not.toBe(atlasStateIdentity(guided.state));
  expect(atlasStateIdentity(fresh.state)).not.toBe(atlasStateIdentity(demo));
  for (const text of atlasCopy(segment!)) for (const phrase of ATLAS_BANNED_PHRASES) expect(text.toLowerCase()).not.toContain(phrase);
  for (const g of [guided, fresh]) {
    expect(stateTokens(g.state).some(t => g.prompt.includes(t)), g.prompt).toBe(true);
    const choices = atlasGuidedChoices(spec.kind, g.state)!;
    expect(choices.map(c => c.label)).toEqual(g.choices.map(c => c.label));
    expect(choices.filter(c => c.misconceptionId)).toHaveLength(2);
    for (const c of choices.filter(c => c.misconceptionId)) {
      expect(atlasMisconceptions(spec.kind, g.state)).toContainEqual(expect.objectContaining({ label: c.label, misconceptionId: c.misconceptionId }));
      expect(JSON.stringify(g.choices)).not.toContain(c.misconceptionId);
    }
    for (const hint of g.hints) expect(hint).not.toContain(g.choices[g.correct]!.label);
  }
  expect(m.misconception.prompt).toContain("Sam");
  expect(m.misconception.prompt).not.toMatch(/Sam studies|\bI (?:used|added|ignored|assumed|chose|gave|treated|decided|kept|selected|compared|averaged|matched|multiplied|stopped)\b/);
  expect(m.misconception.feedbackYes).not.toMatch(/^Not here\./);
  expect(m.misconception.feedbackNo).not.toMatch(/^Sam's claim does not hold\./);
  expect(stateTokens(m.misconception.state).some(t => m.misconception.prompt.includes(t))).toBe(true);
  expect(m.misconception.prompt).toContain(atlasMisconceptions(spec.kind, m.misconception.state)[0]!.reasoning);
  for (const beat of m.misconception.reteach) {
    expect(["table", "steps"]).toContain(beat.state.view);
    expect(atlasStateIdentity(beat.state)).toBe(atlasStateIdentity(demo));
    expect(m.beats.map(b => b.caption)).not.toContain(beat.caption);
  }
}

describe("Atlas authored teaching quality", () => {
  for (const kind of ATLAS_MODEL_KINDS) for (const focus of atlasStateSchemas[kind].shape.focus.options) it(`${kind}: ${focus}`, () => {
    assertAtlasQuality({ kind, focus, family: "ATL-01", title: "Explore a fictional place", context: "Compare fictional examples." } as AtlasTopicSpec);
  });

  it("rejects fresh-answer reuse even when irrelevant state values or view differ", () => {
    const spec = { kind: "atlas_grid_map", focus: "map_key", family: "ATL-01", title: "Use a key", context: "Explore a fictional map." } as const;
    const m = generateAtlasTeachingSegment(spec, { segmentId: "key" })!.model;
    const schema = atlasSceneSchemaForKind(spec.kind);
    for (const original of [m.beats[0]!.state, m.guided.state]) {
      const reused = { ...original, kmPerCell: 7, view: "table" as const };
      const answer = atlasAnswer(spec.kind, reused as never);
      const bad = { ...m, misconception: { ...m.misconception, fresh: { ...m.misconception.fresh, state: reused, choices: [{ label: "other place" }, { label: answer }, { label: "another place" }], correct: 1 } } };
      expect(schema.safeParse(bad).success).toBe(false);
    }
    expect(schema.safeParse({ ...m, misconception: { ...m.misconception, reteach: m.misconception.reteach.map(b => ({ ...b, state: { ...b.state, view: "map" } })) } }).success).toBe(false);
  });

  it("keeps the binary exception narrow and uses genuinely different states", () => {
    const s = generateAtlasTeachingSegment({ kind: "atlas_decision_matrix", focus: "hazard_vs_disaster", family: "ATL-11", title: "Hazard and exposure", context: "Compare exposure." }, { segmentId: "binary" })!;
    expect(atlasAnswer(s.model.kind, s.model.beats[0]!.state)).toBe(atlasAnswer(s.model.kind, s.model.misconception.fresh.state));
    expect(atlasSceneSchemaForKind(s.model.kind).safeParse(s.model).success).toBe(true);
    const demo = s.model.beats[0]!.state, fresh = s.model.misconception.fresh.state;
    expect("options" in demo && "options" in fresh && demo.options[0]!.name !== fresh.options[0]!.name).toBe(true);
    expect(atlasLessonCopy(s.model.kind, fresh).prompt).not.toBe(atlasLessonCopy(s.model.kind, demo).prompt);
    expect(atlasHasBinaryAnswers(atlasExample("atlas_grid_map", "map_key"))).toBe(false);
    expect(atlasHasBinaryAnswers(atlasExample("atlas_grid_map", "land_water"))).toBe(false);
    expect(atlasHasBinaryAnswers(atlasExample("atlas_region_compare", "claim_uniform"))).toBe(false);
  });

  it("computes all six position relations, including strict between and edge adjacency", () => {
    const a = { col: 2, row: 2 };
    expect(positionWord(a, { col: 1, row: 2 })).toBe("left");
    expect(positionWord(a, { col: 3, row: 2 })).toBe("right");
    expect(positionWord(a, { col: 2, row: 1 })).toBe("above");
    expect(positionWord(a, { col: 2, row: 3 })).toBe("below");
    expect(positionWord(a, { col: 3, row: 2 }, "next_to")).toBe("next to");
    expect(positionWord(a, { col: 3, row: 3 }, "next_to")).toBe("not next to");
    expect(positionWord(a, a, "next_to")).toBe("not next to");
    expect(positionWord(a, { col: 3, row: 2 }, "between", { col: 4, row: 2 })).toBe("between");
    expect(positionWord(a, { col: 3, row: 3 }, "between", { col: 4, row: 4 })).toBe("between");
    expect(positionWord(a, a, "between", { col: 4, row: 2 })).toBe("not between");
    expect(positionWord(a, { col: 3, row: 3 }, "between", { col: 4, row: 2 })).toBe("not between");
    expect(() => positionWord(a, { col: 3, row: 2 }, "between")).toThrow("Between needs two reference places");
    const s = { ...atlasExample("atlas_grid_map", "position_words"), positionRelation: "between" as const };
    expect(atlasStateErrors("atlas_grid_map", s)).toContain("Between needs a distinct third reference place");
    expect(atlasStateErrors("atlas_grid_map", { ...s, between: "unknown" })).toContain("Between needs a distinct third reference place");
    expect(atlasStateSchemas.atlas_grid_map.safeParse({ ...s, positionRelation: "nearish" }).success).toBe(false);
  });

  it("distinguishes an equal climate mean without rounding one chart differently", () => {
    const s = atlasExample("atlas_climate_chart", "latitude_warmth", 1);
    expect(atlasAnswer("atlas_climate_chart", { ...s, otherTemps: [...s.temps] })).toBe("same mean");
  });

  it("uses three distinct named water features and regional counterexamples without ambiguous states", () => {
    const water = [0, 1, 2].map(v => atlasExample("atlas_grid_map", "land_water", v));
    expect(new Set(water.map(s => atlasAnswer("atlas_grid_map", s))).size).toBe(3);
    expect(atlasStateErrors("atlas_grid_map", water[0]!)).toEqual([]);
    const dry = { ...water[0]!, features: water[0]!.features.map(f => ({ ...f, symbol: "park" as const })) };
    expect(atlasStateErrors("atlas_grid_map", dry)).toContain("Identify-water question needs exactly one water feature");
    const wet = { ...dry, features: dry.features.map(f => ({ ...f, symbol: "lake" as const })) };
    expect(atlasStateErrors("atlas_grid_map", wet)).toContain("Identify-water question needs exactly one water feature");
    expect(atlasAnswer("atlas_grid_map", { ...water[0]!, landWaterQuestion: "classify" })).toBe("water");
    const regions = [0, 1, 2].map(v => atlasExample("atlas_region_compare", "claim_uniform", v));
    expect(new Set(regions.map(s => atlasAnswer("atlas_region_compare", s))).size).toBe(3);
    expect(atlasStateErrors("atlas_region_compare", regions[0]!)).toEqual([]);
    const uniform = structuredClone(regions[0]!);
    uniform.regions[0]!.members.forEach(m => { m.value = uniform.claim; });
    expect(atlasStateErrors("atlas_region_compare", uniform)).toContain("Counterexample question needs exactly one exception");
    uniform.regions[0]!.members.forEach(m => { m.value = Number(uniform.claim) + 1; });
    expect(atlasStateErrors("atlas_region_compare", uniform)).toContain("Counterexample question needs exactly one exception");
    expect(atlasAnswer("atlas_region_compare", { ...regions[0]!, uniformQuestion: "check_all" })).toBe("not every member fits");
  });

  it("returns null rather than generic copy for malformed or insufficient authored states", () => {
    const state = atlasExample("atlas_grid_map", "map_key");
    const spec = { kind: "atlas_grid_map", focus: "map_key", family: "ATL-01", title: "Use a key", context: "Explore." } as const;
    expect(generateAtlasTeachingSegment({ ...spec, states: [state, state, state] }, { segmentId: "same" })).toBeNull();
    expect(generateAtlasTeachingSegment({ ...spec, states: [{ ...state, features: [] }, state, state] }, { segmentId: "empty" })).toBeNull();
    expect(() => atlasLessonCopy("atlas_grid_map", { ...state, focus: "unknown" } as never)).toThrow("No authored Atlas copy");
  });
});

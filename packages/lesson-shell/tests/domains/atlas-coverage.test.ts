import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ATLAS_MODEL_KINDS, ATLAS_TOPIC_MAP, atlasAnswer, atlasCopy, atlasHasBinaryAnswers, generateAtlasTeachingSegment, gridRef, resolveAtlasTopic, type AtlasState } from "../../src/teaching/domains/atlas.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string; subject: string; universeRefs?: string[] }[] });
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/geography.json", import.meta.url), "utf8")) as { entries: { id: string }[] };
const geography = catalogue.skills.filter(s => s.subject === "geography");

function promptFeatures(state: AtlasState): string[] {
  if ("cards" in state) return [state.setting, ...state.cards.map(c => c.label)];
  if ("features" in state) return [...state.features.flatMap(f => [f.name, gridRef(f)]), ...(state.beacons ?? []).flatMap(b => [b.name, gridRef(b)])];
  if ("edges" in state) return state.nodes.map(n => n.name);
  if ("points" in state) return state.points.flatMap(p => [p.name, String(Math.abs(p.lat)), String(Math.abs(p.lon))]);
  if ("temps" in state) return ["January", "December", String(state.latitude), String(state.dailyTemp)];
  if ("elevations" in state) return [gridRef(state.start), ...state.profile.map(p => String(p.distanceKm)), ...(state.routeProfiles ?? []).map(r => r.name)];
  if ("cells" in state) return [gridRef(state.cells[0]!), ...state.requiredLayers, ...state.cells.map(c => c.key), String(state.radiusKm)];
  if ("series" in state) return [...state.series.map(p => String(p.year)), ...state.zones.map(z => z.name), ...state.pyramid.map(p => p.ageBand), ...state.factors.map(f => f.label), String(state.birthRate)];
  if ("links" in state) return state.nodes.map(n => n.label);
  if ("regions" in state) return state.regions.map(r => r.name);
  return [...state.options.map(o => o.name), ...state.criteria.map(c => c.name), ...state.stakeholders.map(r => r.name), String(state.supply)];
}

describe("Atlas geography catalogue", () => {
  it("accounts for every canonical skill and resolves its universe references", () => {
    expect(geography).toHaveLength(256);
    expect(ATLAS_TOPIC_MAP).toHaveLength(256);
    expect(new Set(ATLAS_TOPIC_MAP.map(r => r.skillId)).size).toBe(256);
    for (const skill of geography) {
      const row = ATLAS_TOPIC_MAP.find(r => r.skillId === skill.id)!;
      expect(row, skill.id).toBeDefined();
      expect(row.universeRefs).toEqual(skill.universeRefs ?? []);
      for (const ref of row.universeRefs) expect(universe.entries.some(e => e.id === ref), ref).toBe(true);
      if (row.status === "unresolved") expect(row.reason).toBeTruthy();
      else {
        expect(resolveAtlasTopic([skill.id])).toBe(row);
        for (const ref of row.universeRefs) expect(resolveAtlasTopic([ref])).toBeDefined();
      }
    }
  });

  it("has no unresolved or non-renderable curriculum rows", () => {
    const failures: string[] = [];
    for (const row of ATLAS_TOPIC_MAP) {
      if (!row.spec || row.status !== "mapped") { failures.push(`${row.skillId}: ${row.reason}`); continue; }
      const segment = generateAtlasTeachingSegment(row.spec, { segmentId: "coverage" });
      if (!isRenderableTeachingSegment(segment, ATLAS_MODEL_KINDS)) failures.push(`${row.skillId}: non-renderable`);
    }
    expect(failures, failures.join("\n")).toEqual([]);
  });

  for (const row of ATLAS_TOPIC_MAP.filter(r => r.spec)) it(`copy: ${row.skillId}`, () => {
    const segment = generateAtlasTeachingSegment(row.spec!, { segmentId: "copy" });
    expect(segment, row.skillId).not.toBeNull();
    const m = segment!.model, kind = row.spec!.kind;
    const demo = atlasAnswer(kind, m.beats[0]!.state), guided = atlasAnswer(kind, m.guided.state), fresh = atlasAnswer(kind, m.misconception.fresh.state);
    expect(guided).not.toBe(demo);
    expect(fresh).not.toBe(guided);
    if (!atlasHasBinaryAnswers(m.misconception.fresh.state)) expect(fresh).not.toBe(demo);
    for (const g of [m.guided, m.misconception.fresh]) expect(promptFeatures(g.state).some(f => g.prompt.includes(f)), g.prompt).toBe(true);
    for (const copy of atlasCopy(segment!)) {
      for (const phrase of ["this model gives", "the result is", "a reader claims", "fits this model", "fit this model", "read the same values as a table"]) expect(copy.toLowerCase()).not.toContain(phrase);
      expect(copy.length).toBeLessThanOrEqual(280);
      expect(copy).not.toMatch(/\bundefined\b|\bNaN\b|[a-z]+_[a-z]+|aivo\.|ATL-\d|atlas_/);
    }
    for (const g of [segment!.model.guided, segment!.model.misconception.fresh]) for (const c of g.choices) expect(c.label).not.toMatch(/correct answer|the answer is|choose this|right choice/i);
    if (["PRE_K", "PreK", "K", "1", "2"].includes(row.grade)) for (const b of segment!.model.beats) for (const sentence of b.caption.split(/[.!?]/).filter(Boolean)) expect(sentence.trim().split(/\s+/).length).toBeLessThanOrEqual(20);
  });
});

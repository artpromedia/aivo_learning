import { describe, expect, it } from "vitest";
import { ATLAS_MODEL_KINDS, ATLAS_TOPIC_MAP, atlasInputLabels, atlasStateSchemas, atlasMisconceptions, atlasPlaceSortExample, atlasLessonCopy, generateAtlasTeachingSegment, gridRef, type AtlasTopicSpec } from "../../src/teaching/domains/atlas.js";

describe("Atlas visible task inputs", () => {
  for (const kind of ATLAS_MODEL_KINDS) for (const focus of atlasStateSchemas[kind].shape.focus.options) it(`${kind}: ${focus} exposes labelled givens`, () => {
    const spec = { kind, focus, family: "ATL-01", title: "Input audit", context: "Use the supplied labelled inputs." } as AtlasTopicSpec;
    const segment = generateAtlasTeachingSegment(spec, { segmentId: "inputs" });
    expect(segment, `${kind}: ${focus}`).not.toBeNull();
    for (const g of [segment!.model.guided, segment!.model.misconception.fresh]) {
      expect(g.state.inputLabels).toEqual([...atlasInputLabels(kind, g.state), ...(g.state.contextNotes ?? [])]);
      expect(g.state.inputLabels!.length).toBeGreaterThan(0);
      const labels = g.state.inputLabels!.join(" ");
      if ("beacons" in g.state && g.state.beacons) for (const b of g.state.beacons) {
        expect(g.prompt).toContain(b.name); expect(g.prompt).toContain(gridRef(b)); expect(g.prompt).toContain(`√${b.radiusSquared}`);
      }
      if ("edges" in g.state) for (const e of g.state.edges) { expect(labels).toContain(`${e.km} km`); expect(labels).toContain(`${e.minutes} min`); }
      if ("points" in g.state) for (const p of g.state.points) { expect(labels).toContain(`latitude ${p.lat}°`); expect(labels).toContain(`longitude ${p.lon}°`); }
      if ("temps" in g.state) { expect(labels).toContain(g.state.temps.join(", ")); expect(labels).toContain(g.state.precip.join(", ")); }
      if ("elevations" in g.state) { expect(labels).toContain(`contour interval ${g.state.contourInterval}`); for (const p of g.state.profile) expect(labels).toContain(`${p.distanceKm} km: ${p.metres} m`); }
      if ("cells" in g.state) { expect(labels).toContain(`radius ${g.state.radiusKm} km`); for (const c of g.state.cells) expect(labels).toContain(`${c.people} people, ${c.areaKm2} km²`); }
      if ("series" in g.state) for (const p of g.state.series) expect(labels).toContain(`${p.year}: ${p.total} total people, ${p.urban} urban`);
      if ("scores" in g.state) for (const c of g.state.criteria) expect(labels).toContain(`${c.name}: weight ${c.weight}, alternative ${c.alternateWeight}`);
      if ("cards" in g.state) for (const c of g.state.cards) expect(labels).toContain(c.description);
      if ("links" in g.state) for (const e of g.state.links) expect(labels).toContain(`${g.state.nodes.find(n => n.id === e.from)!.label} → ${g.state.nodes.find(n => n.id === e.to)!.label}`);
      if ("regions" in g.state) for (const r of g.state.regions) for (const m of r.members) expect(labels).toContain(`${m.name}: ${m.value}; before ${m.before}, after ${m.after}`);
    }
  });
  it("does not select invisible colour or size differences as misconceptions", () => {
    const s = atlasPlaceSortExample("goods_services");
    s.cards.forEach(c => { c.colour = "blue"; c.size = "small"; });
    expect(atlasMisconceptions("atlas_place_sort", s).map(d => d.misconceptionId)).not.toContain("sorted_by_colour");
    expect(atlasMisconceptions("atlas_place_sort", s).map(d => d.misconceptionId)).not.toContain("sorted_by_size");
  });
  it("authors distinct reasoning tools and questions for every place-sort focus", () => {
    const tools = new Set<string>();
    for (const focus of atlasStateSchemas.atlas_place_sort.shape.focus.options) {
      const copy = atlasLessonCopy("atlas_place_sort", atlasPlaceSortExample(focus));
      expect(copy.prompt).not.toContain("Which group follows the rule?");
      expect(tools.has(copy.captions[1]), focus).toBe(false); tools.add(copy.captions[1]);
    }
  });
  it("gives early card sorts a single short concrete Sam sentence", () => {
    for (const row of ATLAS_TOPIC_MAP.filter(r => r.kind === "atlas_place_sort" && ["PRE_K", "K", "1"].includes(r.grade))) {
      const m = generateAtlasTeachingSegment(row.spec!, { segmentId: "early" })!.model;
      expect(m.misconception.prompt.trim().split(/(?<=[.!?])\s+/)).toHaveLength(1);
      expect(m.misconception.prompt.split(/\s+/).length).toBeLessThanOrEqual(30);
      expect(m.misconception.prompt).not.toContain("Do you agree?");
    }
  });
});

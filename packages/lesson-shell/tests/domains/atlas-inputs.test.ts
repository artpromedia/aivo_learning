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
      if ("edges" in g.state) {
        for (const n of g.state.nodes) expect(labels).toContain(n.name);
        for (const n of g.state.nodes) expect(labels).not.toContain(`${n.name}: ${gridRef(n)}`);
        if (g.state.focus !== "turn_sequence") for (const e of g.state.edges) { expect(labels).toContain(`${e.km} km`); expect(labels).toContain(`${e.minutes} min`); }
      }
      if ("points" in g.state) for (const p of g.state.points) { expect(labels).toContain(`latitude ${p.lat}°`); expect(labels).toContain(`longitude ${p.lon}°`); }
      if ("temps" in g.state) { expect(labels).toContain(g.state.temps.join(", ")); expect(labels).toContain(g.state.precip.join(", ")); }
      if ("elevations" in g.state && g.state.focus !== "highest_route") { expect(labels).toContain(`contour interval ${g.state.contourInterval}`); for (const p of g.state.profile) expect(labels).toContain(`${p.distanceKm} km: ${p.metres} m`); }
      if ("cells" in g.state) {
        for (const c of g.state.cells) expect(labels).toContain(c.key);
        if (g.state.focus === "buffer_count") { expect(labels).toContain(`radius ${g.state.radiusKm} km`); for (const c of g.state.cells) expect(labels).toContain(`column ${c.col}, row ${c.row}`); }
        if (g.state.focus === "density") for (const c of g.state.cells) expect(labels).toContain(`${c.people} people, ${c.areaKm2} km²`);
        if (g.state.focus === "land_cover_change") for (const c of g.state.cells) expect(labels).toContain(`before ${c.before}, after ${c.after}`);
        if (g.state.focus === "join_records") for (const r of g.state.records) expect(labels).toContain(`Record ${r.key}: ${r.value}`);
        if (["overlay_all_pass", "choropleth_class", "data_quality"].includes(g.state.focus)) for (const c of g.state.cells) for (const k of g.state.requiredLayers) expect(labels).toContain(`${k}=${c.layers[k] ?? "missing"}`);
      }
      if ("series" in g.state) {
        if (["growth_rate", "urban_share_change"].includes(g.state.focus)) for (const p of g.state.series) expect(labels).toContain(`${p.year}: ${p.total} total people, ${p.urban} urban`);
        if (g.state.focus === "density") for (const z of g.state.zones) expect(labels).toContain(`${z.name}: ${z.people} people, ${z.areaKm2} km²`);
        if (g.state.focus === "pyramid_read") for (const p of g.state.pyramid) expect(labels).toContain(`${p.ageBand}: male ${p.male}, female ${p.female}`);
        if (g.state.focus === "transition_stage") expect(labels).toContain(`Birth rate ${g.state.birthRate}, death rate ${g.state.deathRate}`);
        if (g.state.focus === "push_pull_sort") for (const f of g.state.factors) expect(labels).toContain(f.label);
      }
      if ("routeProfiles" in g.state) for (const r of g.state.routeProfiles ?? []) for (const p of r.profile) expect(labels).toContain(`${r.name} at ${p.distanceKm} km: ${p.metres} m`);
      if ("scores" in g.state) {
        if (["weighted_total", "rank_change_when_weights_change"].includes(g.state.focus)) for (const c of g.state.criteria) expect(labels).toContain(`${c.name}: weight ${c.weight}, alternative ${c.alternateWeight}`);
        if (["risk_index", "hazard_vs_disaster"].includes(g.state.focus)) for (const o of g.state.options) expect(labels).toContain(`${o.name}: hazard ${o.hazard}, exposure ${o.exposure}, vulnerability ${o.vulnerability}`);
        if (g.state.focus === "cost_benefit_who_pays") for (const p of g.state.stakeholders) expect(labels).toContain(`${p.name}: cost ${p.cost}, benefit ${p.benefit}`);
        if (g.state.focus === "carrying_capacity") expect(labels).toContain(`Supply ${g.state.supply}, demand ${g.state.demand}, annual growth ${g.state.annualGrowth}%`);
      }
      if ("cards" in g.state) for (const c of g.state.cards) expect(labels).toContain(c.description);
      if ("links" in g.state) for (const e of g.state.links) expect(labels).toContain(`${g.state.nodes.find(n => n.id === e.from)!.label} → ${g.state.nodes.find(n => n.id === e.to)!.label}`);
      if ("regions" in g.state) {
        if (g.state.focus === "sharpest_contrast") for (const [i, r] of g.state.regions.entries()) for (const [j, a] of g.state.attributes.entries()) expect(labels).toContain(`${r.name}, ${a.name}: ${g.state.values[i]![j]}`);
        else if (["claim_uniform", "average_hides_variation"].includes(g.state.focus)) for (const m of g.state.regions[g.state.target]!.members) expect(labels).toContain(`${m.name}: ${m.value}`);
        else for (const r of g.state.regions) for (const m of r.members) expect(labels).toContain(m.name);
      }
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

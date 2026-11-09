import { z } from "zod";
import { ATLAS_MODEL_KINDS, atlasAnswer, atlasStateSchemas, type AtlasModelKind, type AtlasStates, type AtlasFamilyId } from "./atlas-engines.js";

export function atlasStateErrors<K extends AtlasModelKind>(kind: K, state: AtlasStates[K]): string[] {
  const errors: string[] = [];
  const unique = (ids: string[]) => new Set(ids).size === ids.length;
  const refs = (ids: string[], ...values: string[]) => unique(ids) && values.every(id => ids.includes(id));
  switch (kind) {
    case "atlas_grid_map": { const s = state as AtlasStates["atlas_grid_map"]; if (!refs(s.features.map(f => f.id), s.from, s.to) || s.from === s.to || s.features.some(f => f.col >= s.cols || f.row >= s.rows)) errors.push("Invalid grid references"); break; }
    case "atlas_route": { const s = state as AtlasStates["atlas_route"]; if (!refs(s.nodes.map(n => n.id), s.from, s.to, ...s.edges.flatMap(e => [e.from, e.to])) || s.from === s.to || s.removedEdge !== undefined && s.removedEdge >= s.edges.length) errors.push("Invalid network references"); break; }
    case "atlas_lat_long": { const s = state as AtlasStates["atlas_lat_long"]; if (!refs(s.points.map(p => p.id), s.from, s.to) || s.from === s.to || s.points.some(p => p.lat % s.step || p.lon % s.step)) errors.push("Point is not on the graticule"); break; }
    case "atlas_elevation": { const s = state as AtlasStates["atlas_elevation"]; if (s.elevations.some(row => row.length !== s.elevations[0]!.length) || s.elevations[s.start.row]?.[s.start.col] === undefined || s.profile.slice(1).some((p, i) => p.distanceKm <= s.profile[i]!.distanceKm)) errors.push("Invalid terrain dimensions or profile distances"); break; }
    case "atlas_data_layers": { const s = state as AtlasStates["atlas_data_layers"]; if (!unique(s.cells.map(c => c.key)) || !unique(s.records.map(r => r.key))) errors.push("Duplicate join keys"); if (s.focus === "choropleth_class" && !s.cells.some(c => typeof c.layers[s.requiredLayers[0]!] === "number")) errors.push("No numeric layer values"); break; }
    case "atlas_population": { const s = state as AtlasStates["atlas_population"]; if (s.series.some(p => p.urban > p.total) || s.series.slice(1).some((p, i) => p.year <= s.series[i]!.year) || !s.pyramid.some(p => p.male + p.female > 0)) errors.push("Invalid population totals or dates"); break; }
    case "atlas_flow_chain": { const s = state as AtlasStates["atlas_flow_chain"]; if (!refs(s.nodes.map(n => n.id), s.source, s.removed, ...s.links.flatMap(e => [e.from, e.to]))) errors.push("Invalid flow references"); break; }
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"]; if (s.target >= s.regions.length || s.values.length !== s.regions.length || s.values.some(row => row.length !== s.attributes.length) || s.focus === "average_hides_variation" && s.regions[s.target]!.members.some(m => typeof m.value !== "number")) errors.push("Invalid region matrix"); break; }
    case "atlas_decision_matrix": { const s = state as AtlasStates["atlas_decision_matrix"]; if (s.scores.length !== s.options.length || s.scores.some(row => row.length !== s.criteria.length)) errors.push("Invalid decision matrix"); break; }
  }
  return errors;
}

export type AtlasBeat<S> = { id: string; caption: string; why?: string; state: S };
export type AtlasGuided<S> = { id: string; prompt: string; state: S; choices: { label: string }[]; correct: number; hints: string[]; right: string };
export type AtlasScene<K extends AtlasModelKind = AtlasModelKind> = {
  kind: K; construct: string; family: AtlasFamilyId; beats: AtlasBeat<AtlasStates[K]>[];
  guided: AtlasGuided<AtlasStates[K]>;
  misconception: { id: string; prompt: string; state: AtlasStates[K]; claim: string; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: AtlasBeat<AtlasStates[K]>[]; fresh: AtlasGuided<AtlasStates[K]> };
};
export type AtlasTeachingSegment = { version: "teaching-segment/v1"; segmentId: string; domain: "geography"; path?: string; model: AtlasScene };

export function atlasSceneSchemaForKind<K extends AtlasModelKind>(kind: K): z.ZodType<AtlasScene<K>> {
  const baseState: z.ZodTypeAny = atlasStateSchemas[kind];
  const state = baseState.superRefine((s, ctx) => {
    for (const message of atlasStateErrors(kind, s as AtlasStates[K])) ctx.addIssue({ code: "custom", message });
  });
  const copy = z.string().min(1).max(280);
  const beat = z.object({ id: z.string().min(1).max(40), caption: copy, why: copy.optional(), state }).strict();
  const guided = z.object({ id: z.string().min(1).max(40), prompt: copy, state, choices: z.array(z.object({ label: z.string().min(1).max(120) }).strict()).length(3), correct: z.number().int().min(0).max(2), hints: z.array(copy).max(3), right: copy }).strict();
  return z.object({ kind: z.literal(kind), construct: z.string().min(1).max(60), family: z.enum(["ATL-01", "ATL-02", "ATL-03", "ATL-04", "ATL-05", "ATL-06", "ATL-07", "ATL-08", "ATL-09", "ATL-10", "ATL-11"]), beats: z.array(beat).min(2).max(8), guided, misconception: z.object({ id: z.string().min(1).max(40), prompt: copy, state, claim: z.string().min(1).max(120), claimHolds: z.boolean(), feedbackYes: copy, feedbackNo: copy, reteach: z.array(beat).min(1).max(4), fresh: guided }).strict() }).strict().superRefine((value, ctx) => {
    const scene = value as AtlasScene<K>;
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const ids = [...scene.beats, ...scene.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) fail("Beat ids must be unique");
    if (!scene.beats.some(b => b.why)) fail("A key beat must explain why");
    for (const g of [scene.guided, scene.misconception.fresh]) {
      if (new Set(g.choices.map(c => c.label)).size !== 3) fail("Choice labels must be distinct");
      try { if (g.choices[g.correct]?.label !== atlasAnswer(kind, g.state as AtlasStates[K])) fail("Choice must match the engine"); } catch { fail("Invalid guided state"); }
    }
    try { if (scene.misconception.claimHolds !== (atlasAnswer(kind, scene.misconception.state as AtlasStates[K]) === scene.misconception.claim)) fail("Claim must match the engine"); } catch { fail("Invalid claim state"); }
    const fresh = JSON.stringify(scene.misconception.fresh.state);
    if ([scene.guided.state, ...scene.beats.map(b => b.state)].some(s => JSON.stringify(s) === fresh)) fail("Fresh task must differ from guided and demo");
  }) as unknown as z.ZodType<AtlasScene<K>>;
}
export const atlasModelSchemas = ATLAS_MODEL_KINDS.map(atlasSceneSchemaForKind);

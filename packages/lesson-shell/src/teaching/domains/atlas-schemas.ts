import { z } from "zod";
import { highestRoute } from "./atlas-elevation-routes.js";
import { placeSortErrors } from "./atlas-place-sort.js";
import { gridRangeCandidates, gridPlacement } from "./atlas-positioning.js";
import { feedbackType } from "./atlas-flow-analysis.js";
import { coordinateRoute, outsideBoundaryZones } from "./atlas-global-patterns.js";
import { atlasPresentation } from "./atlas-presentation.js";
import { atlasInputLabels } from "./atlas-input-labels.js";
import { ATLAS_MODEL_KINDS, atlasAnswer, atlasStateSchemas, type AtlasModelKind, type AtlasStates, type AtlasFamilyId } from "./atlas-engines.js";

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}

export function atlasStateErrors<K extends AtlasModelKind>(kind: K, state: AtlasStates[K]): string[] {
  const errors: string[] = [];
  if (kind === "atlas_route") { const s = state as AtlasStates["atlas_route"]; if (s.distanceUnit === "steps" && s.edges.some(e => e.steps === undefined)) errors.push("Step-count routes need counts on every link"); }
  if (kind === "atlas_lat_long") { const s = state as AtlasStates["atlas_lat_long"]; try { if (s.focus === "coordinate_route") coordinateRoute(s.points, s.routeCoordinates ?? []); if (s.focus === "belt_outlier") outsideBoundaryZones(s.points, s.boundaryZones ?? []); } catch (e) { errors.push((e as Error).message); } }
  const unique = (ids: string[]) => new Set(ids).size === ids.length;
  const refs = (ids: string[], ...values: string[]) => unique(ids) && values.every(id => ids.includes(id));
  switch (kind) {
    case "atlas_place_sort": errors.push(...placeSortErrors(state as AtlasStates["atlas_place_sort"])); break;
    case "atlas_grid_map": { const s = state as AtlasStates["atlas_grid_map"]; if (!refs(s.features.map(f => f.id), s.from, s.to) || s.from === s.to || s.features.some(f => f.col >= s.cols || f.row >= s.rows)) errors.push("Invalid grid references"); if (["between", "reference_pair"].includes(s.positionRelation ?? "") && (!s.between || !refs(s.features.map(f => f.id), s.between) || s.between === s.from || s.between === s.to)) errors.push("Between needs a distinct third reference place"); if (s.landWaterQuestion === "identify_water" && s.features.filter(f => ["river", "lake"].includes(f.symbol)).length !== 1) errors.push("Identify-water question needs exactly one water feature"); break; }
    case "atlas_route": { const s = state as AtlasStates["atlas_route"]; if (!refs(s.nodes.map(n => n.id), s.from, s.to, ...s.edges.flatMap(e => [e.from, e.to])) || s.from === s.to || s.removedEdge !== undefined && s.removedEdge >= s.edges.length) errors.push("Invalid network references"); break; }
    case "atlas_lat_long": { const s = state as AtlasStates["atlas_lat_long"]; if (!refs(s.points.map(p => p.id), s.from, s.to) || s.from === s.to || s.coordinateMode !== "continuous" && s.points.some(p => p.lat % s.step || p.lon % s.step) || s.points.some(p => p.extent && (p.extent.south > p.extent.north || p.extent.west > p.extent.east))) errors.push("Invalid coordinates, extents or graticule references"); break; }
    case "atlas_elevation": { const s = state as AtlasStates["atlas_elevation"]; if (s.elevations.some(row => row.length !== s.elevations[0]!.length) || s.elevations[s.start.row]?.[s.start.col] === undefined || s.profile.slice(1).some((p, i) => p.distanceKm <= s.profile[i]!.distanceKm)) errors.push("Invalid terrain dimensions or profile distances"); if (s.focus === "highest_route") { try { highestRoute(s.routeProfiles ?? []); } catch { errors.push("Invalid or ambiguous route profiles"); } } break; }
    case "atlas_data_layers": { const s = state as AtlasStates["atlas_data_layers"]; if (!unique(s.cells.map(c => c.key)) || !unique(s.records.map(r => r.key))) errors.push("Duplicate join keys"); if (s.focus === "choropleth_class" && !s.cells.some(c => typeof c.layers[s.requiredLayers[0]!] === "number")) errors.push("No numeric layer values"); break; }
    case "atlas_population": { const s = state as AtlasStates["atlas_population"]; if (s.series.some(p => p.urban > p.total) || s.series.slice(1).some((p, i) => p.year <= s.series[i]!.year) || !s.pyramid.some(p => p.male + p.female > 0)) errors.push("Invalid population totals or dates"); break; }
    case "atlas_flow_chain": { const s = state as AtlasStates["atlas_flow_chain"]; if (!refs(s.nodes.map(n => n.id), s.source, s.removed, ...s.links.flatMap(e => [e.from, e.to]))) errors.push("Invalid flow references"); break; }
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"]; if (s.target >= s.regions.length || s.values.length !== s.regions.length || s.values.some(row => row.length !== s.attributes.length) || s.focus === "average_hides_variation" && s.regions[s.target]!.members.some(m => typeof m.value !== "number")) errors.push("Invalid region matrix"); if (s.uniformQuestion === "counterexample" && s.regions[s.target]?.members.filter(m => m.value !== s.claim).length !== 1) errors.push("Counterexample question needs exactly one exception"); break; }
    case "atlas_decision_matrix": { const s = state as AtlasStates["atlas_decision_matrix"]; if (s.scores.length !== s.options.length || s.scores.some(row => row.length !== s.criteria.length)) errors.push("Invalid decision matrix"); break; }
  }
  if (kind === "atlas_grid_map") {
    const s = state as AtlasStates["atlas_grid_map"];
    if (s.focus === "mental_map") {
      try {
        const p = gridPlacement(s.features, s.placementClues ?? []), target = s.features.find(f => f.id === s.to)!;
        if (s.features.length < 5 || s.hiddenFeature !== target.id || s.placementClues?.some(c => c.reference === target.id) || new Set(s.placementClues?.map(c => c.reference)).size < 2 || p.col !== target.col || p.row !== target.row) errors.push("Invalid mental-map placement");
      } catch { errors.push("Inconsistent placement clues"); }
    }
    if (s.focus === "gps_trilateration" && (!s.beacons || s.beacons.some(b => b.col >= s.cols || b.row >= s.rows) || new Set(s.beacons.map(b => b.id)).size !== s.beacons.length || gridRangeCandidates(s.cols, s.rows, s.beacons).length !== 1)) errors.push("GPS grid needs valid distinct beacons and exactly one common grid intersection");
  }
  if (kind === "atlas_flow_chain" && state.focus === "feedback_sign") {
    try { const s = state as AtlasStates["atlas_flow_chain"]; feedbackType(s.nodes, s.links); } catch { errors.push("Invalid signed feedback trace"); }
  }
  return errors;
}

export type AtlasBeat<S> = { id: string; caption: string; why?: string; state: S };
export type AtlasGuided<S> = { id: string; prompt: string; state: S; choices: { label: string }[]; correct: number; hints: string[]; right: string };
export type AtlasScene<K extends AtlasModelKind = AtlasModelKind> = {
  kind: K; construct: string; family: AtlasFamilyId; beats: AtlasBeat<AtlasStates[K]>[];
  guided: AtlasGuided<AtlasStates[K]>;
  variants?: { variant: string; label: string; beats: AtlasBeat<AtlasStates[K]>[] }[];
  misconception: { id: string; prompt: string; state: AtlasStates[K]; claim: string; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: AtlasBeat<AtlasStates[K]>[]; fresh: AtlasGuided<AtlasStates[K]> };
};
export type AtlasTeachingSegment = { version: "teaching-segment/v1"; segmentId: string; domain: "geography"; path?: string; model: AtlasScene };

/** Only these focuses have two natural engine answer categories. */
export function atlasHasBinaryAnswers(state: AtlasStates[AtlasModelKind]): boolean {
  return "cards" in state && state.rule.mode === "classify" && state.rule.categories.length === 2
    || ["network_connectivity", "erosion_deposition", "push_pull_sort", "loop_check", "chokepoint", "hazard_vs_disaster"].includes(state.focus)
    || state.focus === "land_water" && "features" in state && state.landWaterQuestion !== "identify_water"
    || state.focus === "claim_uniform" && "regions" in state && state.uniformQuestion !== "counterexample"
    || state.focus === "position_words" && "positionRelation" in state && ["next_to", "between"].includes(state.positionRelation ?? "");
}
export function atlasStateIdentity(state: AtlasStates[AtlasModelKind]): string {
  const { view: _view, inputLabels: _labels, presentation: _presentation, ...data } = state;
  return JSON.stringify(data);
}

export function atlasSceneSchemaForKind<K extends AtlasModelKind>(kind: K): z.ZodType<AtlasScene<K>> {
  const baseState: z.ZodTypeAny = atlasStateSchemas[kind];
  const state = baseState.superRefine((s, ctx) => {
    for (const message of atlasStateErrors(kind, s as AtlasStates[K])) ctx.addIssue({ code: "custom", message });
    try {
      if (canonical(s.presentation) !== canonical(atlasPresentation(kind, s))) ctx.addIssue({ code: "custom", message: "Presentation must match engine-derived facts" });
      if (canonical(s.inputLabels) !== canonical([...atlasInputLabels(kind, s), ...(s.contextNotes ?? [])])) ctx.addIssue({ code: "custom", message: "Input labels must match source facts" });
    }
    catch { ctx.addIssue({ code: "custom", message: "Invalid presentation source" }); }
  });
  const copy = z.string().min(1).max(280);
  const beat = z.object({ id: z.string().min(1).max(40), caption: copy, why: copy.optional(), state }).strict();
  const guided = z.object({ id: z.string().min(1).max(40), prompt: copy, state, choices: z.array(z.object({ label: z.string().min(1).max(120) }).strict()).length(3), correct: z.number().int().min(0).max(2), hints: z.array(copy).max(3), right: copy }).strict();
  return z.object({ kind: z.literal(kind), construct: z.string().min(1).max(60), family: z.enum(["ATL-01", "ATL-02", "ATL-03", "ATL-04", "ATL-05", "ATL-06", "ATL-07", "ATL-08", "ATL-09", "ATL-10", "ATL-11"]), beats: z.array(beat).min(4).max(6), variants: z.array(z.object({ variant: z.string().min(1).max(60), label: z.string().min(1).max(60), beats: z.array(beat).min(4).max(6) }).strict()).max(8).optional(), guided, misconception: z.object({ id: z.string().min(1).max(40), prompt: copy, state, claim: z.string().min(1).max(120), claimHolds: z.boolean(), feedbackYes: copy, feedbackNo: copy, reteach: z.array(beat).min(1).max(4), fresh: guided }).strict() }).strict().superRefine((value, ctx) => {
    const scene = value as AtlasScene<K>;
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (new Set(scene.variants?.map(v => v.variant)).size !== (scene.variants?.length ?? 0)) fail("Variant names must be unique");
    if (scene.variants?.some(v => v.variant === "plain" || v.beats.length !== scene.beats.length)) fail("Variants use distinct names and the same beat count as plain");
    for (const variant of scene.variants ?? []) if (variant.beats.some((b, i) => atlasStateIdentity(b.state) !== atlasStateIdentity(scene.beats[i]?.state ?? scene.beats[0]!.state))) fail("Variants preserve the same geographic inputs");
    const ids = [...scene.beats, ...scene.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) fail("Beat ids must be unique");
    if (!scene.beats.some(b => b.why)) fail("A key beat must explain why");
    for (const g of [scene.guided, scene.misconception.fresh]) {
      if (new Set(g.choices.map(c => c.label)).size !== 3) fail("Choice labels must be distinct");
      try { if (g.choices[g.correct]?.label !== atlasAnswer(kind, g.state as AtlasStates[K])) fail("Choice must match the engine"); } catch { fail("Invalid guided state"); }
    }
    try { if (scene.misconception.claimHolds !== (atlasAnswer(kind, scene.misconception.state as AtlasStates[K]) === scene.misconception.claim)) fail("Claim must match the engine"); } catch { fail("Invalid claim state"); }
    const fresh = scene.misconception.fresh.state, guidedState = scene.guided.state;
    const demos = scene.beats.map(b => b.state);
    if ([fresh, ...demos, scene.misconception.state, ...scene.misconception.reteach.map(b => b.state)].some(s => s.focus !== guidedState.focus || atlasHasBinaryAnswers(s) !== atlasHasBinaryAnswers(guidedState))) fail("Every task must teach the same focus and question mode");
    if ([guidedState, ...demos].some(s => atlasStateIdentity(s) === atlasStateIdentity(fresh))) fail("Fresh task must differ from guided and demo");
    if (demos.some(s => atlasStateIdentity(s) === atlasStateIdentity(guidedState))) fail("Guided task must differ from demo");
    try {
      const answer = atlasAnswer(kind, fresh), guidedAnswer = atlasAnswer(kind, guidedState);
      if (answer === guidedAnswer) fail("Fresh answer must differ from guided");
      for (const demo of demos) {
        if (atlasAnswer(kind, demo) === guidedAnswer) fail("Guided answer must differ from demo");
        if (!atlasHasBinaryAnswers(fresh) && atlasAnswer(kind, demo) === answer) fail("Fresh answer must differ from demo for nonbinary focuses");
      }
    } catch { fail("Invalid answer separation state"); }
    if (scene.misconception.reteach.some(b => !b.state.view || b.state.view === "map")) fail("Reteach needs a table or steps representation");
    if (scene.misconception.reteach.some(b => b.state.view === (scene.misconception.state.view ?? "map"))) fail("Reteach must change representation");
  }) as unknown as z.ZodType<AtlasScene<K>>;
}
export const atlasModelSchemas = ATLAS_MODEL_KINDS.map(atlasSceneSchemaForKind);

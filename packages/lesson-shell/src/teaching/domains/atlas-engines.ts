import { z } from "zod";
import { atlasPlaceSortStateSchema, placeSortAnswer } from "./atlas-place-sort.js";
import { atlasBeaconSchema, gridRangeCandidates, gridPlacement } from "./atlas-positioning.js";
import { extentHemispheres } from "./atlas-public-geography.js";
import { feedbackType } from "./atlas-flow-analysis.js";
import { coordinateRoute, outsideBoundaryZones } from "./atlas-global-patterns.js";
import { highestRoute } from "./atlas-elevation-routes.js";
import { atlasPresentationSchema } from "./atlas-presentation-schema.js";

const text = z.string().min(1).max(60);
const num = z.number().finite();
const positive = num.positive();
const point = z.object({ id: text, name: text, col: z.number().int().nonnegative(), row: z.number().int().nonnegative() }).strict();
export const ATLAS_SYMBOLS = ["school", "park", "house", "shop", "river", "lake", "hill", "forest", "farm", "library", "station", "bridge"] as const;
/** Shared map/key marks: renderers use the same appearance in both places. */
export const ATLAS_SYMBOL_MARKS: Record<(typeof ATLAS_SYMBOLS)[number], string> = {
  school: "red square", park: "green circle", house: "orange pentagon", shop: "yellow diamond",
  river: "blue wavy line", lake: "blue oval", hill: "brown triangle", forest: "three green triangles",
  farm: "striped yellow square", library: "purple triangle", station: "black rectangle", bridge: "grey double line",
};
const baseStateSchemas = {
  atlas_place_sort: atlasPlaceSortStateSchema,
  atlas_grid_map: z.object({ cols: z.number().int().min(3).max(10), rows: z.number().int().min(3).max(10), features: z.array(point.extend({ symbol: z.enum(ATLAS_SYMBOLS) }).strict()).min(2), northDegrees: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]), kmPerCell: positive, focus: z.enum(["position_words", "map_key", "grid_reference", "cardinal_direction", "intermediate_direction", "scale_distance", "land_water", "relative_absolute"]), from: text, to: text }).strict(),
  atlas_route: z.object({ nodes: z.array(point).min(2), edges: z.array(z.object({ from: text, to: text, km: positive, steps: positive.int().optional(), minutes: positive, stepFree: z.boolean() }).strict()), distanceUnit: z.enum(["km", "steps"]).optional(), focus: z.enum(["shortest_by_distance", "fewest_stops", "fastest", "accessible_route", "turn_sequence", "network_connectivity"]), from: text, to: text, removedEdge: z.number().int().nonnegative().optional() }).strict(),
  atlas_lat_long: z.object({ step: z.union([z.literal(15), z.literal(30)]), points: z.array(z.object({ id: text, name: text, lat: num.min(-90).max(90), lon: num.min(-180).max(180) }).strict()).min(2), focus: z.enum(["hemisphere", "locate_point", "lat_difference", "time_zone", "projection_stretch"]), from: text, to: text }).strict(),
  atlas_climate_chart: z.object({ temps: z.array(num.min(-100).max(70)).length(12), precip: z.array(num.nonnegative()).length(12), hemisphere: z.enum(["north", "south"]), latitude: num.min(-90).max(90), otherLatitude: num.min(-90).max(90), otherTemps: z.array(num).length(12), dailyTemp: num, focus: z.enum(["warmest_month", "wettest_month", "annual_range", "annual_total_precip", "weather_vs_climate", "latitude_warmth", "biome_match"]) }).strict(),
  atlas_elevation: z.object({ elevations: z.array(z.array(num).min(2).max(10)).min(2).max(10), profile: z.array(z.object({ distanceKm: num.nonnegative(), metres: num }).strict()).min(2), routeProfiles: z.array(z.object({ name: text, profile: z.array(z.object({ distanceKm: num.nonnegative(), metres: num }).strict()).min(2) }).strict()).min(2).optional(), contourInterval: positive, erosionThreshold: num.nonnegative(), start: z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative() }).strict(), focus: z.enum(["downhill_flow", "watershed_outlet", "total_climb", "steepest_segment", "erosion_deposition", "contour_read", "highest_route"]) }).strict(),
  atlas_data_layers: z.object({ cells: z.array(z.object({ key: text, col: z.number().int().nonnegative(), row: z.number().int().nonnegative(), layers: z.record(z.union([num, z.boolean(), z.null()])), people: num.nonnegative(), areaKm2: positive, before: text, after: text }).strict()).min(3), requiredLayers: z.array(text).min(1), kmPerCell: positive, centre: z.object({ col: num, row: num }).strict(), radiusKm: num.nonnegative(), classes: z.number().int().min(2).max(6), coverageThreshold: num.min(0).max(1), records: z.array(z.object({ key: text, value: num }).strict()), focus: z.enum(["overlay_all_pass", "buffer_count", "choropleth_class", "density", "data_quality", "land_cover_change", "join_records"]) }).strict(),
  atlas_population: z.object({ series: z.array(z.object({ year: z.number().int(), total: positive, urban: num.nonnegative() }).strict()).min(2), pyramid: z.array(z.object({ ageBand: text, under15: z.boolean(), dependent: z.boolean(), male: num.nonnegative(), female: num.nonnegative() }).strict()).min(2), zones: z.array(z.object({ name: text, people: num.nonnegative(), areaKm2: positive }).strict()).min(2), birthRate: num.nonnegative(), deathRate: num.nonnegative(), factors: z.array(z.object({ label: text, tag: z.enum(["push", "pull"]) }).strict()).min(1), focus: z.enum(["growth_rate", "urban_share_change", "density", "pyramid_read", "transition_stage", "push_pull_sort"]) }).strict(),
  atlas_flow_chain: z.object({ nodes: z.array(z.object({ id: text, label: text, place: text.optional(), stage: z.enum(["raw", "processing", "transport", "use", "natural"]) }).strict()).min(3), links: z.array(z.object({ from: text, to: text }).strict()), source: text, removed: text, focus: z.enum(["order_stages", "disruption_effects", "loop_check", "chokepoint", "cascade"]) }).strict(),
  atlas_region_compare: z.object({ regions: z.array(z.object({ name: text, tag: z.enum(["shared trait", "connections", "shared perception"]), members: z.array(z.object({ name: text, value: z.union([num, text]), before: text, after: text }).strict()).min(1) }).strict()).min(2), attributes: z.array(z.object({ name: text, unit: text.optional() }).strict()).min(1), values: z.array(z.array(z.union([num, text])).min(1)).min(2), target: z.number().int().nonnegative(), claim: z.union([num, text]), focus: z.enum(["sharpest_contrast", "claim_uniform", "average_hides_variation", "fits_two_regions", "region_type", "boundary_change"]) }).strict(),
  atlas_decision_matrix: z.object({ options: z.array(z.object({ name: text, hazard: z.number().int().min(1).max(5), exposure: z.number().int().min(0).max(5), vulnerability: z.number().int().min(1).max(5) }).strict()).min(3), criteria: z.array(z.object({ name: text, weight: z.number().int().min(0).max(5), higherIsBetter: z.boolean(), alternateWeight: z.number().int().min(0).max(5) }).strict()).min(1), scores: z.array(z.array(z.number().int().min(0).max(5))).min(3), supply: positive, demand: positive, annualGrowth: positive, years: z.number().int().min(1).max(100), stakeholders: z.array(z.object({ name: text, cost: num.nonnegative(), benefit: num.nonnegative() }).strict()).min(1), focus: z.enum(["weighted_total", "rank_change_when_weights_change", "risk_index", "hazard_vs_disaster", "carrying_capacity", "cost_benefit_who_pays"]) }).strict(),
} as const;

/** Studios render `table` as labelled rows and `steps` as an ordered trace,
 * rather than reusing the map/chart canvas. Omitted view means the map/chart. */
export type AtlasView = "map" | "table" | "steps";
function withView<T extends z.ZodRawShape>(schema: z.ZodObject<T, "strict">) {
  return schema.extend({ grade: text.optional(), view: z.enum(["map", "table", "steps"]).optional(), presentation: atlasPresentationSchema.optional(), inputLabels: z.array(z.string().min(1).max(500)).max(500).optional(), contextNotes: z.array(z.string().min(1).max(250)).max(10).optional() });
}
export const atlasStateSchemas = {
  atlas_place_sort: withView(baseStateSchemas.atlas_place_sort),
  atlas_grid_map: withView(baseStateSchemas.atlas_grid_map).extend({
    focus: z.enum([...baseStateSchemas.atlas_grid_map.shape.focus.options, "gps_trilateration", "mental_map"]),
    beacons: z.array(atlasBeaconSchema).min(3).max(6).optional(),
    /** Hide this feature's position until a worked beat reveals it. */
    hiddenFeature: text.optional(),
    placementClues: z.array(z.object({ reference: text, deltaCol: z.number().int(), deltaRow: z.number().int() }).strict()).min(2).max(4).optional(),
    positionRelation: z.enum(["direction", "next_to", "between", "reference_pair"]).optional(), between: text.optional(),
    landWaterQuestion: z.enum(["classify", "identify_water"]).optional(),
  }).strict(),
  atlas_route: withView(baseStateSchemas.atlas_route),
  atlas_lat_long: withView(baseStateSchemas.atlas_lat_long).extend({
    focus: z.enum([...baseStateSchemas.atlas_lat_long.shape.focus.options, "named_place", "coordinate_route", "belt_outlier"]),
    routeCoordinates: z.array(z.object({ lat: num.min(-90).max(90), lon: num.min(-180).max(180) }).strict()).min(4).max(6).optional(),
    boundaryZones: z.array(z.object({ south: num.min(-90).max(90), north: num.min(-90).max(90), west: num.min(-180).max(180), east: num.min(-180).max(180) }).strict()).min(1).max(8).optional(),
    coordinateMode: z.enum(["graticule", "continuous"]).optional(),
    /** A world outline is required behind the graticule for public place tasks. */
    baseMap: z.enum(["graticule", "world"]).optional(),
    source: z.string().min(1).max(200).optional(),
    points: z.array(baseStateSchemas.atlas_lat_long.shape.points.element.extend({ extent: z.object({ south: num.min(-90).max(90), north: num.min(-90).max(90), west: num.min(-180).max(180), east: num.min(-180).max(180) }).strict().optional() }).strict()).min(2),
  }).strict(),
  atlas_climate_chart: withView(baseStateSchemas.atlas_climate_chart),
  atlas_elevation: withView(baseStateSchemas.atlas_elevation),
  atlas_data_layers: withView(baseStateSchemas.atlas_data_layers),
  atlas_population: withView(baseStateSchemas.atlas_population),
  atlas_flow_chain: withView(baseStateSchemas.atlas_flow_chain).extend({
    focus: z.enum([...baseStateSchemas.atlas_flow_chain.shape.focus.options, "feedback_sign"]),
    links: z.array(baseStateSchemas.atlas_flow_chain.shape.links.element.extend({ sign: z.enum(["positive", "negative"]).optional() }).strict()),
    notes: z.array(z.string().min(1).max(200)).max(8).optional(),
    sourceNote: z.string().min(1).max(200).optional(),
  }).strict(),
  atlas_region_compare: withView(baseStateSchemas.atlas_region_compare).extend({ uniformQuestion: z.enum(["check_all", "counterexample"]).optional() }).strict(),
  atlas_decision_matrix: withView(baseStateSchemas.atlas_decision_matrix),
} as const;
export const ATLAS_MODEL_KINDS = Object.keys(atlasStateSchemas) as (keyof typeof atlasStateSchemas)[];
export type AtlasModelKind = keyof typeof atlasStateSchemas;
export type AtlasStates = { [K in AtlasModelKind]: z.infer<(typeof atlasStateSchemas)[K]> };
export type AtlasState = AtlasStates[AtlasModelKind];
export type AtlasFamilyId = `ATL-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11"}`;
export const round = (n: number, places = 1): number => Number(n.toFixed(places));
export const cellCount = (n: number): string => `${n} ${n === 1 ? "cell" : "cells"}`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function gridRef(p: { col: number; row: number }): string { return `${String.fromCharCode(65 + p.col)}${p.row + 1}`; }
export function compassDirection(a: { col: number; row: number }, b: { col: number; row: number }, northDegrees = 0, eight = true): string {
  if (a.col === b.col && a.row === b.row) return "same place";
  const angle = (Math.atan2(b.col - a.col, a.row - b.row) * 180 / Math.PI - northDegrees + 360) % 360;
  const names = eight ? ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"] : ["north", "east", "south", "west"];
  return names[Math.round(angle / (360 / names.length)) % names.length]!;
}
export const mapDistance = (a: { col: number; row: number }, b: { col: number; row: number }, kmPerCell: number): number => round(Math.hypot(b.col - a.col, b.row - a.row) * kmPerCell);
export function positionWord(a: { col: number; row: number }, b: { col: number; row: number }, relation: "direction" | "next_to" | "between" | "reference_pair" = "direction", other?: { col: number; row: number }): string {
  if (relation === "reference_pair") return positionWord(a, b, "between", other) === "between" ? "between" : positionWord(a, b, "next_to") === "next to" ? "next to" : "neither";
  if (relation === "next_to") return Math.abs(b.col - a.col) + Math.abs(b.row - a.row) === 1 ? "next to" : "not next to";
  if (relation === "between") {
    if (!other) throw new Error("Between needs two reference places");
    const cross = (b.col - a.col) * (other.row - a.row) - (b.row - a.row) * (other.col - a.col);
    const dot = (b.col - a.col) * (b.col - other.col) + (b.row - a.row) * (b.row - other.row);
    return cross === 0 && dot < 0 ? "between" : "not between";
  }
  return b.col !== a.col ? (b.col > a.col ? "right" : "left") : b.row > a.row ? "below" : b.row < a.row ? "above" : "same place";
}
export function keyLookup(symbol: typeof ATLAS_SYMBOLS[number]): string { return symbol; }
export function routeDistance(s: AtlasStates["atlas_route"], edge: AtlasStates["atlas_route"]["edges"][number]): number {
  if (s.distanceUnit !== "steps") return edge.km;
  if (edge.steps === undefined) throw new Error("Step-count routes need a step count on every link");
  return edge.steps;
}
export function routePath(s: AtlasStates["atlas_route"]): { path: string[]; distance: number; minutes: number; stops: number } | null {
  const queue = [{ path: [s.from], distance: 0, minutes: 0, stops: 0 }];
  const seen = new Set<string>();
  const cost = (p: typeof queue[number]) => s.focus === "fewest_stops" ? p.stops : s.focus === "fastest" ? p.minutes : p.distance;
  while (queue.length) {
    queue.sort((a, b) => cost(a) - cost(b) || a.path.join().localeCompare(b.path.join()));
    const p = queue.shift()!; const last = p.path.at(-1)!;
    if (seen.has(last)) continue; seen.add(last);
    if (last === s.to) return p;
    s.edges.forEach((e, i) => { if (i === s.removedEdge || (s.focus === "accessible_route" && !e.stepFree)) return;
      const next = e.from === last ? e.to : e.to === last ? e.from : null;
      if (next && !seen.has(next)) queue.push({ path: [...p.path, next], distance: p.distance + routeDistance(s, e), minutes: p.minutes + e.minutes, stops: p.stops + 1 });
    });
  }
  return null;
}
export function pathValid(s: AtlasStates["atlas_route"], path: string[]): boolean { return path.length > 0 && path.every((id) => s.nodes.some(n => n.id === id)) && path.slice(1).every((id, i) => s.edges.some(e => (e.from === path[i] && e.to === id) || (e.to === path[i] && e.from === id))); }
export function routeTurns(s: AtlasStates["atlas_route"], path: string[]): string[] {
  if (!pathValid(s, path)) return [];
  return path.slice(2).map((id, i) => {
    const a = s.nodes.find(n => n.id === path[i])!, b = s.nodes.find(n => n.id === path[i + 1])!, c = s.nodes.find(n => n.id === id)!;
    const dx = b.col - a.col, dy = b.row - a.row, ex = c.col - b.col, ey = c.row - b.row;
    const cross = dx * ey - dy * ex;
    return cross > 0 ? "turn right" : cross < 0 ? "turn left" : dx * ex + dy * ey < 0 ? "turn back" : "straight ahead";
  });
}
export function projectionStretch(lat: number): { scale: number; area: number } | null { if (Math.abs(lat) === 90) return null; const c = Math.cos(lat * Math.PI / 180); return { scale: round(1 / c, 2), area: round(1 / c ** 2, 2) }; }
export function climateStats(s: AtlasStates["atlas_climate_chart"]) { return { warmest: s.temps.indexOf(Math.max(...s.temps)), wettest: s.precip.indexOf(Math.max(...s.precip)), range: round(Math.max(...s.temps) - Math.min(...s.temps)), total: sum(s.precip), mean: round(sum(s.temps) / 12), biome: sum(s.precip) < 250 ? "desert" : Math.min(...s.temps) >= 18 && sum(s.precip) >= 1500 ? "tropical forest" : Math.max(...s.temps) < 10 ? "tundra" : "temperate woodland" }; }
export function downhillPath(s: AtlasStates["atlas_elevation"]): { col: number; row: number }[] {
  const path = [s.start];
  for (;;) { const p = path.at(-1)!; const next = [{ col: p.col + 1, row: p.row }, { col: p.col - 1, row: p.row }, { col: p.col, row: p.row + 1 }, { col: p.col, row: p.row - 1 }].filter(q => s.elevations[q.row]?.[q.col] !== undefined && s.elevations[q.row]![q.col]! < s.elevations[p.row]![p.col]!).sort((a, b) => s.elevations[a.row]![a.col]! - s.elevations[b.row]![b.col]! || a.row - b.row || a.col - b.col)[0]; if (!next) return path; path.push(next); }
}
export function elevationStats(s: AtlasStates["atlas_elevation"]) { const gradients = s.profile.slice(1).map((p, i) => (p.metres - s.profile[i]!.metres) / ((p.distanceKm - s.profile[i]!.distanceKm) * 1000) * 100); return { climb: sum(s.profile.slice(1).map((p, i) => Math.max(0, p.metres - s.profile[i]!.metres))), gradients, steepest: gradients.map(Math.abs).indexOf(Math.max(...gradients.map(Math.abs))), outlet: downhillPath(s).at(-1)! }; }
export function watershedCells(s: AtlasStates["atlas_elevation"]): { col: number; row: number }[] {
  const outlet = gridRef(downhillPath(s).at(-1)!);
  return s.elevations.flatMap((row, r) => row.flatMap((_, c) => gridRef(downhillPath({ ...s, start: { col: c, row: r } }).at(-1)!) === outlet ? [{ col: c, row: r }] : []));
}
export function populationStats(s: AtlasStates["atlas_population"]) {
  const total = sum(s.pyramid.map(p => p.male + p.female));
  const dependent = sum(s.pyramid.filter(p => p.dependent).map(p => p.male + p.female));
  return { total, shareUnder15: round(sum(s.pyramid.filter(p => p.under15).map(p => p.male + p.female)) / total * 100), dependencyRatio: total === dependent ? null : round(dependent / (total - dependent) * 100) };
}
export function downstream(s: AtlasStates["atlas_flow_chain"], source: string, removed?: string): string[] { const seen = new Set<string>(); const q = source === removed ? [] : [source]; while (q.length) { const id = q.shift()!; if (seen.has(id)) continue; seen.add(id); s.links.filter(e => e.from === id && e.to !== removed).forEach(e => q.push(e.to)); } return s.nodes.filter(n => seen.has(n.id) && n.id !== source).map(n => n.id); }
export function topologicalOrder(s: AtlasStates["atlas_flow_chain"]): string[] | null { const result: string[] = []; const pending = new Set(s.nodes.map(n => n.id)); while (pending.size) { const next = s.nodes.find(n => pending.has(n.id) && !s.links.some(e => e.to === n.id && pending.has(e.from))); if (!next) return null; result.push(next.id); pending.delete(next.id); } return result; }
export function weightedTotals(s: AtlasStates["atlas_decision_matrix"], alternate = false): number[] { return s.scores.map(row => sum(row.map((v, i) => (s.criteria[i]!.higherIsBetter ? v : 5 - v) * (alternate ? s.criteria[i]!.alternateWeight : s.criteria[i]!.weight)))); }
export function demandExceeds(s: AtlasStates["atlas_decision_matrix"]): number | null { for (let y = 0; y <= s.years; y++) if (s.demand * (1 + s.annualGrowth / 100) ** y > s.supply) return y; return null; }
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function atlasAnswer<K extends AtlasModelKind>(kind: K, state: AtlasStates[K]): string {
  if (kind === "atlas_elevation" && state.focus === "highest_route") return highestRoute((state as AtlasStates["atlas_elevation"]).routeProfiles ?? []);
  if (kind === "atlas_grid_map" && state.focus === "mental_map") {
    const s = state as AtlasStates["atlas_grid_map"];
    return gridRef(gridPlacement(s.features, s.placementClues ?? []));
  }
  if (kind === "atlas_flow_chain" && state.focus === "feedback_sign") {
    const s = state as AtlasStates["atlas_flow_chain"];
    return feedbackType(s.nodes, s.links);
  }
  if (kind === "atlas_flow_chain" && ["disruption_effects", "cascade"].includes(state.focus)) {
    const s = state as AtlasStates["atlas_flow_chain"];
    return downstream(s, s.removed).map(id => s.nodes.find(n => n.id === id)!.label).join(", ") || "none";
  }
  if (kind === "atlas_lat_long") {
    const s = state as AtlasStates["atlas_lat_long"], point = s.points.find(p => p.id === s.to)!;
    if (s.focus === "named_place") return point.name;
    if (s.focus === "coordinate_route") return coordinateRoute(s.points, s.routeCoordinates ?? []);
    if (s.focus === "belt_outlier") return outsideBoundaryZones(s.points, s.boundaryZones ?? []);
    if (s.focus === "hemisphere" && point.extent) return extentHemispheres(point.extent);
  }
  if (kind === "atlas_grid_map" && state.focus === "gps_trilateration") {
    const s = state as AtlasStates["atlas_grid_map"], candidates = gridRangeCandidates(s.cols, s.rows, s.beacons ?? []);
    if (candidates.length !== 1) throw new Error("GPS grid must have one exact intersection");
    return gridRef(candidates[0]!);
  }
  switch (kind) {
    case "atlas_place_sort": return placeSortAnswer(state as AtlasStates["atlas_place_sort"]);
    case "atlas_grid_map": { const s = state as AtlasStates["atlas_grid_map"]; const a = s.features.find(f => f.id === s.from)!; const b = s.features.find(f => f.id === s.to)!; switch (s.focus) { case "position_words": return positionWord(a, b, s.positionRelation, s.features.find(f => f.id === s.between)); case "map_key": return keyLookup(b.symbol); case "grid_reference": case "relative_absolute": return gridRef(b); case "cardinal_direction": case "intermediate_direction": return compassDirection(a, b, s.northDegrees, s.focus === "intermediate_direction"); case "scale_distance": return `${mapDistance(a, b, s.kmPerCell)} km`; case "land_water": return s.landWaterQuestion === "identify_water" ? s.features.find(f => ["river", "lake"].includes(f.symbol))?.name ?? "none" : ["river", "lake"].includes(b.symbol) ? "water" : "land"; } }
    case "atlas_route": { const s = state as AtlasStates["atlas_route"]; const p = routePath(s); if (s.focus === "network_connectivity") return p ? "still connected" : "disconnected"; if (!p) return "no route"; if (s.focus === "fewest_stops") return `${p.stops} links`; if (s.focus === "fastest") return `${p.minutes} minutes`; if (s.focus === "turn_sequence") return routeTurns(s, p.path).join(" → ") || "straight ahead"; return `${p.distance} ${s.distanceUnit ?? "km"}`; }
    case "atlas_lat_long": { const s = state as AtlasStates["atlas_lat_long"]; const a = s.points.find(p => p.id === s.from)!; const b = s.points.find(p => p.id === s.to)!; switch (s.focus) { case "hemisphere": return `${b.lat === 0 ? "equator" : b.lat > 0 ? "north" : "south"}, ${b.lon === 0 ? "prime meridian" : b.lon > 0 ? "east" : "west"}`; case "locate_point": return `${Math.abs(b.lat)}° ${b.lat < 0 ? "S" : "N"}, ${Math.abs(b.lon)}° ${b.lon < 0 ? "W" : "E"}`; case "lat_difference": return `${Math.abs(b.lat - a.lat)}°`; case "time_zone": return `${(b.lon - a.lon) / 15} hours`; case "projection_stretch": return projectionStretch(b.lat) ? `${projectionStretch(b.lat)!.area} times the area` : "cannot map the pole"; } }
    case "atlas_climate_chart": { const s = state as AtlasStates["atlas_climate_chart"]; const v = climateStats(s); switch (s.focus) { case "warmest_month": return MONTHS[v.warmest]!; case "wettest_month": return MONTHS[v.wettest]!; case "annual_range": return `${v.range} °C`; case "annual_total_precip": return `${v.total} mm`; case "weather_vs_climate": return `day ${s.dailyTemp} °C; long mean ${v.mean} °C`; case "latitude_warmth": { const other = round(sum(s.otherTemps) / 12); return v.mean > other ? "first chart warmer" : v.mean < other ? "second chart warmer" : "same mean"; } case "biome_match": return v.biome; } }
    case "atlas_elevation": { const s = state as AtlasStates["atlas_elevation"]; const v = elevationStats(s); switch (s.focus) { case "downhill_flow": return downhillPath(s).map(gridRef).join(" → "); case "watershed_outlet": return gridRef(v.outlet); case "total_climb": return `${v.climb} m`; case "steepest_segment": return `section ${v.steepest + 1}: ${round(Math.abs(v.gradients[v.steepest]!))}%`; case "erosion_deposition": return Math.abs(v.gradients[0]!) > s.erosionThreshold ? "erosion" : "deposition"; case "contour_read": return `${Math.floor(s.elevations[s.start.row]![s.start.col]! / s.contourInterval) * s.contourInterval} m`; } }
    case "atlas_data_layers": { const s = state as AtlasStates["atlas_data_layers"]; const layer = s.requiredLayers[0]!; switch (s.focus) { case "overlay_all_pass": return cellCount(s.cells.filter(c => s.requiredLayers.every(k => c.layers[k] === true || typeof c.layers[k] === "number" && Number(c.layers[k]) > 0)).length); case "buffer_count": return cellCount(s.cells.filter(c => Math.hypot(c.col - s.centre.col, c.row - s.centre.row) * s.kmPerCell <= s.radiusKm).length); case "choropleth_class": { const vals = s.cells.map(c => c.layers[layer]).filter((v): v is number => typeof v === "number"); const min = Math.min(...vals), max = Math.max(...vals); const v = s.cells[0]!.layers[layer]; return typeof v !== "number" ? "missing value" : `class ${max === min ? 1 : Math.min(s.classes, Math.floor((v - min) / ((max - min) / s.classes)) + 1)}`; } case "density": return `${round(s.cells[0]!.people / s.cells[0]!.areaKm2)} people/km²`; case "data_quality": { const missing = s.cells.filter(c => s.requiredLayers.some(k => c.layers[k] === null || c.layers[k] === undefined)).length; return `${missing} missing; ${(s.cells.length - missing) / s.cells.length < s.coverageThreshold ? "withhold conclusion" : "coverage passes"}`; } case "land_cover_change": return cellCount(s.cells.filter(c => c.before !== c.after).length); case "join_records": return `${s.records.filter(r => s.cells.some(c => c.key === r.key)).length} matched`; } }
    case "atlas_population": { const s = state as AtlasStates["atlas_population"]; const a = s.series[0]!, b = s.series.at(-1)!; switch (s.focus) { case "growth_rate": return `${round((b.total - a.total) / a.total * 100)}%`; case "urban_share_change": return `${round((b.urban / b.total - a.urban / a.total) * 100)} percentage points`; case "density": return `${round(s.zones[0]!.people / s.zones[0]!.areaKm2)} people/km²`; case "pyramid_read": return s.pyramid.reduce((a, b) => b.male + b.female > a.male + a.female ? b : a).ageBand; case "transition_stage": return s.birthRate >= 30 ? s.deathRate >= 20 ? "high birth and death" : "rapid growth" : s.deathRate >= s.birthRate ? "stable or shrinking" : "slower growth"; case "push_pull_sort": return s.factors[0]!.tag; } }
    case "atlas_flow_chain": { const s = state as AtlasStates["atlas_flow_chain"]; const names = (ids: string[]) => ids.map(id => s.nodes.find(n => n.id === id)!.label).join(" → ") || "none"; switch (s.focus) { case "order_stages": return topologicalOrder(s) ? names(topologicalOrder(s)!) : "a loop, not a single order"; case "loop_check": return topologicalOrder(s) ? "no loop" : "loop"; case "disruption_effects": case "cascade": return names(downstream(s, s.removed)); case "chokepoint": return s.nodes.filter(n => n.stage === "use").every(n => !downstream(s, s.source, s.removed).includes(n.id)) ? "all users cut off" : "some users still linked"; } }
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"]; const r = s.regions[s.target]!; switch (s.focus) { case "sharpest_contrast": { const ds = s.attributes.map((_, i) => typeof s.values[0]![i] === "number" && typeof s.values[1]![i] === "number" ? Math.abs(Number(s.values[0]![i]) - Number(s.values[1]![i])) : s.values[0]![i] === s.values[1]![i] ? 0 : 1); return s.attributes[ds.indexOf(Math.max(...ds))]!.name; } case "claim_uniform": return s.uniformQuestion === "counterexample" ? r.members.find(m => m.value !== s.claim)?.name ?? "none" : r.members.every(m => m.value === s.claim) ? "every member fits" : "not every member fits"; case "average_hides_variation": { const v = r.members.map(m => Number(m.value)); return `${Math.min(...v)} to ${Math.max(...v)}`; } case "fits_two_regions": return r.members.filter(m => s.regions.some((other, i) => i !== s.target && other.members.some(x => x.name === m.name))).map(m => m.name).join(", ") || "none"; case "region_type": return ({ "shared trait": "formal", connections: "functional", "shared perception": "perceptual" })[r.tag]; case "boundary_change": return r.members.filter(m => m.before !== m.after).map(m => m.name).join(", ") || "none"; } }
    case "atlas_decision_matrix": { const s = state as AtlasStates["atlas_decision_matrix"]; const totals = weightedTotals(s); switch (s.focus) { case "weighted_total": return `${totals[0]} points`; case "rank_change_when_weights_change": { const alt = weightedTotals(s, true); return s.options[alt.indexOf(Math.max(...alt))]!.name; } case "risk_index": { const o = s.options[0]!; return `${o.hazard * o.exposure * o.vulnerability} index units`; } case "hazard_vs_disaster": return s.options[0]!.exposure === 0 ? "hazard, no exposed people" : "hazard with exposed people"; case "carrying_capacity": return demandExceeds(s) === null ? "not within shown years" : `year ${demandExceeds(s)}`; case "cost_benefit_who_pays": return `${sum(s.stakeholders.map(r => r.benefit - r.cost))} net units`; } }
  }
  throw new Error("Unsupported Atlas focus");
}

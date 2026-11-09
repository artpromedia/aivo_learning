import { atlasAnswer, climateStats, cellCount, compassDirection, downhillPath, elevationStats, gridRef, positionWord, round, routeDistance, routePath, routeTurns, topologicalOrder, weightedTotals, type AtlasModelKind, type AtlasState, type AtlasStates } from "./atlas-engines.js";
import { atlasMisconceptionBelief } from "./atlas-beliefs.js";
import { placeSortMisconceptions } from "./atlas-place-sort-misconceptions.js";
import { gridRangeCandidates } from "./atlas-positioning.js";

export type AtlasDistractor = { label: string; misconceptionId: string; reasoning: string };
const mistake = (misconceptionId: string, label: string): AtlasDistractor => ({ misconceptionId, label, reasoning: atlasMisconceptionBelief(misconceptionId) });
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
type Grid = AtlasStates["atlas_grid_map"];
type Route = AtlasStates["atlas_route"];
type Climate = AtlasStates["atlas_climate_chart"];
type Region = AtlasStates["atlas_region_compare"];
type Decision = AtlasStates["atlas_decision_matrix"];
const places = (s: Grid) => [s.features.find(f => f.id === s.from)!, s.features.find(f => f.id === s.to)!] as const;

export function direction_reversed(s: Grid): AtlasDistractor {
  const [a, b] = places(s);
  const label = s.focus === "position_words" ? positionWord(b, a) : compassDirection(b, a, s.northDegrees, s.focus === "intermediate_direction");
  return mistake("direction_reversed", label);
}
export function north_assumed_up(s: Grid): AtlasDistractor { const [a, b] = places(s); return mistake("north_assumed_up", compassDirection(a, b, 0, s.focus === "intermediate_direction")); }
export function cells_not_km(s: Grid): AtlasDistractor { const [a, b] = places(s); return mistake("cells_not_km", `${round(Math.hypot(b.col - a.col, b.row - a.row))} km`); }
export function adds_all_links(s: Route): AtlasDistractor { return mistake("adds_all_links", `${sum(s.edges.map(e => routeDistance(s, e)))} ${s.distanceUnit ?? "km"}`); }
export function highest_bar_is_total(s: Climate): AtlasDistractor { return mistake("highest_bar_is_total", `${Math.max(...s.precip)} mm`); }
export function average_is_everyone(s: Region): AtlasDistractor { const values = s.regions[s.target]!.members.map(m => Number(m.value)), mean = round(sum(values) / values.length); return mistake("average_is_everyone", `all places: ${mean}`); }
export function uniform_region(s: Region): AtlasDistractor { return mistake("uniform_region", s.uniformQuestion === "counterexample" ? "none" : "every member fits"); }
export function total_not_density(s: AtlasStates["atlas_population"] | AtlasStates["atlas_data_layers"]): AtlasDistractor { const z = "zones" in s ? s.zones[0]! : s.cells[0]!; return mistake("total_not_density", `${z.people} people/km²`); }
export function hazard_equals_disaster(s: Decision): AtlasDistractor { const o = s.options[0]!; return mistake("hazard_equals_disaster", s.focus === "risk_index" ? `${o.hazard} index units` : "hazard with exposed people"); }
export function correlation_is_cause(s: Climate): AtlasDistractor {
  const a = Math.abs(s.latitude), b = Math.abs(s.otherLatitude);
  return mistake("correlation_is_cause", a === b ? "same mean" : a < b ? "first chart warmer" : "second chart warmer");
}

export function gps_ignores_third_range(s: Grid): AtlasDistractor {
  const answer = atlasAnswer("atlas_grid_map", s), candidates = gridRangeCandidates(s.cols, s.rows, s.beacons!.slice(0, 2));
  return mistake("gps_ignores_third_range", gridRef(candidates.find(c => gridRef(c) !== answer) ?? candidates[0]!));
}
export function gps_uses_beacon_position(s: Grid): AtlasDistractor { return mistake("gps_uses_beacon_position", gridRef(s.beacons![0]!)); }
export function gps_range_as_column(s: Grid): AtlasDistractor { return mistake("gps_range_as_column", gridRef({ col: Math.min(s.cols - 1, Math.floor(Math.sqrt(s.beacons![0]!.radiusSquared))), row: s.beacons![0]!.row })); }

function gridMistakes(s: Grid): AtlasDistractor[] {
  if (s.focus === "mental_map") return (s.placementClues ?? []).map((clue, i) => mistake(i === 0 ? "first_reference_is_target" : "second_reference_is_target", gridRef(s.features.find(f => f.id === clue.reference)!)));
  const [a, b] = places(s), other = s.features.find(f => f.id !== s.to && f.id !== s.from) ?? a;
  if (s.focus === "position_words" && s.positionRelation === "reference_pair") {
    const answer = atlasAnswer("atlas_grid_map", s);
    return [{ label: "between", misconceptionId: "same_row_means_between", reasoning: "Being between the column labels is enough, even away from the line between the references." }, { label: "next to", misconceptionId: "ignores_second_reference", reasoning: `Only ${a.name} matters when describing ${b.name}'s position.` }, { label: "neither", misconceptionId: "adjacency_requires_same_cell", reasoning: "Places in different grid cells cannot be next to each other or between other places." }].filter(d => d.label !== answer);
  }
  function reference_symbol() { return mistake("reference_symbol", a.symbol); }
  function neighbouring_symbol() { return mistake("neighbouring_symbol", other.symbol); }
  function swaps_axes() { return mistake("swaps_axes", positionWord({ col: a.row, row: a.col }, { col: b.row, row: b.col })); }
  function reference_address() { return mistake("reference_address", gridRef(a)); }
  function row_column_transposed() { return mistake("row_column_transposed", gridRef({ col: b.row, row: b.col })); }
  function zero_based_row() { return mistake("zero_based_row", `${String.fromCharCode(65 + b.col)}${Math.max(1, b.row)}`); }
  function scale_added() { return mistake("scale_added", `${round(Math.hypot(b.col - a.col, b.row - a.row) + s.kmPerCell)} km`); }
  function compass_quarter_turn() { return mistake("compass_quarter_turn", compassDirection(a, b, (s.northDegrees + 90) % 360, s.focus === "intermediate_direction")); }
  function whole_map_not_feature() { return mistake("whole_map_not_feature", "land and water"); }
  function reverses_land_water() { return mistake("reverses_land_water", atlasAnswer("atlas_grid_map", s) === "land" ? "water" : "land"); }
  function reference_not_water() { return mistake("reference_not_water", a.name); }
  function other_place_not_water() { return mistake("other_place_not_water", other.name); }
  function compares_with_self() { return mistake("compares_with_self", "same place"); }
  switch (s.focus) {
    case "gps_trilateration": return [gps_ignores_third_range(s), gps_uses_beacon_position(s), gps_range_as_column(s)];
    case "map_key": return [reference_symbol(), neighbouring_symbol()];
    case "position_words": return [direction_reversed(s), swaps_axes(), compares_with_self()];
    case "cardinal_direction": case "intermediate_direction": return [north_assumed_up(s), direction_reversed(s), compass_quarter_turn()];
    case "scale_distance": return [cells_not_km(s), scale_added()];
    case "grid_reference": case "relative_absolute": return [reference_address(), row_column_transposed(), zero_based_row()];
    case "land_water": return s.landWaterQuestion === "identify_water" ? [reference_not_water(), other_place_not_water()] : [reverses_land_water(), whole_map_not_feature()];
  }
}
function routeMistakes(s: Route): AtlasDistractor[] {
  const p = routePath(s), names = (id: string) => s.nodes.find(n => n.id === id)!.name;
  function longest_instead_of_shortest() { return { ...mistake("longest_instead_of_shortest", `${Math.max(...s.edges.map(e => routeDistance(s, e)))} ${s.distanceUnit ?? "km"}`), ...(s.distanceUnit === "steps" ? { reasoning: "A path with more steps is the shorter path." } : {}) }; }
  function distance_not_time() { return mistake("distance_not_time", `${p?.distance ?? sum(s.edges.map(e => e.km))} minutes`); }
  function all_minutes() { return mistake("all_minutes", `${sum(s.edges.map(e => e.minutes))} minutes`); }
  function nodes_not_links() { return mistake("nodes_not_links", `${(p?.stops ?? 0) + 1} links`); }
  function all_links_not_path() { return mistake("all_links_not_path", `${s.edges.length} links`); }
  function skips_first_link() { return mistake("skips_first_link", `${Math.max(0, (p?.stops ?? 1) - 1)} links`); }
  function ignores_access() { return mistake("ignores_access", `${routePath({ ...s, focus: "shortest_by_distance" })?.distance ?? 0} km`); }
  function shortest_single_link() { return mistake("shortest_single_link", `${Math.min(...s.edges.map(e => routeDistance(s, e)))} ${s.distanceUnit ?? "km"}`); }
  function closed_means_disconnected() { return mistake("closed_means_disconnected", "disconnected"); }
  function ignores_closure() { return mistake("ignores_closure", "still connected"); }
  function closure_removes_places() { return mistake("closure_removes_places", "destination removed"); }
  const turns = p ? routeTurns(s, p.path) : [];
  function turns_from_page() { return mistake("turns_from_page", (p?.path.slice(2) ?? []).map((id, i) => { const a = s.nodes.find(n => n.id === p!.path[i + 1])!, b = s.nodes.find(n => n.id === id)!; return b.col !== a.col ? b.col > a.col ? "turn right" : "turn left" : b.row > a.row ? "turn back" : "straight ahead"; }).join(" → ") || "turn right"); }
  function reverses_turn() { return mistake("reverses_turn", turns.map(t => t === "turn left" ? "turn right" : t === "turn right" ? "turn left" : t).join(" → ") || "turn left"); }
  function ignores_turn() { return mistake("ignores_turn", Array(Math.max(1, turns.length)).fill("straight ahead").join(" → ")); }
  function always_turns_left(): AtlasDistractor { return { misconceptionId: "always_turns_left", label: Array(Math.max(1, turns.length)).fill("turn left").join(" → "), reasoning: "Every change from one link to the next needs a left turn." }; }
  switch (s.focus) {
    case "shortest_by_distance": return [adds_all_links(s), longest_instead_of_shortest(), shortest_single_link()];
    case "accessible_route": return [ignores_access(), adds_all_links(s), shortest_single_link()];
    case "fastest": return [distance_not_time(), all_minutes()];
    case "fewest_stops": return [nodes_not_links(), all_links_not_path(), skips_first_link()];
    case "network_connectivity": return [closed_means_disconnected(), ignores_closure(), closure_removes_places()];
    case "turn_sequence": return [turns_from_page(), reverses_turn(), ignores_turn(), always_turns_left()];
  }
}
function coordinateMistakes(s: AtlasStates["atlas_lat_long"]): AtlasDistractor[] {
  const a = s.points.find(p => p.id === s.from)!, b = s.points.find(p => p.id === s.to)!;
  const format = (lat: number, lon: number) => `${Math.abs(lat)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon)}° ${lon < 0 ? "W" : "E"}`;
  function sign_reversed() { return mistake("sign_reversed", `${b.lat > 0 ? "south" : "north"}, ${b.lon > 0 ? "west" : "east"}`); }
  function latitude_sign_reversed() { return mistake("latitude_sign_reversed", `${b.lat > 0 ? "south" : "north"}, ${b.lon > 0 ? "east" : "west"}`); }
  function coordinates_swapped() { return mistake("coordinates_swapped", format(b.lon, b.lat)); }
  function coordinate_directions_reversed() { return mistake("coordinate_directions_reversed", format(-b.lat, -b.lon)); }
  function reference_coordinates() { return mistake("reference_coordinates", format(a.lat, a.lon)); }
  function adds_latitudes() { return mistake("adds_latitudes", `${Math.abs(a.lat) + Math.abs(b.lat)}°`); }
  function longitude_not_latitude() { return mistake("longitude_not_latitude", `${Math.abs(b.lon - a.lon)}°`); }
  function equator_not_reference() { return mistake("equator_not_reference", `${Math.abs(b.lat)}°`); }
  function time_direction_reversed() { return mistake("time_direction_reversed", `${(a.lon - b.lon) / 15} hours`); }
  function degrees_not_hours() { return mistake("degrees_not_hours", `${b.lon - a.lon} hours`); }
  function length_not_area() { return mistake("length_not_area", `${round(1 / Math.cos(b.lat * Math.PI / 180), 3)} times the area`); }
  function no_projection_distortion() { return mistake("no_projection_distortion", "1 times the area"); }
  function first_label_assumed() { return mistake("first_label_assumed", s.points[0]!.name); }
  function last_label_assumed() { return mistake("last_label_assumed", s.points.at(-1)!.name); }
  function middle_label_assumed() { return mistake("middle_label_assumed", s.points[Math.floor(s.points.length / 2)]!.name); }
  switch (s.focus) {
    case "coordinate_route": { const names = s.routeCoordinates!.map(p => s.points.find(q => q.lat === p.lat && q.lon === p.lon)!.name); return [{ misconceptionId: "route_order_reversed", label: [...names].reverse().join(" → "), reasoning: "The final waypoint must be the starting point, so travel order runs backwards." }, { misconceptionId: "first_two_stops_swapped", label: [names[1], names[0], ...names.slice(2)].join(" → "), reasoning: "The first two waypoints are interchangeable because both appear on the same map." }]; }
    case "belt_outlier": return [{ misconceptionId: "east_means_outside", label: s.points[0]!.name, reasoning: "An eastern longitude puts an event outside every Pacific boundary belt." }, { misconceptionId: "north_means_outside", label: s.points[1]!.name, reasoning: "A northern latitude puts an event outside the Pacific boundary belt." }];
    case "named_place": return [first_label_assumed(), last_label_assumed(), middle_label_assumed(), ...s.points.map(p => mistake("nearby_label_assumed", p.name))];
    case "hemisphere": return [sign_reversed(), latitude_sign_reversed()];
    case "locate_point": return [...(Math.abs(b.lon) <= 90 ? [coordinates_swapped()] : []), coordinate_directions_reversed(), reference_coordinates()];
    case "lat_difference": return [adds_latitudes(), longitude_not_latitude(), equator_not_reference()];
    case "time_zone": return [time_direction_reversed(), degrees_not_hours()];
    case "projection_stretch": return [length_not_area(), no_projection_distortion()];
  }
}
function climateMistakes(s: Climate): AtlasDistractor[] {
  const stats = climateStats(s), lo = Math.min(...s.temps), hi = Math.max(...s.temps);
  function wrong_axis() { return mistake("wrong_axis", months[s.focus === "warmest_month" ? stats.wettest : stats.warmest]!); }
  function lowest_not_highest() { return mistake("lowest_not_highest", months[(s.focus === "warmest_month" ? s.temps : s.precip).indexOf(Math.min(...(s.focus === "warmest_month" ? s.temps : s.precip)))]!); }
  function season_assumed() { return mistake("season_assumed", months[(stats.warmest + 6) % 12]!); }
  function maximum_is_range() { return mistake("maximum_is_range", `${hi} °C`); }
  function mean_is_range() { return mistake("mean_is_range", `${stats.mean} °C`); }
  function adds_extremes() { return mistake("adds_extremes", `${round(Math.abs(hi) + Math.abs(lo))} °C`); }
  function mean_is_total() { return mistake("mean_is_total", `${round(stats.total / 12)} mm`); }
  function day_is_climate() { return mistake("day_is_climate", `day ${s.dailyTemp} °C; long mean ${s.dailyTemp} °C`); }
  function weather_climate_swapped() { return mistake("weather_climate_swapped", `day ${stats.mean} °C; long mean ${s.dailyTemp} °C`); }
  function one_month_is_year() { const other = s.otherTemps[0]!; return mistake("one_month_is_year", s.temps[0]! > other ? "first chart warmer" : s.temps[0]! < other ? "second chart warmer" : "same mean"); }
  function chart_order_bias() { return mistake("chart_order_bias", "first chart warmer"); }
  function equal_latitude_equal_climate() { return mistake("equal_latitude_equal_climate", "same mean"); }
  function second_chart_bias() { return mistake("second_chart_bias", "second chart warmer"); }
  function ignores_rain_for_biome() { return mistake("ignores_rain_for_biome", Math.min(...s.temps) >= 18 ? "tropical forest" : "tundra"); }
  function ignores_coldest_month() { return mistake("ignores_coldest_month", "temperate woodland"); }
  function hot_means_desert() { return mistake("hot_means_desert", "desert"); }
  switch (s.focus) {
    case "warmest_month": case "wettest_month": return [wrong_axis(), lowest_not_highest(), season_assumed()];
    case "annual_range": return [maximum_is_range(), mean_is_range(), adds_extremes()];
    case "annual_total_precip": return [highest_bar_is_total(s), mean_is_total()];
    case "weather_vs_climate": return [day_is_climate(), weather_climate_swapped()];
    case "latitude_warmth": return [correlation_is_cause(s), one_month_is_year(), chart_order_bias(), equal_latitude_equal_climate(), second_chart_bias()];
    case "biome_match": return [ignores_rain_for_biome(), ignores_coldest_month(), hot_means_desert()];
  }
}
function elevationMistakes(s: AtlasStates["atlas_elevation"]): AtlasDistractor[] {
  if (s.focus === "highest_route") {
    const routes = s.routeProfiles!, climb = (r: typeof routes[number]) => sum(r.profile.slice(1).map((p, i) => Math.max(0, p.metres - r.profile[i]!.metres))), peak = (r: typeof routes[number]) => Math.max(...r.profile.map(p => p.metres));
    const mostClimb = [...routes].sort((a, b) => climb(b) - climb(a))[0]!, lowest = [...routes].sort((a, b) => peak(a) - peak(b))[0]!;
    return [{ misconceptionId: "climb_as_altitude", label: mostClimb.name, reasoning: `${mostClimb.name}'s uphill total is ${climb(mostClimb)} m, so it must reach the greatest altitude.` }, { misconceptionId: "height_read_as_depth", label: lowest.name, reasoning: `${lowest.name}'s ${peak(lowest)} m peak must be highest because a smaller number means less depth.` }];
  }
  const stats = elevationStats(s), path = downhillPath(s), first = s.profile[0]!, last = s.profile.at(-1)!, height = s.elevations[s.start.row]![s.start.col]!;
  function uphill_not_downhill() { return mistake("uphill_not_downhill", s.focus === "downhill_flow" ? [...path].reverse().map(gridRef).join(" → ") : gridRef(s.start)); }
  function stops_one_cell_early() { return mistake("stops_one_cell_early", s.focus === "downhill_flow" ? path.slice(0, -1).map(gridRef).join(" → ") : gridRef(path.at(-2) ?? s.start)); }
  function net_change_is_climb() { return mistake("net_change_is_climb", `${Math.abs(last.metres - first.metres)} m`); }
  function descent_counts_as_climb() { return mistake("descent_counts_as_climb", `${sum(s.profile.slice(1).map((p, i) => Math.abs(p.metres - s.profile[i]!.metres)))} m`); }
  function metres_not_gradient() { return mistake("metres_not_gradient", `section ${stats.steepest + 1}: ${Math.abs(s.profile[stats.steepest + 1]!.metres - s.profile[stats.steepest]!.metres)}%`); }
  function kilometres_not_metres() { return mistake("kilometres_not_metres", `section ${stats.steepest + 1}: ${round(Math.abs(stats.gradients[stats.steepest]!) * 1000)}%`); }
  function reverses_gradient_rule() { return mistake("reverses_gradient_rule", Math.abs(stats.gradients[0]!) > s.erosionThreshold ? "deposition" : "erosion"); }
  function threshold_means_no_process() { return mistake("threshold_means_no_process", "neither erosion nor deposition"); }
  function rounds_contour_up() { return mistake("rounds_contour_up", `${(Math.floor(height / s.contourInterval) + 1) * s.contourInterval} m`); }
  function interval_is_height() { return mistake("interval_is_height", `${s.contourInterval} m`); }
  function one_contour_too_low() { return mistake("one_contour_too_low", `${Math.max(0, Math.floor(height / s.contourInterval) - 1) * s.contourInterval} m`); }
  switch (s.focus) {
    case "downhill_flow": case "watershed_outlet": return [uphill_not_downhill(), stops_one_cell_early()];
    case "total_climb": return [net_change_is_climb(), descent_counts_as_climb()];
    case "steepest_segment": return [metres_not_gradient(), kilometres_not_metres()];
    case "erosion_deposition": return [reverses_gradient_rule(), threshold_means_no_process()];
    case "contour_read": return [rounds_contour_up(), interval_is_height(), one_contour_too_low()];
  }
}
function layerMistakes(s: AtlasStates["atlas_data_layers"]): AtlasDistractor[] {
  const first = s.cells[0]!, layer = s.requiredLayers[0]!;
  function any_layer_passes() { return mistake("any_layer_passes", cellCount(s.cells.filter(c => s.requiredLayers.some(k => c.layers[k] === true || typeof c.layers[k] === "number" && Number(c.layers[k]) > 0)).length)); }
  function first_layer_only() { return mistake("first_layer_only", cellCount(s.cells.filter(c => c.layers[layer] === true || Number(c.layers[layer]) > 0).length)); }
  function no_filter() { return mistake("no_filter", cellCount(s.cells.length)); }
  function only_first_cell() { return mistake("only_first_cell", cellCount(1)); }
  function buffer_uses_box() { return mistake("buffer_uses_box", cellCount(s.cells.filter(c => Math.max(Math.abs(c.col - s.centre.col), Math.abs(c.row - s.centre.row)) * s.kmPerCell <= s.radiusKm).length)); }
  function buffer_excludes_boundary() { return mistake("buffer_excludes_boundary", cellCount(s.cells.filter(c => Math.hypot(c.col - s.centre.col, c.row - s.centre.row) * s.kmPerCell < s.radiusKm).length)); }
  function centre_only() { return mistake("centre_only", cellCount(s.cells.filter(c => c.col === s.centre.col && c.row === s.centre.row).length)); }
  function radius_as_count() { return mistake("radius_as_count", cellCount(Math.floor(s.radiusKm))); }
  function rank_not_interval() { const values = s.cells.map(c => Number(c.layers[layer])).sort((a, b) => a - b); return mistake("rank_not_interval", `class ${Math.min(s.classes, values.indexOf(Number(first.layers[layer])) + 1)}`); }
  function all_lowest_class() { return mistake("all_lowest_class", "class 1"); }
  function all_highest_class() { return mistake("all_highest_class", `class ${s.classes}`); }
  function middle_class_by_position() { return mistake("middle_class_by_position", `class ${Math.ceil(s.classes / 2)}`); }
  function area_over_people() { return mistake("area_over_people", `${round(first.areaKm2 / (first.people || 1))} people/km²`); }
  function missing_is_zero() { return mistake("missing_is_zero", "0 missing; coverage passes"); }
  function blank_cells_always_fail() { const missing = s.cells.filter(c => s.requiredLayers.some(k => c.layers[k] == null)).length; return mistake("blank_cells_always_fail", `${missing} missing; withhold conclusion`); }
  function all_cells_missing() { return mistake("all_cells_missing", `${s.cells.length} missing; withhold conclusion`); }
  function developed_not_changed() { return mistake("developed_not_changed", cellCount(s.cells.filter(c => c.after === "homes").length)); }
  function unchanged_not_changed() { return mistake("unchanged_not_changed", cellCount(s.cells.filter(c => c.before === c.after).length)); }
  function row_order_is_join() { return mistake("row_order_is_join", `${s.records.length} matched`); }
  function unmatched_is_matched() { return mistake("unmatched_is_matched", `${s.records.filter(r => !s.cells.some(c => c.key === r.key)).length} matched`); }
  function one_key_is_all() { return mistake("one_key_is_all", "1 matched"); }
  switch (s.focus) {
    case "overlay_all_pass": return [any_layer_passes(), first_layer_only(), no_filter(), only_first_cell()];
    case "buffer_count": return [buffer_uses_box(), buffer_excludes_boundary(), no_filter(), centre_only(), radius_as_count()];
    case "choropleth_class": return [rank_not_interval(), all_lowest_class(), all_highest_class(), middle_class_by_position()];
    case "density": return [total_not_density(s), area_over_people()];
    case "data_quality": return [missing_is_zero(), blank_cells_always_fail(), all_cells_missing()];
    case "land_cover_change": return [developed_not_changed(), unchanged_not_changed(), no_filter(), only_first_cell()];
    case "join_records": return [row_order_is_join(), unmatched_is_matched(), one_key_is_all()];
  }
}
function populationMistakes(s: AtlasStates["atlas_population"]): AtlasDistractor[] {
  const a = s.series[0]!, b = s.series.at(-1)!, z = s.zones[0]!;
  function final_total_base() { return mistake("final_total_base", `${round((b.total - a.total) / b.total * 100)}%`); }
  function people_not_percent() { return mistake("people_not_percent", `${b.total - a.total}%`); }
  function urban_counts_not_shares() { return mistake("urban_counts_not_shares", `${b.urban - a.urban} percentage points`); }
  function final_share_not_change() { return mistake("final_share_not_change", `${round(b.urban / b.total * 100)} percentage points`); }
  function area_over_people() { return mistake("area_over_people", `${round(z.areaKm2 / (z.people || 1))} people/km²`); }
  function first_band_only() { return mistake("first_band_only", s.pyramid[0]!.ageBand); }
  function last_band_only() { return mistake("last_band_only", s.pyramid.at(-1)!.ageBand); }
  function middle_band_only() { return mistake("middle_band_only", s.pyramid[Math.floor(s.pyramid.length / 2)]!.ageBand); }
  function birth_rate_alone() { return mistake("birth_rate_alone", s.birthRate >= 30 ? "rapid growth" : "stable or shrinking"); }
  function high_deaths_assumed() { return mistake("high_deaths_assumed", "high birth and death"); }
  function low_growth_assumed() { return mistake("low_growth_assumed", "slower growth"); }
  function deaths_exceed_births_assumed() { return mistake("deaths_exceed_births_assumed", "stable or shrinking"); }
  function migration_direction_reversed() { return mistake("migration_direction_reversed", s.factors[0]!.tag === "push" ? "pull" : "push"); }
  function ignores_migration_factor() { return mistake("ignores_migration_factor", "neither push nor pull"); }
  switch (s.focus) {
    case "growth_rate": return [final_total_base(), people_not_percent()];
    case "urban_share_change": return [urban_counts_not_shares(), final_share_not_change()];
    case "density": return [total_not_density(s), area_over_people()];
    case "pyramid_read": return [first_band_only(), last_band_only(), middle_band_only()];
    case "transition_stage": return [birth_rate_alone(), high_deaths_assumed(), low_growth_assumed(), deaths_exceed_births_assumed()];
    case "push_pull_sort": return [migration_direction_reversed(), ignores_migration_factor()];
  }
}
function flowMistakes(s: AtlasStates["atlas_flow_chain"]): AtlasDistractor[] {
  const names = (ids: string[]) => ids.map(id => s.nodes.find(n => n.id === id)!.label).join(["disruption_effects", "cascade"].includes(s.focus) ? ", " : " → ") || "none";
  function arrows_reversed() { return mistake("arrows_reversed", names([...(topologicalOrder(s) ?? s.nodes.map(n => n.id))].reverse())); }
  function skips_middle_stage() { return mistake("skips_middle_stage", names([s.source, s.nodes.find(n => n.stage === "use")?.id ?? s.nodes.at(-1)!.id])); }
  function all_nodes_affected() { return mistake("all_nodes_affected", names(s.nodes.map(n => n.id))); }
  function ignores_propagation() { return mistake("ignores_propagation", "none"); }
  function removed_is_downstream() { return mistake("removed_is_downstream", names([s.removed])); }
  function touching_is_cycle() { return mistake("touching_is_cycle", "loop"); }
  function ignores_return_arrow() { return mistake("ignores_return_arrow", "no loop"); }
  function no_links_assumed() { return mistake("no_links_assumed", "no links"); }
  function closure_always_cuts_all() { return mistake("closure_always_cuts_all", "all users cut off"); }
  function bypass_assumed() { return mistake("bypass_assumed", "some users still linked"); }
  function users_erased() { return mistake("users_erased", "no users in the model"); }
  function feedback_always_amplifies() { return mistake("feedback_always_amplifies", "amplifying feedback"); }
  function feedback_always_balances() { return mistake("feedback_always_balances", "balancing feedback"); }
  function feedback_links_are_isolated() { return mistake("feedback_links_are_isolated", "no closed feedback"); }
  switch (s.focus) {
    case "feedback_sign": return [feedback_always_amplifies(), feedback_always_balances(), feedback_links_are_isolated()];
    case "order_stages": return [arrows_reversed(), skips_middle_stage()];
    case "disruption_effects": case "cascade": return [removed_is_downstream(), all_nodes_affected(), ignores_propagation()];
    case "loop_check": return [touching_is_cycle(), ignores_return_arrow(), no_links_assumed()];
    case "chokepoint": return [closure_always_cuts_all(), bypass_assumed(), users_erased()];
  }
}
function regionMistakes(s: Region): AtlasDistractor[] {
  const r = s.regions[s.target]!, values = r.members.map(m => Number(m.value));
  function first_attribute_assumed() { return mistake("first_attribute_assumed", s.attributes[0]!.name); }
  function last_attribute_assumed() { return mistake("last_attribute_assumed", s.attributes.at(-1)!.name); }
  function middle_attribute_assumed() { return mistake("middle_attribute_assumed", s.attributes[Math.floor(s.attributes.length / 2)]!.name); }
  function variation_always_assumed() { return mistake("variation_always_assumed", "not every member fits"); }
  function members_ignored() { return mistake("members_ignored", "no members shown"); }
  function first_two_only() { const pair = values.slice(0, 2); return mistake("first_two_only", `${Math.min(...pair)} to ${Math.max(...pair)}`); }
  function last_two_only() { const pair = values.slice(-2); return mistake("last_two_only", `${Math.min(...pair)} to ${Math.max(...pair)}`); }
  function first_last_only() { const pair = [values[0]!, values.at(-1)!]; return mistake("first_last_only", `${Math.min(...pair)} to ${Math.max(...pair)}`); }
  function region_membership_exclusive() { return mistake("region_membership_exclusive", "none"); }
  function first_member_only() { return mistake("first_member_only", r.members[0]!.name); }
  function last_member_only() { return mistake("last_member_only", r.members.at(-1)!.name); }
  function middle_member_only() { return mistake("middle_member_only", r.members[Math.floor(r.members.length / 2)]!.name); }
  function shape_defines_formal() { return mistake("shape_defines_formal", "formal"); }
  function connections_assumed() { return mistake("connections_assumed", "functional"); }
  function perception_assumed() { return mistake("perception_assumed", "perceptual"); }
  function boundaries_fixed() { return mistake("boundaries_fixed", "none"); }
  switch (s.focus) {
    case "sharpest_contrast": return [first_attribute_assumed(), last_attribute_assumed(), middle_attribute_assumed()];
    case "claim_uniform": return s.uniformQuestion === "counterexample" ? [uniform_region(s), first_member_only(), last_member_only(), middle_member_only()] : [uniform_region(s), variation_always_assumed(), members_ignored()];
    case "average_hides_variation": return [average_is_everyone(s), first_two_only(), last_two_only(), first_last_only()];
    case "fits_two_regions": return [region_membership_exclusive(), first_member_only(), last_member_only(), middle_member_only()];
    case "region_type": return [shape_defines_formal(), connections_assumed(), perception_assumed()];
    case "boundary_change": return [boundaries_fixed(), first_member_only(), last_member_only(), middle_member_only()];
  }
}
function decisionMistakes(s: Decision): AtlasDistractor[] {
  const o = s.options[0]!;
  function adds_risk_factors() { return mistake("adds_risk_factors", `${o.hazard + o.exposure + o.vulnerability} index units`); }
  function ignores_vulnerability() { return mistake("ignores_vulnerability", `${o.hazard * o.exposure} index units`); }
  function no_exposure_assumed() { return mistake("no_exposure_assumed", "hazard, no exposed people"); }
  function no_exposure_means_no_hazard() { return mistake("no_exposure_means_no_hazard", "no hazard"); }
  function ignores_weights() { return mistake("ignores_weights", `${sum(s.scores[0]!.map((v, i) => s.criteria[i]!.higherIsBetter ? v : 5 - v))} points`); }
  function lower_is_better_not_reversed() { return mistake("lower_is_better_not_reversed", `${sum(s.scores[0]!.map((v, i) => v * s.criteria[i]!.weight))} points`); }
  function old_weights_retained() { const totals = weightedTotals(s); return mistake("old_weights_retained", s.options[totals.indexOf(Math.max(...totals))]!.name); }
  function first_site_assumed() { return mistake("first_site_assumed", s.options[0]!.name); }
  function last_site_assumed() { return mistake("last_site_assumed", s.options.at(-1)!.name); }
  function middle_site_assumed() { return mistake("middle_site_assumed", s.options[Math.floor(s.options.length / 2)]!.name); }
  function linear_not_compound() { return mistake("linear_not_compound", `year ${Math.floor((s.supply - s.demand) / (s.demand * s.annualGrowth / 100)) + 1}`); }
  function equality_is_exceedance() { const year = Number(atlasAnswer("atlas_decision_matrix", s).replace("year ", "")); return mistake("equality_is_exceedance", `year ${Math.max(0, year - 1)}`); }
  function benefits_only() { return mistake("benefits_only", `${sum(s.stakeholders.map(r => r.benefit))} net units`); }
  function costs_plus_benefits() { return mistake("costs_plus_benefits", `${sum(s.stakeholders.map(r => r.benefit + r.cost))} net units`); }
  switch (s.focus) {
    case "risk_index": return [adds_risk_factors(), hazard_equals_disaster(s), ignores_vulnerability()];
    case "hazard_vs_disaster": return [hazard_equals_disaster(s), no_exposure_assumed(), no_exposure_means_no_hazard()];
    case "weighted_total": return [ignores_weights(), lower_is_better_not_reversed()];
    case "rank_change_when_weights_change": return [old_weights_retained(), first_site_assumed(), last_site_assumed(), middle_site_assumed()];
    case "carrying_capacity": return [linear_not_compound(), equality_is_exceedance()];
    case "cost_benefit_who_pays": return [benefits_only(), costs_plus_benefits()];
  }
}

/** Generator-internal provenance; never copied into renderer choices. */
export function atlasMisconceptions(kind: AtlasModelKind, state: AtlasState): AtlasDistractor[] {
  let candidates: AtlasDistractor[];
  switch (kind) {
    case "atlas_place_sort": candidates = placeSortMisconceptions(state as AtlasStates["atlas_place_sort"]); break;
    case "atlas_grid_map": candidates = gridMistakes(state as Grid); break;
    case "atlas_route": candidates = routeMistakes(state as Route); break;
    case "atlas_lat_long": candidates = coordinateMistakes(state as AtlasStates["atlas_lat_long"]); break;
    case "atlas_climate_chart": candidates = climateMistakes(state as Climate); break;
    case "atlas_elevation": candidates = elevationMistakes(state as AtlasStates["atlas_elevation"]); break;
    case "atlas_data_layers": candidates = layerMistakes(state as AtlasStates["atlas_data_layers"]); break;
    case "atlas_population": candidates = populationMistakes(state as AtlasStates["atlas_population"]); break;
    case "atlas_flow_chain": candidates = flowMistakes(state as AtlasStates["atlas_flow_chain"]); break;
    case "atlas_region_compare": candidates = regionMistakes(state as Region); break;
    case "atlas_decision_matrix": candidates = decisionMistakes(state as Decision); break;
  }
  const seen = new Set([atlasAnswer(kind, state)]);
  return candidates.filter(c => { if (seen.has(c.label) || !c.label || /NaN|undefined|Infinity/.test(c.label)) return false; seen.add(c.label); return true; });
}

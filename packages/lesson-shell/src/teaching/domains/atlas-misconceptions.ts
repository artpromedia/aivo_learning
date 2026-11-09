import { atlasAnswer, climateStats, cellCount, compassDirection, downhillPath, elevationStats, gridRef, positionWord, round, routePath, topologicalOrder, weightedTotals, type AtlasModelKind, type AtlasState, type AtlasStates } from "./atlas-engines.js";

export type AtlasDistractor = { label: string; misconceptionId: string; reasoning: string };
const mistake = (misconceptionId: string, label: string, reasoning: string): AtlasDistractor => ({ misconceptionId, label, reasoning });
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
  return mistake("direction_reversed", label, `I travelled from ${b.name} back to ${a.name}, instead of from ${a.name} to ${b.name}.`);
}
export function north_assumed_up(s: Grid): AtlasDistractor { const [a, b] = places(s); return mistake("north_assumed_up", compassDirection(a, b, 0, s.focus === "intermediate_direction"), `I assumed the top of the page was north, ignoring the ${s.northDegrees}° north-arrow rotation.`); }
export function cells_not_km(s: Grid): AtlasDistractor { const [a, b] = places(s); return mistake("cells_not_km", `${round(Math.hypot(b.col - a.col, b.row - a.row))} km`, `I counted squares from ${a.name} to ${b.name} but ignored the ${s.kmPerCell} km scale.`); }
export function adds_all_links(s: Route): AtlasDistractor { return mistake("adds_all_links", `${sum(s.edges.map(e => e.km))} km`, `I added every road's kilometres, even roads not used by a single trip.`); }
export function highest_bar_is_total(s: Climate): AtlasDistractor { return mistake("highest_bar_is_total", `${Math.max(...s.precip)} mm`, `I used the wettest month's ${Math.max(...s.precip)} mm as the whole year's rain.`); }
export function average_is_everyone(s: Region): AtlasDistractor { const values = s.regions[s.target]!.members.map(m => Number(m.value)), mean = round(sum(values) / values.length); return mistake("average_is_everyone", `${mean} to ${mean}`, `I gave every place the regional mean of ${mean}, so I assumed there was no variation.`); }
export function uniform_region(s: Region): AtlasDistractor { return mistake("uniform_region", s.uniformQuestion === "counterexample" ? "none" : "every member fits", `I assumed every place in ${s.regions[s.target]!.name} has value ${s.claim} because it shares a region label.`); }
export function total_not_density(s: AtlasStates["atlas_population"] | AtlasStates["atlas_data_layers"]): AtlasDistractor { const z = "zones" in s ? s.zones[0]! : s.cells[0]!; return mistake("total_not_density", `${z.people} people/km²`, `I used the total of ${z.people} people without dividing by ${z.areaKm2} km².`); }
export function hazard_equals_disaster(s: Decision): AtlasDistractor { const o = s.options[0]!; return mistake("hazard_equals_disaster", s.focus === "risk_index" ? `${o.hazard} index units` : "hazard with exposed people", `I saw hazard rating ${o.hazard} at ${o.name} and ignored exposure ${o.exposure} and vulnerability ${o.vulnerability}.`); }
export function correlation_is_cause(s: Climate): AtlasDistractor {
  const a = Math.abs(s.latitude), b = Math.abs(s.otherLatitude);
  return mistake("correlation_is_cause", a === b ? "same mean" : a < b ? "first chart warmer" : "second chart warmer", `I assumed latitude alone caused the climate: ${s.latitude}° and ${s.otherLatitude}° must determine the means without reading temperatures.`);
}

function gridMistakes(s: Grid): AtlasDistractor[] {
  const [a, b] = places(s), other = s.features.find(f => f.id !== s.to && f.id !== s.from) ?? a;
  function reference_symbol() { return mistake("reference_symbol", a.symbol, `I matched ${a.name}'s ${a.symbol} symbol instead of the symbol at ${gridRef(b)}.`); }
  function neighbouring_symbol() { return mistake("neighbouring_symbol", other.symbol, `I used ${other.name}'s ${other.symbol} symbol instead of the marked feature's symbol.`); }
  function swaps_axes() { return mistake("swaps_axes", positionWord({ col: a.row, row: a.col }, { col: b.row, row: b.col }), `I swapped the across-page and up-or-down movements between ${a.name} and ${b.name}.`); }
  function reference_address() { return mistake("reference_address", gridRef(a), `I reported ${a.name}'s address rather than ${b.name}'s address.`); }
  function row_column_transposed() { return mistake("row_column_transposed", gridRef({ col: b.row, row: b.col }), `I exchanged ${b.name}'s row and column.`); }
  function zero_based_row() { return mistake("zero_based_row", `${String.fromCharCode(65 + b.col)}${Math.max(1, b.row)}`, `I started counting rows at zero instead of at row 1.`); }
  function scale_added() { return mistake("scale_added", `${round(Math.hypot(b.col - a.col, b.row - a.row) + s.kmPerCell)} km`, `I added the ${s.kmPerCell} km scale to the square count instead of multiplying.`); }
  function compass_quarter_turn() { return mistake("compass_quarter_turn", compassDirection(a, b, (s.northDegrees + 90) % 360, s.focus === "intermediate_direction"), `I turned the compass a quarter-turn beyond the shown north arrow.`); }
  function whole_map_not_feature() { return mistake("whole_map_not_feature", "land and water", `I classified the whole map instead of only ${b.name}.`); }
  function reverses_land_water() { return mistake("reverses_land_water", atlasAnswer("atlas_grid_map", s) === "land" ? "water" : "land", `I treated the ${b.symbol} symbol as the opposite kind of feature.`); }
  function reference_not_water() { return mistake("reference_not_water", a.name, `I chose ${a.name} without checking its ${a.symbol} symbol in the key.`); }
  function other_place_not_water() { return mistake("other_place_not_water", other.name, `I chose ${other.name} without checking its ${other.symbol} symbol in the key.`); }
  function compares_with_self() { return mistake("compares_with_self", "same place", `I compared ${a.name} with itself instead of with ${b.name}.`); }
  switch (s.focus) {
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
  function longest_instead_of_shortest() { return mistake("longest_instead_of_shortest", `${Math.max(...s.edges.map(e => e.km))} km`, "I chose the largest single road distance, rather than the shortest complete trip."); }
  function distance_not_time() { return mistake("distance_not_time", `${p?.distance ?? sum(s.edges.map(e => e.km))} minutes`, "I read kilometre labels as minutes."); }
  function all_minutes() { return mistake("all_minutes", `${sum(s.edges.map(e => e.minutes))} minutes`, "I added the minutes of every road, even roads outside the journey."); }
  function nodes_not_links() { return mistake("nodes_not_links", `${(p?.stops ?? 0) + 1} links`, "I counted the starting place as an extra link."); }
  function all_links_not_path() { return mistake("all_links_not_path", `${s.edges.length} links`, "I counted every link in the network rather than just the links on one path."); }
  function skips_first_link() { return mistake("skips_first_link", `${Math.max(0, (p?.stops ?? 1) - 1)} links`, "I left the first travel link out of the count."); }
  function ignores_access() { return mistake("ignores_access", `${routePath({ ...s, focus: "shortest_by_distance" })?.distance ?? 0} km`, "I allowed a road with steps, ignoring the step-free travel rule."); }
  function shortest_single_link() { return mistake("shortest_single_link", `${Math.min(...s.edges.map(e => e.km))} km`, "I used the shortest single road instead of a connected path to the destination."); }
  function closed_means_disconnected() { return mistake("closed_means_disconnected", "disconnected", "I assumed one closed road breaks every route without checking for a bypass."); }
  function ignores_closure() { return mistake("ignores_closure", "still connected", "I traced the original roads without removing the closed link."); }
  function closure_removes_places() { return mistake("closure_removes_places", "destination removed", `I crossed out ${names(s.to)} when only a road link was closed.`); }
  function turns_from_page() { return mistake("turns_from_page", "turn left", "I used page-left instead of facing along the incoming travel link."); }
  function reverses_turn() { return mistake("reverses_turn", "turn right", "I faced back towards the starting place before naming the turn."); }
  function ignores_turn() { return mistake("ignores_turn", "straight ahead", "I ignored a change of heading at the intermediate place."); }
  switch (s.focus) {
    case "shortest_by_distance": return [adds_all_links(s), longest_instead_of_shortest(), shortest_single_link()];
    case "accessible_route": return [ignores_access(), adds_all_links(s), shortest_single_link()];
    case "fastest": return [distance_not_time(), all_minutes()];
    case "fewest_stops": return [nodes_not_links(), all_links_not_path(), skips_first_link()];
    case "network_connectivity": return [closed_means_disconnected(), ignores_closure(), closure_removes_places()];
    case "turn_sequence": return [turns_from_page(), reverses_turn(), ignores_turn()];
  }
}
function coordinateMistakes(s: AtlasStates["atlas_lat_long"]): AtlasDistractor[] {
  const a = s.points.find(p => p.id === s.from)!, b = s.points.find(p => p.id === s.to)!;
  const format = (lat: number, lon: number) => `${Math.abs(lat)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon)}° ${lon < 0 ? "W" : "E"}`;
  function sign_reversed() { return mistake("sign_reversed", `${b.lat > 0 ? "south" : "north"}, ${b.lon > 0 ? "west" : "east"}`, `I reversed both signs for ${b.name}'s latitude and longitude.`); }
  function latitude_sign_reversed() { return mistake("latitude_sign_reversed", `${b.lat > 0 ? "south" : "north"}, ${b.lon > 0 ? "east" : "west"}`, `I read ${b.name}'s latitude on the opposite side of the equator.`); }
  function coordinates_swapped() { return mistake("coordinates_swapped", format(b.lon, b.lat), `I wrote ${b.name}'s longitude first as if it were latitude.`); }
  function coordinate_directions_reversed() { return mistake("coordinate_directions_reversed", format(-b.lat, -b.lon), `I reversed N/S and E/W while keeping the coordinate numbers.`); }
  function reference_coordinates() { return mistake("reference_coordinates", format(a.lat, a.lon), `I read ${a.name}'s coordinates instead of ${b.name}'s.`); }
  function adds_latitudes() { return mistake("adds_latitudes", `${Math.abs(a.lat) + Math.abs(b.lat)}°`, "I added distances from the equator even though the points may be on the same side."); }
  function longitude_not_latitude() { return mistake("longitude_not_latitude", `${Math.abs(b.lon - a.lon)}°`, "I measured the longitude gap instead of the latitude gap."); }
  function equator_not_reference() { return mistake("equator_not_reference", `${Math.abs(b.lat)}°`, `I measured from the equator instead of from ${a.name}.`); }
  function time_direction_reversed() { return mistake("time_direction_reversed", `${(a.lon - b.lon) / 15} hours`, "I subtracted longitudes in the reverse travel direction."); }
  function degrees_not_hours() { return mistake("degrees_not_hours", `${b.lon - a.lon} hours`, "I treated each degree of longitude as an hour instead of using 15° per hour."); }
  function length_not_area() { return mistake("length_not_area", `${round(1 / Math.cos(b.lat * Math.PI / 180), 3)} times the area`, "I used Mercator's length factor for an area without squaring it."); }
  function no_projection_distortion() { return mistake("no_projection_distortion", "1 times the area", `I assumed ${b.name}'s area scale was unchanged from the equator.`); }
  switch (s.focus) {
    case "hemisphere": return [sign_reversed(), latitude_sign_reversed()];
    case "locate_point": return [coordinates_swapped(), coordinate_directions_reversed(), reference_coordinates()];
    case "lat_difference": return [adds_latitudes(), longitude_not_latitude(), equator_not_reference()];
    case "time_zone": return [time_direction_reversed(), degrees_not_hours()];
    case "projection_stretch": return [length_not_area(), no_projection_distortion()];
  }
}
function climateMistakes(s: Climate): AtlasDistractor[] {
  const stats = climateStats(s), lo = Math.min(...s.temps), hi = Math.max(...s.temps);
  function wrong_axis() { return mistake("wrong_axis", months[s.focus === "warmest_month" ? stats.wettest : stats.warmest]!, "I compared the other series, mixing up the °C and mm axes."); }
  function lowest_not_highest() { return mistake("lowest_not_highest", months[(s.focus === "warmest_month" ? s.temps : s.precip).indexOf(Math.min(...(s.focus === "warmest_month" ? s.temps : s.precip)))]!, "I chose the lowest monthly value instead of the highest."); }
  function season_assumed() { return mistake("season_assumed", months[(stats.warmest + 6) % 12]!, "I assumed the opposite season must be warmest, without reading this chart."); }
  function maximum_is_range() { return mistake("maximum_is_range", `${hi} °C`, "I used the warmest temperature without subtracting the coldest."); }
  function mean_is_range() { return mistake("mean_is_range", `${stats.mean} °C`, "I averaged all months rather than finding the seasonal range."); }
  function adds_extremes() { return mistake("adds_extremes", `${round(Math.abs(hi) + Math.abs(lo))} °C`, "I added the magnitudes of both extremes rather than subtracting the signed temperatures."); }
  function mean_is_total() { return mistake("mean_is_total", `${round(stats.total / 12)} mm`, "I divided the annual rain sum by twelve, reporting a monthly mean instead of the yearly total."); }
  function day_is_climate() { return mistake("day_is_climate", `day ${s.dailyTemp} °C; long mean ${s.dailyTemp} °C`, `I assumed today's ${s.dailyTemp} °C describes the long-term climate.`); }
  function weather_climate_swapped() { return mistake("weather_climate_swapped", `day ${stats.mean} °C; long mean ${s.dailyTemp} °C`, "I swapped the single day's weather and the long-term mean."); }
  function one_month_is_year() { const other = s.otherTemps[0]!; return mistake("one_month_is_year", s.temps[0]! > other ? "first chart warmer" : s.temps[0]! < other ? "second chart warmer" : "same mean", "I compared January alone instead of all twelve monthly means."); }
  function chart_order_bias() { return mistake("chart_order_bias", "first chart warmer", "I assumed the first chart must be warmer before comparing its temperatures."); }
  function equal_latitude_equal_climate() { return mistake("equal_latitude_equal_climate", "same mean", "I treated latitude as enough to guarantee identical climate means."); }
  function second_chart_bias() { return mistake("second_chart_bias", "second chart warmer", "I assumed the second chart was warmer without comparing annual means."); }
  function ignores_rain_for_biome() { return mistake("ignores_rain_for_biome", Math.min(...s.temps) >= 18 ? "tropical forest" : "tundra", "I chose a biome using temperature alone without checking annual precipitation."); }
  function ignores_coldest_month() { return mistake("ignores_coldest_month", "temperate woodland", "I selected the leftover biome without testing the desert, tropical and tundra rules."); }
  function hot_means_desert() { return mistake("hot_means_desert", "desert", "I assumed warmth alone meant desert, ignoring the 250 mm rainfall threshold."); }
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
  const stats = elevationStats(s), path = downhillPath(s), first = s.profile[0]!, last = s.profile.at(-1)!, height = s.elevations[s.start.row]![s.start.col]!;
  function uphill_not_downhill() { return mistake("uphill_not_downhill", s.focus === "downhill_flow" ? [...path].reverse().map(gridRef).join(" → ") : gridRef(s.start), "I followed the height sequence uphill towards the start, not downhill to the outlet."); }
  function stops_one_cell_early() { return mistake("stops_one_cell_early", s.focus === "downhill_flow" ? path.slice(0, -1).map(gridRef).join(" → ") : gridRef(path.at(-2) ?? s.start), "I stopped before checking whether another lower neighbour remained."); }
  function net_change_is_climb() { return mistake("net_change_is_climb", `${Math.abs(last.metres - first.metres)} m`, "I subtracted endpoint heights instead of adding all uphill sections."); }
  function descent_counts_as_climb() { return mistake("descent_counts_as_climb", `${sum(s.profile.slice(1).map((p, i) => Math.abs(p.metres - s.profile[i]!.metres)))} m`, "I counted downhill height changes as climbing too."); }
  function metres_not_gradient() { return mistake("metres_not_gradient", `section ${stats.steepest + 1}: ${Math.abs(s.profile[stats.steepest + 1]!.metres - s.profile[stats.steepest]!.metres)}%`, "I labelled the height change in metres as a percentage gradient."); }
  function kilometres_not_metres() { return mistake("kilometres_not_metres", `section ${stats.steepest + 1}: ${round(Math.abs(stats.gradients[stats.steepest]!) * 1000)}%`, "I divided metres by kilometres without matching the units."); }
  function reverses_gradient_rule() { return mistake("reverses_gradient_rule", Math.abs(stats.gradients[0]!) > s.erosionThreshold ? "deposition" : "erosion", `I reversed the rule for gradients above ${s.erosionThreshold}%.`); }
  function threshold_means_no_process() { return mistake("threshold_means_no_process", "neither erosion nor deposition", "I assumed a classroom threshold means neither process can happen."); }
  function rounds_contour_up() { return mistake("rounds_contour_up", `${(Math.floor(height / s.contourInterval) + 1) * s.contourInterval} m`, "I chose the next contour above the height instead of the one at or below it."); }
  function interval_is_height() { return mistake("interval_is_height", `${s.contourInterval} m`, "I reported the spacing between contours as the starting height's contour."); }
  function one_contour_too_low() { return mistake("one_contour_too_low", `${Math.max(0, Math.floor(height / s.contourInterval) - 1) * s.contourInterval} m`, "I skipped a complete contour interval while counting."); }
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
  function any_layer_passes() { return mistake("any_layer_passes", cellCount(s.cells.filter(c => s.requiredLayers.some(k => c.layers[k] === true || typeof c.layers[k] === "number" && Number(c.layers[k]) > 0)).length), "I accepted a cell when any one layer passed rather than requiring every layer."); }
  function first_layer_only() { return mistake("first_layer_only", cellCount(s.cells.filter(c => c.layers[layer] === true || Number(c.layers[layer]) > 0).length), "I checked only the first required layer."); }
  function no_filter() { return mistake("no_filter", cellCount(s.cells.length), "I counted every map cell without applying the spatial test."); }
  function only_first_cell() { return mistake("only_first_cell", cellCount(1), "I checked the first cell and did not continue through the layer grid."); }
  function buffer_uses_box() { return mistake("buffer_uses_box", cellCount(s.cells.filter(c => Math.max(Math.abs(c.col - s.centre.col), Math.abs(c.row - s.centre.row)) * s.kmPerCell <= s.radiusKm).length), "I used a square box instead of the circular straight-line distance buffer."); }
  function buffer_excludes_boundary() { return mistake("buffer_excludes_boundary", cellCount(s.cells.filter(c => Math.hypot(c.col - s.centre.col, c.row - s.centre.row) * s.kmPerCell < s.radiusKm).length), "I excluded cell centres exactly on the buffer boundary."); }
  function centre_only() { return mistake("centre_only", cellCount(s.cells.filter(c => c.col === s.centre.col && c.row === s.centre.row).length), "I counted only the centre location, ignoring nearby cells within the radius."); }
  function radius_as_count() { return mistake("radius_as_count", cellCount(Math.floor(s.radiusKm)), `I treated the ${s.radiusKm} km radius as a count of cells instead of measuring their centres.`); }
  function rank_not_interval() { const values = s.cells.map(c => Number(c.layers[layer])).sort((a, b) => a - b); return mistake("rank_not_interval", `class ${Math.min(s.classes, values.indexOf(Number(first.layers[layer])) + 1)}`, "I assigned colours by value rank instead of using equal numeric intervals."); }
  function all_lowest_class() { return mistake("all_lowest_class", "class 1", "I used the lowest class without comparing the cell value with the class breaks."); }
  function all_highest_class() { return mistake("all_highest_class", `class ${s.classes}`, "I assumed the first cell was in the highest class without checking its value."); }
  function middle_class_by_position() { return mistake("middle_class_by_position", `class ${Math.ceil(s.classes / 2)}`, "I chose the middle colour by map position, not by the measured value."); }
  function area_over_people() { return mistake("area_over_people", `${round(first.areaKm2 / (first.people || 1))} people/km²`, "I divided area by people, reversing the density ratio."); }
  function missing_is_zero() { return mistake("missing_is_zero", "0 missing; coverage passes", "I treated blank fields as measured zeroes, so I counted every cell complete."); }
  function blank_cells_always_fail() { const missing = s.cells.filter(c => s.requiredLayers.some(k => c.layers[k] == null)).length; return mistake("blank_cells_always_fail", `${missing} missing; withhold conclusion`, "I withheld the conclusion for any blank without checking the stated coverage threshold."); }
  function all_cells_missing() { return mistake("all_cells_missing", `${s.cells.length} missing; withhold conclusion`, "I treated every cell as missing when only some required fields were blank."); }
  function developed_not_changed() { return mistake("developed_not_changed", cellCount(s.cells.filter(c => c.after === "homes").length), "I counted developed cells after the change without comparing the before labels."); }
  function unchanged_not_changed() { return mistake("unchanged_not_changed", cellCount(s.cells.filter(c => c.before === c.after).length), "I counted unchanged cells rather than cells with different date labels."); }
  function row_order_is_join() { return mistake("row_order_is_join", `${s.records.length} matched`, "I matched every table row by position instead of checking the location key."); }
  function unmatched_is_matched() { return mistake("unmatched_is_matched", `${s.records.filter(r => !s.cells.some(c => c.key === r.key)).length} matched`, "I counted unmatched keys as successful matches."); }
  function one_key_is_all() { return mistake("one_key_is_all", "1 matched", "I stopped after the first matching key instead of checking every table record."); }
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
  function final_total_base() { return mistake("final_total_base", `${round((b.total - a.total) / b.total * 100)}%`, "I used the final population as the percentage base instead of the starting population."); }
  function people_not_percent() { return mistake("people_not_percent", `${b.total - a.total}%`, "I attached a percent sign to the increase in people without dividing by a base."); }
  function urban_counts_not_shares() { return mistake("urban_counts_not_shares", `${b.urban - a.urban} percentage points`, "I subtracted urban counts without first converting them to shares of the population."); }
  function final_share_not_change() { return mistake("final_share_not_change", `${round(b.urban / b.total * 100)} percentage points`, "I reported the final urban share rather than its change."); }
  function area_over_people() { return mistake("area_over_people", `${round(z.areaKm2 / (z.people || 1))} people/km²`, "I reversed the population-to-area division."); }
  function first_band_only() { return mistake("first_band_only", s.pyramid[0]!.ageBand, "I chose the first age band without combining and comparing both sides."); }
  function last_band_only() { return mistake("last_band_only", s.pyramid.at(-1)!.ageBand, "I assumed the last age band was largest without comparing the counts."); }
  function middle_band_only() { return mistake("middle_band_only", s.pyramid[Math.floor(s.pyramid.length / 2)]!.ageBand, "I assumed the middle band must be largest without adding its two sides."); }
  function birth_rate_alone() { return mistake("birth_rate_alone", s.birthRate >= 30 ? "rapid growth" : "stable or shrinking", "I classified the stage from births alone, ignoring deaths."); }
  function high_deaths_assumed() { return mistake("high_deaths_assumed", "high birth and death", "I assumed both rates were high without testing either threshold."); }
  function low_growth_assumed() { return mistake("low_growth_assumed", "slower growth", "I assumed slower growth without comparing birth and death rates."); }
  function deaths_exceed_births_assumed() { return mistake("deaths_exceed_births_assumed", "stable or shrinking", "I assumed deaths matched or exceeded births without comparing the rates."); }
  function migration_direction_reversed() { return mistake("migration_direction_reversed", s.factors[0]!.tag === "push" ? "pull" : "push", `I reversed whether “${s.factors[0]!.label}” pushes away or attracts towards a place.`); }
  function ignores_migration_factor() { return mistake("ignores_migration_factor", "neither push nor pull", `I ignored the influence of “${s.factors[0]!.label}” on movement.`); }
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
  const names = (ids: string[]) => ids.map(id => s.nodes.find(n => n.id === id)!.label).join(" → ") || "none";
  function arrows_reversed() { return mistake("arrows_reversed", names([...(topologicalOrder(s) ?? s.nodes.map(n => n.id))].reverse()), "I read each dependency arrow backwards."); }
  function skips_middle_stage() { return mistake("skips_middle_stage", names([s.source, s.nodes.find(n => n.stage === "use")?.id ?? s.nodes.at(-1)!.id]), "I jumped from the source to the user, skipping the stages between them."); }
  function all_nodes_affected() { return mistake("all_nodes_affected", names(s.nodes.map(n => n.id)), "I assumed every stage changed, including the changed stage itself and upstream stages."); }
  function ignores_propagation() { return mistake("ignores_propagation", "none", "I assumed a change cannot spread along any outgoing arrows."); }
  function removed_is_downstream() { return mistake("removed_is_downstream", names([s.removed]), "I listed the changed stage itself rather than the other stages reached downstream."); }
  function touching_is_cycle() { return mistake("touching_is_cycle", "loop", "I called connected lines a cycle without tracing a directed return path."); }
  function ignores_return_arrow() { return mistake("ignores_return_arrow", "no loop", "I ignored the return arrow when checking the chain for a cycle."); }
  function no_links_assumed() { return mistake("no_links_assumed", "no links", "I treated the shown arrows as decoration rather than connections."); }
  function closure_always_cuts_all() { return mistake("closure_always_cuts_all", "all users cut off", "I assumed every removal cuts off every user without checking a bypass."); }
  function bypass_assumed() { return mistake("bypass_assumed", "some users still linked", "I assumed a bypass remained without tracing a path around the removed stage."); }
  function users_erased() { return mistake("users_erased", "no users in the model", "I erased the user nodes when only one intermediate stage was removed."); }
  switch (s.focus) {
    case "order_stages": return [arrows_reversed(), skips_middle_stage()];
    case "disruption_effects": case "cascade": return [removed_is_downstream(), all_nodes_affected(), ignores_propagation()];
    case "loop_check": return [touching_is_cycle(), ignores_return_arrow(), no_links_assumed()];
    case "chokepoint": return [closure_always_cuts_all(), bypass_assumed(), users_erased()];
  }
}
function regionMistakes(s: Region): AtlasDistractor[] {
  const r = s.regions[s.target]!, values = r.members.map(m => Number(m.value));
  function first_attribute_assumed() { return mistake("first_attribute_assumed", s.attributes[0]!.name, "I chose the first attribute without subtracting comparable regional values."); }
  function last_attribute_assumed() { return mistake("last_attribute_assumed", s.attributes.at(-1)!.name, "I selected the last attribute without comparing the gaps."); }
  function middle_attribute_assumed() { return mistake("middle_attribute_assumed", s.attributes[Math.floor(s.attributes.length / 2)]!.name, "I chose an attribute by its position, not by its between-region difference."); }
  function variation_always_assumed() { return mistake("variation_always_assumed", "not every member fits", `I assumed some place in ${r.name} differs without checking every member's value.`); }
  function members_ignored() { return mistake("members_ignored", "no members shown", "I ignored the named member records under the region label."); }
  function sum_is_range() { return mistake("sum_is_range", `0 to ${sum(values)}`, "I added all values and used the sum as the largest individual value."); }
  function region_membership_exclusive() { return mistake("region_membership_exclusive", "none", "I assumed a place can belong to only one region."); }
  function first_member_only() { return mistake("first_member_only", r.members[0]!.name, "I selected the first place without checking its membership in the other region."); }
  function last_member_only() { return mistake("last_member_only", r.members.at(-1)!.name, "I selected the last place without comparing both region lists or dates."); }
  function middle_member_only() { return mistake("middle_member_only", r.members[Math.floor(r.members.length / 2)]!.name, "I chose a place by list position instead of checking its records."); }
  function shape_defines_formal() { return mistake("shape_defines_formal", "formal", "I assumed a drawn boundary makes a region formal, ignoring its grouping rule."); }
  function connections_assumed() { return mistake("connections_assumed", "functional", "I assumed the places were grouped by connections without reading the rule."); }
  function perception_assumed() { return mistake("perception_assumed", "perceptual", "I assumed the region came from a shared perception without reading the grouping rule."); }
  function boundaries_fixed() { return mistake("boundaries_fixed", "none", "I assumed boundaries stay fixed, without comparing the two dates."); }
  switch (s.focus) {
    case "sharpest_contrast": return [first_attribute_assumed(), last_attribute_assumed(), middle_attribute_assumed()];
    case "claim_uniform": return s.uniformQuestion === "counterexample" ? [uniform_region(s), first_member_only(), last_member_only(), middle_member_only()] : [uniform_region(s), variation_always_assumed(), members_ignored()];
    case "average_hides_variation": return [average_is_everyone(s), sum_is_range()];
    case "fits_two_regions": return [region_membership_exclusive(), first_member_only(), last_member_only(), middle_member_only()];
    case "region_type": return [shape_defines_formal(), connections_assumed(), perception_assumed()];
    case "boundary_change": return [boundaries_fixed(), first_member_only(), last_member_only(), middle_member_only()];
  }
}
function decisionMistakes(s: Decision): AtlasDistractor[] {
  const o = s.options[0]!;
  function adds_risk_factors() { return mistake("adds_risk_factors", `${o.hazard + o.exposure + o.vulnerability} index units`, `I added ${o.hazard}, ${o.exposure} and ${o.vulnerability} instead of multiplying the three factors.`); }
  function ignores_vulnerability() { return mistake("ignores_vulnerability", `${o.hazard * o.exposure} index units`, `I multiplied hazard ${o.hazard} by exposure ${o.exposure}, leaving out vulnerability ${o.vulnerability}.`); }
  function no_exposure_assumed() { return mistake("no_exposure_assumed", "hazard, no exposed people", `I treated ${o.name}'s exposure ${o.exposure} as zero without checking the row.`); }
  function no_exposure_means_no_hazard() { return mistake("no_exposure_means_no_hazard", "no hazard", `I treated exposure as the hazard itself, ignoring hazard rating ${o.hazard}.`); }
  function ignores_weights() { return mistake("ignores_weights", `${sum(s.scores[0]!)} points`, "I added the raw scores without using criterion weights or reversing lower-is-better scores."); }
  function lower_is_better_not_reversed() { return mistake("lower_is_better_not_reversed", `${sum(s.scores[0]!.map((v, i) => v * s.criteria[i]!.weight))} points`, "I multiplied weights but forgot to reverse lower-is-better scores on the five-point scale."); }
  function old_weights_retained() { const totals = weightedTotals(s); return mistake("old_weights_retained", s.options[totals.indexOf(Math.max(...totals))]!.name, "I kept the original weights when deciding the new leading site."); }
  function first_site_assumed() { return mistake("first_site_assumed", s.options[0]!.name, "I selected the first site without calculating all alternate totals."); }
  function last_site_assumed() { return mistake("last_site_assumed", s.options.at(-1)!.name, "I selected the last site without recalculating the alternate totals."); }
  function middle_site_assumed() { return mistake("middle_site_assumed", s.options[Math.floor(s.options.length / 2)]!.name, "I chose the middle site by row position rather than the weighted comparison."); }
  function linear_not_compound() { return mistake("linear_not_compound", `year ${Math.floor((s.supply - s.demand) / (s.demand * s.annualGrowth / 100)) + 1}`, "I added the same initial increment every year instead of compounding demand."); }
  function equality_is_exceedance() { const year = Number(atlasAnswer("atlas_decision_matrix", s).replace("year ", "")); return mistake("equality_is_exceedance", `year ${Math.max(0, year - 1)}`, "I stopped one year early, before demand actually exceeded supply."); }
  function benefits_only() { return mistake("benefits_only", `${sum(s.stakeholders.map(r => r.benefit))} net units`, "I added benefits but did not subtract any group's costs."); }
  function costs_plus_benefits() { return mistake("costs_plus_benefits", `${sum(s.stakeholders.map(r => r.benefit + r.cost))} net units`, "I added costs to benefits instead of subtracting them."); }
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
  return candidates.filter(c => { if (seen.has(c.label) || !c.label || /NaN|undefined/.test(c.label)) return false; seen.add(c.label); return true; });
}

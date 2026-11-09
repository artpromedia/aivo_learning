import { gridRef, type AtlasModelKind, type AtlasStates } from "./atlas-engines.js";
import { atlasPlaceSortExample } from "./atlas-place-sort-examples.js";
import { ATLAS_PUBLIC_CITIES } from "./atlas-public-geography.js";

export function atlasExample<K extends AtlasModelKind>(kind: K, focus: AtlasStates[K]["focus"], variant = 0): AtlasStates[K] {
  const v = variant;
  const examples: AtlasStates = {
    atlas_place_sort: atlasPlaceSortExample("familiar_place", variant),
    atlas_grid_map: { cols: 8, rows: 8, features: [{ id: "a", name: "Pine School", symbol: "school", col: 0, row: 0 }, { id: "b", name: "River Park", symbol: "park", col: 2 + v % 3, row: 1 + v % 2 }, { id: "c", name: "Quiet Lake", symbol: "lake", col: 6, row: 6 }], northDegrees: 0, kmPerCell: 2 + v, focus: "scale_distance", from: "a", to: v % 2 ? "c" : "b" },
    atlas_route: { nodes: [{ id: "a", name: "School", col: 0, row: 0 }, { id: "b", name: "Park", col: 2, row: 0 }, { id: "c", name: "Library", col: 2, row: 2 }], edges: [{ from: "a", to: "b", km: 2 + v, minutes: 4 + v, stepFree: true }, { from: "b", to: "c", km: 3, minutes: 5, stepFree: true }, { from: "a", to: "c", km: 8 + v, minutes: 3 + v, stepFree: false }], focus: "shortest_by_distance", from: "a", to: v % 2 ? "b" : "c" },
    atlas_lat_long: { step: 15, points: [{ id: "a", name: "Pine Point", lat: 15, lon: 0 }, { id: "b", name: "Lake Point", lat: 30 + v % 3 * 15, lon: 30 + v % 4 * 15 }], focus: "lat_difference", from: "a", to: "b" },
    atlas_climate_chart: { temps: [4, 5, 8, 12, 16, 20, 24, 22, 18, 13, 8, 5].map((_, i, ts) => ts[(i + v) % 12]! + v * (i % 3)), precip: [30, 25, 40, 45, 50, 35, 20, 25, 45, 60, 55, 40].map((_, i, ps) => ps[(i + v) % 12]! + v), hemisphere: "north", latitude: 30, otherLatitude: 60, otherTemps: [-5, -4, 0, 4, 10, 13, 15, 12, 8, 4, 0, -3], dailyTemp: 8 + v, focus: "annual_range" },
    atlas_elevation: { elevations: [[90 + v * 10, 70, 50], [80, 40 + v, 20], [70, 30, 0]], profile: [{ distanceKm: 0, metres: 10 }, { distanceKm: 1, metres: 50 + v * 10 }, { distanceKm: 2, metres: 20 }, { distanceKm: 3, metres: 30 + v }], contourInterval: 10, erosionThreshold: 2, start: { col: v % 2, row: 0 }, focus: "total_climb" },
    atlas_data_layers: { cells: [0, 1, 2, 3, 4, 5].map(i => ({ key: gridRef({ col: i % 3, row: Math.floor(i / 3) }), col: i % 3, row: Math.floor(i / 3), layers: { safe: (i + v) % 2 === 0, near: i < 4, value: (i + 1) * (v + 2) }, people: 40 + i * 10 + v * 20, areaKm2: 2, before: i < 3 ? "trees" : "homes", after: i < 2 + v % 3 ? "trees" : "homes" })), requiredLayers: ["safe", "near"], kmPerCell: 1, centre: { col: v % 3, row: 0 }, radiusKm: 1 + v % 2, classes: 3, coverageThreshold: 0.8, records: [{ key: "A1", value: 5 + v }, { key: "B2", value: 7 }, { key: "D3", value: 2 }], focus: "overlay_all_pass" },
    atlas_population: { series: [{ year: 2000, total: 1000, urban: 400 }, { year: 2010, total: 1200 + v * 100, urban: 600 + v * 30 }], pyramid: [{ ageBand: "children", under15: true, dependent: true, male: 20 + v * 10, female: 20 }, { ageBand: "adults", under15: false, dependent: false, male: 40, female: 45 }, { ageBand: "older people", under15: false, dependent: true, male: 10, female: 15 }], zones: [{ name: "Pine Ward", people: 100 + v * 20, areaKm2: 5 }, { name: "Lake Ward", people: 60, areaKm2: 2 }], birthRate: 35 - v * 3, deathRate: 10, factors: [{ label: v % 2 ? "new job openings" : "loss of local jobs", tag: v % 2 ? "pull" : "push" }], focus: "growth_rate" },
    atlas_flow_chain: { nodes: [{ id: "a", label: v % 3 === 0 ? "Trees" : v % 3 === 1 ? "Clay" : "Wool", stage: "raw" }, { id: "b", label: v % 3 === 0 ? "Mill" : v % 3 === 1 ? "Pottery" : "Weavers", stage: "processing" }, { id: "c", label: v % 3 === 0 ? "Homes" : v % 3 === 1 ? "Shops" : "Market", stage: "use" }], links: [{ from: "a", to: "b" }, { from: "b", to: "c" }, ...(v % 2 ? [{ from: "a", to: "c" }] : [])], source: "a", removed: v % 2 ? "a" : "b", focus: "disruption_effects" },
    atlas_region_compare: { regions: [{ name: "Pine Region", tag: "shared trait", members: [{ name: "Hill Town", value: 10 + v, before: "Pine", after: "Pine" }, { name: "Lake Town", value: 30 + v, before: "Pine", after: "Lake" }] }, { name: "Lake Region", tag: "connections", members: [{ name: "Lake Town", value: 30 + v, before: "Pine", after: "Lake" }] }], attributes: [{ name: "rain", unit: "mm" }, { name: "tree cover", unit: "percent" }], values: [[20 + v, 40], [70, 50 + v]], target: v % 2, claim: 20 + v, focus: "claim_uniform" },
    atlas_decision_matrix: { options: [{ name: "Hill Site", hazard: 3, exposure: v % 2 ? 0 : 2, vulnerability: 2 }, { name: "Lake Site", hazard: 2, exposure: 3, vulnerability: 3 }, { name: "Park Site", hazard: 1, exposure: 1, vulnerability: 2 }], criteria: [{ name: "access", weight: 3, alternateWeight: 1, higherIsBetter: true }, { name: "cost", weight: 1, alternateWeight: 4, higherIsBetter: false }], scores: [[4, 2 + v % 3], [2, 1], [3, 3]], supply: 150 + v * 20, demand: 100, annualGrowth: 10, years: 10, stakeholders: [{ name: "Residents", cost: 10 + v, benefit: 20 }, { name: "Builders", cost: 20, benefit: 25 + v * 2 }], focus: "weighted_total" },
  };
  const state = { ...examples[kind], focus } as AtlasStates[K];
  if (kind === "atlas_place_sort") return atlasPlaceSortExample(focus as AtlasStates["atlas_place_sort"]["focus"], variant) as AtlasStates[K];
  const phase = v % 3;
  if (kind === "atlas_grid_map" && focus === "mental_map") {
    const s = state as AtlasStates["atlas_grid_map"];
    s.cols = 9; s.rows = 7; s.northDegrees = 0;
    s.features = [{ id: "a", name: "London", col: 5, row: 5, symbol: "station" }, { id: "b", name: "York", col: 3, row: 2, symbol: "station" }, { id: "c", name: "Norwich", col: 7, row: 4, symbol: "station" }, { id: "d", name: "Edinburgh", col: 2, row: 0, symbol: "station" }, { id: "e", name: "Cardiff", col: 1, row: 5, symbol: "station" }];
    const target = s.features[[1, 2, 0][phase]!]!;
    s.to = target.id; s.hiddenFeature = target.id;
    const references = s.features.filter(f => f.id !== target.id).slice(0, 2);
    s.from = references[0]!.id;
    s.placementClues = references.map(r => ({ reference: r.id, deltaCol: target.col - r.col, deltaRow: target.row - r.row }));
    return state;
  }
  if (kind === "atlas_flow_chain" && focus === "feedback_sign") {
    const s = state as AtlasStates["atlas_flow_chain"];
    const labels = [["Warming", "Ice loss", "Solar absorption"], ["Atmospheric CO₂", "Plant growth", "CO₂ removal"], ["Rainfall", "Soil moisture", "Plant growth"]][phase]!;
    s.nodes.forEach((n, i) => { n.label = labels[i]!; n.stage = "natural"; });
    s.links = [{ from: "a", to: "b", sign: "positive" }, { from: "b", to: "c", sign: "positive" }, ...(phase === 2 ? [] : [{ from: "c", to: "a", sign: phase === 1 ? "negative" as const : "positive" as const }])];
    s.notes = ["Positive means change in the same direction; negative means an opposing change.", "Plant-growth examples assume sufficient water and nutrients. These are conceptual traces, not forecasts."];
    return state;
  }
  if (kind === "atlas_lat_long" && focus === "named_place") {
    const s = state as AtlasStates["atlas_lat_long"];
    s.points = ATLAS_PUBLIC_CITIES.map(p => ({ ...p })); s.coordinateMode = "continuous"; s.baseMap = "world";
    s.to = s.points[phase]!.id; s.from = s.points[(phase + 1) % 3]!.id;
    s.source = "Approximate city-centre coordinates in decimal degrees, not navigation fixes.";
  }
  if (kind === "atlas_lat_long" && (focus === "coordinate_route" || focus === "belt_outlier")) {
    const points = focus === "coordinate_route" ? [...ATLAS_PUBLIC_CITIES.map(p => ({ ...p })), { id: "wellington", name: "Wellington", lat: -41.2865, lon: 174.7762 }] : [
      { id: "japan1", name: "Tohoku quake", lat: 38.3, lon: 142.4 }, { id: "japan2", name: "Kobe quake", lat: 34.6, lon: 135 }, { id: "japan3", name: "Hokkaido quake", lat: 42.8, lon: 144.1 }, { id: "chile", name: "Maule quake", lat: -35.9, lon: -72.7 },
      [{ id: "hawaii", name: "Hawaii eruption", lat: 19.4, lon: -155.3 }, { id: "hebgen", name: "Hebgen Lake quake", lat: 44.8, lon: -111.1 }, { id: "newmadrid", name: "New Madrid quake", lat: 36.6, lon: -89.6 }][v % 3]!,
    ];
    const s: AtlasStates["atlas_lat_long"] = { step: 15, focus, points, from: points[0]!.id, to: points[1]!.id, coordinateMode: "continuous", baseMap: "world", source: "Representative locations near known events, not epicentre fixes. Simplified boundary corridors are not complete tectonic boundaries." };
    if (focus === "coordinate_route") { s.routeCoordinates = [[0, 1, 2, 3], [1, 0, 3, 2], [2, 3, 0, 1]][v % 3]!.map(i => ({ lat: points[i]!.lat, lon: points[i]!.lon })); s.source = "Approximate public city coordinates; supplied fictional four-stop itineraries, not navigation instructions."; }
    else s.boundaryZones = [{ south: 30, north: 50, west: 130, east: 150 }, { south: -55, north: 0, west: -82, east: -65 }];
    return s as AtlasStates[K];
  }
  if (kind === "atlas_grid_map") {
    const s = state as AtlasStates["atlas_grid_map"];
    if (focus === "gps_trilateration") {
      const receiver = [{ col: 2, row: 2 }, { col: 3, row: 1 }, { col: 4, row: 4 }][phase]!;
      s.beacons = [{ id: "west", name: "West beacon", col: 1, row: 3 }, { id: "east", name: "East beacon", col: 5, row: 3 }, { id: "north", name: "North beacon", col: 1, row: 0 }].map(b => ({ ...b, radiusSquared: (receiver.col - b.col) ** 2 + (receiver.row - b.row) ** 2 }));
    }
    s.features = [
      { id: "a", name: "Pine School", symbol: "school", col: 1, row: 2 },
      { id: "b", name: "Hill Library", symbol: "library", col: 4 + phase, row: 2 },
      { id: "c", name: "River Park", symbol: "park", col: 7, row: 2 },
    ];
    s.to = ["b", "c", "a"][phase]!; s.from = phase === 2 ? "b" : "a";
    if (focus === "scale_distance") { s.to = phase === 0 ? "b" : "c"; s.kmPerCell = 2 + phase; }
    if (focus === "position_words") { s.from = "a"; s.to = "b"; s.features[0]!.col = 3; s.features[0]!.row = 3; s.features[1]!.col = [6, 3, 0][phase]!; s.features[1]!.row = [3, 0, 3][phase]!; }
    if (["cardinal_direction", "intermediate_direction"].includes(focus)) { s.from = "a"; s.to = "b"; s.northDegrees = [0, 90, 180][phase] as 0 | 90 | 180; if (focus === "intermediate_direction") s.features[1]!.row = 5; }
    if (focus === "land_water") {
      s.landWaterQuestion = "identify_water";
      s.features.forEach((f, i) => { f.name = ["Pine Place", "Willow Place", "Stone Place"][i]!; });
      const water = [1, 2, 0][phase]!;
      s.features[water]!.symbol = phase === 1 ? "river" : "lake";
      s.to = s.features[water]!.id; s.from = s.features[(water + 1) % 3]!.id;
    }
  }
  if (kind === "atlas_route") {
    const s = state as AtlasStates["atlas_route"];
    if (focus === "network_connectivity") { s.to = "c"; s.removedEdge = 0; s.edges = phase === 1 ? s.edges.slice(0, 2) : s.edges; }
    if (focus === "fewest_stops") {
      s.to = "c";
      if (phase === 1) s.edges = s.edges.slice(0, 2);
      if (phase === 2) { s.nodes.push({ id: "d", name: "Station", col: 3, row: 1 }); s.edges = [s.edges[0]!, { from: "b", to: "d", km: 2, minutes: 3, stepFree: true }, { from: "d", to: "c", km: 2, minutes: 3, stepFree: true }]; }
    }
    if (focus === "turn_sequence") { s.to = "c"; s.edges = s.edges.slice(0, 2); s.nodes[2]!.col = phase === 0 ? 2 : phase === 1 ? 2 : 4; s.nodes[2]!.row = phase === 0 ? 2 : phase === 1 ? -2 : 0; s.nodes.forEach(n => { n.row += 2; }); }
  }
  if (kind === "atlas_lat_long" && focus === "hemisphere") {
    const s = state as AtlasStates["atlas_lat_long"]; s.points[1]!.lat = phase === 1 ? -45 : 30; s.points[1]!.lon = phase === 2 ? -60 : 45;
  }
  if (kind === "atlas_climate_chart") {
    const s = state as AtlasStates["atlas_climate_chart"];
    if (focus === "latitude_warmth") { s.otherTemps = s.temps.map(t => t + [ -5, 0, 5 ][phase]!); s.otherLatitude = 30 + phase * 15; }
    if (focus === "biome_match") { s.precip = Array(12).fill(phase === 0 ? 10 : 150); s.temps = Array(12).fill(phase === 1 ? 24 : phase === 2 ? 5 : 20); }
  }
  if (kind === "atlas_elevation") {
    const s = state as AtlasStates["atlas_elevation"];
    if (focus === "highest_route") {
      const heights = [[[100, 130, 110], [0, 120, 120], [30, 90, 75]], [[50, 120, 100], [100, 140, 110], [-100, 130, 130]], [[-100, 140, 140], [30, 130, 100], [100, 150, 120]]][phase]!;
      s.routeProfiles = heights.map((hs, i) => ({ name: ["Creek route", "Ridge route", "Valley route"][i]!, profile: hs.map((metres, j) => ({ distanceKm: j, metres })) }));
    }
    if (["downhill_flow", "watershed_outlet"].includes(focus)) { s.elevations = [[90, 90, 90], [40, 40, 40], [10, 10, 10]]; s.start = { col: phase, row: 0 }; }
    if (focus === "erosion_deposition") s.profile[1]!.metres = phase === 1 ? 20 : 50 + v * 10;
    if (focus === "steepest_segment") { const heights = [[10, 80, 70, 60], [10, 20, 90, 80], [10, 20, 30, 100]][phase]!; s.profile.forEach((p, i) => { p.metres = heights[i]!; }); }
  }
  if (kind === "atlas_data_layers") {
    const s = state as AtlasStates["atlas_data_layers"];
    if (focus === "overlay_all_pass") s.cells.forEach((c, i) => { c.layers.safe = i <= phase; c.layers.near = i < 5; });
    if (focus === "buffer_count") { s.centre = { col: 0, row: 0 }; s.radiusKm = [1, 1.5, 3][phase]!; }
    if (focus === "choropleth_class") { s.requiredLayers = ["value"]; s.cells.forEach((c, i) => { c.layers.value = i === 0 ? [1, 5, 9][phase]! : i === 1 ? 0 : i * 2; }); }
    if (focus === "data_quality") s.cells.slice(0, phase).forEach(c => { c.layers.safe = null; });
    if (focus === "land_cover_change") s.cells.forEach((c, i) => { c.before = "trees"; c.after = i <= phase ? "homes" : "trees"; });
    if (focus === "join_records") s.records = [0, 1, 2].map(i => ({ key: i <= phase ? gridRef({ col: i, row: 0 }) : gridRef({ col: i, row: 2 }), value: i + 10 }));
  }
  if (kind === "atlas_population") {
    const s = state as AtlasStates["atlas_population"];
    if (focus === "pyramid_read") s.pyramid.forEach((p, i) => { p.male = i === phase ? 70 : 20; p.female = i === phase ? 65 : 25; });
    if (focus === "transition_stage") { s.birthRate = [35, 35, 18][phase]!; s.deathRate = [25, 10, 10][phase]!; }
    if (focus === "push_pull_sort" && phase === 2) s.factors = [{ label: "unsafe drinking water", tag: "push" }];
  }
  if (kind === "atlas_flow_chain") {
    const s = state as AtlasStates["atlas_flow_chain"];
    if (phase === 2) s.links = [{ from: "a", to: "b" }, { from: "a", to: "c" }];
    if (focus === "order_stages" && phase > 0) { s.nodes.push({ id: "d", label: phase === 1 ? "Cart depot" : "Warehouse", stage: "transport" }); s.links = phase === 1 ? [{ from: "a", to: "d" }, { from: "d", to: "b" }, { from: "b", to: "c" }] : [{ from: "a", to: "b" }, { from: "b", to: "d" }, { from: "d", to: "c" }]; }
    if (focus === "loop_check" && phase === 1) s.links.push({ from: "c", to: "a" });
    if (focus === "chokepoint") { s.removed = "b"; if (phase === 2) { s.links = [{ from: "a", to: "b" }, { from: "b", to: "c" }]; s.removed = "a"; } }
  }
  if (kind === "atlas_region_compare") {
    const s = state as AtlasStates["atlas_region_compare"];
    s.target = 0;
    s.regions[0]!.members.push({ name: "Bridge Town", value: 20 + v, before: "Pine", after: "Pine" });
    if (focus === "average_hides_variation") s.regions[0]!.members.forEach((m, i) => { m.value = [[12, 46, 29], [61, 18, 34], [27, 55, 8]][phase]![i]!; });
    if (focus === "claim_uniform") { s.uniformQuestion = "counterexample"; s.regions[0]!.members.forEach((m, i) => { m.value = Number(s.claim) + (i === phase ? 10 : 0); }); }
    if (focus === "region_type") s.regions[0]!.tag = ["shared trait", "connections", "shared perception"][phase] as "shared trait" | "connections" | "shared perception";
    if (focus === "sharpest_contrast") { s.attributes = [{ name: "tree cover", unit: "percent" }, { name: "farm cover", unit: "percent" }, { name: "water cover", unit: "percent" }]; s.values = [[10, 10, 10], [20, 20, 20].map((n, i) => i === phase ? 60 : n)]; }
    if (focus === "fits_two_regions") s.regions[1]!.members = [{ ...s.regions[0]!.members[phase]! }];
    if (focus === "boundary_change") s.regions[0]!.members.forEach((m, i) => { m.after = i === phase ? "Lake" : "Pine"; });
  }
  if (kind === "atlas_decision_matrix") {
    const s = state as AtlasStates["atlas_decision_matrix"];
    if (focus === "hazard_vs_disaster") {
      s.options.unshift(s.options.splice(phase, 1)[0]!);
      s.scores.unshift(s.scores.splice(phase, 1)[0]!);
    }
    s.options[0]!.exposure = focus === "hazard_vs_disaster" ? (phase === 1 ? 3 : 0) : 2 + phase;
    if (focus === "rank_change_when_weights_change") s.scores = s.options.map((_, i) => i === phase ? [5, 0] : [1, 4]);
    if (focus === "carrying_capacity") s.supply = [130, 150, 180][phase]!;
  }
  return state;
}

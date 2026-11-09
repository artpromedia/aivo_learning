import { ATLAS_SYMBOL_MARKS, gridRef, type AtlasModelKind, type AtlasState, type AtlasStates } from "./atlas-engines.js";

/** Studios show these labelled givens beside every task, including table and
 * steps views. They contain inputs, never a computed answer or classification. */
export function atlasInputLabels(kind: AtlasModelKind, state: AtlasState): string[] {
  switch (kind) {
    case "atlas_place_sort": { const s = state as AtlasStates["atlas_place_sort"]; return [s.rule.explanation, ...s.cards.map(c => `${c.label}: ${c.description}`)]; }
    case "atlas_grid_map": {
      const s = state as AtlasStates["atlas_grid_map"];
      const early = ["PRE_K", "K", "1", "2"].includes(s.grade ?? "");
      return [...s.features.filter(f => f.id !== s.hiddenFeature).map(f => `${f.name}: ${gridRef(f)}, ${ATLAS_SYMBOL_MARKS[f.symbol]} = ${f.symbol}`), early ? `North arrow points ${s.northDegrees === 90 ? "right" : s.northDegrees === 180 ? "down" : s.northDegrees === 270 ? "left" : "up"}` : `North arrow: ${s.northDegrees}° clockwise from page up`, ...(!early || s.focus === "scale_distance" ? [`Scale: ${s.kmPerCell} km per square`] : []), ...(s.beacons ?? []).map(b => `${b.name}: ${gridRef(b)}, range √${b.radiusSquared} squares`), ...(s.placementClues ?? []).map(c => `${s.features.find(f => f.id === c.reference)!.name}: change column by ${c.deltaCol}, row by ${c.deltaRow}`)];
    }
    case "atlas_route": { const s = state as AtlasStates["atlas_route"], name = (id: string) => s.nodes.find(n => n.id === id)!.name; return [...s.nodes.map(n => n.name), ...s.edges.map((e, i) => s.distanceUnit === "steps" ? `${name(e.from)}–${name(e.to)}: ${e.steps} steps, ${i === s.removedEdge ? "closed" : "open"}` : s.focus === "turn_sequence" ? `${name(e.from)}–${name(e.to)}: ${i === s.removedEdge ? "closed" : "open"}` : `${name(e.from)}–${name(e.to)}: ${e.km} km, ${e.minutes} min, ${i === s.removedEdge ? "closed" : e.stepFree ? "step-free" : "steps"}`)]; }
    case "atlas_lat_long": { const s = state as AtlasStates["atlas_lat_long"];
      return [`Latitude then longitude; equator 0° latitude; prime meridian 0° longitude; graticule ${s.step}°`, ...s.points.map(p => `${p.name}: latitude ${p.lat}°, longitude ${p.lon}°${p.extent ? `; extent ${p.extent.south}° to ${p.extent.north}° latitude, ${p.extent.west}° to ${p.extent.east}° longitude` : ""}`), ...(s.routeCoordinates ?? []).map((p, i) => `Stop ${i + 1}: latitude ${p.lat}°, longitude ${p.lon}°`), ...(s.boundaryZones ?? []).map((z, i) => `Boundary corridor ${i + 1}: latitude ${z.south}° to ${z.north}°, longitude ${z.west}° to ${z.east}°`)]; }
    case "atlas_climate_chart": { const s = state as AtlasStates["atlas_climate_chart"];
      return ["Monthly order: January through December", `Temperature means (°C): ${s.temps.join(", ")}`, `Precipitation (mm): ${s.precip.join(", ")}`, ...(s.focus === "latitude_warmth" ? [`Comparison means (°C): ${s.otherTemps.join(", ")}`, `Latitudes: ${s.latitude}°, ${s.otherLatitude}°`] : []), ...(s.focus === "weather_vs_climate" ? [`Daily observation: ${s.dailyTemp} °C`] : [])]; }
    case "atlas_elevation": { const s = state as AtlasStates["atlas_elevation"];
      if (s.focus === "highest_route") return ["All route elevations use the same metre datum.", ...(s.routeProfiles ?? []).flatMap(r => r.profile.map(p => `${r.name} at ${p.distanceKm} km: ${p.metres} m`))];
      return [...s.elevations.flatMap((row, r) => row.map((metres, col) => `${gridRef({ col, row: r })}: ${metres} m`)), ...s.profile.map(p => `Profile at ${p.distanceKm} km: ${p.metres} m`), ...(s.routeProfiles ?? []).flatMap(r => r.profile.map(p => `${r.name} at ${p.distanceKm} km: ${p.metres} m`)), `Start ${gridRef(s.start)}; contour interval ${s.contourInterval} m; erosion threshold ${s.erosionThreshold}%`]; }
    case "atlas_data_layers": { const s = state as AtlasStates["atlas_data_layers"];
      if (s.focus === "buffer_count") return [`Grid scale ${s.kmPerCell} km; buffer centre (${s.centre.col}, ${s.centre.row}), radius ${s.radiusKm} km; boundary included`, ...s.cells.map(c => `${c.key}: centre at ${gridRef(c)} (column ${c.col}, row ${c.row})`)];
      if (s.focus === "density") return s.cells.map(c => `${c.key}: ${c.people} people, ${c.areaKm2} km²`);
      if (s.focus === "land_cover_change") return s.cells.map(c => `${c.key}: before ${c.before}, after ${c.after}`);
      if (s.focus === "join_records") return [`Map keys: ${s.cells.map(c => c.key).join(", ")}`, ...s.records.map(r => `Record ${r.key}: ${r.value}`)];
      return [`Required layers: ${s.requiredLayers.join(", ")}`, ...(s.focus === "choropleth_class" ? [`Legend: ${s.classes} equal-interval classes`] : []), ...(s.focus === "data_quality" ? [`Coverage requirement: ${s.coverageThreshold}`] : []), ...s.cells.map(c => `${c.key}: ${s.requiredLayers.map(k => `${k}=${c.layers[k] ?? "missing"}`).join(", ")}`)]; }
    case "atlas_population": { const s = state as AtlasStates["atlas_population"];
      if (s.focus === "density") return s.zones.map(z => `${z.name}: ${z.people} people, ${z.areaKm2} km²`);
      if (s.focus === "pyramid_read") return s.pyramid.map(p => `${p.ageBand}: male ${p.male}, female ${p.female}; ${p.under15 ? "under 15" : "15 or older"}; ${p.dependent ? "dependent" : "working-age"}`);
      if (s.focus === "transition_stage") return [`Birth rate ${s.birthRate}, death rate ${s.deathRate} per thousand`];
      if (s.focus === "push_pull_sort") return s.factors.map(f => f.label);
      return s.series.map(p => `${p.year}: ${p.total} total people, ${p.urban} urban`); }
    case "atlas_flow_chain": { const s = state as AtlasStates["atlas_flow_chain"], name = (id: string) => s.nodes.find(n => n.id === id)!.label;
      return [...s.links.map(e => `${name(e.from)} → ${name(e.to)}${e.sign ? `: ${e.sign} influence` : ""}`), `Source: ${name(s.source)}; changed or removed stage: ${name(s.removed)}`, ...(s.notes ?? [])]; }
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"];
      if (s.focus === "sharpest_contrast") return s.regions.flatMap((r, i) => s.attributes.map((a, j) => `${r.name}, ${a.name}: ${s.values[i]![j]} ${a.unit ?? ""}`));
      if (["claim_uniform", "average_hides_variation"].includes(s.focus)) return [s.regions[s.target]!.name, ...s.regions[s.target]!.members.map(m => `${m.name}: ${m.value}`), ...(s.focus === "claim_uniform" ? [`Claim to test: ${s.claim}`] : [])];
      return s.regions.flatMap(r => [`${r.name}: grouping by ${r.tag}`, ...r.members.map(m => s.focus === "boundary_change" ? `${m.name}: ${m.value}; before ${m.before}, after ${m.after}` : m.name)]); }
    case "atlas_decision_matrix": { const s = state as AtlasStates["atlas_decision_matrix"];
      if (s.focus === "carrying_capacity") return [`Supply ${s.supply}, demand ${s.demand}, annual growth ${s.annualGrowth}%, horizon ${s.years} years`];
      if (s.focus === "cost_benefit_who_pays") return s.stakeholders.map(p => `${p.name}: cost ${p.cost}, benefit ${p.benefit}`);
      if (["risk_index", "hazard_vs_disaster"].includes(s.focus)) return s.options.map(o => `${o.name}: hazard ${o.hazard}, exposure ${o.exposure}, vulnerability ${o.vulnerability}`);
      return [...s.criteria.map(c => `${c.name}: weight ${c.weight}, alternative ${c.alternateWeight}, ${c.higherIsBetter ? "higher" : "lower"} is better`), ...s.options.flatMap((o, i) => s.criteria.map((c, j) => `${o.name}, ${c.name}: ${s.scores[i]![j]} on 0–5 scale`))]; }
  }
}

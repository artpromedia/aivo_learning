import { atlasAnswer, ATLAS_SYMBOL_MARKS, gridRef, downhillPath, type AtlasModelKind, type AtlasState, type AtlasStates } from "./atlas-engines.js";
import { atlasInputLabels } from "./atlas-input-labels.js";
import type { AtlasPresentation } from "./atlas-presentation-schema.js";
import { atlasLessonCopy } from "./atlas-lessons.js";

/** All display geometry and geographic facts are computed on the package side. */
export function atlasPresentation(kind: AtlasModelKind, state: AtlasState): AtlasPresentation {
  const p: AtlasPresentation = { result: atlasAnswer(kind, state), marks: [], rows: atlasInputLabels(kind, state).map(label => [label]), columns: 1, steps: atlasLessonCopy(kind, state).rows, layers: [], cards: [], bins: [], schematic: false };
  const text = (x: number, y: number, value: string, colour = "#172554") => p.marks.push({ type: "text", x, y, text: value, colour });
  const line = (x: number, y: number, x2: number, y2: number, arrow = false, colour = "#475569") => p.marks.push({ type: "line", x, y, x2, y2, arrow, colour });
  const rect = (x: number, y: number, width: number, height: number, colour = "#dbeafe", layer?: string) => p.marks.push({ type: "rect", x, y, width, height, colour, ...(layer ? { layer } : {}) });
  const circle = (x: number, y: number, r = 8, colour = "#7c3aed") => p.marks.push({ type: "circle", x, y, r, colour });
  const plot = (values: number[], colour: string, y: (v: number) => number) => p.marks.push({ type: "polyline", x: 0, y: 0, colour, points: values.map((v, i) => `${55 + i * 46},${y(v)}`).join(" ") });
  switch (kind) {
    case "atlas_grid_map": {
      const s = state as AtlasStates["atlas_grid_map"], cell = Math.min(44, 340 / s.rows, 460 / s.cols);
      for (let c = 0; c <= s.cols; c++) line(60 + c * cell, 55, 60 + c * cell, 55 + s.rows * cell);
      for (let r = 0; r <= s.rows; r++) line(60, 55 + r * cell, 60 + s.cols * cell, 55 + r * cell);
      for (let c = 0; c < s.cols; c++) text(66 + c * cell, 40, String.fromCharCode(65 + c));
      for (let r = 0; r < s.rows; r++) text(25, 80 + r * cell, String(r + 1));
      for (const f of s.features.filter(f => f.id !== s.hiddenFeature)) {
        const x = 60 + (f.col + .5) * cell, y = 55 + (f.row + .5) * cell;
        const colour = ({ school: "#dc2626", park: "#15803d", house: "#ea580c", shop: "#ca8a04", river: "#2563eb", lake: "#2563eb", hill: "#92400e", forest: "#15803d", farm: "#ca8a04", library: "#7c3aed", station: "#172554", bridge: "#64748b" })[f.symbol];
        if (["school", "farm", "station"].includes(f.symbol)) { rect(x - 7, y - 7, 14, f.symbol === "station" ? 9 : 14, colour); if (f.symbol === "farm") for (let i = -4; i <= 4; i += 4) line(x + i, y - 7, x + i, y + 7); }
        else if (["hill", "library", "forest", "house", "shop"].includes(f.symbol)) {
          const sides = f.symbol === "house" ? 5 : f.symbol === "shop" ? 4 : 3;
          const triangle = (cx: number) => p.marks.push({ type: "polygon", x: 0, y: 0, points: Array.from({ length: sides }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / sides; return `${cx + Math.cos(a) * 9},${y + Math.sin(a) * 9}`; }).join(" "), colour });
          triangle(x); if (f.symbol === "forest") { triangle(x - 10); triangle(x + 10); }
        } else if (f.symbol === "bridge") { line(x - 9, y - 3, x + 9, y - 3, false, colour); line(x - 9, y + 3, x + 9, y + 3, false, colour); }
        else if (f.symbol === "river") p.marks.push({ type: "polyline", x: 0, y: 0, points: `${x - 12},${y} ${x - 6},${y - 5} ${x},${y} ${x + 6},${y + 5} ${x + 12},${y}`, colour });
        else if (f.symbol === "lake") p.marks.push({ type: "polyline", x: 0, y: 0, points: Array.from({ length: 25 }, (_, i) => `${x + Math.cos(i / 24 * Math.PI * 2) * 12},${y + Math.sin(i / 24 * Math.PI * 2) * 7}`).join(" "), colour });
        else circle(x, y, 8, colour);
      }
      const a = s.northDegrees * Math.PI / 180;
      line(565, 105, 565 + Math.sin(a) * 45, 105 - Math.cos(a) * 45, true); text(565 + Math.sin(a) * 52, 105 - Math.cos(a) * 52, "N");
      if (!["PRE_K", "K", "1", "2"].includes(s.grade ?? "") || s.focus === "scale_distance") { line(60, 410, 60 + cell, 410); text(60, 440, `${s.kmPerCell} km`); }
      p.rows.push(...s.features.filter(f => f.id !== s.hiddenFeature).map(f => [f.name, gridRef(f), ATLAS_SYMBOL_MARKS[f.symbol], f.symbol]));
      for (const b of s.beacons ?? []) { circle(60 + (b.col + .5) * cell, 55 + (b.row + .5) * cell, Math.sqrt(b.radiusSquared) * cell, "#0891b2"); text(60 + b.col * cell, 50 + b.row * cell, b.name); }
      break;
    }
    case "atlas_route": {
      const s = state as AtlasStates["atlas_route"], sx = 480 / Math.max(1, ...s.nodes.map(n => n.col)), sy = 280 / Math.max(1, ...s.nodes.map(n => n.row));
      for (const [i, e] of s.edges.entries()) { const a = s.nodes.find(n => n.id === e.from)!, b = s.nodes.find(n => n.id === e.to)!; line(60 + a.col * sx, 60 + a.row * sy, 60 + b.col * sx, 60 + b.row * sy, false, i === s.removedEdge ? "#dc2626" : "#475569"); text(Math.min(420, 60 + (a.col + b.col) * sx / 2), 50 + (a.row + b.row) * sy / 2, s.distanceUnit === "steps" ? `${e.steps} steps` : `${e.km} km / ${e.minutes} min ${e.stepFree ? "♿" : "↗"}`); }
      for (const n of s.nodes) { circle(60 + n.col * sx, 60 + n.row * sy); text(Math.min(35 + n.col * sx, 440), 90 + n.row * sy, n.name); }
      break;
    }
    case "atlas_lat_long": {
      const s = state as AtlasStates["atlas_lat_long"], x = (lon: number) => 40 + (lon + 180) * 1.5, y = (lat: number) => 230 - lat * 2;
      p.schematic = s.baseMap === "world";
      if (p.schematic) for (const land of [[[-168, 70], [-60, 70], [-80, 10], [-125, 25]], [[-80, 10], [-35, -5], [-65, -55]], [[-15, 35], [35, 35], [50, -25], [15, -35]], [[-10, 70], [140, 65], [160, 10], [100, -10], [40, 35]], [[112, -10], [154, -10], [150, -40], [115, -35]], [[-180, -70], [180, -70], [180, -90], [-180, -90]]]) p.marks.push({ type: "polygon", x: 0, y: 0, points: land.map(q => `${x(q[0]!)},${y(q[1]!)}`).join(" "), colour: "#dcfce7" });
      for (let lat = -90; lat <= 90; lat += s.step) line(40, y(lat), 580, y(lat), false, lat === 0 ? "#dc2626" : "#cbd5e1");
      for (let lon = -180; lon <= 180; lon += s.step) line(x(lon), 50, x(lon), 410, false, lon === 0 ? "#dc2626" : "#cbd5e1");
      text(40, y(0) - 10, "0°"); text(x(0) + 5, 45, "0°");
      for (const q of s.points) { circle(x(q.lon), y(q.lat)); text(x(q.lon) + 9, y(q.lat) - 5, q.name); }
      break;
    }
    case "atlas_climate_chart": {
      const s = state as AtlasStates["atlas_climate_chart"], lo = Math.min(0, ...s.temps), span = Math.max(1, Math.max(...s.temps) - lo), rain = Math.max(1, ...s.precip);
      s.precip.forEach((v, i) => { rect(45 + i * 46, 370 - v / rain * 250, 23, v / rain * 250); text(45 + i * 46, 410, String(i + 1)); });
      plot(s.temps, "#dc2626", v => 350 - (v - lo) / span * 270); text(40, 35, "°C / mm");
      line(35, 80, 35, 370); line(35, 370, 590, 370); text(0, 75, `${Math.max(...s.temps)}°C`); text(0, 350, `${lo}°C`); text(480, 65, `${rain} mm`); text(480, 450, "0 mm");
      p.rows = s.temps.map((v, i) => [["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][i]!, `${v} °C`, `${s.precip[i]} mm`]); break;
    }
    case "atlas_elevation": {
      const s = state as AtlasStates["atlas_elevation"];
      if (["total_climb", "steepest_segment", "highest_route"].includes(s.focus)) {
        const routes = s.routeProfiles ?? [{ name: "Profile", profile: s.profile }], values = routes.flatMap(r => r.profile.map(v => v.metres)), low = Math.min(...values), span = Math.max(1, Math.max(...values) - low), maxD = Math.max(1, ...routes.flatMap(r => r.profile.map(v => v.distanceKm)));
        routes.forEach((r, i) => { const colour = ["#7c3aed", "#059669", "#dc2626"][i % 3]!; p.marks.push({ type: "polyline", x: 0, y: 0, points: r.profile.map(v => `${55 + v.distanceKm / maxD * 500},${350 - (v.metres - low) / span * 270}`).join(" "), colour }); text(55, 380 + i * 25, r.name, colour); });
        text(0, 60, `${Math.max(...values)} m`); text(0, 350, `${low} m`); text(490, 450, `${maxD} km`);
      } else {
        s.elevations.forEach((row, r) => row.forEach((v, c) => { rect(60 + c * 90, 55 + r * 60, 90, 60); text(65 + c * 90, 90 + r * 60, `${v} m`); }));
        const path = downhillPath(s); path.slice(1).forEach((b, i) => { const a = path[i]!; line(105 + a.col * 90, 85 + a.row * 60, 105 + b.col * 90, 85 + b.row * 60, true); });
      }
      break;
    }
    case "atlas_data_layers": {
      const s = state as AtlasStates["atlas_data_layers"];
      const keys = s.focus === "land_cover_change" ? ["before", "after"] : s.focus === "density" ? ["people", "areaKm2"] : [...new Set(s.cells.flatMap(c => Object.keys(c.layers)))];
      const cell = Math.min(480 / (1 + Math.max(...s.cells.map(c => c.col))), 320 / (1 + Math.max(...s.cells.map(c => c.row))));
      p.layers = keys.map((key, i) => `${i + 1}: ${key}`);
      for (const c of s.cells) { rect(60 + c.col * cell, 55 + c.row * cell, cell, cell); text(72 + c.col * cell, 82 + c.row * cell, c.key); keys.forEach((key, i) => { const value = key === "before" ? c.before : key === "after" ? c.after : key === "people" ? c.people : key === "areaKm2" ? c.areaKm2 : c.layers[key]; p.marks.push({ type: "text", x: 72 + c.col * cell, y: 115 + c.row * cell + i * 32, fontSize: 28, text: `${i + 1}:${value ?? "—"}`, colour: "#172554", layer: p.layers[i]! }); }); }
      circle(60 + (.5 + s.centre.col) * cell, 55 + (.5 + s.centre.row) * cell, s.radiusKm / s.kmPerCell * cell, "#0891b2"); break;
    }
    case "atlas_population": {
      const s = state as AtlasStates["atlas_population"];
      if (s.focus === "pyramid_read") { const max = Math.max(1, ...s.pyramid.flatMap(v => [v.male, v.female])); text(160, 35, "Male"); text(350, 35, "Female"); s.pyramid.forEach((v, i) => { const y = 55 + i * 40; rect(300 - v.male / max * 200, y, v.male / max * 200, 25); rect(310, y, v.female / max * 200, 25, "#fbcfe8"); text(10, y + 20, v.ageBand); }); }
      else if (s.focus === "density") s.zones.forEach((z, i) => { rect(50 + i * 170, 100, 150, 120); text(55 + i * 170, 95, z.name); text(55 + i * 170, 150, `${z.people}`); text(55 + i * 170, 190, `${z.areaKm2} km²`); });
      else { const max = Math.max(...s.series.map(v => v.total)); plot(s.series.map(v => v.total), "#7c3aed", v => 350 - v / max * 260); s.series.forEach((v, i) => text(55 + i * 46, 395, String(v.year))); }
      break;
    }
    case "atlas_flow_chain": {
      const s = state as AtlasStates["atlas_flow_chain"], pos = (id: string) => { const i = s.nodes.findIndex(n => n.id === id), angle = i * Math.PI * 2 / s.nodes.length - Math.PI / 2; return { x: 320 + Math.cos(angle) * 200, y: 220 + Math.sin(angle) * 130 }; };
      for (const e of s.links) { const a = pos(e.from), b = pos(e.to); line(a.x, a.y, b.x, b.y, true); text((a.x + b.x) / 2, (a.y + b.y) / 2 - 10, e.sign === "positive" ? "+" : e.sign === "negative" ? "−" : "→"); }
      for (const n of s.nodes) { const q = pos(n.id); circle(q.x, q.y, 12); text(Math.min(420, Math.max(15, q.x - 35)), q.y + 35, n.label); }
      break;
    }
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"]; p.rows = [["", ...s.attributes.map(a => `${a.name} ${a.unit ?? ""}`)], ...s.regions.map((r, i) => [r.name, ...s.values[i]!.map(String)]), ...s.regions.flatMap(r => r.members.map(m => [r.name, m.name, String(m.value), m.before, m.after]))]; break; }
    case "atlas_decision_matrix": { const s = state as AtlasStates["atlas_decision_matrix"]; p.rows = [["", ...s.criteria.map(c => `${c.name} ×${c.weight} ${c.higherIsBetter ? "↑" : "↓"}`)], ...s.options.map((o, i) => [o.name, ...s.scores[i]!.map(String)]), ...p.rows]; break; }
    case "atlas_place_sort": { const s = state as AtlasStates["atlas_place_sort"]; p.cards = s.cards.map(c => ({ id: c.id, label: c.label, description: c.description, colour: c.colour ?? "plain", size: c.size ?? "medium" })); p.bins = s.rule.mode === "classify" ? s.rule.categories.map(c => ({ id: c.label, label: c.label })) : s.cards.map((_, i) => ({ id: String(i + 1), label: String(i + 1) })); p.rows.push(p.bins.map(b => b.label)); break; }
  }
  p.columns = Math.max(1, ...p.rows.map(row => row.length));
  return p;
}

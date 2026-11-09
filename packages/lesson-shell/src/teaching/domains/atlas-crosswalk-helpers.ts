import { atlasExample } from "./atlas-examples.js";
import type { AtlasFamilyId, AtlasStates } from "./atlas-engines.js";
import type { AtlasTopicSpec } from "./atlas-generators.js";

export function atlasComparison(family: AtlasFamilyId, title: string, context: string, regions: [string, string], attributes: [string, string, string]): AtlasTopicSpec {
  const tables = [[[40, 65, 30], [55, 35, 20]], [[45, 70, 25], [20, 60, 40]], [[30, 35, 60], [40, 45, 15]]];
  const states = tables.map((values, i) => {
    const s = atlasExample("atlas_region_compare", "sharpest_contrast", i);
    s.attributes = attributes.map(name => ({ name, unit: "percent" })); s.values = values;
    s.contextNotes = [context, "Compare absolute percentage-point gaps on the stated common basis."];
    s.regions.forEach((r, j) => { r.name = regions[j]!; });
    return s;
  }) as [AtlasStates["atlas_region_compare"], AtlasStates["atlas_region_compare"], AtlasStates["atlas_region_compare"]];
  return { kind: "atlas_region_compare", focus: "sharpest_contrast", family, title, context: `${title}. Compare the stated common-basis percentage-point gaps.`, states };
}

export function atlasSiteDecision(family: AtlasFamilyId, title: string, context: string, options: [string, string, string], criteria: [string, string, string], ranking = false): AtlasTopicSpec {
  const states = [0, 1, 2].map(i => {
    const s = atlasExample("atlas_decision_matrix", ranking ? "rank_change_when_weights_change" : "weighted_total", i);
    s.options.forEach((o, j) => { o.name = options[j]!; });
    s.contextNotes = [context, "Supplied classroom ratings use a common 0–5 scale; the second criterion is lower-is-better."];
    s.criteria = criteria.map((name, j) => ({ name, weight: [3, 1, 2][j]!, alternateWeight: [1, 4, 2][j]!, higherIsBetter: j !== 1 }));
    s.scores = ranking ? options.map((_, j) => j === i ? [5, 4, 3] : j === (i + 1) % 3 ? [2, 0, 4] : [1, 5, 1]) : [[4, 2 + i, 3], [2, 1, 2], [3, 3, 4]];
    return s;
  }) as [AtlasStates["atlas_decision_matrix"], AtlasStates["atlas_decision_matrix"], AtlasStates["atlas_decision_matrix"]];
  return { kind: "atlas_decision_matrix", focus: ranking ? "rank_change_when_weights_change" : "weighted_total", family, title, context: `${title}. Apply the supplied priorities to common-basis ratings; lower cost is better.`, states };
}

export function atlasProcess(family: AtlasFamilyId, title: string, context: string, chains: string[][], notes?: string[]): AtlasTopicSpec {
  const states = chains.map((labels, i) => ({
    ...atlasExample("atlas_flow_chain", "order_stages", i),
    nodes: labels.map((label, j) => ({ id: `n${j}`, label, stage: "natural" as const })),
    links: labels.slice(1).map((_, j) => ({ from: `n${j}`, to: `n${j + 1}` })), source: "n0", removed: "n1", ...(notes ? { notes } : {}),
  })) as [AtlasStates["atlas_flow_chain"], AtlasStates["atlas_flow_chain"], AtlasStates["atlas_flow_chain"]];
  if (states.length !== 3) throw new Error("A process lesson needs three authored examples");
  return { kind: "atlas_flow_chain", focus: "order_stages", family, title, context, states };
}

export function atlasDamChanges(): AtlasTopicSpec {
  const labels = ["Dam", "Reservoir", "Fish passage", "Farms", "Homes", "Food market"];
  const states = [0, 1, 2].map(i => ({
    ...atlasExample("atlas_flow_chain", "cascade", i),
    nodes: labels.map((label, j) => ({ id: `n${j}`, label, stage: j === 0 ? "processing" as const : j === 1 ? "natural" as const : "use" as const })),
    links: [{ from: "n0", to: "n1" }, { from: "n0", to: "n2" }, { from: "n1", to: "n3" }, { from: "n1", to: "n4" }, { from: "n3", to: "n5" }],
    source: "n0", removed: ["n0", "n1", "n3"][i]!, notes: ["Fictional Pine Dam impounds a reservoir and blocks a fish passage.", "Reservoir releases affect farm supply and downstream flood protection; farm supply can affect the food market.", "Arrows show potential dependencies, not the size or certainty of any effect."],
  })) as [AtlasStates["atlas_flow_chain"], AtlasStates["atlas_flow_chain"], AtlasStates["atlas_flow_chain"]];
  return { kind: "atlas_flow_chain", focus: "cascade", family: "ATL-05", title: "Trace a dam's connected effects", context: "Use the supplied Pine Dam dependency diagram to trace reservoir, fish, farm and home connections. Direction and size need the accompanying notes, not reachability alone.", states };
}

export function atlasBoundaryCase(title: string, context: string): AtlasTopicSpec {
  const states = [0, 1, 2].map(i => {
    const s = atlasExample("atlas_region_compare", "boundary_change", i);
    s.regions.forEach((r, j) => { r.name = ["Pine District", "Lake District"][j]!; });
    s.contextNotes = ["Fictional 1980 and 2000 district maps: a supplied 2000 council agreement changes the formal district line.", context];
    s.regions[0]!.members.forEach((m, j) => { m.before = "Pine District"; m.after = j === i ? "Lake District" : "Pine District"; });
    return s;
  }) as [AtlasStates["atlas_region_compare"], AtlasStates["atlas_region_compare"], AtlasStates["atlas_region_compare"]];
  return { kind: "atlas_region_compare", focus: "boundary_change", family: "ATL-09", title, context: "Compare the fictional 1980 and 2000 formal district lines using the supplied council-agreement note.", states };
}

import type { AtlasModelKind, AtlasState, AtlasStates } from "./atlas-engines.js";

export interface AtlasScenario {
  chain?: [string, string, string];
  regions?: [string, string];
  attributes?: [string, string];
  criteria?: [string, string];
  options?: [string, string, string];
}

export function applyAtlasScenario(kind: AtlasModelKind, state: AtlasState, scenario: AtlasScenario | undefined): AtlasState {
  if (!scenario) return state;
  const s = structuredClone(state);
  if (kind === "atlas_flow_chain" && scenario.chain) {
    const flow = s as AtlasStates["atlas_flow_chain"];
    flow.nodes.forEach((n, i) => { if (i < 3) n.label = scenario.chain![i]!; });
  }
  if (kind === "atlas_region_compare") {
    const regions = s as AtlasStates["atlas_region_compare"];
    if (scenario.regions) regions.regions.forEach((r, i) => { r.name = scenario.regions![i]!; });
    if (scenario.attributes) regions.attributes.forEach((a, i) => { if (i < 2) a.name = scenario.attributes![i]!; a.unit = "percent"; });
  }
  if (kind === "atlas_decision_matrix") {
    const decision = s as AtlasStates["atlas_decision_matrix"];
    if (scenario.criteria) decision.criteria.forEach((c, i) => { c.name = scenario.criteria![i]!; });
    if (scenario.options) decision.options.forEach((o, i) => { o.name = scenario.options![i]!; });
  }
  return s;
}

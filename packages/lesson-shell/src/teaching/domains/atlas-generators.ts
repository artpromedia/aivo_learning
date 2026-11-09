import { atlasAnswer, atlasStateSchemas, type AtlasFamilyId, type AtlasModelKind, type AtlasStates } from "./atlas-engines.js";
import { atlasExample } from "./atlas-examples.js";
import { atlasSceneSchemaForKind, type AtlasGuided, type AtlasScene, type AtlasTeachingSegment } from "./atlas-schemas.js";
import { arithmeticMisconceptions, atlasWorkedStep } from "./atlas-reasoning.js";
import { applyAtlasScenario, type AtlasScenario } from "./atlas-scenarios.js";

export type AtlasTopicSpec = { [K in AtlasModelKind]: { kind: K; focus: AtlasStates[K]["focus"]; family: AtlasFamilyId; title: string; context: string; scenario?: AtlasScenario; states?: [AtlasStates[K], AtlasStates[K], AtlasStates[K]] } }[AtlasModelKind];

const TOOLS: Record<AtlasModelKind, { show: string; tool: string; hint: string }> = {
  atlas_grid_map: { show: "Look at the places on this map.", tool: "Use the key, grid, and north arrow.", hint: "Find the start and end markers. Check the north arrow." },
  atlas_route: { show: "Look at the places and the links between them.", tool: "Trace each possible path. Use the numbers on its links.", hint: "Try each connected path. Keep a running total." },
  atlas_lat_long: { show: "Look at the marked points on the graticule.", tool: "Read latitude from the equator and longitude from the prime meridian.", hint: "Find the point. Read its latitude and longitude lines." },
  atlas_climate_chart: { show: "Look at the temperature and rain for each month.", tool: "Read the units before comparing the monthly values.", hint: "Compare the bars or values using the same units." },
  atlas_elevation: { show: "Look at the heights on this land model.", tool: "Use the height labels and the distance scale.", hint: "Trace the marked start. Compare each next height." },
  atlas_data_layers: { show: "Look at the cells and their map layers.", tool: "Match each cell to the same place in every layer.", hint: "Check each required layer for the same cell." },
  atlas_population: { show: "Look at the people totals in this table.", tool: "Check the dates, groups, and area units.", hint: "Use the same group and units in each comparison." },
  atlas_flow_chain: { show: "Look at the linked steps.", tool: "Follow each arrow from its tail to its point.", hint: "Start at the marked step. Follow only outgoing arrows." },
  atlas_region_compare: { show: "Look at these places and their shared features.", tool: "Compare the same feature. Then check individual places.", hint: "Check each member, not just the region label." },
  atlas_decision_matrix: { show: "Look at the choices and the reasons for choosing them.", tool: "Use the stated rule. A different priority can change a decision.", hint: "Read the rule and units. Work through each row." },
};

export const ATLAS_FOCUS_COPY: Record<string, { question: string; why: string }> = {
  position_words: { question: "Where is the end place from the start?", why: "Keep the start place fixed as you compare." },
  map_key: { question: "What does the end symbol mean?", why: "The key links a symbol to a place type." },
  grid_reference: { question: "What is the end place's grid address?", why: "Read the column letter, then the row number." },
  cardinal_direction: { question: "Which main compass direction leads to the end?", why: "The north arrow sets the compass, even when the map turns." },
  intermediate_direction: { question: "Which compass direction leads to the end?", why: "A diagonal can fall between two main compass directions." },
  scale_distance: { question: "How far apart are the marked places in a straight line?", why: "Multiply the grid distance by the kilometres per cell." },
  land_water: { question: "Is the marked feature land or water?", why: "Use the named feature, not the whole picture." },
  relative_absolute: { question: "What is the end place's grid address?", why: "A grid address stays fixed when the starting place changes." },
  shortest_by_distance: { question: "How long is the shortest path?", why: "Add each path's link distances before comparing totals." },
  fewest_stops: { question: "How many links does the fewest-link path use?", why: "Counting links is not the same as adding distances." },
  fastest: { question: "How long does the fastest path take?", why: "Use travel minutes, not distance, to compare speed of travel." },
  accessible_route: { question: "How long is the shortest step-free path?", why: "Remove links with steps before comparing path lengths." },
  turn_sequence: { question: "Which turns does the shortest path need?", why: "Face along each incoming link. Compare the next link from that travel direction." },
  network_connectivity: { question: "Can the end still be reached with the marked link removed?", why: "A different path can keep places connected." },
  hemisphere: { question: "Which halves of Earth contain the end point?", why: "The equator and prime meridian separate the halves." },
  locate_point: { question: "What are the end point's coordinates?", why: "Latitude comes first. Directions distinguish opposite sides." },
  lat_difference: { question: "How many degrees of latitude separate the points?", why: "Subtract their signed latitudes and take the absolute difference." },
  time_zone: { question: "What is the ideal solar-time change from start to end?", why: "Divide the signed longitude change by fifteen. Actual civil zones can differ." },
  projection_stretch: { question: "What is the Mercator area factor at the end point?", why: "Area stretches by one divided by the square of the cosine of latitude." },
  warmest_month: { question: "Which month has the highest temperature?", why: "Compare temperature values, not rain bars." },
  wettest_month: { question: "Which month has the most rain?", why: "Compare rain values, not temperatures." },
  annual_range: { question: "What is the annual temperature range?", why: "Subtract the coldest monthly mean from the warmest monthly mean." },
  annual_total_precip: { question: "What is the total rain for the year?", why: "Add every monthly rain value. The highest month is not the total." },
  weather_vs_climate: { question: "What are the one-day reading and the long-term mean?", why: "One day describes weather. These monthly means represent thirty years." },
  latitude_warmth: { question: "Which chart has the warmer annual mean?", why: "Compare means. Latitude alone cannot explain every climate difference." },
  biome_match: { question: "Which biome fits the simplified classroom rule?", why: "Below 250 mm yearly: desert. Otherwise every month at least 18 °C and rain at least 1500 mm: tropical forest. Otherwise summers below 10 °C: tundra. The rest: woodland." },
  downhill_flow: { question: "Which path follows the steepest lower neighbour?", why: "Use adjacent cells. Water stops at a local low point in this model." },
  watershed_outlet: { question: "Which cell is the outlet from the marked start?", why: "Following lower neighbours leads to the drainage outlet." },
  total_climb: { question: "How many metres does the profile climb altogether?", why: "Add only uphill rises. Downhill travel does not undo climbing." },
  steepest_segment: { question: "Which section has the greatest absolute gradient?", why: "Divide height change by horizontal distance in matching units, then multiply by one hundred." },
  erosion_deposition: { question: "Which process fits the first section's classroom gradient rule?", why: "Above the shown gradient threshold the rule predicts erosion; otherwise deposition. Real rivers have other controls." },
  contour_read: { question: "What contour is at or just below the starting height?", why: "Count complete contour intervals below the height." },
  overlay_all_pass: { question: "How many cells pass every required layer?", why: "A cell must pass all the tests, not just one." },
  buffer_count: { question: "How many cell centres are within the shown distance?", why: "Measure straight-line distance. Include centres exactly on the boundary." },
  choropleth_class: { question: "Which equal-interval class contains the first cell's value?", why: "Split the full numeric range equally. The maximum belongs in the last class." },
  density: { question: "What is the first zone's population density?", why: "Divide people by square kilometres. A larger total need not mean greater density." },
  data_quality: { question: "How many cells lack required data, and does coverage pass?", why: "Count each incomplete cell once. Withhold conclusions below the stated coverage threshold." },
  land_cover_change: { question: "How many cells changed cover between dates?", why: "Compare the same cell at both dates, not different places." },
  join_records: { question: "How many table records match a map cell?", why: "Match by key. An unmatched record must not disappear without notice." },
  growth_rate: { question: "What is the total population percentage change?", why: "Divide the increase by the starting population, then multiply by one hundred." },
  urban_share_change: { question: "How much did the urban share change?", why: "Find each year's urban fraction before subtracting percentage points." },
  pyramid_read: { question: "Which age group has the largest total?", why: "Add both sides of each band before comparing." },
  transition_stage: { question: "Which classroom transition category fits the rates?", why: "Birth rates at least thirty are high; death rates at least twenty are high. Otherwise compare the two rates." },
  push_pull_sort: { question: "Is the shown factor a push or a pull?", why: "A push encourages leaving. A pull attracts people to a destination." },
  order_stages: { question: "Which order respects all the arrows?", why: "A step comes after every step feeding into it. A loop has no single starting order." },
  disruption_effects: { question: "Which steps lie downstream of the marked disruption?", why: "Only steps reachable along outgoing arrows are downstream in this model." },
  loop_check: { question: "Does the chain contain a loop?", why: "A loop follows arrows back to an earlier step." },
  chokepoint: { question: "Does removing the marked step cut off every user?", why: "Check every alternate path from the source to each user." },
  cascade: { question: "Which steps can the change reach downstream?", why: "Arrows show possible connections, not the size or certainty of a real effect." },
  sharpest_contrast: { question: "Which attribute has the largest displayed numeric difference?", why: "Compare matched units. Different units need standardising before a substantive comparison." },
  claim_uniform: { question: "Does every member have the claimed value?", why: "One counterexample defeats an every-place claim." },
  average_hides_variation: { question: "What is the range of member values?", why: "A regional average does not describe every member." },
  fits_two_regions: { question: "Which member belongs to both regions?", why: "Membership can overlap. A boundary need not be exclusive." },
  region_type: { question: "Which region type matches the stated rule?", why: "Shared traits define formal regions, connections functional regions, and shared perceptions perceptual regions." },
  boundary_change: { question: "Which members changed region between dates?", why: "Compare membership for the same place at both dates." },
  weighted_total: { question: "What is the first option's weighted total?", why: "Reverse lower-is-better scores on the five-point scale, multiply by each weight, then add." },
  rank_change_when_weights_change: { question: "Which option leads under the alternate weights?", why: "Recalculate all totals. A new priority can change the leading option." },
  risk_index: { question: "What is the first option's classroom risk index?", why: "Multiply hazard, exposure, and vulnerability. This classroom index is not a prediction." },
  hazard_vs_disaster: { question: "Does the first option have exposed people?", why: "A hazard with zero exposure does not produce a disaster for people in this model." },
  carrying_capacity: { question: "When does annual demand first exceed annual supply?", why: "Apply annual growth repeatedly. Equality does not yet exceed supply." },
  cost_benefit_who_pays: { question: "What is the net benefit across the shown groups?", why: "Subtract costs from benefits for each group. A positive total can still leave a group paying." },
};

export function reversedComparison(kind: AtlasModelKind, state: AtlasStates[AtlasModelKind]): string | null {
  const s = structuredClone(state);
  if ("from" in s && "to" in s) { const from = s.from; s.from = s.to; s.to = from; return atlasAnswer(kind, s); }
  return null;
}
export function scaleIgnored(kind: AtlasModelKind, state: AtlasStates[AtlasModelKind]): string | null {
  if (kind !== "atlas_grid_map" || !("kmPerCell" in state) || !("features" in state)) return null;
  return atlasAnswer("atlas_grid_map", { ...state, kmPerCell: 1 });
}
export function northAssumedUp(kind: AtlasModelKind, state: AtlasStates[AtlasModelKind]): string | null {
  return kind === "atlas_grid_map" && "northDegrees" in state ? atlasAnswer("atlas_grid_map", { ...state, northDegrees: 0 }) : null;
}
export function atlasDistractors(kind: AtlasModelKind, state: AtlasStates[AtlasModelKind]): string[] {
  const answer = atlasAnswer(kind, state);
  const candidates = [reversedComparison(kind, state), scaleIgnored(kind, state), northAssumedUp(kind, state), ...arithmeticMisconceptions(kind, state)];
  const focus = state.focus;
  const alternatives: Record<string, string[]> = {
    position_words: ["left", "right", "above", "below"], map_key: ["park", "school", "lake"], land_water: ["land", "water", "land and water"],
    cardinal_direction: ["north", "south", "east", "west"], intermediate_direction: ["northeast", "southwest", "northwest"],
    network_connectivity: ["still connected", "disconnected", "start equals end"], latitude_warmth: ["first chart warmer", "second chart warmer", "same mean"], biome_match: ["desert", "tropical forest", "tundra", "temperate woodland"],
    erosion_deposition: ["erosion", "deposition", "exactly at the threshold"], transition_stage: ["high birth and death", "rapid growth", "slower growth", "stable or shrinking"], push_pull_sort: ["push", "pull", "neither push nor pull"],
    loop_check: ["loop", "no loop", "no links"], chokepoint: ["all users cut off", "some users still linked", "no users in the model"], claim_uniform: ["every member fits", "not every member fits", "no members shown"], region_type: ["formal", "functional", "perceptual"], hazard_vs_disaster: ["hazard, no exposed people", "hazard with exposed people", "no hazard"],
    warmest_month: ["January", "April", "December"], wettest_month: ["January", "April", "December"],
  };
  candidates.push(...(alternatives[focus] ?? []));
  if (kind === "atlas_grid_map" && (focus === "grid_reference" || focus === "relative_absolute")) candidates.push("A1", "B2", "H8");
  if (kind === "atlas_lat_long" && focus === "hemisphere") candidates.push("south, west", "south, east", "north, west");
  if (kind === "atlas_lat_long" && focus === "locate_point") candidates.push("15° S, 30° W", "30° N, 15° E", "60° S, 90° E");
  if (kind === "atlas_flow_chain") { const s = state as AtlasStates["atlas_flow_chain"]; candidates.push(...s.nodes.map(n => n.label), "none", "a loop, not a single order"); }
  if (kind === "atlas_route" && focus === "turn_sequence") candidates.push("turn left", "turn right", "straight ahead", "turn back");
  if (kind === "atlas_population" && focus === "pyramid_read") candidates.push(...(state as AtlasStates["atlas_population"]).pyramid.map(p => p.ageBand));
  if (kind === "atlas_region_compare") { const s = state as AtlasStates["atlas_region_compare"]; if (focus === "sharpest_contrast") candidates.push(...s.attributes.map(a => a.name), "same difference"); if (["boundary_change", "fits_two_regions"].includes(focus)) candidates.push(...s.regions.flatMap(r => r.members.map(m => m.name)), "none"); }
  if (kind === "atlas_decision_matrix" && focus === "rank_change_when_weights_change") candidates.push(...(state as AtlasStates["atlas_decision_matrix"]).options.map(o => o.name));
  if (kind === "atlas_elevation" && (focus === "watershed_outlet" || focus === "downhill_flow")) candidates.push("A1", "B1", "B2");
  if (kind === "atlas_data_layers" && ["overlay_all_pass", "buffer_count", "land_cover_change"].includes(focus)) {
    const count = Number.parseInt(answer, 10), limit = (state as AtlasStates["atlas_data_layers"]).cells.length;
    candidates.push(...[count - 1, count + 1, count - 2, count + 2].filter(n => n >= 0 && n <= limit).map(n => `${n} cells`));
  }
  // Misread a total as one extra unit or double it; preserve the answer's units.
  const number = answer.match(/-?\d+(?:\.\d+)?/);
  if (number) { const n = Number(number[0]); candidates.push(answer.replace(number[0], String(n + 1)), answer.replace(number[0], String(n === 0 ? 2 : n * 2)), answer.replace(number[0], String(n + 2))); }
  return [...new Set(candidates.filter((v): v is string => v !== null && v !== answer))].slice(0, 2);
}

export function atlasCopy(segment: AtlasTeachingSegment): string[] {
  const m = segment.model;
  const guided = (g: AtlasGuided<AtlasStates[AtlasModelKind]>) => [g.prompt, g.right, ...g.hints, ...g.choices.map(c => c.label)];
  return [m.construct, segment.path ?? "", ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), ...guided(m.guided), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), ...guided(m.misconception.fresh)];
}

export function generateAtlasTeachingSegment(spec: AtlasTopicSpec, opts: { segmentId: string; avoid?: ReadonlySet<string> }): AtlasTeachingSegment | null {
  const tool = TOOLS[spec.kind]; const copy = ATLAS_FOCUS_COPY[spec.focus];
  if (!copy) return null;
  for (let attempt = 0; attempt < (spec.states ? 1 : 24); attempt++) {
    const states = spec.states ?? [0, 1, 2].map(v => applyAtlasScenario(spec.kind, atlasExample(spec.kind, spec.focus, v + attempt * 3), spec.scenario));
    const [demo, guidedState, freshState] = states;
    if (!demo || !guidedState || !freshState) return null;
    const answer = atlasAnswer(spec.kind, demo);
    const guided = (id: string, state: AtlasStates[AtlasModelKind]): AtlasGuided<AtlasStates[AtlasModelKind]> | null => {
      const result = atlasAnswer(spec.kind, state); const wrong = atlasDistractors(spec.kind, state);
      if (wrong.length !== 2) return null;
      const labels = [wrong[0]!, result, wrong[1]!];
      return { id, prompt: copy.question, state, choices: labels.map(label => ({ label })), correct: 1, hints: [tool.hint], right: `Here the result is ${result}. ${copy.why}` };
    };
    const g = guided("guided", guidedState); const f = guided("fresh", freshState); if (!g || !f) return null;
    const wrong = atlasDistractors(spec.kind, demo)[0]; if (!wrong) return null;
    const model: AtlasScene = { kind: spec.kind, family: spec.family, construct: spec.title.slice(0, 60), beats: [
      { id: "show", caption: tool.show, state: demo },
      { id: "tool", caption: tool.tool, state: demo },
      { id: "step", caption: atlasWorkedStep(spec.kind, demo), state: demo },
      { id: "key", caption: `This model gives ${answer}.`, why: copy.why, state: demo },
      { id: "result", caption: `The result is ${answer}.`, state: demo },
    ], guided: g, misconception: { id: "contrast", prompt: `A reader claims: ${wrong}. Does that fit this model?`, state: demo, claim: wrong, claimHolds: answer === wrong, feedbackYes: `Compare the model again. It gives ${answer}, not ${wrong}.`, feedbackNo: `The model gives ${answer}. ${copy.why}`, reteach: [{ id: "table", caption: `Read the same values as a table. The result is ${answer}.`, why: copy.why, state: demo }], fresh: f } };
    const segment: AtlasTeachingSegment = { version: "teaching-segment/v1", segmentId: opts.segmentId, domain: "geography", path: spec.context, model };
    const parsed = atlasSceneSchemaForKind(spec.kind).safeParse(model);
    if (!parsed.success) return null;
    const normalize = (value: string) => value.normalize("NFKC").replace(/[−–]/g, "-").replace(/,/g, "").replace(/\s+/g, "").toLowerCase();
    const visible = normalize(JSON.stringify({ beats: model.beats, guided: model.guided, path: segment.path, construct: model.construct }));
    if ([...(opts.avoid ?? [])].some(token => token.length > 0 && visible.includes(normalize(token)))) continue;
    return segment;
  }
  return null;
}

export function atlasSpecFromModel(value: unknown): AtlasTopicSpec | null {
  if (!value || typeof value !== "object") return null;
  const m = value as AtlasScene;
  if (!(m.kind in atlasStateSchemas)) return null;
  const parsed = atlasSceneSchemaForKind(m.kind).safeParse(m);
  if (!parsed.success) return null;
  return { kind: m.kind, focus: m.guided.state.focus, family: m.family, title: m.construct, context: "Use the lesson's own map or data.", states: [m.beats[0]!.state, m.guided.state, m.misconception.fresh.state] } as AtlasTopicSpec;
}

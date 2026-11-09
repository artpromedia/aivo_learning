import { atlasAnswer, atlasStateSchemas, gridRef, type AtlasFamilyId, type AtlasModelKind, type AtlasState, type AtlasStates } from "./atlas-engines.js";
import { atlasExample } from "./atlas-examples.js";
import { atlasHasBinaryAnswers, atlasSceneSchemaForKind, atlasStateErrors, atlasStateIdentity, type AtlasGuided, type AtlasScene, type AtlasTeachingSegment } from "./atlas-schemas.js";
import { applyAtlasScenario, type AtlasScenario } from "./atlas-scenarios.js";
import { atlasLessonCopy } from "./atlas-lessons.js";
import { atlasMisconceptions } from "./atlas-misconceptions.js";
import { atlasInputLabels } from "./atlas-input-labels.js";
import { orderAtlasCards } from "./atlas-place-sort.js";
import { atlasPresentation } from "./atlas-presentation.js";

export type AtlasTopicSpec = { [K in AtlasModelKind]: { kind: K; focus: AtlasStates[K]["focus"]; family: AtlasFamilyId; title: string; context: string; grade?: string; scenario?: AtlasScenario; states?: [AtlasStates[K], AtlasStates[K], AtlasStates[K]] } }[AtlasModelKind];

/** Choice provenance stays in generation/tests; public choices contain labels only. */
export function atlasGuidedChoices(kind: AtlasModelKind, state: AtlasState) {
  const distractors = atlasMisconceptions(kind, state).slice(0, 2);
  if (distractors.length !== 2) return null;
  return [
    { label: distractors[0]!.label, misconceptionId: distractors[0]!.misconceptionId },
    { label: atlasAnswer(kind, state), misconceptionId: null },
    { label: distractors[1]!.label, misconceptionId: distractors[1]!.misconceptionId },
  ];
}
export function atlasDistractors(kind: AtlasModelKind, state: AtlasState): string[] {
  return atlasMisconceptions(kind, state).slice(0, 2).map(c => c.label);
}
export function atlasCopy(segment: AtlasTeachingSegment): string[] {
  const m = segment.model;
  const guided = (g: AtlasGuided<AtlasState>) => [g.prompt, g.right, ...g.hints, ...g.choices.map(c => c.label)];
  return [m.construct, segment.path ?? "", ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), ...guided(m.guided), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), ...guided(m.misconception.fresh)];
}
export function atlasStateAnchor(kind: AtlasModelKind, state: AtlasState): string {
  switch (kind) {
    case "atlas_place_sort": { const s = state as AtlasStates["atlas_place_sort"]; return s.cards.find(c => c.id === s.target)!.label; }
    case "atlas_grid_map": { const s = state as AtlasStates["atlas_grid_map"]; return s.focus === "gps_trilateration" ? `${s.beacons![0]!.name} at ${gridRef(s.beacons![0]!)}` : s.features.find(f => f.id === s.to)!.name; }
    case "atlas_route": { const s = state as AtlasStates["atlas_route"]; return s.nodes.find(f => f.id === s.from)!.name; }
    case "atlas_lat_long": { const s = state as AtlasStates["atlas_lat_long"]; return s.points.find(p => p.id === s.to)!.name; }
    case "atlas_climate_chart": return "January–December";
    case "atlas_elevation": { const s = state as AtlasStates["atlas_elevation"]; return s.focus === "highest_route" ? s.routeProfiles!.map(r => r.name).join(", ") : ["downhill_flow", "watershed_outlet", "contour_read"].includes(s.focus) ? `cell ${gridRef(s.start)}` : `the ${s.profile[0]!.distanceKm} km profile point`; }
    case "atlas_data_layers": return `the ${(state as AtlasStates["atlas_data_layers"]).cells.length} map cells`;
    case "atlas_population": { const s = state as AtlasStates["atlas_population"]; return s.focus === "push_pull_sort" ? `“${s.factors[0]!.label}”` : s.focus === "density" ? s.zones[0]!.name : s.focus === "pyramid_read" ? `the ${s.pyramid[0]!.ageBand} age band` : s.focus === "transition_stage" ? `birth rate ${s.birthRate} per thousand` : `the ${s.series[0]!.year} population records`; }
    case "atlas_flow_chain": return (state as AtlasStates["atlas_flow_chain"]).nodes[0]!.label;
    case "atlas_region_compare": { const s = state as AtlasStates["atlas_region_compare"]; return s.regions[s.target]!.name; }
    case "atlas_decision_matrix": return (state as AtlasStates["atlas_decision_matrix"]).options[0]!.name;
  }
}
function buildSegment(spec: AtlasTopicSpec, states: [AtlasState, AtlasState, AtlasState], segmentId: string): AtlasTeachingSegment | null {
  const [demo, guidedState, freshState] = states.map(state => {
    const source = { ...state, grade: spec.grade ?? "12" };
    if (spec.kind === "atlas_route" && ["PRE_K", "K", "1", "2"].includes(source.grade)) {
      const route = source as AtlasStates["atlas_route"];
      if (route.distanceUnit !== "km") {
        route.distanceUnit = "steps";
        route.edges = route.edges.map(edge => ({ ...edge, steps: edge.steps ?? Math.max(1, Math.round(edge.km < 1 ? edge.km * 1000 : edge.km)) }));
      }
    }
    return { ...source, inputLabels: [...atlasInputLabels(spec.kind, source), ...(source.contextNotes ?? [])], presentation: atlasPresentation(spec.kind, source) };
  }) as typeof states, copy = atlasLessonCopy(spec.kind, demo);
  const guided = (id: string, state: AtlasState): AtlasGuided<AtlasState> | null => {
    const choices = atlasGuidedChoices(spec.kind, state);
    if (!choices) return null;
    const lesson = atlasLessonCopy(spec.kind, state);
    return { id, prompt: lesson.prompt, state, choices: choices.map(c => ({ label: c.label })), correct: 1, hints: [lesson.hint], right: lesson.captions[3] };
  };
  const g = guided("guided", guidedState), f = guided("fresh", freshState), wrong = atlasMisconceptions(spec.kind, demo)[0];
  if (!g || !f || !wrong) return null;
  const refutations: Record<string, string> = {
    sorted_by_colour: "The rule uses the card's clue, not its colour.",
    sorted_by_size: "The rule uses the card's clue, not its size.",
    service_as_object: "Using a tool does not mean the customer buys it.",
  };
  const reason = refutations[wrong.misconceptionId] ?? copy.why;
  const explanation = [`${reason} ${copy.captions[2]} ${copy.captions[3]}`, `${reason} ${copy.captions[3]}`, `${reason} ${copy.captions[2]}`, `${copy.captions[2]} ${copy.captions[3]}`, copy.captions[2]].find(text => text.length <= 280)!;
  const preferredView = ["atlas_route", "atlas_flow_chain", "atlas_elevation"].includes(spec.kind) ? "steps" : "table";
  const view = demo.view === preferredView ? (preferredView === "steps" ? "table" : "steps") : preferredView;
  const alternate = { ...demo, view } as AtlasState;
  const alternateCaptions: string[] = [];
  for (const row of copy.rows.slice(0, 4)) {
    const last = alternateCaptions.at(-1);
    if (last && `${last}; ${row}`.length < 271) alternateCaptions[alternateCaptions.length - 1] = `${last}; ${row}`;
    else alternateCaptions.push(row);
  }
  let claimPrompt = `Sam says, “${wrong.label}. ${wrong.reasoning}” Check ${atlasStateAnchor(spec.kind, demo)}. Do you agree?`;
  if (spec.kind === "atlas_place_sort" && !["PRE_K", "K", "1", "2"].includes(spec.grade ?? "")) claimPrompt = `Sam says: ${wrong.reasoning} Do you agree?`;
  if (["PRE_K", "K", "1"].includes(spec.grade ?? "")) {
    if (spec.kind === "atlas_place_sort") {
      const s = demo as AtlasStates["atlas_place_sort"], card = s.cards.find(c => c.id === s.target)!;
      claimPrompt = s.rule.mode === "sequence" ? `Sam says ${orderAtlasCards(s).at(-1)!.label} comes first.` : `Sam says ${card.label} belongs with ${wrong.label} because ${wrong.misconceptionId === "sorted_by_colour" ? `its card is ${card.colour}` : wrong.misconceptionId === "sorted_by_size" ? `its card is ${card.size}` : "every card here belongs together"}.`;
    } else claimPrompt = `Sam says ${wrong.label} because ${wrong.reasoning.replace(/\.$/, "").replace(/^./, c => c.toLowerCase())}.`;
  }
  const model: AtlasScene = {
    kind: spec.kind, family: spec.family, construct: spec.title.slice(0, 60),
    beats: copy.captions.map((caption, i) => ({ id: ["show", "tool", "step", "key"][i]!, caption, ...(i === 2 ? { why: copy.why } : {}), state: demo })),
    guided: g, misconception: {
      id: wrong.misconceptionId,
      prompt: claimPrompt,
      state: demo, claim: wrong.label, claimHolds: atlasAnswer(spec.kind, demo) === wrong.label,
      feedbackYes: explanation, feedbackNo: explanation,
      reteach: alternateCaptions.map((caption, i) => ({ id: `alternate-${i + 1}`, caption: `${view === "table" ? "Table" : "Steps"}: ${caption}.`, ...(i === alternateCaptions.length - 1 ? { why: copy.why } : {}), state: alternate })),
      fresh: f,
    },
  };
  if (!atlasSceneSchemaForKind(spec.kind).safeParse(model).success) return null;
  return { version: "teaching-segment/v1", segmentId, domain: "geography", path: spec.context, model };
}
export function generateAtlasTeachingSegment(spec: AtlasTopicSpec, opts: { segmentId: string; avoid?: ReadonlySet<string> }): AtlasTeachingSegment | null {
  const normalize = (value: string) => value.normalize("NFKC").replace(/[−–]/g, "-").replace(/,/g, "").replace(/\s+/g, "").toLowerCase();
  const safe = (segment: AtlasTeachingSegment) => {
    const visible = normalize(JSON.stringify({ beats: segment.model.beats, guided: segment.model.guided, path: segment.path, construct: segment.model.construct }));
    return ![...(opts.avoid ?? [])].some(token => token.length > 0 && visible.includes(normalize(token)));
  };
  try {
    if (spec.states) {
      const segment = buildSegment(spec, spec.states, opts.segmentId);
      return segment && safe(segment) ? segment : null;
    }
    const pool = Array.from({ length: 24 }, (_, v) => applyAtlasScenario(spec.kind, atlasExample(spec.kind, spec.focus, v), spec.scenario))
      .filter(s => atlasStateSchemas[spec.kind].safeParse(s).success && atlasStateErrors(spec.kind, s).length === 0 && atlasGuidedChoices(spec.kind, s));
    for (const demo of pool) {
      const answer = atlasAnswer(spec.kind, demo);
      const g = pool.find(s => atlasStateIdentity(s) !== atlasStateIdentity(demo) && atlasAnswer(spec.kind, s) !== answer);
      if (!g) continue;
      const f = pool.find(s => atlasStateIdentity(s) !== atlasStateIdentity(demo) && atlasStateIdentity(s) !== atlasStateIdentity(g) && atlasAnswer(spec.kind, s) !== atlasAnswer(spec.kind, g) && (atlasHasBinaryAnswers(s) || atlasAnswer(spec.kind, s) !== answer));
      if (!f) continue;
      const segment = buildSegment(spec, [demo, g, f], opts.segmentId);
      if (segment && safe(segment)) return segment;
    }
  } catch { return null; }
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

import { z } from "zod";

const text = z.string().trim().min(1).max(1200);
export const chronoMapStateSchema = z.object({
  title: text, context: text, scaleKm: z.number().positive().max(10000),
  places: z.array(z.object({ id: z.string().min(1), label: text, x: z.number().min(0).max(100), y: z.number().min(0).max(100), symbol: z.enum(["settlement", "water", "land", "service"]), layer: text, value: z.number().finite().optional(), earlierValue: z.number().finite().optional() }).strict()).min(3).max(20),
  routes: z.array(z.object({ from: z.string().min(1), to: z.string().min(1), mode: text, evidence: text }).strict()).max(12),
  view: z.enum(["map", "direction", "route"]),
  reference: z.string().min(1), target: z.string().min(1),
  measure: z.object({ label: text, unit: text, source: text, rule: z.enum(["largest", "smallest", "greatest-increase"]), limit: text }).strict().optional(),
}).strict().superRefine((state, ctx) => {
  const ids = new Set(state.places.map((place) => place.id));
  if (ids.size !== state.places.length) ctx.addIssue({ code: "custom", message: "Place IDs must be unique" });
  if (!ids.has(state.reference) || !ids.has(state.target) || state.reference === state.target) ctx.addIssue({ code: "custom", message: "Reference and target must be different places on this map" });
  for (const route of state.routes) if (!ids.has(route.from) || !ids.has(route.to) || route.from === route.to) ctx.addIssue({ code: "custom", message: "Route ends must be different existing places" });
  if (state.measure && state.places.some((place) => place.value === undefined || (state.measure!.rule === "greatest-increase" && place.earlierValue === undefined))) ctx.addIssue({ code: "custom", message: "A thematic comparison needs comparable values at every place" });
});
export type ChronoMapState = z.infer<typeof chronoMapStateSchema>;
export function chronoMapDirection(input: ChronoMapState): string {
  const state = chronoMapStateSchema.parse(input);
  const from = state.places.find((place) => place.id === state.reference)!;
  const to = state.places.find((place) => place.id === state.target)!;
  const vertical = to.y > from.y ? "north" : to.y < from.y ? "south" : "";
  const horizontal = to.x > from.x ? "east" : to.x < from.x ? "west" : "";
  return vertical + horizontal || "at the same map position";
}
export function chronoMapFacts(input: ChronoMapState) {
  const state = chronoMapStateSchema.parse(input);
  const from = state.places.find((place) => place.id === state.reference)!;
  const to = state.places.find((place) => place.id === state.target)!;
  const key = { settlement: "Community", water: "Water", land: "Land feature", service: "Shared service" };
  const direction = chronoMapDirection(state);
  return {
    title: state.title, context: state.context, northLabel: "North is up", scaleLabel: `One grid unit represents ${state.scaleKm} km`,
    key: Object.entries(key).map(([symbol, label]) => ({ symbol, label })),
    places: state.places.map((place) => ({ ...place, symbolLabel: key[place.symbol], screenY: 100 - place.y })),
    routes: state.routes.map((route) => ({ ...route, fromLabel: state.places.find((place) => place.id === route.from)!.label, toLabel: state.places.find((place) => place.id === route.to)!.label })),
    ...(state.measure ? { measure: state.measure, valueLabels: state.places.map((place) => ({ id: place.id, label: `${place.label}: ${place.value} ${state.measure!.unit}${place.earlierValue === undefined ? "" : `; earlier: ${place.earlierValue} ${state.measure!.unit}`}` })) } : {}),
    ...(state.view === "direction" ? {
      direction, explanation: `“${to.label}” is ${direction} of “${from.label}”. Compare their map positions with the north arrow.`,
      straightLineKm: Math.hypot(to.x - from.x, to.y - from.y) * state.scaleKm,
    } : {}),
  };
}
export const CHRONO_MAP_DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest", "at the same map position"] as const;
export function chronoMapFeedback(state: ChronoMapState, choice: string) {
  if (state.measure) {
    const candidates = chronoMapFindingIds(state);
    const place = state.places.find((entry) => entry.id === choice);
    if (!place) return { accepted: false, explanation: "Choose one of the labelled places." };
    const ruleLabel = state.measure.rule === "largest" ? "largest value" : state.measure.rule === "smallest" ? "smallest value" : "greatest increase";
    const winners = state.places.filter((entry) => candidates.includes(entry.id));
    return { accepted: candidates.includes(choice), explanation: `For ${state.measure.label}, the ${ruleLabel} is at ${winners.map((entry) => `“${entry.label}” (${entry.value}${entry.earlierValue === undefined ? "" : `, earlier ${entry.earlierValue}`} ${state.measure!.unit})`).join(" and ")}. Source: ${state.measure.source}. Limit: ${state.measure.limit}` };
  }
  const direction = chronoMapDirection(state);
  if (!CHRONO_MAP_DIRECTIONS.includes(choice as typeof CHRONO_MAP_DIRECTIONS[number])) return { accepted: false, explanation: "Choose one of the direction labels." };
  return {
    accepted: choice === direction,
    explanation: `${chronoMapFacts({ ...state, view: "direction" }).explanation} Up means north on this map; it does not mean higher ground.`,
  };
}
export function chronoMapFindingIds(input: ChronoMapState): string[] {
  const state = chronoMapStateSchema.parse(input);
  if (!state.measure) return [];
  const values = state.places.map((place) => state.measure!.rule === "greatest-increase" ? place.value! - place.earlierValue! : place.value!);
  const target = state.measure.rule === "smallest" ? Math.min(...values) : Math.max(...values);
  return state.places.filter((_, index) => values[index] === target).map((place) => place.id);
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoMapStateSchema }).strict();
const task = z.object({ id: z.string().min(1), action: z.enum(["choose-direction", "choose-map-finding"]), prompt: text, state: chronoMapStateSchema, hints: z.tuple([text, text]) }).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "map") ctx.addIssue({ code: "custom", message: "Choice states must not show the derived direction" });
  if ((entry.action === "choose-map-finding") !== !!entry.state.measure) ctx.addIssue({ code: "custom", message: "Map finding actions need thematic measures" });
});
export const chronoMapModelSchema = z.object({
  kind: z.literal("chrono-place-map"), construct: text, beats: z.array(beat).min(2).max(8), guided: task,
  misconception: z.object({ name: z.enum(["map-up-is-height", "mapped-pattern-proves-cause"]), claim: text, explanation: text, reteach: z.array(beat).min(1).max(4) }).strict(), fresh: task,
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A key beat needs a reason" });
  const demoLabels = new Set(model.beats.flatMap((entry) => entry.state.places.map((place) => place.label)));
  if (model.fresh.state.places.some((place) => demoLabels.has(place.label))) ctx.addIssue({ code: "custom", message: "Fresh map must show different places" });
});
export type ChronoMapModel = z.infer<typeof chronoMapModelSchema>;
export interface ChronoMapExample { construct: string; teachingPoint: string; demo: ChronoMapState; guided: ChronoMapState; fresh: ChronoMapState }
export function generateChronoMapModel(example: ChronoMapExample): ChronoMapModel {
  const demo = chronoMapStateSchema.parse(example.demo);
  const facts = chronoMapFacts({ ...demo, view: "direction" });
  const taskFor = (id: string, state: ChronoMapState) => ({
    id, action: state.measure ? "choose-map-finding" : "choose-direction", state: { ...state, view: "map" },
    prompt: state.measure ? `For ${state.measure.label}, which place has the ${state.measure.rule === "largest" ? "largest value" : state.measure.rule === "smallest" ? "smallest value" : "greatest increase"}?` : `In which direction is “${state.places.find((place) => place.id === state.target)!.label}” from “${state.places.find((place) => place.id === state.reference)!.label}”?`,
    hints: state.measure ? ["Compare the same measure in the same units at every place.", "For an increase, subtract the earlier value from the later value. A mapped pattern alone does not prove a cause."] as [string, string] : ["Find both places using the map key.", "Start at the named reference place. Use the north arrow to describe the move to the other place."] as [string, string],
  });
  const contrast = demo.measure ? `This layer measures ${demo.measure.label}, in ${demo.measure.unit}. A spatial pattern does not by itself prove its cause. ${demo.measure.limit}` : "This schematic map shows position, not elevation. A place nearer the top is farther north, not necessarily on higher ground.";
  return chronoMapModelSchema.parse({
    kind: "chrono-place-map", construct: example.construct,
    beats: [
      { id: "orient", caption: `${demo.context} ${facts.northLabel}. ${facts.scaleLabel}.`, state: { ...demo, view: "map" } },
      { id: "locate", caption: demo.measure ? chronoMapFeedback(demo, chronoMapFindingIds(demo)[0]!).explanation : facts.explanation, why: example.teachingPoint, state: { ...demo, view: "direction" } },
      { id: "read-key", caption: demo.routes[0]?.evidence ?? "Use the key to distinguish water, land, communities and services.", why: "A map is a selected view of a place. Its key and evidence tell us what it shows; blank space does not mean nothing is there.", state: { ...demo, view: "route" } },
    ],
    guided: taskFor("guided", example.guided),
    misconception: { name: demo.measure ? "mapped-pattern-proves-cause" : "map-up-is-height", claim: demo.measure ? `This map of ${demo.measure.label} proves why the places differ.` : "A place near the top of this map must be on higher ground.", explanation: contrast, reteach: [{ id: "check-map-limits", caption: contrast, why: demo.measure ? `Read the dataset limit alongside every conclusion: ${demo.measure.limit}` : "There are no elevation measurements in this key, so the map cannot support that height claim.", state: { ...demo, view: "map" } }] },
    fresh: taskFor("fresh", example.fresh),
  });
}
